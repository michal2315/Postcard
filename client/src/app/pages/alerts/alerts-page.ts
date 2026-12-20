import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import type { AlertsOverview, AlertsStageId, BenchmarkCheckStatus, BenchmarkRun, AlertsTrace, AlertsTraceOutcome, DeadLetterReason, HealthStatus } from '@postcard/shared';
import { injectListQuery } from '../../core/api/list-query';
import { AppScopeState } from '../../core/app-scope/app-scope-state';
import { reloadOnRefresh } from '../../core/refresh/refresh-ticker';
import { Icon } from '../../shared/icon/icon';
import type { IconName } from '../../shared/icon/icon-paths';
import { PostcardLoader } from '../../shared/postcard-loader/postcard-loader';
import { TimeChart, type TimeBand, type TimeSeries } from '../../shared/time-chart/time-chart';
import { ExactTimePipe, RelativeTimePipe } from '../../shared/time-formatting';

export const HEALTH_LABELS: Record<HealthStatus, { label: string; color: string; iconName: IconName }> = {
  ok: { label: 'OK', color: 'var(--kind-idea)', iconName: 'check' },
  warning: { label: 'Needs a look', color: 'var(--kind-confusing)', iconName: 'alert-circle' },
  down: { label: 'Down', color: 'var(--kind-bug)', iconName: 'ban' },
};

const STAGE_ICONS: Record<AlertsStageId | 'app', IconName> = {
  app: 'database',
  queue: 'queue',
  deadletter: 'inbox',
  matcher: 'server',
  notifications: 'bell',
  email: 'mail',
  cache: 'database',
};

const OUTCOME_LABELS: Record<AlertsTraceOutcome, { label: string; color: string }> = {
  delivered: { label: 'Delivered', color: 'var(--kind-idea)' },
  'no-match': { label: 'No match', color: 'var(--gray)' },
  'email-failed': { label: 'Email failed', color: 'var(--kind-bug)' },
  'dead-lettered': { label: 'Dead-lettered', color: 'var(--kind-bug)' },
};

/** RabbitMQ's x-death reasons, in plain words. */
const DEAD_LETTER_REASONS: Record<DeadLetterReason, { label: string; hint: string }> = {
  rejected: { label: 'Rejected', hint: 'The alerts server refused it: it could not be handled at all.' },
  delivery_limit: { label: 'Too many tries', hint: 'It failed every time it was handed out, up to the delivery limit.' },
  expired: { label: 'Expired', hint: 'It waited in the queue longer than its time-to-live.' },
};

const DETAILS_KEY = 'postcard.alerts.showDetails';

const RUN_STATUSES: Record<BenchmarkRun['status'], { label: string; color: string; iconName: IconName }> = {
  passed: { label: 'All checks passed', color: 'var(--kind-idea)', iconName: 'check' },
  slow: { label: 'Passed, but slower than the limit', color: 'var(--kind-confusing)', iconName: 'hourglass' },
  failed: { label: 'A check failed', color: 'var(--kind-bug)', iconName: 'ban' },
};

const CHECK_ICONS: Record<BenchmarkCheckStatus, IconName> = {
  passed: 'check',
  slow: 'hourglass',
  failed: 'ban',
  skipped: 'minus',
};

