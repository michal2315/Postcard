import { BadRequestException, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AppScope, DateRange, TrackedAppId } from '@postcard/shared';
import { APP_OWNER_TEAMS } from '../tracked-apps/tracked-apps.catalog';

/** The filter every list endpoint understands: which apps, and which dates. */
export interface ListFilter {
  appScope: AppScope;
  dateRange: DateRange;
}

/** Anything stored per app with a timestamp can be filtered by a ListFilter. */
export interface AppScopedRecord {
  appId: TrackedAppId;
  createdAt: string;
}

/** An app's id, `all`, or `team:` and a team's id. */
const APP_SCOPE = /^(team:)?[a-z0-9-]+$/;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Reads `?app=summer&from=2026-12-01&to=2026-12-08` into a ListFilter.
 * A missing `app` means all apps; missing `from` / `to` mean unbounded.
 */
export const ListFilterQuery = createParamDecorator(
  (_unused: unknown, executionContext: ExecutionContext): ListFilter => {
    const query = executionContext.switchToHttp().getRequest<Request>().query;
    return {
      appScope: readAppScope(query['app']),
      dateRange: {
        from: readIsoDate(query['from'], 'from'),
        to: readIsoDate(query['to'], 'to'),
      },
    };
  },
);

/** Apps registered on the Admin page are fine too: nothing is collected for them yet, so their lists are empty. */
export function readAppScope(rawValue: unknown): AppScope {
  if (rawValue === undefined || rawValue === '') {
    return 'all';
  }
  if (typeof rawValue !== 'string' || !APP_SCOPE.test(rawValue)) {
    throw new BadRequestException(`Unknown app "${String(rawValue)}"`);
  }
  return rawValue;
}

function readIsoDate(rawValue: unknown, parameterName: string): string | null {
  if (rawValue === undefined || rawValue === '') {
    return null;
  }
  if (typeof rawValue !== 'string' || !ISO_DATE.test(rawValue)) {
    throw new BadRequestException(`"${parameterName}" must be a yyyy-mm-dd date`);
  }
  return rawValue;
}

export function matchesAppScope(appId: TrackedAppId, appScope: AppScope): boolean {
  return appScope === 'all' || appScope === appId || appScope === `team:${APP_OWNER_TEAMS[appId]}`;
}

/** `from` is inclusive and `to` is exclusive, so ranges never overlap. */
export function isInDateRange(timestamp: string, dateRange: DateRange): boolean {
  const day = timestamp.slice(0, 10);
  const isAfterStart = dateRange.from === null || day >= dateRange.from;
  const isBeforeEnd = dateRange.to === null || day < dateRange.to;
  return isAfterStart && isBeforeEnd;
}

export function matchesListFilter(record: AppScopedRecord, filter: ListFilter): boolean {
  return matchesAppScope(record.appId, filter.appScope) && isInDateRange(record.createdAt, filter.dateRange);
}

/** Newest first: the order every list in Postcard uses. */
export function byNewestFirst(first: { createdAt: string }, second: { createdAt: string }): number {
  return second.createdAt.localeCompare(first.createdAt);
}
