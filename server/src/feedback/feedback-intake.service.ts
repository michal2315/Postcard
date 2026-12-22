import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { TrackedAppId } from '@postcard/shared';
import type { FeedbackReceipt, FeedbackSubmission } from 'postcard-common';
import { randomUUID } from 'node:crypto';
import { JiraClient, type JiraAttachment } from '../jira/jira-client';
import { TeamsService } from '../teams/teams.service';
import { TRACKED_APPS } from '../tracked-apps/tracked-apps.catalog';
import { browserName, CONTEXT_FILE, feedbackIssue, summarisePickedElements } from './feedback-issue';

const KINDS = new Set(['bug', 'idea', 'other']);
const MAX_MESSAGE = 5000;
const SCREENSHOT = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/;
const MAX_SCREENSHOT_BYTES = 10 * 1024 * 1024;

/**
 * Takes feedback from the feedback widget in the apps and opens a Jira issue for it straight away:
 * the user's words in the description, the screenshot and the captured context as attachments.
 * Jira is the record; Postcard reads the item back from it.
 */
@Injectable()
export class FeedbackIntakeService {
  private readonly logger = new Logger('Feedback');

  constructor(
    private readonly jira: JiraClient,
    private readonly teams: TeamsService,
  ) {}

  async submit(body: unknown): Promise<FeedbackReceipt> {
    const submission = readSubmission(body);
    const screenshot = submission.screenshot ? readScreenshot(submission.screenshot) : null;
    const { context } = submission;

    const projectKey = (await this.teams.jiraFor(submission.project as TrackedAppId))?.projectKey;
    if (!projectKey) throw new ServiceUnavailableException(`No Jira project is set for the team that owns ${submission.project}`);

    const issue = await this.jira.createIssue(
      feedbackIssue({
        projectKey,
        postcardId: randomUUID(),
        appId: submission.project as TrackedAppId,
        kind: submission.kind,
        message: submission.message,
        release: submission.release ?? 'unknown',
        environment: submission.environment,
        routePattern: context.route.pattern || '/',
        routeUrl: context.route.url,
        reporter: { userId: submission.user.uniqueId ?? submission.user.email, fullName: submission.user.displayName, department: '' },
        pickedElementsSummary: summarisePickedElements(context.pickedElements),
        browser: `${browserName(context.browser.userAgent)} · ${context.browser.viewport.width}×${context.browser.viewport.height}`,
        consoleErrorCount: context.console.filter((entry) => entry.level === 'error' || entry.level === 'uncaught' || entry.level === 'unhandled-rejection').length,
        failedRequestCount: context.requests.filter((request) => request.status === 0 || request.status >= 400).length,
      }),
    );

    const attachments: JiraAttachment[] = [
      { filename: CONTEXT_FILE, contentType: 'application/json', content: Buffer.from(JSON.stringify(context, null, 2)) },
    ];
    if (screenshot) attachments.unshift({ filename: `screenshot.${screenshot.contentType === 'image/png' ? 'png' : 'jpg'}`, ...screenshot });
    try {
      await this.jira.addAttachments(issue.key, attachments);
    } catch (error) {
      // The issue exists and holds the user's words; a missing attachment shouldn't lose the feedback.
      this.logger.error(`Could not attach files to ${issue.key}: ${String(error)}`);
    }

    this.logger.log(`${issue.key} opened for ${submission.kind} feedback from ${submission.project}`);
    return { id: issue.key, issueKey: issue.key, issueUrl: issue.url };
  }
}

function readSubmission(body: unknown): FeedbackSubmission {
  const submission = body as Partial<FeedbackSubmission> | null;
  if (!submission || typeof submission !== 'object') throw new BadRequestException('Send the feedback as JSON');
  if (!TRACKED_APPS.some((app) => app.id === submission.project)) throw new BadRequestException(`Unknown project "${String(submission.project)}"`);
  if (!KINDS.has(submission.kind as string)) throw new BadRequestException(`Unknown kind "${String(submission.kind)}"`);
  if (typeof submission.message !== 'string' || !submission.message.trim()) throw new BadRequestException('The message is empty');
  if (submission.message.length > MAX_MESSAGE) throw new BadRequestException(`The message is longer than ${MAX_MESSAGE} characters`);
  if (!submission.user?.displayName) throw new BadRequestException('Who sent it is missing (user.displayName)');
  if (!submission.context?.route?.url) throw new BadRequestException('The context is missing');
  if (!Array.isArray(submission.context.pickedElements)) throw new BadRequestException('context.pickedElements must be a list');
  return submission as FeedbackSubmission;
}

function readScreenshot(dataUrl: string): { contentType: string; content: Buffer } {
  const match = SCREENSHOT.exec(dataUrl);
  if (!match) throw new BadRequestException('The screenshot must be a PNG or JPEG data URL');
  const content = Buffer.from(match[2]!, 'base64');
  if (content.length > MAX_SCREENSHOT_BYTES) throw new BadRequestException('The screenshot is larger than 10 MB');
  return { contentType: match[1]!, content };
}
