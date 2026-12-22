import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type {
  ErrorGroup,
  ErrorGroupDetail,
  ErrorOccurrence,
  ErrorSource,
  ErrorTriage,
  ErrorTriageUpdate,
  RelatedFeedback,
} from '@postcard/shared';
import { byNewestFirst, isInDateRange, matchesAppScope, type ListFilter } from '../common/list-filter';
import { LogStore } from '../logs/log-store';
import { NO_USER_ID, occurrencesFromLogs } from '../logs/occurrences-from-logs';
import { FeedbackService } from '../feedback/feedback.service';
import type { JiraIssue } from '../jira/jira-client';
import { toListItem } from '../jira/jira-epics';
import type { ErrorOccurrenceRecord } from '../mock-data/mock-database';
import { TRACKED_APP_IDS } from '../tracked-apps/tracked-apps.catalog';
import { errorTriageOf } from './error-issue';
import { ErrorIssues } from './error-issues';
import { buildMockTrace } from './error-trace';

const DAY_MS = 86_400_000;
const TREND_DAYS = 14;
const RECENT_OCCURRENCE_LIMIT = 20;
const RELATED_FEEDBACK_LIMIT = 5;
/** Feedback from the same page within this long of an occurrence counts as related. */
const RELATED_FEEDBACK_WINDOW_MINUTES = 24 * 60;
const ERROR_STATUSES = new Set(['open', 'investigating', 'dev', 'prod', 'ignored']);
const FINGERPRINT = /^[\w-]{1,64}$/;

/** The occurrences in the picked dates, plus every occurrence read (the trend and "happened again" look further back). */
interface ReadOccurrences {
  picked: Map<string, ErrorOccurrenceRecord[]>;
  all: Map<string, ErrorOccurrenceRecord[]>;
}

/**
 * Error groups: the occurrences come from the logs (Elasticsearch), the status from each group's
 * Jira issue. syncToJira() opens an issue for every new group and reopens ones whose fix is in production but that came back.
 */
@Injectable()
export class ErrorsService {
  constructor(
    private readonly logStore: LogStore,
    private readonly issues: ErrorIssues,
    private readonly feedback: FeedbackService,
  ) {}

  /** Every group with occurrences in the filter, most recently seen first. */
  async listErrorGroups(filter: ListFilter): Promise<ErrorGroup[]> {
    const now = new Date();
    const [read, issues, epicTitles] = await Promise.all([this.readOccurrences(filter, now), this.issues.byFingerprint(), this.issues.epicTitles()]);
    return [...read.picked.values()]
      .map((occurrences) => this.toErrorGroup(occurrences, read.all.get(occurrences[0]!.fingerprint)!, issues, now, epicTitles))
      .sort((first, second) => second.lastSeenAt.localeCompare(first.lastSeenAt));
  }

  /**
   * Gives every group seen in the last 14 days a Jira issue, once (found again by its
   * postcard-id label), and reopens ones that happened again after the fix went to production. Only production counts:
   * errors from dev and staging are on the page but don't open issues. Safe to run any time.
   */
  async syncToJira(from: string | null = utcDay(Date.now() - (TREND_DAYS - 1) * DAY_MS)): Promise<{ opened: number; reopened: number }> {
    const now = new Date();
    const filter: ListFilter = { appScope: 'all', dateRange: { from, to: null } };
    const [read, issues] = await Promise.all([this.readOccurrences(filter, now), this.issues.byFingerprint()]);
    let opened = 0;
    let reopened = 0;
    for (const [fingerprint, everywhere] of read.picked) {
      const occurrences = everywhere.filter(isFromProduction);
      if (!occurrences.length) continue;
      const issue = issues.get(fingerprint);
      if (!issue) {
        if (await this.issues.open(this.toErrorGroup(occurrences, read.all.get(fingerprint)!, issues, now))) opened++;
        continue;
      }
      const triage = errorTriageOf(issue);
      const since = triage.statusChangedAt;
      const again = since ? occurrences.filter((occurrence) => occurrence.createdAt > since) : [];
      if (triage.status === 'prod' && again.length) {
        await this.issues.reopen(issue, `Happened again: ${again.length} times since the fix went to production, last on ${again.map((occurrence) => occurrence.createdAt).sort().at(-1)!.slice(0, 10)}. Reopened by Postcard.`);
        reopened++;
      }
    }
    return { opened, reopened };
  }

