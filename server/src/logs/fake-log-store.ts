import type { ErrorTriage, TrackedAppId } from '@postcard/shared';
import {
  POSTCARD_COMMON_VERSION,
  POSTCARD_EVENTS,
  errorFingerprint,
  templateFromMessage,
  type LogLevel,
  type ServerLogLine,
  type UserMonitorEvent,
} from 'postcard-common';
import { buildServerLine } from 'postcard-common/nest';
import { releaseRunningAt } from '../mock-data/mock-data-generator';
import type { ErrorOccurrenceRecord, MockDatabase } from '../mock-data/mock-database';
import { SAMPLE_REPORTERS } from '../mock-data/sample-content';
import { SeededRandom } from '../mock-data/seeded-random';
import type { LogHit, LogWindow, ProblemLogs, ServerLogDocument, UserMonitorEventDocument } from './log-documents';
import { LogStore } from './log-store';

const DAY_MS = 86_400_000;

/**
 * Stands in for Elasticsearch until Postcard runs on the internal network. Holds documents in
 * exactly the shape the real indexes return, so everything after the read is the production path:
 * - browser problems as user-monitor events, made from the mock error occurrences
 * - server problems as collector envelopes, some written by postcard-common and some the old way
 */
export class FakeLogStore extends LogStore {
  private readonly serverLines: LogHit<ServerLogDocument>[];
  private readonly clientEvents: LogHit<UserMonitorEventDocument>[];

  constructor(database: MockDatabase, now = new Date()) {
    super();
    const random = new SeededRandom(4242);
    this.clientEvents = database.errorOccurrences.map((occurrence) => toClientEvent(occurrence));
    this.serverLines = generateServerLines(random, now);
    rekeyTriage(database);
  }

  async findProblems(window: LogWindow): Promise<ProblemLogs> {
    const projects = new Set([...window.projects, 'summer-extension']);
    const inWindow = (timestamp: string) => {
      const day = timestamp.slice(0, 10);
      return (window.from === null || day >= window.from) && (window.to === null || day < window.to);
    };
    return {
      serverLines: this.serverLines.filter(({ document }) => projects.has(document.parsed.project) && inWindow(document['@timestamp'])),
      clientEvents: this.clientEvents.filter(({ document }) => projects.has(document.parsed.project) && inWindow(document['@timestamp'])),
      truncated: false,
    };
  }
}

const ERROR_TYPE = /^(\w*(?:Error|Exception)):\s*(.+)$/;

/** What postcard-common's Angular side would have sent for this occurrence. */
function toClientEvent(occurrence: ErrorOccurrenceRecord): LogHit<UserMonitorEventDocument> {
  const isExtension = occurrence.source === 'extension';
  const project = isExtension ? 'summer-extension' : occurrence.appId;
  const component = isExtension ? 'extension' : 'web';
  const message = occurrence.message.replace(/^Summer extension:\s*/, '');
  const fingerprint = errorFingerprint({ project, component, messageTemplate: templateFromMessage(message), errorType: occurrence.kind });
  const postcard = { version: POSTCARD_COMMON_VERSION, environment: 'prod' as const, release: occurrence.release, fingerprint };
  const route = occurrence.routePattern;

  let name: string;
  let data: Record<string, unknown>;
  switch (occurrence.kind) {
    case 'http': {
      const request = occurrence.failedRequest!;
      name = POSTCARD_EVENTS.requestFailed;
      data = {
        route,
        request: {
          method: request.method,
          url: request.url,
          status: request.status,
          statusText: request.statusText,
          durationMs: request.durationMs,
          ...(occurrence.requestId ? { traceId: occurrence.requestId.replaceAll('-', '') } : {}),
        },
        postcard,
      };
      break;
    }
    case 'rage-click':
      name = POSTCARD_EVENTS.rageClick;
      data = { route, target: message.replace(/^Rapid clicks on /, ''), clicks: 4, postcard };
      break;
    case 'dead-click':
      name = POSTCARD_EVENTS.deadClick;
      data = { route, target: message.replace(/^Click on /, '').replace(/ did nothing$/, ''), clicks: 1, postcard };
      break;
    default: {
      const typed = ERROR_TYPE.exec(message);
      name = POSTCARD_EVENTS.clientError;
      data = {
        route,
        error: { type: typed?.[1] ?? 'Error', message: typed?.[2] ?? message, ...(occurrence.stack ? { stack: occurrence.stack } : {}) },
        breadcrumbs: [],
        ...(isExtension ? { hostProject: occurrence.appId } : {}),
        postcard,
      };
    }
  }

  const event: UserMonitorEvent = {
    project,
    component,
    event: { name, url: occurrence.route, data },
    user: { email: `${occurrence.reporter.userId}@tavor.invalid`, displayName: occurrence.reporter.fullName, uniqueId: occurrence.reporter.userId },
    environment: 'prd',
    logContext: 'app-monitoring',
  };
  // The mock fingerprint becomes the real one; remember it so the triage follows.
  MOCK_TO_REAL.set(occurrence.fingerprint, fingerprint);
  return { id: occurrence.id, document: { '@timestamp': occurrence.createdAt, parsed: event } };
}

