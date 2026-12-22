import type { ErrorTriage } from '@postcard/shared';
import { errorStatusTarget } from '../errors/error-issue';
import { browserName, CONTEXT_FILE, feedbackIssue, jiraStatusFor } from '../feedback/feedback-issue';
import type { MockDatabase } from '../mock-data/mock-database';
import { drawMockScreenshot } from '../mock-data/mock-screenshot';
import type { FakeJira } from './fake-jira';
import { IGNORED_LABEL, type JiraIssue } from './jira-client';

/**
 * Fills the fake Jira with the mock feedback, exactly as the widget would have created it:
 * the same description, labels, attachments and statuses. The pages then read it back through
 * the same code that reads the real Jira.
 */
export async function seedFeedback(jira: FakeJira, database: MockDatabase, projectKey: string): Promise<void> {
  for (const feedback of [...database.feedback].sort((first, second) => first.createdAt.localeCompare(second.createdAt))) {
    const { context } = feedback;
    const issue = jira.seedIssue(
      feedbackIssue({
        projectKey,
        postcardId: feedback.id,
        appId: feedback.appId,
        kind: feedback.kind,
        message: feedback.message,
        release: context.build,
        environment: 'prd',
        routePattern: context.route.pattern,
        routeUrl: context.route.url,
        reporter: feedback.reporter,
        pickedElementsSummary: feedback.pickedElementsSummary,
        browser: `${browserName(feedback.userAgent)} · ${context.browser.viewport.width}×${context.browser.viewport.height}`,
        consoleErrorCount: context.console.filter((entry) => entry.level === 'error' || entry.level === 'uncaught' || entry.level === 'unhandled-rejection').length,
        failedRequestCount: context.failedRequests.length,
      }),
      feedback.createdAt,
    );
    await jira.addAttachments(issue.key, [
      ...(feedback.hasScreenshot ? [{ filename: 'screenshot.svg', contentType: 'image/svg+xml', content: Buffer.from(drawMockScreenshot(feedback)) }] : []),
      { filename: CONTEXT_FILE, contentType: 'application/json', content: Buffer.from(JSON.stringify(context, null, 2)) },
    ]);
    await seedFields(jira, issue.key);
    if (feedback.triage.status) {
      jira.seedStatus(issue.key, jiraStatusFor(feedback.triage.status), feedback.triage.handledAt ?? feedback.createdAt);
    }
  }
}

/** Made-up priorities, epics, labels and links. The same issue always gets the same ones. */
async function seedFields(jira: FakeJira, issueKey: string): Promise<void> {
  const number = Number(issueKey.split('-')[1]);
  await jira.updateFields(issueKey, {
    priority: ['Medium', 'High', 'Medium', 'Low', 'Highest', 'Medium', 'Lowest'][number % 7]!,
    ...(number % 4 === 0 ? { epicKey: `TAV-${1 + (Math.floor(number / 4) % 4)}` } : {}),
  });
  if (number % 6 === 0) await jira.updateLabels(issueKey, { add: [['regression', 'quick-win', 'needs-design'][(number / 6) % 3]!] });
  if (number % 9 === 0) await jira.addLink(issueKey, { typeName: 'Relates', direction: 'outward', issueKey: `TAV-${5 + ((number / 9) % 5)}` });
}

/** Puts the mock error triage on the issues the first sync opened. */
export async function seedErrorStatuses(jira: FakeJira, triage: Map<string, ErrorTriage>, issues: Map<string, JiraIssue>): Promise<void> {
  for (const issue of issues.values()) await seedFields(jira, issue.key);
  for (const [fingerprint, { status, statusChangedAt }] of triage) {
    const issue = issues.get(fingerprint);
    if (!issue || status === 'open') continue;
    const target = errorStatusTarget(status);
    jira.seedStatus(issue.key, target.statusName, statusChangedAt ?? issue.created);
    if (target.ignored) await jira.updateLabels(issue.key, { add: [IGNORED_LABEL] });
  }
}