/** "0.8 s", "14 s", "4 min", "1.5 h" */
export function formatSeconds(seconds: number): string {
  if (seconds < 10) return `${seconds.toFixed(seconds % 1 === 0 ? 0 : 1)} s`;
  if (seconds < 90) return `${Math.round(seconds)} s`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

/**
 * The alerts pipeline of Smalltalk and Oneshot: new data → RabbitMQ → alerts server (matching,
 * with a Redis rules cache) → in-app notifications and email. Shows each stage's health now,
 * how the queue and delays moved over the picked dates, recent problems, and one item's journey.
 */
@Component({
  selector: 'pc-alerts-page',
  imports: [Icon, TimeChart, PostcardLoader, RelativeTimePipe, ExactTimePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './alerts-page.html',
  styleUrl: './alerts-page.css',
})
export class AlertsPage {
  private readonly listQuery = injectListQuery();
  protected readonly appTheme = inject(AppScopeState).selectedTheme;

  protected readonly overviewResource = httpResource<AlertsOverview>(() => ({ url: '/api/alerts', params: this.listQuery() }));
  /** Keeps the last overview while the next loads, so the page doesn't flash empty. */
  protected readonly overview = linkedSignal<AlertsOverview | undefined, AlertsOverview | null>({
    source: () => (this.overviewResource.hasValue() ? this.overviewResource.value() : undefined),
    computation: (overview, previous) => overview ?? previous?.value ?? null,
  });

  /** The stage cards show the headline and trend; queue names and the fact lists are details. */
  protected readonly showDetails = signal(localStorage.getItem(DETAILS_KEY) === 'true');

  protected readonly tracedItemId = signal<string | null>(null);
  /** The list only slides back in after a trace was opened, not on the first load. */
  protected readonly hasOpenedTrace = signal(false);
  protected readonly traceSearch = signal('');
  protected readonly traceResource = httpResource<AlertsTrace>(() => {
    const itemId = this.tracedItemId();
    return itemId ? { url: `/api/alerts/trace/${encodeURIComponent(itemId)}`, params: this.listQuery() } : undefined;
  });

  protected readonly health = HEALTH_LABELS;
  protected readonly stageIcons = STAGE_ICONS;
  protected readonly outcomes = OUTCOME_LABELS;
  protected readonly formatSeconds = formatSeconds;
  protected readonly deadLetterReasons = DEAD_LETTER_REASONS;
  protected readonly runStatuses = RUN_STATUSES;
  protected readonly checkIcons = CHECK_ICONS;

  /** The benchmark run shown on its card: the latest, unless another one was clicked. */
  protected readonly selectedRunId = signal<string | null>(null);
  protected readonly latestRun = computed(() => this.overview()?.benchmark.runs.at(-1) ?? null);
  protected readonly selectedRun = computed(() => {
    const runs = this.overview()?.benchmark.runs ?? [];
    return runs.find((run) => run.id === this.selectedRunId()) ?? this.latestRun();
  });

  /** The main line of stages, left to right. The cache sits under the alerts server. */
  protected readonly mainStages = computed(() =>
    (this.overview()?.stages ?? []).filter((stage) => stage.id !== 'cache' && stage.id !== 'deadletter'),
  );
  protected readonly deadLetterStage = computed(() => this.overview()?.stages.find((stage) => stage.id === 'deadletter') ?? null);
  protected readonly cacheStage = computed(() => this.overview()?.stages.find((stage) => stage.id === 'cache') ?? null);
  protected readonly stagesNeedingALook = computed(() => (this.overview()?.stages ?? []).filter((stage) => stage.status !== 'ok'));

  protected readonly times = computed(() => (this.overview()?.hourly ?? []).map((point) => point.hour));
  protected readonly backlogSeries = computed<TimeSeries[]>(() => [
    { key: 'backlog', label: 'Waiting', color: 'var(--navy)', values: (this.overview()?.hourly ?? []).map((point) => point.backlog) },
  ]);
  protected readonly delaySeries = computed<TimeSeries[]>(() => {
    const hourly = this.overview()?.hourly ?? [];
    return [
      { key: 'p50', label: 'Typical (median)', color: 'var(--status-in-progress)', values: hourly.map((point) => point.delayP50Seconds) },
      { key: 'p95', label: 'Slowest 5%', color: 'var(--status-in-progress)', values: hourly.map((point) => point.delayP95Seconds), dashed: true },
    ];
  });

  protected readonly deadLetterSeries = computed<TimeSeries[]>(() => [
    { key: 'deadLettered', label: 'Dead-lettered', color: 'var(--kind-bug)', values: (this.overview()?.hourly ?? []).map((point) => point.deadLettered) },
  ]);
  /** Dead letters with the same reason and error, grouped: one bad publish shouldn't fill the list. */
  protected readonly deadLetterGroups = computed(() => {
    const groups = new Map<string, { key: string; reason: DeadLetterReason; error: string; count: number; newestAt: string; itemIds: string[]; deliveryCount: number }>();
    for (const deadLetter of this.overview()?.deadLetters ?? []) {
      const key = `${deadLetter.reason}|${deadLetter.error}`;
      const group = groups.get(key);
      if (group) {
        group.count++;
        if (deadLetter.itemId) group.itemIds.push(deadLetter.itemId);
      } else {
        groups.set(key, {
          key,
          reason: deadLetter.reason,
          error: deadLetter.error,
          count: 1,
          newestAt: deadLetter.at,
          itemIds: deadLetter.itemId ? [deadLetter.itemId] : [],
          deliveryCount: deadLetter.deliveryCount,
        });
      }
    }
    return [...groups.values()];
  });

  protected readonly deadLettersInRange = computed(() => (this.overview()?.hourly ?? []).reduce((sum, point) => sum + point.deadLettered, 0));

  /** The cache chart counts per day: hourly rule changes are too jumpy to read over weeks. */
  private readonly cacheDays = computed(() => {
    const days: { day: string; updates: number; downMinutes: number }[] = [];
    for (const point of this.overview()?.hourly ?? []) {
      const day = new Date(point.hour);
      day.setHours(0, 0, 0, 0);
      const key = day.toISOString();
      const last = days.at(-1);
      if (last?.day === key) {
        last.updates += point.cacheUpdates;
        last.downMinutes += point.cacheDownMinutes;
      } else {
        days.push({ day: key, updates: point.cacheUpdates, downMinutes: point.cacheDownMinutes });
      }
    }
    return days;
  });
  protected readonly cacheTimes = computed(() => this.cacheDays().map((day) => day.day));
  protected readonly cacheSeries = computed<TimeSeries[]>(() => [
    { key: 'updates', label: 'Rule changes applied', color: 'var(--navy)', values: this.cacheDays().map((day) => day.updates) },
  ]);
  /** Days Redis was down, merged into stretches, to shade on the chart. */
  protected readonly cacheDownBands = computed<TimeBand[]>(() => {
    const bands: TimeBand[] = [];
    this.cacheDays().forEach((point, index) => {
      if (point.downMinutes === 0) return;
      const last = bands.at(-1);
      if (last && last.endIndex === index - 1) {
        last.endIndex = index;
      } else {
        bands.push({ startIndex: index, endIndex: index, label: `Redis unreachable for ${point.downMinutes} min` });
      }
    });
    return bands;
  });

  protected readonly emailFailureRate = computed(() => {
    const totals = this.overview()?.totals;
    return totals ? (totals.emailsFailed / Math.max(1, totals.emailsSent + totals.emailsFailed)) * 100 : 0;
  });

  constructor() {
    reloadOnRefresh(this.overviewResource);
    reloadOnRefresh(this.traceResource);
  }

  protected toggleDetails(): void {
    this.showDetails.update((shown) => !shown);
    localStorage.setItem(DETAILS_KEY, String(this.showDetails()));
  }

  protected passedCount(run: BenchmarkRun): number {
    return run.checks.filter((check) => check.status === 'passed' || check.status === 'slow').length;
  }

  protected traceTypedItem(): void {
    const itemId = this.traceSearch().trim();
    if (itemId) this.openTrace(itemId);
  }

  protected openTrace(itemId: string): void {
    this.hasOpenedTrace.set(true);
    this.tracedItemId.set(itemId);
  }

  protected closeTrace(): void {
    this.tracedItemId.set(null);
  }

  /** "+0.6 s" since the item was saved. */
  protected sinceStart(trace: AlertsTrace, at: string): string {
    const seconds = (Date.parse(at) - Date.parse(trace.createdAt)) / 1000;
    return seconds <= 0 ? 'start' : `+${formatSeconds(Math.round(seconds * 10) / 10)}`;
  }
}
