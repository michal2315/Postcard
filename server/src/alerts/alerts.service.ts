import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AlertsOverview, AlertsStage, AlertsTrace, CacheOutage, CacheState, DateRange, DeadLetter, HealthStatus } from '@postcard/shared';
import type { ListFilter } from '../common/list-filter';
import {
  ALERTS_PROFILES,
  buildBenchmark,
  buildCacheOutages,
  buildDeadLetters,
  buildHourly,
  buildProblems,
  buildRecentItems,
  HOUR_MS,
  isAlertsAppId,
  type AlertsAppId,
} from './alerts-mock';

const DAY_MS = 24 * HOUR_MS;
const HEALTH_ORDER: readonly HealthStatus[] = ['ok', 'warning', 'down'];

/** Up since the end of the last outage, or down since the start of one that is still going. */
function cacheStateAt(appId: AlertsAppId, now: number): CacheState {
  const latest = buildCacheOutages(appId, 0, now + 1, now)[0];
  if (!latest) return { isUp: true, since: new Date(now - 60 * DAY_MS).toISOString() };
  const end = Date.parse(latest.start) + latest.minutes * 60_000;
  return end > now ? { isUp: false, since: latest.start } : { isUp: true, since: new Date(end).toISOString() };
}

/** The alerts pipeline's health for Smalltalk and Oneshot, the two apps that have one. */
@Injectable()
export class AlertsService {
  getOverview(filter: ListFilter): AlertsOverview {
    const appId = this.requireAlertsApp(filter.appScope);
    const now = Date.now();
    const { start, end } = hourWindow(filter.dateRange, now);
    const hourly = buildHourly(appId, start, end, now);
    const deadLetters = buildDeadLetters(appId, now);
    const cacheOutages = buildCacheOutages(appId, start, end, now);
    const rangeEnd = Math.min(end, now);
    const stages = buildStages(appId, hourly, deadLetters, cacheOutages, rangeEnd, now);

    const sum = (pick: (point: (typeof hourly)[number]) => number): number => hourly.reduce((total, point) => total + pick(point), 0);
    const delays = hourly.map((point) => point.delayP50Seconds).sort((first, second) => first - second);
    const profile = ALERTS_PROFILES[appId];
    const published = sum((point) => point.published);

    return {
      appId,
      queueName: profile.queueName,
      deadLetterQueueName: profile.deadLetterQueueName,
      status: stages.reduce<HealthStatus>((worst, stage) => (HEALTH_ORDER.indexOf(stage.status) > HEALTH_ORDER.indexOf(worst) ? stage.status : worst), 'ok'),
      stages,
      totals: {
        published,
        matched: Math.round(published * profile.matchRate),
        notifications: sum((point) => point.notifications),
        emailsSent: sum((point) => point.emailsSent),
        emailsFailed: sum((point) => point.emailsFailed),
        medianDelaySeconds: delays[Math.floor(delays.length / 2)] ?? 0,
        p95DelaySeconds: Math.max(0, ...hourly.map((point) => point.delayP95Seconds)),
      },
      hourly,
      problems: buildProblems(appId, start, end, now),
      deadLetters,
      cacheOutages,
      cache: cacheStateAt(appId, now),
      recentItems: buildRecentItems(appId, rangeEnd).map(({ steps: _steps, ...summary }) => summary),
      benchmark: buildBenchmark(appId, start, end, now),
    };
  }

  getTrace(filter: ListFilter, itemId: string): AlertsTrace {
    const appId = this.requireAlertsApp(filter.appScope);
    const now = Date.now();
    const trace = buildRecentItems(appId, Math.min(hourWindow(filter.dateRange, now).end, now)).find((item) => item.itemId === itemId.trim());
    if (!trace) {
      throw new NotFoundException(`No recent item "${itemId}" in the picked dates on ${ALERTS_PROFILES[appId].queueName}`);
    }
    return trace;
  }

