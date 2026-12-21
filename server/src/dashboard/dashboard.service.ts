import { Injectable } from '@nestjs/common';
import type {
  DashboardSummary,
  DateRange,
  FeedbackSummary,
  FeedbackKind,
  FeedbackStats,
  HourlyOpenFeedback,
  RankedItem,
  TrackedAppId,
  TriageStatus,
} from '@postcard/shared';
import { isInDateRange, matchesAppScope, type ListFilter } from '../common/list-filter';
import { FeedbackService } from '../feedback/feedback.service';
import { MockDatabase } from '../mock-data/mock-database';
import { TRACKED_APP_IDS } from '../tracked-apps/tracked-apps.catalog';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const TOP_REPORTER_COUNT = 5;
/** Past this many points the chart counts every few hours instead of every hour. */
const MAXIMUM_CHART_POINTS = 2000;

const FEEDBACK_KINDS: readonly FeedbackKind[] = ['bug', 'confusing', 'idea', 'other'];
const OPEN_STATUSES: readonly Exclude<TriageStatus, 'done'>[] = [null, 'blocked', 'needs-product', 'in-progress'];

/** Age buckets for open feedback, youngest first. */
const AGE_BUCKETS: readonly { label: string; maximumDays: number }[] = [
  { label: 'Under a day', maximumDays: 1 },
  { label: '1–3 days', maximumDays: 3 },
  { label: '3–7 days', maximumDays: 7 },
  { label: '1–2 weeks', maximumDays: 14 },
  { label: 'Over 2 weeks', maximumDays: Infinity },
];

/** Follows the app and date range picked in the header, like every other page. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly database: MockDatabase,
    private readonly feedbackService: FeedbackService,
  ) {}

  async getSummary({ appScope, dateRange }: ListFilter): Promise<DashboardSummary> {
    const inScope = <Item extends { appId: TrackedAppId }>(items: readonly Item[]): Item[] =>
      items.filter((item) => matchesAppScope(item.appId, appScope));
    const inRange = <Item extends { createdAt: string }>(items: readonly Item[]): Item[] =>
      items.filter((item) => isInDateRange(item.createdAt, dateRange));

    const now = Date.now();
    // Feedback comes from Jira. All of it: the chart counts items opened before the range that were still open.
    const allFeedback = await this.feedbackService.listFeedback({ appScope, dateRange: { from: null, to: null } });
    const feedback = inRange(allFeedback);
    const openFeedback = feedback.filter((item) => item.triage.status !== 'done');
    const aiSuggestionEvents = inRange(inScope(this.database.aiSuggestionEvents));

    return {
      // The chart counts everything open at each moment, including items reported before the range.
      openFeedbackByHour: buildOpenFeedbackOverTime(allFeedback, chartWindow(dateRange, allFeedback, now)),
      stats: buildStats(feedback, openFeedback),
      openByStatus: OPEN_STATUSES.map((status) => ({
        status,
        count: openFeedback.filter((item) => item.triage.status === status).length,
      })),
      openByAge: buildAgeBuckets(openFeedback, now),
      openByApp:
        appScope === 'all'
          ? TRACKED_APP_IDS.map((appId) => ({ appId, count: openFeedback.filter((item) => item.appId === appId).length }))
          : [],
      topReporters: rank(feedback.map((item) => item.reporter.fullName), TOP_REPORTER_COUNT),
      aiSuggestionOutcomes: countBy(aiSuggestionEvents.map((event) => event.action), ['accepted', 'edited', 'rejected']),
    };
  }
}

/** When an item stopped being open, or null if it still is. */
function closedAt(item: FeedbackSummary): number | null {
  return item.triage.status === 'done' && item.triage.handledAt ? Date.parse(item.triage.handledAt) : null;
}

/**
 * The time span the chart covers: the picked dates, cut off at now.
 * With no start date it begins at the first feedback; with no end date it runs to now.
 */
