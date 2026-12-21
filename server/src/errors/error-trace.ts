import type { ErrorSource, ErrorTrace, TraceSpan } from '@postcard/shared';
import type { ErrorOccurrenceRecord } from '../mock-data/mock-database';
import { SeededRandom } from '../mock-data/seeded-random';

/**
 * A believable trace for one occurrence, until Postcard reads the real spans from the APM indices
 * in Elasticsearch (looked up by the occurrence's trace or request ID).
 * The same occurrence always gives the same trace.
 */
export function buildMockTrace(occurrence: ErrorOccurrenceRecord, source: ErrorSource): ErrorTrace {
  const random = new SeededRandom(hashOf(occurrence.id));
  const web = `${occurrence.appId}-web`;
  const api = `${occurrence.appId}-api`;
  const spans: TraceSpan[] = [];
  let note: string | null = null;
  const add = (
    parentId: string | null,
    service: string,
    operation: string,
    startMs: number,
    durationMs: number,
    detail: string | null = null,
  ): string => {
    const id = `span-${spans.length + 1}`;
    spans.push({
      id,
      parentId,
      service,
      operation,
      startMs: Math.round(startMs),
      durationMs: Math.max(1, Math.round(durationMs)),
      status: detail ? 'error' : 'ok',
      detail,
    });
    return id;
  };
  const jitter = (base: number): number => base * (0.7 + random.nextFraction() * 0.6);

  const request = occurrence.failedRequest;
  if (occurrence.kind === 'http' && request) {
    const path = request.url.split('?')[0]!;
    const resource = path.split('/').filter(Boolean)[1] ?? 'items';
    const operation = `${request.method} ${path}`;
    const failure = request.status ? `${request.status} ${request.statusText}` : (request.error ?? 'No response');
    const fetchStart = jitter(180);
    const total = fetchStart + request.durationMs + jitter(40);
    const page = add(null, web, `page ${occurrence.routePattern}`, 0, total);
    const fetch = add(page, web, `fetch ${operation}`, fetchStart, request.durationMs, failure);

    if (source === 'network') {
      note = `The request never reached ${api}, so there are no server spans.`;
    } else {
      // A rejected upload reaches the handler only once the body has arrived, and fails fast.
      const isRejectedUpload = source === 'frontend';
      const handlerDuration = isRejectedUpload ? jitter(14) : Math.max(10, request.durationMs - jitter(16));
      const handlerStart = isRejectedUpload ? fetchStart + request.durationMs - handlerDuration - jitter(6) : fetchStart + jitter(8);
      const handler = add(fetch, api, operation, handlerStart, handlerDuration, failure);
      add(handler, api, 'check session', handlerStart + 1, jitter(4));
      const workStart = handlerStart + 8;
      const workDuration = Math.max(4, handlerDuration - 14);
      const downstream = DOWNSTREAM[source];
      if (downstream) {
        add(handler, downstream.service(occurrence.appId), downstream.operation(occurrence.appId, resource), workStart, workDuration, downstream.error);
      } else {
        add(handler, api, 'read request body', workStart, jitter(3), request.status === 413 ? 'Request body is larger than the 10 MB limit' : failure);
      }
    }
  } else if (occurrence.kind === 'error' && source === 'extension') {
    const root = add(null, 'summer-extension', 'content script: capture page', 0, jitter(60));
    add(root, 'summer-extension', 'read page selection', jitter(8), jitter(6));
    add(root, 'summer-extension', 'send to Summer', jitter(24), jitter(10), occurrence.message.replace(/^Summer extension:\s*/, ''));
    note = 'Ran inside the page, in the Summer extension, so no server was involved.';
  } else if (occurrence.kind === 'error') {
    const resource = occurrence.routePattern.split('/').filter(Boolean)[0] ?? 'items';
    const loadDuration = jitter(260);
    const total = loadDuration + jitter(420);
    const fetchStart = jitter(90);
    const handlerStart = fetchStart + jitter(8);
    const queryStart = handlerStart + jitter(6);
    const root = add(null, web, `navigate ${occurrence.route}`, 0, total);
    const fetch = add(root, web, `fetch GET /api/${resource}`, fetchStart, loadDuration);
    const handler = add(fetch, api, `GET /api/${resource}`, handlerStart, loadDuration - 20);
    add(handler, `${occurrence.appId}-db`, `query ${resource}`, queryStart, loadDuration - 40);
    add(root, web, 'render view', total - jitter(80), jitter(30), occurrence.message);
  } else if (occurrence.kind === 'server') {
    // A line the server logged inside a request (or a job): its span, and what it called when that's known.
    const total = jitter(900);
    const operation = occurrence.routePattern.startsWith('/') ? `GET /api${occurrence.routePattern}` : `job ${occurrence.routePattern}`;
    const handler = add(null, api, operation, 0, total, occurrence.message);
    add(handler, api, 'check session', 2, jitter(4));
    const downstream = DOWNSTREAM[source];
    if (downstream && source !== 'backend') {
      add(handler, downstream.service(occurrence.appId), downstream.operation(occurrence.appId, 'items'), jitter(12), total - 40, downstream.error);
    }
    note = 'From the trace id on the log line.';
  } else if (occurrence.kind === 'rage-click') {
    const target = occurrence.message.replace(/^Rapid clicks on /, '');
    const waited = jitter(4200);
    const root = add(null, web, `click ${target} (6 times)`, 0, waited + 200);
    const fetch = add(root, web, `fetch POST /api/${occurrence.routePattern.split('/').filter(Boolean)[0] ?? 'items'}`, jitter(20), waited);
    add(fetch, api, 'handle request', jitter(30), waited - 40);
    note = 'The first click started a slow request; the next clicks came while it was still running.';
  } else {
    const target = occurrence.message.replace(/^Click on /, '').replace(/ did nothing$/, '');
    add(null, web, `click ${target}`, 0, 2000, 'Nothing happened within 2 s');
    note = 'No request, navigation or page change followed the click.';
  }

  return {
    traceId: occurrence.requestId?.replace(/-/g, '') ?? random.uuid().replace(/-/g, ''),
    occurrenceId: occurrence.id,
    totalMs: Math.max(...spans.map((span) => span.startMs + span.durationMs)),
    spans,
    note,
  };
}

/** The service an error came from, for sources behind the API. */
const DOWNSTREAM: Partial<Record<ErrorSource, { service: (appId: string) => string; operation: (appId: string, resource: string) => string; error: string }>> = {
  backend: {
    service: (appId) => `${appId}-worker`,
    operation: () => 'POST /generate',
    error: 'Upstream timed out after 30 s',
  },
  postgres: {
    service: () => 'postgres',
    operation: (_appId, resource) => `SELECT … FROM ${resource}`,
    error: 'canceling statement due to statement timeout',
  },
  mongo: {
    service: () => 'mongodb',
    operation: (appId, resource) => `find ${appId}.${resource}`,
    error: 'MongoNetworkTimeoutError: connection timed out',
  },
  redis: {
    service: () => 'redis',
    operation: (_appId, resource) => `GET ${resource}:*`,
    error: 'connect ECONNREFUSED 10.0.4.12:6379',
  },
  elastic: {
    service: () => 'elasticsearch',
    operation: (_appId, resource) => `POST /${resource}-*/_search`,
    error: 'search_phase_execution_exception: all shards failed',
  },
};

function hashOf(text: string): number {
  let hash = 2166136261;
  for (const character of text) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  }
  return hash >>> 0;
}
