import type { CapturedContext, FeedbackKind, FeedbackSummary, Reporter, TrackedAppId, TriageStatus } from '@postcard/shared';
import { environmentTier, type FeedbackContext } from 'postcard-common';
import { buildDescription, escapeWiki, readDescription } from '../jira/issue-description';
import { appLabel, FEEDBACK_LABEL, labelValue, POSTCARD_LABEL, postcardIdLabel, type JiraIssue, type NewJiraIssue } from '../jira/jira-client';
import { toListItem } from '../jira/jira-epics';
import { JIRA_CONFIG, POSTCARD_PUBLIC_URL } from '../jira/jira-config';
import { TRACKED_APPS } from '../tracked-apps/tracked-apps.catalog';

/**
 * How a feedback item looks in Jira, both ways. The issue is the record: Postcard writes it once
 * and reads everything back from it (the description, labels, status and attachments).
 *
 * The user's words and the facts are the captured part of the description, below the team's notes
 * (see issue-description.ts). The app is the issue's component.
 */
export interface FeedbackIssueInput {
  projectKey: string;
  postcardId: string;
  appId: TrackedAppId;
  kind: FeedbackKind;
  message: string;
  release: string;
  environment: string;
  routePattern: string;
  routeUrl: string;
  reporter: Reporter;
  pickedElementsSummary: string | null;
  browser: string;
  consoleErrorCount: number;
  failedRequestCount: number;
}

const KIND_TITLES: Record<FeedbackKind, string> = { bug: 'Bug', idea: 'Idea', other: 'Feedback' };
const KIND_PREFIX = 'kind-';
const APP_PREFIX = 'app-';
export const CONTEXT_FILE = 'context.json';

export function feedbackIssue(input: FeedbackIssueInput): NewJiraIssue {
  const appName = appNameOf(input.appId);
  const facts = [
    `*App:* ${appName} · *Release:* ${input.release} · *Environment:* ${input.environment}`,
    `*Page:* {{${input.routePattern}}} · *Address:* {{${input.routeUrl}}}`,
    ...(input.pickedElementsSummary ? [`*Pointing at:* ${escapeWiki(input.pickedElementsSummary)}`] : []),
    `*Sent by:* ${escapeWiki(input.reporter.fullName)} · *User id:* ${input.reporter.userId}${input.reporter.department ? ` · *Department:* ${escapeWiki(input.reporter.department)}` : ''}`,
    `*Browser:* ${input.browser}`,
    `*Around then:* ${plural(input.consoleErrorCount, 'console error')}, ${plural(input.failedRequestCount, 'failed request')} (see ${CONTEXT_FILE})`,
  ];
  return {
    projectKey: input.projectKey,
    component: appName,
    summary: `[${appName}] ${KIND_TITLES[input.kind]}: ${firstLine(input.message, 90)}`,
    description: buildDescription({
      body: escapeWiki(input.message.trim()),
      facts: [...facts, ...(POSTCARD_PUBLIC_URL ? [`[Open in Postcard|${POSTCARD_PUBLIC_URL}/feedback]`] : [])],
    }),
    issueType: input.kind === 'bug' ? JIRA_CONFIG.errorIssueType : JIRA_CONFIG.feedbackIssueType,
    labels: [POSTCARD_LABEL, FEEDBACK_LABEL, appLabel(input.appId), `${KIND_PREFIX}${input.kind}`, `env-${environmentTier(input.environment)}`, postcardIdLabel(input.postcardId)],
  };
}

/** A feedback issue as a list row. Null for issues that aren't feedback from a tracked app. */
export function readFeedbackIssue(issue: JiraIssue, epicTitles: ReadonlyMap<string, string> = new Map()): FeedbackSummary | null {
  const appId = appOf(issue);
  if (!appId) return null;
  const kind = (labelValue(issue, KIND_PREFIX) ?? 'other') as FeedbackKind;
  const { body: message, facts } = readDescription(issue.description);
  const status = feedbackStatus(issue);
  return {
    id: issue.key,
    appId,
    createdAt: issue.created,
    kind: KIND_TITLES[kind] ? kind : 'other',
    message: message || issue.summary,
    route: facts.get('Address') ?? facts.get('Page') ?? '',
    reporter: { userId: facts.get('User id') ?? facts.get('Sent by') ?? 'unknown', fullName: facts.get('Sent by') ?? 'Unknown', department: facts.get('Department') ?? '' },
    hasScreenshot: issue.attachments.some((attachment) => attachment.filename.startsWith('screenshot.')),
    problemCount: Number(/(\d+) failed request/.exec(facts.get('Around then') ?? '')?.[1] ?? 0),
    pickedElementsSummary: facts.get('Pointing at') ?? null,
    triage: { status, handledAt: status === 'prod' ? (issue.resolvedAt ?? issue.statusChangedAt) : null },
    jira: toListItem(issue, epicTitles),
  };
}