  private requireAlertsApp(appScope: ListFilter['appScope']): AlertsAppId {
    if (!isAlertsAppId(appScope)) {
      throw new BadRequestException('Alerts are only available for Smalltalk and Oneshot');
    }
    return appScope;
  }
}

/** The picked dates as whole hours, cut at now. With no start, the last 7 days. */
function hourWindow(dateRange: DateRange, now: number): { start: number; end: number } {
  const currentHourEnd = Math.floor(now / HOUR_MS) * HOUR_MS + HOUR_MS;
  const start = dateRange.from ? new Date(`${dateRange.from}T00:00:00`).getTime() : currentHourEnd - 7 * DAY_MS;
  const end = Math.min(currentHourEnd, dateRange.to ? new Date(`${dateRange.to}T00:00:00`).getTime() : currentHourEnd);
  return { start: Math.max(start, currentHourEnd - 60 * DAY_MS), end: Math.max(end, start + HOUR_MS) };
}

function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

/** "3.2 s", "49 min", "1.5 h" */
function formatDuration(seconds: number): string {
  if (seconds < 90) return `${seconds.toFixed(seconds < 10 ? 1 : 0)} s`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

function formatAgo(milliseconds: number): string {
  const minutes = Math.round(milliseconds / 60_000);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} h ago` : `${Math.round(hours / 24)} days ago`;
}

/** Sums hourly values into at most 30 even buckets, for the small charts on the stage cards. */
function bucketed(values: readonly number[], pick: 'sum' | 'max' = 'sum'): number[] {
  const bucketSize = Math.max(1, Math.ceil(values.length / 30));
  const buckets: number[] = [];
  for (let index = 0; index < values.length; index += bucketSize) {
    const slice = values.slice(index, index + bucketSize);
    buckets.push(pick === 'max' ? Math.max(...slice) : slice.reduce((total, value) => total + value, 0));
  }
  return buckets;
}

/**
 * The pipeline stage by stage. Counts cover the picked dates; things that only exist
 * right now (what is waiting, who is connected, the last heartbeat) say "now".
 */
function buildStages(
  appId: AlertsAppId,
  hourly: ReturnType<typeof buildHourly>,
  deadLetters: DeadLetter[],
  cacheOutages: CacheOutage[],
  rangeEnd: number,
  now: number,
): AlertsStage[] {
  const profile = ALERTS_PROFILES[appId];
  const isLive = now - rangeEnd < HOUR_MS;
  const latest = hourly.at(-1)!;
  const sum = (pick: (point: (typeof hourly)[number]) => number): number => hourly.reduce((total, point) => total + pick(point), 0);
  const published = sum((point) => point.published);
  const notifications = sum((point) => point.notifications);
  const emailsSent = sum((point) => point.emailsSent);
  const emailsFailed = sum((point) => point.emailsFailed);
  const deadLettered = sum((point) => point.deadLettered);
  const secondsSinceHeartbeat = 4 + (Math.floor(now / 1000) % 9);
  const beingHandled = Math.round(latest.published / 3600) + (Math.floor(now / 1000) % 3);
  const oldestDeadLetter = deadLetters.at(-1);
  const secondsSinceCacheUpdate = 3 + (Math.floor(now / 7000) % 40);
  const outageMinutes = cacheOutages.reduce((total, outage) => total + outage.minutes, 0);
  const worstDelay = Math.max(0, ...hourly.map((point) => point.delayP95Seconds));
  // Only shown when the picked dates reach today: these are about this moment, not the range.
  const liveFact = (label: string, value: string) => (isLive ? [{ label, value }] : []);

  return [
    {
      id: 'queue',
      title: 'RabbitMQ queue',
      subtitle: profile.queueName,
      status: isLive && latest.backlog > 500 ? 'warning' : 'ok',
      statusNote: isLive && latest.backlog > 500 ? 'Messages are piling up faster than the alerts server handles them.' : null,
      headline: `${formatCount(published)} published`,
      facts: [
        ...liveFact('Waiting now', formatCount(latest.backlog)),
        ...liveFact('Being handled now', formatCount(beingHandled)),
        { label: 'Most waiting at once', value: formatCount(Math.max(0, ...hourly.map((point) => point.backlog))) },
        { label: 'Handed out again', value: formatCount(sum((point) => point.redelivered)) },
      ],
      history: bucketed(hourly.map((point) => point.published)),
    },
    {
      id: 'deadletter',
      title: 'Dead letters',
      subtitle: profile.deadLetterQueueName,
      status: deadLetters.length > 0 ? 'warning' : 'ok',
      statusNote: deadLetters.length > 0 ? 'Nobody was alerted for these. Fix the cause, then replay or discard them.' : null,
      headline: `${formatCount(deadLettered)} dead-lettered`,
      facts: [
        ...liveFact('Still in the queue now', formatCount(deadLetters.length)),
        { label: 'Oldest still there', value: oldestDeadLetter ? formatAgo(now - Date.parse(oldestDeadLetter.at)) : 'none' },
      ],
      history: bucketed(hourly.map((point) => point.deadLettered)),
    },
    {
      id: 'matcher',
      title: 'Alerts server',
      subtitle: `${appId}-alerts · matching`,
      status: 'ok',
      statusNote: null,
      headline: `${Math.round(profile.matchRate * 100)}% matched`,
      facts: [
        { label: 'Handled', value: formatCount(published - sum((point) => point.deadLettered)) },
        { label: 'Failed', value: formatCount(deadLettered) },
        ...liveFact('Running now', '2 of 2 instances'),
        ...liveFact('Last heartbeat', `${secondsSinceHeartbeat} s ago`),
      ],
      history: bucketed(hourly.map((point) => Math.round(point.published * profile.matchRate))),
    },
    {
      id: 'notifications',
      title: 'In-app notifications',
      subtitle: `Mongo · ${profile.databaseName}.notifications`,
      status: 'ok',
      statusNote: null,
      headline: `${formatCount(notifications)} saved`,
      facts: [
        { label: 'Per busy hour', value: formatCount(Math.max(0, ...hourly.map((point) => point.notifications))) },
        { label: 'Write time, p95', value: '38 ms' },
        { label: 'Slowest hour to alert', value: formatDuration(worstDelay) },
      ],
      history: bucketed(hourly.map((point) => point.notifications)),
    },
    {
      id: 'email',
      title: 'Email',
      subtitle: 'For people who want email too',
      status: emailsFailed / Math.max(1, emailsSent + emailsFailed) > 0.05 ? 'warning' : 'ok',
      statusNote: null,
      headline: `${formatCount(emailsSent)} sent`,
      facts: [
        { label: 'Failed', value: `${formatCount(emailsFailed)} (${((emailsFailed / Math.max(1, emailsSent + emailsFailed)) * 100).toFixed(1)}%)` },
        { label: 'Email switched off', value: '70% of people' },
        { label: 'Send time, p95', value: '2.3 s' },
      ],
      history: bucketed(hourly.map((point) => point.emailsSent)),
    },
    {
      id: 'cache',
      title: 'Redis rules cache',
      subtitle: `In sync with ${profile.databaseName}.alertRules by change streams`,
      status: isLive && latest.cacheDownMinutes > 0 ? 'down' : 'ok',
      statusNote: null,
      headline: `${formatCount(sum((point) => point.cacheUpdates))} updates`,
      facts: [
        ...liveFact('Right now', latest.cacheDownMinutes > 0 ? 'unreachable' : 'up'),
        ...liveFact('Last update', `${secondsSinceCacheUpdate} s ago`),
        { label: 'Outages', value: cacheOutages.length === 0 ? 'none' : `${cacheOutages.length}, ${outageMinutes} min in all` },
        { label: 'Cached rules', value: appId === 'smalltalk' ? '48,210' : '12,904' },
      ],
      history: bucketed(hourly.map((point) => point.cacheUpdates)),
    },
  ];
}
