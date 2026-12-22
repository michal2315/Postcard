import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CapturedContext, FeedbackDetail, FeedbackSummary, Triage, TriageStatus, TriageUpdate } from '@postcard/shared';
import { matchesAppScope, type ListFilter } from '../common/list-filter';
import { FEEDBACK_LABEL, JiraClient, JiraRejectedError, POSTCARD_LABEL, type JiraIssue } from '../jira/jira-client';
import { JiraEpics } from '../jira/jira-epics';
import { TeamsService } from '../teams/teams.service';
import { asCapturedContext, CONTEXT_FILE, feedbackPagePattern, jiraStatusFor, readFeedbackIssue, releaseOf } from './feedback-issue';

const TRIAGE_STATUSES: readonly TriageStatus[] = [null, 'blocked', 'needs-product', 'in-progress', 'dev', 'prod'];

/** A feedback row plus its page pattern, for matching feedback to errors. */
export interface FeedbackWithPage {
  feedback: FeedbackSummary;
  routePattern: string;
}

/** Feedback lives in Jira: one issue per item. Every read and status change goes to Jira. */
@Injectable()
export class FeedbackService {
  constructor(
    private readonly jira: JiraClient,
    private readonly teams: TeamsService,
    private readonly epics: JiraEpics,
  ) {}

  async listFeedback(filter: ListFilter): Promise<FeedbackSummary[]> {
    return (await this.listWithPages(filter)).map((row) => row.feedback);
  }

  async listWithPages(filter: ListFilter): Promise<FeedbackWithPage[]> {
    const issues = await this.jira.searchIssues({
      projectKeys: await this.teams.projectKeys(),
      labels: [POSTCARD_LABEL, FEEDBACK_LABEL],
      createdFrom: filter.dateRange.from,
      createdTo: filter.dateRange.to,
    });
    const epicTitles = await this.epics.titlesFor(issues);
    const rows: FeedbackWithPage[] = [];
    for (const issue of issues) {
      const feedback = readFeedbackIssue(issue, epicTitles);
      if (feedback && matchesAppScope(feedback.appId, filter.appScope)) rows.push({ feedback, routePattern: feedbackPagePattern(issue) });
    }
    return rows;
  }

  async getFeedback(issueKey: string): Promise<FeedbackDetail> {
    const issue = await this.findIssue(issueKey);
    const summary = readFeedbackIssue(issue, await this.epics.titlesFor([issue]))!;
    const contextFile = issue.attachments.find((attachment) => attachment.filename === CONTEXT_FILE);
    const raw = contextFile ? JSON.parse((await this.jira.downloadAttachment(contextFile)).toString('utf8')) : null;
    const context: CapturedContext | null = raw ? asCapturedContext(raw, releaseOf(issue), summary.reporter) : null;
    if (!context) {
      throw new NotFoundException(`${issueKey} has no ${CONTEXT_FILE} attached`);
    }
    return { ...summary, userAgent: context.browser.userAgent, context };
  }

  async screenshot(issueKey: string): Promise<{ contentType: string; content: Buffer }> {
    const issue = await this.findIssue(issueKey);
    const file = issue.attachments.find((attachment) => attachment.filename.startsWith('screenshot.'));
    if (!file) {
      throw new NotFoundException(`${issueKey} has no screenshot`);
    }
    return { contentType: file.mimeType, content: await this.jira.downloadAttachment(file) };
  }

  async updateTriage(issueKey: string, update: TriageUpdate): Promise<Triage> {
    if (update.status === undefined) {
      return readFeedbackIssue(await this.findIssue(issueKey))!.triage;
    }
    if (!TRIAGE_STATUSES.includes(update.status)) {
      throw new BadRequestException(`Unknown status "${update.status}"`);
    }
    await this.findIssue(issueKey);
    try {
      await this.jira.moveToStatus(issueKey, jiraStatusFor(update.status));
    } catch (error) {
      if (error instanceof JiraRejectedError) throw new ConflictException(error.message);
      throw error;
    }
    return readFeedbackIssue(await this.findIssue(issueKey))!.triage;
  }

  private async findIssue(issueKey: string): Promise<JiraIssue> {
    const issue = /^[A-Z][A-Z0-9_]*-\d+$/.test(issueKey) ? await this.jira.getIssue(issueKey) : null;
    if (!issue || !issue.labels.includes(FEEDBACK_LABEL) || !readFeedbackIssue(issue)) {
      throw new NotFoundException(`No feedback ${issueKey}`);
    }
    return issue;
  }
}