const MOCK_TO_REAL = new Map<string, string>();

/** The mock triage was keyed by made-up fingerprints; move it to the real ones. */
function rekeyTriage(database: MockDatabase): void {
  const moved = new Map<string, ErrorTriage>();
  for (const [mockFingerprint, triage] of database.errorTriage) {
    moved.set(MOCK_TO_REAL.get(mockFingerprint) ?? mockFingerprint, triage);
  }
  database.errorTriage.clear();
  for (const [fingerprint, triage] of moved) database.errorTriage.set(fingerprint, triage);
}

interface ServerProblem {
  project: TrackedAppId;
  component: string;
  level: LogLevel;
  /** postcard-common lines carry the template and fingerprint; older lines only the filled-in text. */
  writtenBy: 'postcard-common' | 'legacy';
  logContext?: 'app-workflow' | 'app-monitoring';
  message: string;
  values: (random: SeededRandom) => Record<string, unknown>;
  error?: { type: string; message: string };
  route?: string;
  hasUser: boolean;
  /** Occurrences over the last 30 days. */
  count: [number, number];
}

const SERVER_PROBLEMS: ServerProblem[] = [
  {
    project: 'summer', component: 'server', level: 'error', writtenBy: 'postcard-common',
    message: 'Summary generation failed for summary {summaryId}',
    values: (random) => ({ summaryId: random.integerBetween(100, 999) }),
    error: { type: 'TimeoutError', message: 'LLM gateway timed out after 60000 ms' },
    route: '/summaries/:summaryId/generate', hasUser: true, count: [14, 30],
  },
  {
    project: 'summer', component: 'server', level: 'error', writtenBy: 'postcard-common', logContext: 'app-monitoring',
    message: 'complex-search', values: () => ({}),
    error: { type: 'ResponseError', message: 'Elasticsearch search_phase_execution_exception: too_many_clauses' },
    hasUser: true, count: [6, 14],
  },
  {
    project: 'summer', component: 'server', level: 'warn', writtenBy: 'legacy',
    message: 'Folder tree for folder {folderId} took longer than 5s to build',
    values: (random) => ({ folderId: random.integerBetween(1000, 9999) }),
    hasUser: true, count: [20, 40],
  },
  {
    project: 'smalltalk', component: 'server', level: 'warn', writtenBy: 'postcard-common',
    message: 'Summary cited unknown message IDs for chatroom {chatroomId}; stripped',
    values: (random) => ({ chatroomId: hexId(random) }),
    hasUser: true, count: [18, 35],
  },
  {
    project: 'smalltalk', component: 'server', level: 'error', writtenBy: 'legacy',
    message: 'Failed loading chatroom {chatroomId}',
    values: (random) => ({ chatroomId: hexId(random) }),
    error: { type: 'MongoServerSelectionError', message: 'Server selection timed out after 30000 ms' },
    route: '/chatrooms/:chatroomId', hasUser: true, count: [5, 12],
  },
  {
    project: 'smalltalk', component: 'alert', level: 'error', writtenBy: 'postcard-common',
    message: 'Could not publish alert {alertId} to the notifications queue',
    values: (random) => ({ alertId: random.integerBetween(10, 300) }),
    error: { type: 'Error', message: 'Channel closed by server: 406 (PRECONDITION-FAILED)' },
    hasUser: false, count: [3, 9],
  },
  {
    project: 'oneshot', component: 'server', level: 'error', writtenBy: 'legacy',
    message: 'Thumbnail generation failed for album {albumId}',
    values: (random) => ({ albumId: random.integerBetween(100, 999) }),
    route: '/albums/:albumId', hasUser: true, count: [8, 20],
  },
  {
    project: 'oneshot', component: 'server', level: 'warn', writtenBy: 'postcard-common',
    message: 'Redis connection lost; serving albums without cache',
    values: () => ({}),
    error: { type: 'Error', message: 'connect ECONNREFUSED 10.0.4.12:6379' },
    hasUser: false, count: [2, 6],
  },
  {
    project: 'redbook', component: 'server', level: 'error', writtenBy: 'legacy',
    message: 'Upstream books service answered 502 for book {bookId}',
    values: (random) => ({ bookId: random.integerBetween(1000, 9999) }),
    route: '/books/:bookId', hasUser: true, count: [10, 24],
  },
  {
    project: 'redbook', component: 'files', level: 'fatal', writtenBy: 'postcard-common',
    message: 'Uncaught exception',
    values: () => ({}),
    error: { type: 'RangeError', message: 'Invalid typed array length: -1' },
    hasUser: false, count: [1, 3],
  },
];

