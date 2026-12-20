import type { TrackedAppId } from './tracked-apps';

/**
 * Monitoring for the alerts pipeline that Smalltalk and Oneshot have:
 *   app DB ─▶ RabbitMQ queue ─▶ alerts server (matching) ─▶ Mongo notifications ─▶ email
 *                   │                     ▲
 *              dead letters      Redis rules cache, kept in sync by Mongo change streams
 *
 * In production the numbers come from:
 * - RabbitMQ's management API (queue statistics only: it never takes messages off a queue,
 *   so reading it can't count as a delivery or push anything into dead letters)
 * - the alerts server's own logs in Elasticsearch: one event per stage, all with the same
 *   message id, including why a message was rejected to dead letters.
 */
export type AlertsStageId = 'queue' | 'deadletter' | 'matcher' | 'notifications' | 'email' | 'cache';

export type HealthStatus = 'ok' | 'warning' | 'down';

/** One step of the pipeline: totals for the picked dates, plus what is live right now (labelled "now"). */
export interface AlertsStage {
  id: AlertsStageId;
  /** e.g. "RabbitMQ queue" */
  title: string;
  /** e.g. "oneshot.alerts.incoming" */
  subtitle: string;
  status: HealthStatus;
  /** Why it isn't ok, in plain words. */
  statusNote: string | null;
  /** The one number that matters most, e.g. "12 waiting". */
  headline: string;
  facts: { label: string; value: string }[];
  /** The stage's main count across the picked dates, in up to 30 even buckets, oldest first. */
  history: number[];
}

export interface AlertsHourlyPoint {
  hour: string;
  published: number;
  /** Messages waiting in the queue at the end of the hour. */
  backlog: number;
  /** Messages handed out again, because they were not acknowledged the first time. */
  redelivered: number;
  /** Messages moved to the dead-letter queue. */
  deadLettered: number;
  /** Rule changes the change streams applied to the Redis cache. */
  cacheUpdates: number;
  /** Minutes in the hour that Redis was unreachable. */
  cacheDownMinutes: number;
  /** Time from new data in the app to the alert being saved, in seconds. */
  delayP50Seconds: number;
  delayP95Seconds: number;
  notifications: number;
  emailsSent: number;
  emailsFailed: number;
}

export interface AlertsProblem {
  id: string;
  at: string;
  stage: AlertsStageId;
  severity: 'warning' | 'error';
  message: string;
  /** How many times it happened in a row (grouped). */
  count: number;
}

export type AlertsTraceOutcome = 'delivered' | 'no-match' | 'email-failed' | 'dead-lettered';

/** Why RabbitMQ dead-lettered a message (from its x-death header). */
export type DeadLetterReason = 'rejected' | 'delivery_limit' | 'expired';

/** One message sitting in the dead-letter queue, as the alerts server logged it when it gave up. */
export interface DeadLetter {
  messageId: string;
  itemId: string | null;
  at: string;
  reason: DeadLetterReason;
  /** How many times it was handed to the alerts server. */
  deliveryCount: number;
  error: string;
}

/** A time Redis could not be reached. */
export interface CacheOutage {
  start: string;
  minutes: number;
  /** Rule changes the change stream caught up on once Redis was back. */
  changesCaughtUp: number;
}

/** Whether Redis answers right now, and since when (not limited to the picked dates). */
export interface CacheState {
  isUp: boolean;
  /** When it came back (or went down). */
  since: string;
}

/** One new piece of data in the app, and what the pipeline did with it. */
export interface AlertsTraceSummary {
  itemId: string;
  itemTitle: string;
  createdAt: string;
  matchedPeople: number;
  outcome: AlertsTraceOutcome;
}

export interface AlertsTraceStep {
  at: string;
  /** `app`: the app saving the data, before the pipeline starts. */
  stage: AlertsStageId | 'app';
  title: string;
  detail: string | null;
  status: 'ok' | 'warning' | 'failed' | 'skipped';
}

export interface AlertsTrace extends AlertsTraceSummary {
  steps: AlertsTraceStep[];
}

export type BenchmarkCheckId =
  | 'full-trip'
  | 'email'
  | 'no-match'
  | 'rule-to-cache'
  | 'deleted-rule'
  | 'duplicate'
  | 'bad-message'
  | 'golden-set';

/** `slow`: it worked, but took longer than the limit. `skipped`: an earlier check it needs failed. */
export type BenchmarkCheckStatus = 'passed' | 'slow' | 'failed' | 'skipped';

export interface BenchmarkCheck {
  id: BenchmarkCheckId;
  name: string;
  /** What the check does, in a sentence. */
  description: string;
  status: BenchmarkCheckStatus;
  /** What was measured: "3.2 s", "412 of 412 right". Null when skipped. */
  measured: string | null;
  /** The limit it is held to: "under 10 s". */
  limit: string | null;
  /** Why it failed or was slow. */
  note: string | null;
}

export interface BenchmarkRun {
  id: string;
  startedAt: string;
  durationSeconds: number;
  /** The worst check: failed, slow or passed. */
  status: 'passed' | 'slow' | 'failed';
  checks: BenchmarkCheck[];
  /** The stretch of real data the run replays, usually the day before. */
  periodStart: string;
  periodEnd: string;
  /** Notifications the replayed data should have produced, and how many the alerts server actually made. */
  expectedNotifications: number;
  actualNotifications: number;
  /** The alert rules whose notifications were off, worst first. Empty when the run matched exactly. */
  alertDifferences: BenchmarkAlertDifference[];
}

/** One alert rule that produced more or fewer notifications than expected in a benchmark run. */
export interface BenchmarkAlertDifference {
  alertName: string;
  subscribers: number;
  /** Actual minus expected notifications. */
  difference: number;
}

/** The scheduled end-to-end benchmark that checks the alerts server with test data. */
export interface AlertsBenchmark {
  /** "Every day at 06:00" */
  schedule: string;
  /** Null when the picked dates end before today. */
  nextRunAt: string | null;
  /** Runs in the picked dates, oldest first. */
  runs: BenchmarkRun[];
}

export interface AlertsOverview {
  appId: TrackedAppId;
  queueName: string;
  deadLetterQueueName: string;
  /** The worst stage status. */
  status: HealthStatus;
  stages: AlertsStage[];
  /** Over the picked dates. */
  totals: {
    published: number;
    matched: number;
    notifications: number;
    emailsSent: number;
    emailsFailed: number;
    medianDelaySeconds: number;
    p95DelaySeconds: number;
  };
  /** One point per hour over the picked dates (cut at now). */
  hourly: AlertsHourlyPoint[];
  /** Newest first. */
  problems: AlertsProblem[];
  /** What is in the dead-letter queue now, newest first. */
  deadLetters: DeadLetter[];
  /** Redis outages in the picked dates, newest first. */
  cacheOutages: CacheOutage[];
  /** Redis right now. */
  cache: CacheState;
  /** The newest items in the picked dates, to trace. */
  recentItems: AlertsTraceSummary[];
  benchmark: AlertsBenchmark;
}