  async getErrorGroup(fingerprint: string, filter: ListFilter): Promise<ErrorGroupDetail> {
    const now = new Date();
    const read = await this.readOccurrences(filter, now);
    const occurrences = read.picked.get(fingerprint);
    if (!occurrences) {
      throw new NotFoundException(`No error "${fingerprint}" in the picked dates`);
    }
    const group = this.toErrorGroup(occurrences, read.all.get(fingerprint)!, await this.issues.byFingerprint(), now, await this.issues.epicTitles());
    const newestFirst = [...occurrences].sort(byNewestFirst);
    const releases = occurrences.map((occurrence) => occurrence.release).sort();

    return {
      ...group,
      occurrencesByDay: countByDay(occurrences, filter, now),
      routes: countByRoutePattern(occurrences),
      firstRelease: releases[0]!,
      lastRelease: releases[releases.length - 1]!,
      recentOccurrences: newestFirst.slice(0, RECENT_OCCURRENCE_LIMIT).map(toOccurrence),
      relatedFeedback: await this.findRelatedFeedback(occurrences),
      // Server lines written before postcard-common have no trace id, so there is no trace to show.
      latestTrace: newestFirst[0] && (newestFirst[0].kind !== 'server' || newestFirst[0].requestId)
        ? buildMockTrace(newestFirst[0], sourceOf(newestFirst[0]))
        : null,
    };
  }

  /** Moves the group's Jira issue. A group the sync hasn't reached yet gets its issue first. */
  async updateTriage(fingerprint: string, update: ErrorTriageUpdate): Promise<ErrorTriage> {
    if (!ERROR_STATUSES.has(update?.status)) {
      throw new BadRequestException(`Unknown status "${String(update?.status)}"`);
    }
    if (!FINGERPRINT.test(fingerprint)) {
      throw new BadRequestException(`"${fingerprint}" is not a fingerprint`);
    }
    let issue = (await this.issues.byFingerprint()).get(fingerprint);
    if (!issue) {
      // Too new for the sync, or last seen before the days it covers.
      const now = new Date();
      const read = await this.readOccurrences({ appScope: 'all', dateRange: { from: null, to: null } }, now);
      const occurrences = read.all.get(fingerprint);
      if (!occurrences) throw new NotFoundException(`No error "${fingerprint}"`);
      if (!(await this.issues.open(this.toErrorGroup(occurrences, occurrences, new Map(), now)))) {
        throw new ConflictException("The app's team has no Jira project yet. An admin can set it on the Admin page.");
      }
      issue = (await this.issues.byFingerprint()).get(fingerprint);
      // Jira's search can lag a moment behind a new issue.
      if (!issue) throw new ServiceUnavailableException('The Jira issue was just opened. Try again in a moment.');
    }
    await this.issues.setStatus(issue, update.status);
    const moved = (await this.issues.byFingerprint()).get(fingerprint);
    return moved ? errorTriageOf(moved) : { status: update.status, statusChangedAt: new Date().toISOString() };
  }

  /**
   * One read covers the picked dates and the last 14 days, so the list's trend line is right
   * even when the picked dates are in the past.
   */
  private async readOccurrences(filter: ListFilter, now: Date): Promise<ReadOccurrences> {
    const projects = TRACKED_APP_IDS.filter((appId) => matchesAppScope(appId, filter.appScope));
    const trendStart = utcDay(now.getTime() - (TREND_DAYS - 1) * DAY_MS);
    const from = filter.dateRange.from === null ? null : filter.dateRange.from < trendStart ? filter.dateRange.from : trendStart;
    const logs = await this.logStore.findProblems({ from, to: null, projects });

    const read: ReadOccurrences = { picked: new Map(), all: new Map() };
    for (const occurrence of occurrencesFromLogs(logs, projects)) {
      addTo(read.all, occurrence);
      if (isInDateRange(occurrence.createdAt, filter.dateRange)) addTo(read.picked, occurrence);
    }
    return read;
  }

  private toErrorGroup(
    occurrences: ErrorOccurrenceRecord[],
    allOccurrences: ErrorOccurrenceRecord[],
    issues: Map<string, JiraIssue>,
    now: Date,
    epicTitles: ReadonlyMap<string, string> = new Map(),
  ): ErrorGroup {
    const first = occurrences[0]!;
    const timestamps = occurrences.map((occurrence) => occurrence.createdAt).sort();
    const routeCounts = countByRoutePattern(occurrences);
    const issue = issues.get(first.fingerprint);
    const storedTriage: ErrorTriage = issue ? errorTriageOf(issue) : { status: 'open', statusChangedAt: null };
    const lastSeenInProduction = allOccurrences.filter(isFromProduction).map((occurrence) => occurrence.createdAt).sort().at(-1) ?? '';
    // Something fixed in production that has happened there again is open again (the sync reopens the issue too).
    const happenedSinceFixed =
      storedTriage.status === 'prod' &&
      storedTriage.statusChangedAt !== null &&
      lastSeenInProduction > storedTriage.statusChangedAt;

    return {
      fingerprint: first.fingerprint,
      appId: first.appId,
      kind: first.kind,
      source: sourceOf(first),
      message: first.message,
      mainRoutePattern: routeCounts[0]!.routePattern,
      otherRouteCount: routeCounts.length - 1,
      occurrenceCount: occurrences.length,
      // Lines logged outside a request (jobs, startup) have no user and don't count as one.
      affectedUserCount: new Set(occurrences.map((occurrence) => occurrence.reporter.userId).filter((userId) => userId !== NO_USER_ID)).size,
      firstSeenAt: timestamps[0]!,
      lastSeenAt: timestamps[timestamps.length - 1]!,
      last14Days: lastDays(allOccurrences, TREND_DAYS, now),
      triage: happenedSinceFixed ? { status: 'open', statusChangedAt: storedTriage.statusChangedAt } : storedTriage,
      jira: issue ? toListItem(issue, epicTitles) : null,
    };
  }