const ENVIRONMENT_SPELLING: Record<TrackedAppId, string> = { summer: 'prd', smalltalk: 'prd59', oneshot: 'production', redbook: 'prod' };

function generateServerLines(random: SeededRandom, now: Date): LogHit<ServerLogDocument>[] {
  const hits: LogHit<ServerLogDocument>[] = [];
  for (const problem of SERVER_PROBLEMS) {
    const count = random.integerBetween(problem.count[0], problem.count[1]);
    for (let index = 0; index < count; index++) {
      const time = new Date(now.getTime() - Math.floor(30 * random.nextFraction() ** 1.4) * DAY_MS);
      time.setHours(random.integerBetween(7, 19), random.integerBetween(0, 59), random.integerBetween(0, 59), random.integerBetween(0, 999));
      if (time > now) time.setTime(now.getTime() - random.integerBetween(1, 90) * 60_000);
      const line = serverLine(problem, random, time);
      const release = releaseRunningAt(time);
      hits.push({
        id: random.uuid(),
        document: {
          '@timestamp': line['@timestamp'],
          parsed: line,
          body: { text: JSON.stringify(line) },
          resource: { attributes: { 'k8s.pod.name': `${problem.project}-${problem.component}-${random.integerBetween(1000, 9999)}`, 'service.version': release } },
        },
      });
    }
  }
  return hits;
}

function serverLine(problem: ServerProblem, random: SeededRandom, time: Date): ServerLogLine {
  const values = problem.values(random);
  const reporter = random.pickOne(SAMPLE_REPORTERS);
  const extraData = { ...values, ...(problem.route ? { route: problem.route, method: 'GET', status: 500 } : {}) };
  const error = problem.error ? fakeError(problem.error, problem.project, random) : undefined;

  if (problem.writtenBy === 'postcard-common') {
    const traceId = random.uuid().replaceAll('-', '');
    return buildServerLine(
      { project: problem.project, component: problem.component, environment: ENVIRONMENT_SPELLING[problem.project] },
      {
        level: problem.level,
        logContext: problem.logContext ?? 'app-workflow',
        message: problem.message,
        extraData: problem.logContext === 'app-monitoring' ? { feature: problem.message, runningDuration: random.integerBetween(2, 30) / 10, success: false } : extraData,
        error,
        user: problem.hasUser ? { displayName: reporter.fullName, authType: 'jwt' } : undefined,
        trace: { traceId, spanId: traceId.slice(0, 16) },
        now: time,
      },
    );
  }

  // The old loggers: the ids already in the text, no template, no fingerprint, and a stack only when an Error was passed.
  const text = problem.message.replace(/\{(\w+)\}/g, (_match, name: string) => String(values[name]));
  return {
    '@timestamp': time.toISOString(),
    'log.level': problem.level,
    message: text,
    'ecs.version': '8.10.0',
    project: problem.project,
    component: problem.component,
    environment: ENVIRONMENT_SPELLING[problem.project],
    logContext: 'app-workflow',
    user: problem.hasUser ? { displayName: reporter.fullName } : {},
    ...(Object.keys(extraData).length ? { extraData } : {}),
    ...(error ? { error: { type: error.name, message: error.message, stack_trace: error.stack } } : {}),
  } as ServerLogLine;
}

function fakeError({ type, message }: { type: string; message: string }, project: string, random: SeededRandom): Error {
  const error = new Error(message);
  error.name = type;
  const line = () => random.integerBetween(10, 400);
  error.stack = [
    `${type}: ${message}`,
    `    at ${project === 'smalltalk' ? 'ChatroomsService.load' : 'Service.run'} (/app/dist/src/${project}.service.js:${line()}:${line() % 60})`,
    `    at async ${project === 'smalltalk' ? 'ChatroomsController.get' : 'Controller.handle'} (/app/dist/src/${project}.controller.js:${line()}:${line() % 60})`,
    `    at async /app/node_modules/@nestjs/core/router/router-execution-context.js:46:28`,
  ].join('\n');
  return error;
}

function hexId(random: SeededRandom): string {
  return Array.from({ length: 24 }, () => '0123456789abcdef'[random.integerBetween(0, 15)]).join('');
}

