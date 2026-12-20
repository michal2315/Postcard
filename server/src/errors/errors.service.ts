import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  ErrorGroup,
  ErrorGroupDetail,
  ErrorOccurrence,
  ErrorSource,
  ErrorTriage,
  ErrorTriageUpdate,
  RelatedFeedback,
} from '@postcard/shared';
import { byNewestFirst, matchesListFilter, type ListFilter } from '../common/list-filter';
import { MockDatabase, type ErrorOccurrenceRecord } from '../mock-data/mock-database';
import { buildMockTrace } from './error-trace';

const DAY_MS = 86_400_000;
const NEW_FOR_DAYS = 3;
const TREND_DAYS = 14;
const RECENT_OCCURRENCE_LIMIT = 20;
const RELATED_FEEDBACK_LIMIT = 5;
/** Feedback from the same page within this long of an occurrence counts as related. */
const RELATED_FEEDBACK_WINDOW_MINUTES = 24 * 60;
const ERROR_STATUSES = new Set(['open', 'investigating', 'fixed', 'ignored']);

/**
 * Groups error occurrences by fingerprint and keeps the team's triage on them.
 * Every read goes through MockDatabase, so swapping it for Elasticsearch later
 * means replacing those reads with aggregations (terms on fingerprint, date histograms).
 */
@Injectable()
export class ErrorsService {
  constructor(private readonly database: MockDatabase) {}

  /** Every group with occurrences in the filter, most recently seen first. */
  listErrorGroups(filter: ListFilter): ErrorGroup[] {
    const now = new Date();
    return [...this.occurrencesByFingerprint(filter).values()]
      .map((occurrences) => this.toErrorGroup(occurrences, now))
      .sort((first, second) => second.lastSeenAt.localeCompare(first.lastSeenAt));
  }

  getErrorGroup(fingerprint: string, filter: ListFilter): ErrorGroupDetail {
    const occurrences = this.occurrencesByFingerprint(filter).get(fingerprint);
    if (!occurrences) {
      throw new NotFoundException(`No error "${fingerprint}" in the picked dates`);
    }
    const now = new Date();
    const group = this.toErrorGroup(occurrences, now);
    const newestFirst = [...occurrences].sort(byNewestFirst);
    const releases = occurrences.map((occurrence) => occurrence.release).sort();

    return {
      ...group,
      occurrencesByDay: countByDay(occurrences, filter, now),
      routes: countByRoutePattern(occurrences),
      firstRelease: releases[0]!,
      lastRelease: releases[releases.length - 1]!,
      recentOccurrences: newestFirst.slice(0, RECENT_OCCURRENCE_LIMIT).map(toOccurrence),
      relatedFeedback: this.findRelatedFeedback(occurrences),
      latestTrace: newestFirst[0] ? buildMockTrace(newestFirst[0], sourceOf(newestFirst[0])) : null,
    };
  }

  updateTriage(fingerprint: string, update: ErrorTriageUpdate): ErrorTriage {
    if (!ERROR_STATUSES.has(update?.status)) {
      throw new BadRequestException(`Unknown status "${String(update?.status)}"`);
    }
    if (!this.database.errorOccurrences.some((occurrence) => occurrence.fingerprint === fingerprint)) {
      throw new NotFoundException(`No error "${fingerprint}"`);
    }
    const triage: ErrorTriage = { status: update.status, statusChangedAt: new Date().toISOString() };
    this.database.errorTriage.set(fingerprint, triage);
    return triage;
  }

  private occurrencesByFingerprint(filter: ListFilter): Map<string, ErrorOccurrenceRecord[]> {
    const grouped = new Map<string, ErrorOccurrenceRecord[]>();
    for (const occurrence of this.database.errorOccurrences) {
      if (matchesListFilter(occurrence, filter)) {
        const groupOccurrences = grouped.get(occurrence.fingerprint) ?? [];
        groupOccurrences.push(occurrence);
        grouped.set(occurrence.fingerprint, groupOccurrences);
      }
    }
    return grouped;
  }

  private toErrorGroup(occurrences: ErrorOccurrenceRecord[], now: Date): ErrorGroup {
    const first = occurrences[0]!;
    // New, back again and the trend look at all history, not only the picked dates.
    const allOccurrences = this.database.errorOccurrences.filter(
      (occurrence) => occurrence.fingerprint === first.fingerprint,
    );
    const allTimestamps = allOccurrences.map((occurrence) => occurrence.createdAt).sort();
    const timestamps = occurrences.map((occurrence) => occurrence.createdAt).sort();
    const routeCounts = countByRoutePattern(occurrences);
    const storedTriage = this.database.errorTriage.get(first.fingerprint) ?? { status: 'open', statusChangedAt: null };
    const lastSeenEver = allTimestamps[allTimestamps.length - 1]!;
    const isBackAgain =
      storedTriage.status === 'fixed' &&
      storedTriage.statusChangedAt !== null &&
      lastSeenEver > storedTriage.statusChangedAt;

    return {
      fingerprint: first.fingerprint,
      appId: first.appId,
      kind: first.kind,
      source: sourceOf(first),
      message: first.message,
      mainRoutePattern: routeCounts[0]!.routePattern,
      otherRouteCount: routeCounts.length - 1,
      occurrenceCount: occurrences.length,
      affectedUserCount: new Set(occurrences.map((occurrence) => occurrence.reporter.userId)).size,
      firstSeenAt: timestamps[0]!,
      lastSeenAt: timestamps[timestamps.length - 1]!,
      last14Days: lastDays(allOccurrences, TREND_DAYS, now),
      isNew: now.getTime() - new Date(allTimestamps[0]!).getTime() < NEW_FOR_DAYS * DAY_MS,
      isBackAgain,
      // Something marked fixed that keeps happening is open again.
      triage: isBackAgain ? { status: 'open', statusChangedAt: storedTriage.statusChangedAt } : storedTriage,
    };
  }

  /** Feedback sent from the same page pattern close in time to an occurrence, closest first. */
  private findRelatedFeedback(occurrences: ErrorOccurrenceRecord[]): RelatedFeedback[] {
    const first = occurrences[0]!;
    const routePatterns = new Set(occurrences.map((occurrence) => occurrence.routePattern));
    const occurrenceTimes = occurrences.map((occurrence) => new Date(occurrence.createdAt).getTime());
    const related: RelatedFeedback[] = [];
    for (const feedback of this.database.feedback) {
      if (feedback.appId !== first.appId || !routePatterns.has(feedback.context.route.pattern)) {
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

function toOccurrence({ appId: _appId, kind: _kind, message: _message, ...occurrence }: ErrorOccurrenceRecord): ErrorOccurrence {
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
