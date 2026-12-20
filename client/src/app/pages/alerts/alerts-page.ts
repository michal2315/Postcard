import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, type ElementRef, linkedSignal, signal, viewChild } from '@angular/core';
import type { AlertsOverview, AlertsStageId, AlertsTrace, AlertsTraceOutcome, BenchmarkRun, HealthStatus } from '@postcard/shared';
import { injectListQuery } from '../../core/api/list-query';
import { reloadOnRefresh } from '../../core/refresh/refresh-ticker';
import { Icon } from '../../shared/icon/icon';
import type { IconName } from '../../shared/icon/icon-paths';
import { PostcardLoader } from '../../shared/postcard-loader/postcard-loader';
import { ScrollFade } from '../../shared/scroll-fade';
import { TimeChart, type TimeSeries } from '../../shared/time-chart/time-chart';
import { ExactTimePipe, RelativeTimePipe } from '../../shared/time-formatting';
import { ProblemsExplorer } from './problems-explorer';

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

/** "0.8 s", "14 s", "4 min", "1.5 h" */
export function formatSeconds(seconds: number): string {
  if (seconds < 10) return `${seconds.toFixed(seconds % 1 === 0 ? 0 : 1)} s`;
  if (seconds < 90) return `${Math.round(seconds)} s`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

/**
 * The alerts pipeline of Smalltalk and Oneshot, on one screen: how many messages went through,
 * what was sent, Redis and the dead-letter queue right now, the benchmark, then problems and
 * one item's journey through the pipeline.
 */
@Component({
  selector: 'pc-alerts-page',
  imports: [Icon, TimeChart, PostcardLoader, ScrollFade, ProblemsExplorer, RelativeTimePipe, ExactTimePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './alerts-page.html',
  styleUrl: './alerts-page.css',
})
export class AlertsPage {
  private readonly listQuery = injectListQuery();

  protected readonly overviewResource = httpResource<AlertsOverview>(() => ({ url: '/api/alerts', params: this.listQuery() }));
  /** Keeps the last overview while the next loads, so the page doesn't flash empty. */
  protected readonly overview = linkedSignal<AlertsOverview | undefined, AlertsOverview | null>({
    source: () => (this.overviewResource.hasValue() ? this.overviewResource.value() : undefined),
    computation: (overview, previous) => overview ?? previous?.value ?? null,
  });

  protected readonly tracedItemId = signal<string | null>(null);
  /** The list only slides back in after a trace was opened, not on the first load. */
  protected readonly hasOpenedTrace = signal(false);
  protected readonly traceSearch = signal('');
  protected readonly traceResource = httpResource<AlertsTrace>(() => {
    const itemId = this.tracedItemId();
    return itemId ? { url: `/api/alerts/trace/${encodeURIComponent(itemId)}`, params: this.listQuery() } : undefined;
  });

  protected readonly stageIcons = STAGE_ICONS;
  protected readonly outcomes = OUTCOME_LABELS;
  protected readonly formatSeconds = formatSeconds;

  /** The benchmark run shown on its card: the latest, unless another one was clicked. */
  protected readonly selectedRunId = signal<string | null>(null);
  protected readonly latestRun = computed(() => this.overview()?.benchmark.runs.at(-1) ?? null);
  protected readonly selectedRun = computed(() => {
    const runs = this.overview()?.benchmark.runs ?? [];
    return runs.find((run) => run.id === this.selectedRunId()) ?? this.latestRun();
  });

  protected readonly times = computed(() => (this.overview()?.hourly ?? []).map((point) => point.hour));
  /** The picked dates as local days (YYYY-MM-DD), for the problems' per-day chart. */
  protected readonly days = computed(() => [...new Set(this.times().map((hour) => new Date(hour).toLocaleDateString('sv')))]);

  private readonly page = viewChild<ElementRef<HTMLElement>>('page');
  private readonly tiles = viewChild<ElementRef<HTMLElement>>('tiles');
  private readonly bottom = viewChild<ElementRef<HTMLElement>>('bottom');
  private readonly problemsPanel = viewChild<ElementRef<HTMLElement>>('problemsPanel');

  /**
   * Where the full-page problems view sits (over all the panels), and the clip that shrinks it
   * to the Problems panel: it opens from there and closes back into it. Null while closed.
   */
  protected readonly explorerFrame = signal<{ top: number; left: number; width: number; height: number; clipFrom: string } | null>(null);

  protected readonly publishedSeries = computed<TimeSeries[]>(() => [
    { key: 'published', label: 'Messages', color: 'var(--status-in-progress)', values: (this.overview()?.hourly ?? []).map((point) => point.published) },
  ]);


  protected openExplorer(): void {
    const page = this.page()?.nativeElement.getBoundingClientRect();
    const tiles = this.tiles()?.nativeElement.getBoundingClientRect();
    const bottom = this.bottom()?.nativeElement.getBoundingClientRect();
    const panel = this.problemsPanel()?.nativeElement.getBoundingClientRect();
    if (!page || !tiles || !bottom || !panel) return;
    const clipFrom = `inset(${panel.top - tiles.top}px ${tiles.right - panel.right}px ${bottom.bottom - panel.bottom}px ${panel.left - tiles.left}px round 12px)`;
    this.explorerFrame.set({ top: tiles.top - page.top, left: tiles.left - page.left, width: tiles.width, height: bottom.bottom - tiles.top, clipFrom });
  }

  protected closeExplorer(): void {
    this.explorerFrame.set(null);
  }

  constructor() {
    reloadOnRefresh(this.overviewResource);
    reloadOnRefresh(this.traceResource);
  }

  /** Actual minus expected notifications: 0 means the alerts server got it exactly right. */
  protected difference(run: BenchmarkRun): number {
    return run.actualNotifications - run.expectedNotifications;
  }

  /** "0", "+4", "−12" */
  protected signed(value: number): string {
    return value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0';
  }

  /** "19 Dec, 00:00 – 20 Dec, 00:00" */
  protected periodLabel(run: BenchmarkRun): string {
    const format = (time: string) => new Date(time).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return `${format(run.periodStart)} – ${format(run.periodEnd)}`;
  }

  /** "9 days", "5 h", "20 min" */
  protected durationSince(time: string): string {
    const minutes = Math.max(0, Math.round((Date.now() - Date.parse(time)) / 60_000));
    if (minutes < 60) return `${minutes} min`;
    if (minutes < 48 * 60) return `${Math.round(minutes / 60)} h`;
    return `${Math.round(minutes / 1440)} days`;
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
