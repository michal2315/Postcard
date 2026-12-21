/**
 * What a Tavor server writes: one ECS JSON line per log call, on stdout.
 *
 * The OpenShift collector ships it to `logs-openshift.otel-<project>-<env>` and re-roots the whole
 * line under `parsed.` (see {@link ServerLogDocument}), so every field below is queried as
 * `parsed.<field>` in Elasticsearch.
 *
 * The fields outside `postcard` are the ones the apps already write today, with the same names and
 * meanings, so existing Kibana dashboards keep working. `postcard` is new: added by postcard-common.
 */

/** The apps, plus the Summer extension that runs inside all of them. */
export type ProjectId = 'summer' | 'smalltalk' | 'oneshot' | 'redbook' | 'summer-extension';

/** There is no debug level: verbose() writes info. `fatal` is for crashes only. */
export type LogLevel = 'info' | 'warn' | 'error' | 'fatal';

/**
 * The protocol's only discriminator.
 * - app-workflow:   what happened. Every log, warn, error and verbose call.
 * - app-monitoring: how it performed. One line per monitored operation (@AppMonitored).
 */
export type LogContext = 'app-workflow' | 'app-monitoring';

/** Each app spells its environments differently; Postcard compares this normalised tier instead. */
export type EnvironmentTier = 'prod' | 'stg' | 'dev' | 'local' | 'other';

/** What postcard-common adds to every server line, under one key so it never collides with app fields. */
export interface PostcardLogFields {
  /** The postcard-common version that wrote the line, so readers know its shape. */
  version: string;
  /** `environment`, normalised: prd, prd59, prod and production are all `prod`. */
  environment: EnvironmentTier;
  /**
   * The message with its varying parts left as placeholders, e.g.
   * "Summary cited unknown message IDs for chatroom {chatroomId}; stripped".
   * Postcard groups repeats of the same error on this. Present on warn, error and fatal lines.
   */
  messageTemplate?: string;
  /** A short hash of project + component + messageTemplate (+ error type): the error's group id. */
  fingerprint?: string;
}

/** Fields an @AppMonitored extractor may add at the top level (any other key is allowed too). */
export interface MonitoringFields {
  /** The monitored operation, e.g. "complex-search". On monitoring lines `message` is the same. */
  feature?: string;
  /** In SECONDS, measured around the awaited method body only. */
  runningDuration?: number;
  success?: boolean;
  count?: number;
  resultsAmount?: number;
  totalCount?: number;
  [extractorField: string]: unknown;
}

/** One server log line, before the collector wraps it. */
export interface ServerLogLine extends MonitoringFields {
  '@timestamp': string;
  'log.level': LogLevel;
  'ecs.version': string;
  message: string;
  project: ProjectId;
  /** e.g. server, alert, files. */
  component: string;
  /** As the app spells it: prd59, production, dev... See `postcard.environment` for the normalised tier. */
  environment: string;
  logContext: LogContext;
  /** Empty when there was no request (startup, cron). */
  user: { displayName?: string };
  auth?: { type: 'jwt' | 'apikey' | 'local' | 'unknown'; apiKeyOwner?: string };
  /** Whatever structured detail the caller passed. Never PII you wouldn't want in a ticket. */
  extraData?: Record<string, unknown>;
  /** ECS error fields, when an Error object was logged. */
  error?: { type?: string; message?: string; stack_trace?: string };
  /** From the active OpenTelemetry span, when there is one: links the line to its trace. */
  trace?: { id: string };
  span?: { id: string };
  postcard: PostcardLogFields;
}

/** How the line sits in Elasticsearch: the collector's envelope, with the app's JSON under `parsed`. */
export interface ServerLogDocument {
  '@timestamp': string;
  parsed: ServerLogLine;
  /** The raw line as text. */
  body?: { text: string };
  /** Pod and version. Mapped as text by the collector, so readable but often not aggregatable. */
  resource?: { attributes: Record<string, string> };
}

/** The Elasticsearch index pattern for one app's server logs. Environments and cluster suffixes vary, hence the wildcard. */
export function serverLogIndexPattern(project: Exclude<ProjectId, 'summer-extension'>): string {
  return `logs-openshift.otel-${project}-*`;
}
