import type { ErrorGroup, ErrorStatus, ErrorTriage } from '@postcard/shared';
import { templateFromMessage } from 'postcard-common';
import { appNameOf } from '../feedback/feedback-issue';
import { buildDescription, escapeWiki } from '../jira/issue-description';
import { appLabel, ERROR_LABEL, IGNORED_LABEL, POSTCARD_LABEL, postcardIdLabel, type JiraIssue, type NewJiraIssue } from '../jira/jira-client';
import { JIRA_CONFIG, POSTCARD_PUBLIC_URL } from '../jira/jira-config';

const KIND_TITLES: Record<ErrorGroup['kind'], string> = {
  error: 'Error',
  http: 'Failed request',
  'rage-click': 'Rage click',
  'dead-click': 'Dead click',
  server: 'Server error',
};

/**
 * One Jira issue per error group. The issue holds the status; the occurrences stay in Elasticsearch.
 *
 * Only the message *template* goes into Jira (ids, emails, numbers and quoted text taken out),
 * never raw log fields: the logs hold personal details on purpose and tickets shouldn't.
 */
export function errorIssue(group: ErrorGroup, projectKey: string): NewJiraIssue {
  const template = templateFromMessage(group.message);
  const facts = [
    `*What:* ${KIND_TITLES[group.kind]} · *Source:* ${group.source} · *App:* ${appNameOf(group.appId)}`,
    `*Where:* {{${group.mainRoutePattern}}}${group.otherRouteCount ? ` and ${group.otherRouteCount} more` : ''}`,
    `*First seen:* ${group.firstSeenAt.slice(0, 10)} · *Seen:* ${group.occurrenceCount} times, ${group.affectedUserCount} users (when the issue was opened)`,
    `*Fingerprint:* {{${group.fingerprint}}}`,
  ];
  return {
    projectKey,
    component: appNameOf(group.appId),
    summary: `[${appNameOf(group.appId)}] ${KIND_TITLES[group.kind]}: ${template.length > 110 ? `${template.slice(0, 109)}…` : template}`,
    description: buildDescription({
      body: `{noformat}${template}{noformat}\nThe occurrences, users and stack traces are in Postcard, read live from Elasticsearch.`,
      facts: [
        ...facts.map((fact) => fact.replace(/\{\{([^}]*)\}\}/g, (_match, value: string) => `{{${escapeWiki(value)}}}`)),
        ...(POSTCARD_PUBLIC_URL ? [`[Open in Postcard|${POSTCARD_PUBLIC_URL}/errors]`] : []),
      ],
    }),
    issueType: JIRA_CONFIG.errorIssueType,
    labels: [POSTCARD_LABEL, ERROR_LABEL, appLabel(group.appId), `kind-${group.kind}`, postcardIdLabel(group.fingerprint)],
  };
}

/** Postcard's status for an error issue. "Ignored" is To Do with the postcard-ignored label:
 * nothing was released, so it can't be in Prod. */
export function errorTriageOf(issue: JiraIssue): ErrorTriage {
  return { status: errorStatusOf(issue), statusChangedAt: issue.statusChangedAt };
}

function errorStatusOf(issue: JiraIssue): ErrorStatus {
  const name = issue.status.name.toLowerCase();
  const { statuses } = JIRA_CONFIG;
  if (name === statuses.dev.toLowerCase()) return 'dev';
  if (name === statuses.prod.toLowerCase() || issue.status.category === 'done') return 'prod';
  if (name === statuses.inProgress.toLowerCase() || issue.status.category === 'indeterminate') return 'investigating';
  // Moving an ignored issue on in Jira counts as picking it up again, whatever its label says.
  return issue.labels.includes(IGNORED_LABEL) ? 'ignored' : 'open';
}

/** Where an error issue goes in Jira for each Postcard status. */
export function errorStatusTarget(status: ErrorStatus): { statusName: string; ignored: boolean } {
  switch (status) {
    case 'investigating':
      return { statusName: JIRA_CONFIG.statuses.inProgress, ignored: false };
    case 'dev':
      return { statusName: JIRA_CONFIG.statuses.dev, ignored: false };
    case 'prod':
      return { statusName: JIRA_CONFIG.statuses.prod, ignored: false };
    case 'ignored':
      return { statusName: JIRA_CONFIG.statuses.toDo, ignored: true };
    default:
      return { statusName: JIRA_CONFIG.statuses.toDo, ignored: false };
  }
}
