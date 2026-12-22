import type { NetworkRequest } from './captured-context';
import type { FeedbackKind } from './feedback';
import type { JiraListItem } from './jira';
import type { Reporter, TrackedAppId } from './tracked-apps';

/**
 * Problems the apps capture automatically, without the user writing anything:
 * - error:      an uncaught JavaScript error or unhandled promise
 * - http:       an API call that failed (no response, 400, 413 or 5xx)
 * - rage-click: 3+ fast clicks on the same spot
 * - dead-click: a click on something clickable after which nothing changed
 * - server:     an error or warning one of the app's servers logged
 */
export type ErrorKind = 'error' | 'http' | 'rage-click' | 'dead-click' | 'server';

/**
 * What broke, as precisely as is known.
 * Named by whoever caught it when they can: the Summer extension (which runs inside every app)
 * tags its own errors, and the back end names the service that failed (postgres, mongo, redis,
 * elastic) in its error response. When nobody named it, Postcard works it out:
 * - frontend: JavaScript errors, rage and dead clicks, and requests the server refused (4xx)
 * - backend:  requests the server failed on (5xx)
 * - network:  requests that got no response at all
 */
export type ErrorSource = 'frontend' | 'extension' | 'backend' | 'postgres' | 'mongo' | 'redis' | 'elastic' | 'network';

/**
 * Where the team is with one error. Kept in the group's Jira issue.
 * - open:          nobody has picked it up yet
 * - investigating: someone is looking into it
 * - dev:           the fix is on dev. It can still happen in production until it's released.
 * - prod:          the fix is in production. If it happens again it is reopened.
 * - ignored:       known and not worth fixing; hidden unless asked for
 */
export type ErrorStatus = 'open' | 'investigating' | 'dev' | 'prod' | 'ignored';

/** The team's triage on one error group. */
export interface ErrorTriage {
  status: ErrorStatus;
  /** When the status last changed. */
  statusChangedAt: string | null;
}

/**
 * One time a problem happened, to one user, as an app would log it.
 * In production this is one Elasticsearch document; `fingerprint` groups them.
 */
export interface ErrorOccurrence {
  id: string;
  fingerprint: string;
  createdAt: string;
  /** The page address, e.g. /albums/135. */
  route: string;
  /** The page pattern, e.g. /albums/:albumId. Groups pages that differ only by id. */
  routePattern: string;
  reporter: Reporter;
  /** The app version that was running, e.g. 2026.12.13. */
  release: string;
  /** The trace id, when the line or event had one: links it to the trace in Elasticsearch. */
  requestId: string | null;
  /** What broke, if whoever caught it said so. See ErrorSource. */
  source: ErrorSource | null;
  stack: string | null;
  failedRequest: NetworkRequest | null;
}

/** All occurrences of one problem in the picked dates, for the list. */
export interface ErrorGroup {
  fingerprint: string;
  appId: TrackedAppId;
  kind: ErrorKind;
  source: ErrorSource;
  message: string;
  /** The page pattern it happens on most. */
  mainRoutePattern: string;
  /** How many other page patterns it also happens on. */
  otherRouteCount: number;
  occurrenceCount: number;
  affectedUserCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  /** Occurrences per day for the last 14 days, oldest first. The list's small trend line. */
  last14Days: number[];
  triage: ErrorTriage;
  /** The group's Jira issue, which holds its status. Null until the sync has opened one. */
  jira: JiraListItem | null;
}

/** Everything about one error group, for the detail panel. */
export interface ErrorGroupDetail extends ErrorGroup {
  /** Occurrences per day across the picked dates, oldest first. */
  occurrencesByDay: { day: string; count: number }[];
  routes: { routePattern: string; count: number }[];
  firstRelease: string;
  lastRelease: string;
  /** The newest occurrences, newest first. */
  recentOccurrences: ErrorOccurrence[];
  /** Feedback sent from the same page around the time it happened. */
  relatedFeedback: RelatedFeedback[];
  /** The trace of the newest occurrence, from the APM data in Elasticsearch. Null when none was recorded. */
  latestTrace: ErrorTrace | null;
}

/** One timed step in a trace: a page load, a request, a database query. */
export interface TraceSpan {
  id: string;
  parentId: string | null;
  /** Which service recorded it: "summer-web", "summer-api", "postgres". */
  service: string;
  operation: string;
  /** Milliseconds from the start of the trace. */
  startMs: number;
  durationMs: number;
  status: 'ok' | 'error';
  /** The error message, for a failed span. */
  detail: string | null;
}

/** Everything that happened around one occurrence, across the browser and the servers. */
export interface ErrorTrace {
  traceId: string;
  occurrenceId: string;
  totalMs: number;
  /** In start order; parents come before their children. */
  spans: TraceSpan[];
  /** Why the trace is short, when it is. */
  note: string | null;
}

export interface RelatedFeedback {
  id: string;
  kind: FeedbackKind;
  message: string;
  reporterName: string;
  createdAt: string;
  /** How close in time it was to an occurrence, in minutes. */
  minutesFromNearestOccurrence: number;
}

export interface ErrorTriageUpdate {
  status: ErrorStatus;
}