  /** Feedback sent from the same page pattern close in time to an occurrence, closest first. */
  private async findRelatedFeedback(occurrences: ErrorOccurrenceRecord[]): Promise<RelatedFeedback[]> {
    const first = occurrences[0]!;
    const routePatterns = new Set(occurrences.map((occurrence) => occurrence.routePattern));
    const occurrenceTimes = occurrences.map((occurrence) => new Date(occurrence.createdAt).getTime());
    const days = occurrences.map((occurrence) => occurrence.createdAt.slice(0, 10)).sort();
    const candidates = await this.feedback.listWithPages({
      appScope: first.appId,
      dateRange: { from: utcDay(Date.parse(days[0]!) - DAY_MS), to: utcDay(Date.parse(days[days.length - 1]!) + 2 * DAY_MS) },
    });
    const related: RelatedFeedback[] = [];
    for (const { feedback, routePattern } of candidates) {
      if (!routePatterns.has(routePattern)) {
        continue;
      }
      const feedbackTime = new Date(feedback.createdAt).getTime();
      const nearestMinutes = Math.min(...occurrenceTimes.map((time) => Math.abs(time - feedbackTime))) / 60_000;
      if (nearestMinutes <= RELATED_FEEDBACK_WINDOW_MINUTES) {
        related.push({
          id: feedback.id,
          kind: feedback.kind,
          message: feedback.message,
          reporterName: feedback.reporter.fullName,
          createdAt: feedback.createdAt,
          minutesFromNearestOccurrence: Math.round(nearestMinutes),
        });
      }
    }
    return related
      .sort((first, second) => first.minutesFromNearestOccurrence - second.minutesFromNearestOccurrence)
      .slice(0, RELATED_FEEDBACK_LIMIT);
  }
}

/** What broke: as named by whoever caught it, or else worked out from the kind and status. See ErrorSource. */
function sourceOf(occurrence: ErrorOccurrenceRecord): ErrorSource {
  if (occurrence.source) return occurrence.source;
  if (occurrence.kind !== 'http') return 'frontend';
  const status = occurrence.failedRequest?.status ?? 0;
  if (status === 0) return 'network';
  return status >= 500 ? 'backend' : 'frontend';
}

function addTo(groups: Map<string, ErrorOccurrenceRecord[]>, occurrence: ErrorOccurrenceRecord): void {
  const group = groups.get(occurrence.fingerprint);
  if (group) group.push(occurrence);
  else groups.set(occurrence.fingerprint, [occurrence]);
}

/** Known test environments don't count. A spelling Postcard doesn't know does, so nothing real is missed. */
function isFromProduction({ environment }: ErrorOccurrenceRecord): boolean {
  return environment !== 'dev' && environment !== 'stg' && environment !== 'local';
}

function toOccurrence({ appId: _appId, kind: _kind, message: _message, environment: _environment, ...occurrence }: ErrorOccurrenceRecord): ErrorOccurrence {
  return occurrence;
}

function countByRoutePattern(occurrences: ErrorOccurrenceRecord[]): { routePattern: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const occurrence of occurrences) {
    counts.set(occurrence.routePattern, (counts.get(occurrence.routePattern) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([routePattern, count]) => ({ routePattern, count }))
    .sort((first, second) => second.count - first.count);
}

function utcDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

/** Counts for each of the last `dayCount` days, oldest first, ending today. */
function lastDays(occurrences: ErrorOccurrenceRecord[], dayCount: number, now: Date): number[] {
  const todayStart = Date.parse(utcDay(now.getTime()));
  const counts = new Array<number>(dayCount).fill(0);
  for (const occurrence of occurrences) {
    const daysAgo = Math.floor((todayStart - Date.parse(occurrence.createdAt.slice(0, 10))) / DAY_MS);
    if (daysAgo >= 0 && daysAgo < dayCount) {
      counts[dayCount - 1 - daysAgo]!++;
    }
  }
  return counts;
}

/** One entry per day across the picked dates (cut at today), oldest first. */
function countByDay(occurrences: ErrorOccurrenceRecord[], filter: ListFilter, now: Date): { day: string; count: number }[] {
  const days = occurrences.map((occurrence) => occurrence.createdAt.slice(0, 10)).sort();
  const today = utcDay(now.getTime());
  const start = filter.dateRange.from ?? days[0]!;
  const lastIncluded = filter.dateRange.to ? utcDay(Date.parse(filter.dateRange.to) - DAY_MS) : today;
  const end = lastIncluded < today ? lastIncluded : today;
  const counts = new Map<string, number>();
  for (const day of days) {
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const result: { day: string; count: number }[] = [];
  for (let time = Date.parse(start); time <= Date.parse(end); time += DAY_MS) {
    const day = utcDay(time);
    result.push({ day, count: counts.get(day) ?? 0 });
  }
  return result;
}
