import { Logger } from '@nestjs/common';
import { POSTCARD_EVENTS } from 'postcard-common';
import { ELASTIC_CONFIG } from './elastic-config';
import type { LogHit, LogWindow, ProblemLogs, ServerLogDocument, UserMonitorEventDocument } from './log-documents';
import { LogStore } from './log-store';

/** The browser events that are problems. Feedback isn't one: it comes from Jira. */
export const PROBLEM_EVENT_NAMES = [
  POSTCARD_EVENTS.clientError,
  POSTCARD_EVENTS.requestFailed,
  POSTCARD_EVENTS.rageClick,
  POSTCARD_EVENTS.deadClick,
];

const PROBLEM_LEVELS = ['warn', 'error', 'fatal'];

/** Reads the apps' logs straight from Elasticsearch's REST API, with an API key. */
export class ElasticLogStore extends LogStore {
  private readonly logger = new Logger('Elasticsearch');

  async findProblems(window: LogWindow): Promise<ProblemLogs> {
    const [server, client] = await Promise.all([
      this.search<ServerLogDocument>(ELASTIC_CONFIG.serverLogsIndex, serverProblemsQuery(window, ELASTIC_CONFIG.maxDocuments)),
      ELASTIC_CONFIG.eventsIndex
        ? this.search<UserMonitorEventDocument>(ELASTIC_CONFIG.eventsIndex, clientProblemsQuery(window, ELASTIC_CONFIG.maxDocuments))
        : Promise.resolve({ hits: [], truncated: false }),
    ]);
    if (server.truncated || client.truncated) {
      this.logger.warn(`More than ${ELASTIC_CONFIG.maxDocuments} problem documents in the window; counts are lower bounds`);
    }
    return { serverLines: server.hits, clientEvents: client.hits, truncated: server.truncated || client.truncated };
  }

  private async search<TDocument>(index: string, body: object): Promise<{ hits: LogHit<TDocument>[]; truncated: boolean }> {
    const response = await fetch(`${ELASTIC_CONFIG.url}/${encodeURIComponent(index)}/_search?ignore_unavailable=true`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(ELASTIC_CONFIG.apiKey ? { authorization: `ApiKey ${ELASTIC_CONFIG.apiKey}` } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      // The body explains query errors; it never holds the key.
      throw new Error(`Elasticsearch answered ${response.status} for ${index}: ${(await response.text()).slice(0, 500)}`);
    }
    const result = (await response.json()) as { hits: { hits: { _id: string; _source: TDocument }[] } };
    const hits = result.hits.hits.map((hit) => ({ id: hit._id, document: hit._source }));
    return { hits, truncated: hits.length >= ELASTIC_CONFIG.maxDocuments };
  }
}

function timeRange(window: LogWindow): object {
  return { range: { '@timestamp': { ...(window.from ? { gte: window.from } : {}), ...(window.to ? { lt: window.to } : {}) } } };
}

/**
 * Warn, error and fatal lines from the apps' servers, newest first.
 * The collector re-roots the app's JSON under `parsed`, so every field is `parsed.<field>`.
 */
export function serverProblemsQuery(window: LogWindow, size: number): object {
  return {
    size,
    sort: [{ '@timestamp': 'desc' }],
    track_total_hits: false,
    _source: ['@timestamp', 'parsed', 'resource.attributes'],
    query: {
      bool: {
        filter: [
          timeRange(window),
          { terms: { 'parsed.log.level': PROBLEM_LEVELS } },
          // The Summer extension logs as its own project and runs inside every app.
          { terms: { 'parsed.project': [...window.projects, 'summer-extension'] } },
        ],
      },
    },
  };
}

/** The problem events postcard-common sends from the browsers, newest first. Always filtered by project: the index is shared. */
export function clientProblemsQuery(window: LogWindow, size: number): object {
  return {
    size,
    sort: [{ '@timestamp': 'desc' }],
    track_total_hits: false,
    _source: ['@timestamp', 'parsed'],
    query: {
      bool: {
        filter: [
          timeRange(window),
          { terms: { 'parsed.event.name': PROBLEM_EVENT_NAMES } },
          { terms: { 'parsed.project': [...window.projects, 'summer-extension'] } },
        ],
      },
    },
  };
}
