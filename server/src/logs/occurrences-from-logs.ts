import type { ErrorKind, ErrorSource, Reporter, TrackedAppId } from '@postcard/shared';
import {
  POSTCARD_EVENTS,
  environmentTier,
  errorFingerprint,
  messageText,
  templateFromMessage,
  type ClickSignalData,
  type ClientErrorData,
  type RequestFailedData,
} from 'postcard-common';
import type { ErrorOccurrenceRecord } from '../mock-data/mock-database';
import type { LogHit, ProblemLogs, ServerLogDocument, UserMonitorEventDocument } from './log-documents';

const TRACKED_APPS = new Set<string>(['summer', 'smalltalk', 'redbook', 'oneshot']);
export const NO_USER_ID = 'no-user';
const NO_USER: Reporter = { userId: NO_USER_ID, fullName: 'No signed-in user', department: '' };

/** Turns raw problem logs into occurrences the errors page groups by fingerprint. Unknown shapes are skipped, not fatal. */
export function occurrencesFromLogs(logs: ProblemLogs, projects: string[]): ErrorOccurrenceRecord[] {
  const wanted = new Set(projects);
  const occurrences: ErrorOccurrenceRecord[] = [];
  for (const hit of logs.serverLines) {
    const occurrence = fromServerLine(hit);
    if (occurrence && wanted.has(occurrence.appId)) occurrences.push(occurrence);
  }
  for (const hit of logs.clientEvents) {
    const occurrence = fromClientEvent(hit);
    if (occurrence && wanted.has(occurrence.appId)) occurrences.push(occurrence);
  }
  return occurrences;
}

/**
 * A warn, error or fatal line from a server. Lines written by postcard-common carry their fingerprint;
 * older lines get one worked out the same way, from the message with its ids taken out.
 */
export function fromServerLine({ id, document }: LogHit<ServerLogDocument>): ErrorOccurrenceRecord | null {
  const line = document.parsed;
  if (!line || !TRACKED_APPS.has(line.project)) return null;

  const isMonitoring = line.logContext === 'app-monitoring';
  const baseMessage = messageText(line.message);
  const errorMessage = line.error?.message;
  // A failed @AppMonitored call's message is only the feature name; the error says what went wrong.
  // Lead with the error type only when the line is the error itself ("TypeError: x"), not a sentence about it.
  const message = isMonitoring && errorMessage
    ? `${baseMessage} failed: ${errorMessage}`
    : errorMessage === baseMessage
      ? withErrorType(baseMessage, line.error?.type)
      : baseMessage;
  const extraData = (line.extraData ?? {}) as Record<string, unknown>;
  const routePattern = typeof extraData['route'] === 'string' ? extraData['route'] : `(${line.component})`;
  const displayName = line.user?.displayName;

  return {
    id,
    appId: line.project as TrackedAppId,
    kind: 'server',
    message,
    environment: line.postcard?.environment ?? environmentTier(line.environment),
    fingerprint:
      line.postcard?.fingerprint ??
      errorFingerprint({ project: line.project, component: line.component, messageTemplate: templateFromMessage(baseMessage), errorType: line.error?.type }),
    createdAt: document['@timestamp'],
    route: routePattern,
    routePattern,
    reporter: displayName ? { userId: displayName, fullName: displayName, department: '' } : NO_USER,
    release: document.resource?.attributes['service.version'] ?? 'unknown',
    requestId: line.trace?.id ?? null,
    source: storeNamedIn(`${message} ${line.error?.type ?? ''}`) ?? 'backend',
    stack: line.error?.stack_trace ?? null,
    failedRequest: null,
  };
}

/** A problem event a browser sent through the user-monitor service, with its details in `event.data`. */
export function fromClientEvent({ id, document }: LogHit<UserMonitorEventDocument>): ErrorOccurrenceRecord | null {
  const event = document.parsed;
  const data = event?.event?.data as Record<string, unknown> | undefined;
  if (!event || !data) return null;

  const isExtension = event.project === 'summer-extension';
  const appId = isExtension ? (data as Partial<ClientErrorData>).hostProject : event.project;
  if (!appId || !TRACKED_APPS.has(appId)) return null;

  const createdAt = document['@timestamp'];
  const url = event.event.url ?? '';
  const routePattern = typeof data['route'] === 'string' ? data['route'] : url;
  const postcard = data['postcard'] as ClientErrorData['postcard'] | undefined;
  const base = {
    id,
    appId: appId as TrackedAppId,
    createdAt,
    environment: postcard?.environment ?? environmentTier(event.environment),
    route: url,
    routePattern,
    reporter: { userId: event.user.uniqueId ?? event.user.email, fullName: event.user.displayName, department: '' },
    release: postcard?.release ?? 'unknown',
    source: isExtension ? ('extension' as const) : null,
  };
  const fingerprintFor = (kind: ErrorKind, message: string) =>
    postcard?.fingerprint ?? errorFingerprint({ project: event.project, component: event.component, messageTemplate: templateFromMessage(message), errorType: kind });

  switch (event.event.name) {
    case POSTCARD_EVENTS.clientError: {
      const { error } = data as unknown as ClientErrorData;
      const message = withErrorType(error.message, error.type);
      const prefixed = isExtension ? `Summer extension: ${message}` : message;
      return { ...base, kind: 'error', message: prefixed, fingerprint: fingerprintFor('error', message), requestId: null, stack: error.stack ?? null, failedRequest: null };
    }
    case POSTCARD_EVENTS.requestFailed: {
      const { request } = data as unknown as RequestFailedData;
      const message = request.status
        ? `${request.method} ${request.url} failed with ${request.status} ${request.statusText}`
        : `${request.method} ${request.url} failed (no response)`;
      return {
        ...base,
        kind: 'http',
        message,
        fingerprint: fingerprintFor('http', message),
        requestId: request.traceId ?? null,
        stack: null,
        failedRequest: {
          method: request.method,
          url: request.url,
          status: request.status,
          statusText: request.status ? request.statusText : 'No response',
          startedAt: createdAt,
          durationMs: request.durationMs,
          route: url,
          error: request.status ? null : 'No response',
          requestBody: null,
          responseBody: null,
        },
      };
    }
    case POSTCARD_EVENTS.rageClick:
    case POSTCARD_EVENTS.deadClick: {
      const { target } = data as unknown as ClickSignalData;
      const kind = event.event.name === POSTCARD_EVENTS.rageClick ? 'rage-click' : 'dead-click';
      const message = kind === 'rage-click' ? `Rapid clicks on ${target}` : `Click on ${target} did nothing`;
      return { ...base, kind, message, fingerprint: fingerprintFor(kind, message), requestId: null, stack: null, failedRequest: null };
    }
    default:
      return null;
  }
}

/** "TypeError: x" rather than "x", so the list can lead with the error type. Plain `Error` adds nothing. */
function withErrorType(message: string, type: string | undefined): string {
  if (!type || type === 'Error' || type === 'object' || message.startsWith(`${type}:`)) return message;
  return `${type}: ${message}`;
}

/** The store that failed, when the message names it: Mongo timeouts, Redis refusals and so on. */
function storeNamedIn(text: string): ErrorSource | null {
  if (/mongo/i.test(text)) return 'mongo';
  if (/redis/i.test(text)) return 'redis';
  if (/postgres|\bpg\b|sequelize/i.test(text)) return 'postgres';
  if (/elastic/i.test(text)) return 'elastic';
  return null;
}