/**
 * Which app an issue is about: the first app named in its components, so changing the component moves
 * the feedback. Without one, the label it was opened with.
 */
export function appOf(issue: Pick<JiraIssue, 'components' | 'labels'>): TrackedAppId | null {
  const label = labelValue(issue, APP_PREFIX);
  for (const component of issue.components) {
    const app = TRACKED_APPS.find((candidate) => candidate.displayName.toLowerCase() === component.toLowerCase());
    if (app) return app.id;
  }
  return TRACKED_APPS.find((candidate) => candidate.id === label)?.id ?? null;
}

/** Postcard's status for an issue: by the configured names first, then by Jira's status category. */
export function feedbackStatus(issue: Pick<JiraIssue, 'status'>): TriageStatus {
  const name = issue.status.name.toLowerCase();
  const statuses = JIRA_CONFIG.statuses;
  if (name === statuses.inProgress.toLowerCase()) return 'in-progress';
  if (name === statuses.blocked.toLowerCase()) return 'blocked';
  if (name === statuses.needsProduct.toLowerCase()) return 'needs-product';
  if (name === statuses.dev.toLowerCase()) return 'dev';
  if (name === statuses.prod.toLowerCase()) return 'prod';
  if (name === statuses.toDo.toLowerCase()) return null;
  return issue.status.category === 'done' ? 'prod' : issue.status.category === 'indeterminate' ? 'in-progress' : null;
}

/** The Jira status a Postcard status moves an issue to. */
export function jiraStatusFor(status: TriageStatus): string {
  const statuses = JIRA_CONFIG.statuses;
  switch (status) {
    case 'in-progress':
      return statuses.inProgress;
    case 'blocked':
      return statuses.blocked;
    case 'needs-product':
      return statuses.needsProduct;
    case 'dev':
      return statuses.dev;
    case 'prod':
      return statuses.prod;
    default:
      return statuses.toDo;
  }
}

/**
 * The context attachment, as the detail view's CapturedContext. Feedback from the widget carries
 * less than the mock data (no storage, no bodies); the rest is left empty.
 */
export function asCapturedContext(raw: FeedbackContext | CapturedContext, release: string, reporter: Reporter): CapturedContext {
  if ('storage' in raw) return raw;
  const requests = raw.requests.map((request) => ({ ...request, requestBody: null, responseBody: null }));
  const emptyArea = { items: [], count: 0, quotaUsedBytes: 0, quotaLimitBytes: 0 };
  return {
    route: { ...raw.route, params: {}, queryParams: {} },
    // Feedback from before several could be picked has no list.
    pickedElements: raw.pickedElements ?? [],
    selectedText: raw.selectedText,
    browser: {
      ...raw.browser,
      connection: { effectiveType: 'unknown', downlinkMbps: 0, roundTripMs: 0 },
      memory: { usedHeapMb: 0, heapLimitMb: 0 },
      domNodeCount: 0,
      cpuCores: 0,
    },
    build: release,
    sessionSeconds: raw.sessionSeconds,
    pageLoad: { type: 'navigate', domContentLoadedMs: 0, loadMs: 0, transferKb: 0 },
    console: raw.console,
    requests,
    actions: raw.actions,
    storage: { local: emptyArea, session: emptyArea, privateMode: false },
    failedRequests: requests.filter((request) => request.status === 0 || request.status >= 400),
    serverSnapshot: reporter,
  };
}

/** `button 'Save', heading 'Albums'`: one line for the issue. Null when nothing was pointed at. */
export function summarisePickedElements(elements: { summary: string }[]): string | null {
  // Facts in the issue are split at " · ", so a name can't contain one.
  return elements.map((element) => element.summary.replaceAll(' · ', ' - ')).join(', ') || null;
}

/** The page pattern the feedback was sent from, e.g. /albums/:albumId. */
export function feedbackPagePattern(issue: JiraIssue): string {
  return readDescription(issue.description).facts.get('Page') ?? '';
}

export function releaseOf(issue: JiraIssue): string {
  return readDescription(issue.description).facts.get('Release') ?? 'unknown';
}

export function appNameOf(appId: TrackedAppId): string {
  return TRACKED_APPS.find((app) => app.id === appId)?.displayName ?? appId;
}

export function firstLine(text: string, length: number): string {
  const line = text.trim().split('\n')[0]!;
  return line.length > length ? `${line.slice(0, length - 1)}…` : line;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

export function browserName(userAgent: string): string {
  const browser = /(Edg|Chrome|Firefox|Safari)\/(\d+)/.exec(userAgent);
  const name = browser ? `${browser[1] === 'Edg' ? 'Edge' : browser[1]} ${browser[2]}` : 'Unknown browser';
  const os = /Windows/.test(userAgent) ? 'Windows' : /Mac OS/.test(userAgent) ? 'macOS' : /Linux/.test(userAgent) ? 'Linux' : '';
  return os ? `${name} on ${os}` : name;
}