function chartWindow(dateRange: DateRange, feedback: readonly FeedbackSummary[], now: number): { start: number; end: number } {
  const firstReport = Math.min(now - DAY_MS, ...feedback.map((item) => Date.parse(item.createdAt)));
  const start = dateRange.from === null ? firstReport : localMidnight(dateRange.from);
  // `to` is exclusive: the day after the last picked day.
  const end = Math.min(now, dateRange.to === null ? now : localMidnight(dateRange.to));
  return { start: Math.min(start, end - HOUR_MS), end };
}

/** Midnight at the start of a yyyy-mm-dd day, in the server's time zone. */
function localMidnight(isoDate: string): number {
  return new Date(`${isoDate}T00:00:00`).getTime();
}

/**
 * One point per hour across the window, counting what was open at the end of each hour.
 * Very long windows count every few hours instead, so the chart stays light.
 * Built by sweeping open/close events in time order, so it stays fast for many items.
 */
function buildOpenFeedbackOverTime(
  feedback: readonly FeedbackSummary[],
  window: { start: number; end: number },
): HourlyOpenFeedback[] {
  const hourCount = Math.ceil((window.end - window.start) / HOUR_MS);
  const stepMs = Math.ceil(hourCount / MAXIMUM_CHART_POINTS) * HOUR_MS;
  const firstPoint = Math.ceil(window.start / HOUR_MS) * HOUR_MS;

  const events: { time: number; kind: FeedbackKind; change: 1 | -1 }[] = [];
  for (const item of feedback) {
    events.push({ time: Date.parse(item.createdAt), kind: item.kind, change: 1 });
    const closedTime = closedAt(item);
    if (closedTime !== null) {
      events.push({ time: closedTime, kind: item.kind, change: -1 });
    }
  }
  events.sort((first, second) => first.time - second.time);

  const running = countBy<FeedbackKind>([], FEEDBACK_KINDS);
  const points: HourlyOpenFeedback[] = [];
  let eventIndex = 0;
  const addPointAt = (time: number): void => {
    while (eventIndex < events.length && events[eventIndex]!.time <= time) {
      const event = events[eventIndex++]!;
      running[event.kind] += event.change;
    }
    points.push({ hour: new Date(time).toISOString(), counts: { ...running } });
  };
  for (let time = firstPoint; time < window.end; time += stepMs) {
    addPointAt(time);
  }
  addPointAt(window.end);
  return points;
}

function buildStats(feedback: readonly FeedbackSummary[], openFeedback: readonly FeedbackSummary[]): FeedbackStats {
  const oldestOpen = openFeedback.reduce<FeedbackSummary | null>(
    (oldest, item) => (oldest === null || item.createdAt < oldest.createdAt ? item : oldest),
    null,
  );
  const secondsToDone = feedback
    .filter((item) => closedAt(item) !== null)
    .map((item) => (closedAt(item)! - Date.parse(item.createdAt)) / 1000);

  return {
    reported: feedback.length,
    openFeedback: openFeedback.length,
    toDo: openFeedback.filter((item) => item.triage.status === null).length,
    needsProduct: openFeedback.filter((item) => item.triage.status === 'needs-product').length,
    blocked: openFeedback.filter((item) => item.triage.status === 'blocked').length,
    oldestOpenCreatedAt: oldestOpen?.createdAt ?? null,
    medianSecondsToDone: median(secondsToDone),
  };
}

function buildAgeBuckets(openFeedback: readonly FeedbackSummary[], now: number): RankedItem[] {
  const counts = AGE_BUCKETS.map(({ label }) => ({ label, count: 0 }));
  for (const item of openFeedback) {
    const ageDays = (now - Date.parse(item.createdAt)) / DAY_MS;
    counts[AGE_BUCKETS.findIndex((bucket) => ageDays < bucket.maximumDays)]!.count += 1;
  }
  return counts;
}

function median(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

function countBy<Key extends string>(values: Key[], allKeys: readonly Key[]): Record<Key, number> {
  const counts = Object.fromEntries(allKeys.map((key) => [key, 0])) as Record<Key, number>;
  for (const value of values) {
    counts[value] += 1;
  }
  return counts;
}

function rank(labels: string[], size: number): RankedItem[] {
  const counts = new Map<string, number>();
  for (const label of labels) {
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((first, second) => second.count - first.count)
    .slice(0, size);
}
