import type { LogContext, ProjectId, EnvironmentTier } from './server-log.js';
import type { UserMonitorEnvironment } from './environment.js';

/**
 * What a client sends to the user-monitor service (POST /api/event), field for field.
 * The receiver whitelists its DTO and silently drops anything undeclared, so every extra detail
 * MUST go inside `event.data`. It lands in Elasticsearch as `parsed.event.data.*`.
 */
export interface UserMonitorEvent {
  project: ProjectId;
  component: string;
  event: { name: string; url?: string; data?: Record<string, unknown> };
  user: { email: string; displayName: string; uniqueId?: string };
  environment?: UserMonitorEnvironment;
  sessionId?: string;
  browser?: string;
  logContext?: LogContext;
}

/** The events postcard-common sends on its own. Apps keep sending their own names as before. */
export const POSTCARD_EVENTS = {
  clientError: 'client error',
  requestFailed: 'request failed',
  rageClick: 'rage click',
  deadClick: 'dead click',
  feedbackSubmitted: 'feedback submitted',
} as const;

export type PostcardEventName = (typeof POSTCARD_EVENTS)[keyof typeof POSTCARD_EVENTS];

/** Added under `event.data.postcard` to every event postcard-common sends, the client twin of a server line's `postcard` field. */
export interface PostcardEventFields {
  version: string;
  environment: EnvironmentTier;
  /** The app's build, e.g. a git tag or a CI build number, when the app gives one. */
  release?: string;
  messageTemplate?: string;
  fingerprint?: string;
}

/** `event.data` of a 'client error': an exception no code caught, from Angular's ErrorHandler. */
export interface ClientErrorData {
  /** The page's route pattern, e.g. /summaries/:id, so occurrences group across ids. */
  route: string;
  error: { type: string; message: string; stack?: string };
  /** The most recent requests and clicks before it, without bodies. */
  breadcrumbs: Breadcrumb[];
  /** For the Summer extension, which runs inside the other apps: the app it was running in. */
  hostProject?: ProjectId;
  postcard: PostcardEventFields;
}

/** `event.data` of a 'request failed': an HTTP call from the app that got a 5xx, a 0 (no response) or a timeout. */
export interface RequestFailedData {
  route: string;
  request: { method: string; url: string; status: number; statusText: string; durationMs: number; traceId?: string };
  postcard: PostcardEventFields;
}

/** `event.data` of a 'rage click' (several fast clicks on one spot) or a 'dead click' (a click on something that looked clickable and did nothing). */
export interface ClickSignalData {
  route: string;
  target: string;
  clicks: number;
  postcard: PostcardEventFields;
}

/** `event.data` of a 'feedback submitted'. The feedback itself goes to Postcard, this only records that it happened. */
export interface FeedbackSubmittedData {
  route: string;
  kind: string;
  /** The Jira issue Postcard opened, when it answered in time. */
  issueKey?: string;
  postcard: PostcardEventFields;
}

export type BreadcrumbKind = 'navigation' | 'request' | 'click' | 'console';

export interface Breadcrumb {
  at: string;
  kind: BreadcrumbKind;
  /** One line, e.g. "GET /api/summaries/169 → 500 (812 ms)" or "Clicked button 'Save'". Never a request body. */
  text: string;
}
