import type { ErrorGroup, ErrorSource, ErrorStatus } from '@postcard/shared';
import type { IconName } from '../../shared/icon/icon-paths';
import { countJiraFilters, jiraFilterCategories, matchesJiraFilters, NO_JIRA_FILTERS, type JiraFilters } from '../../shared/jira-fields/jira-filters';
import { allChoice, type FilterCategory } from '../../shared/filter-menu/filter-menu';
import { ERROR_SOURCE_OPTIONS, ERROR_STATUS_OPTIONS } from '../../shared/labels';

export type ErrorSortOrder = 'most-recent' | 'most-frequent' | 'most-people' | 'rising';

/** `any` means "don't filter on this". */
export interface ErrorFilters extends JiraFilters {
  source: ErrorSource | 'any';
  status: ErrorStatus | 'any';
  sort: ErrorSortOrder;
  /** Hides errors that are fixed in production or ignored, unless the status filter asks for one of them. */
  hideResolved: boolean;
}

export const DEFAULT_ERROR_FILTERS: ErrorFilters = {
  ...NO_JIRA_FILTERS,
  source: 'any',
  status: 'any',
  sort: 'most-recent',
  hideResolved: true,
};

const OWN_CATEGORIES: readonly FilterCategory[] = [
  { key: 'source', title: 'What broke', choices: [allChoice('Anything'), ...ERROR_SOURCE_OPTIONS] },
  { key: 'status', title: 'Status', choices: [allChoice('All statuses'), ...ERROR_STATUS_OPTIONS] },
];

/** What Postcard knows about the error, then the Jira fields. */
export function errorFilterCategories(errorGroups: readonly ErrorGroup[], filters: ErrorFilters): FilterCategory[] {
  return [...OWN_CATEGORIES, ...jiraFilterCategories(errorGroups.map((errorGroup) => errorGroup.jira), filters)];
}

/** The sort button's choices, next to the filters. */
export const ERROR_SORT_OPTIONS: readonly { value: ErrorSortOrder; label: string; hint: string; iconName: IconName }[] = [
  { value: 'most-recent', label: 'Most recent', hint: 'Last seen first', iconName: 'clock' },
  { value: 'most-frequent', label: 'Most times', hint: 'Happened most often in the picked dates', iconName: 'layers' },
  { value: 'most-people', label: 'Most people', hint: 'Happened to the most people', iconName: 'users' },
  { value: 'rising', label: 'Rising', hint: 'Busier in the last 3 days than before', iconName: 'chevrons-up' },
];

/** Counts what differs from the defaults, except the sort order. */
export function countActiveErrorFilters(filters: ErrorFilters): number {
  return countJiraFilters(filters) + [filters.source !== 'any', filters.status !== 'any', !filters.hideResolved].filter(Boolean)
    .length;
}

export function matchesErrorFilters(errorGroup: ErrorGroup, filters: ErrorFilters, searchText: string): boolean {
  const status = errorGroup.triage.status;
  if (filters.source !== 'any' && errorGroup.source !== filters.source) return false;
  if (filters.status !== 'any' && status !== filters.status) return false;
  if (filters.status === 'any' && filters.hideResolved && (status === 'prod' || status === 'ignored')) return false;
  if (!matchesJiraFilters(errorGroup.jira, filters)) return false;
  const searchTerm = searchText.trim().toLowerCase();
  return !searchTerm || `${errorGroup.message} ${errorGroup.mainRoutePattern} ${errorGroup.jira?.key ?? ''} ${errorGroup.jira?.title ?? ''}`.toLowerCase().includes(searchTerm);
}

export function compareErrorGroups(sort: ErrorSortOrder): (first: ErrorGroup, second: ErrorGroup) => number {
  switch (sort) {
    case 'most-recent':
      return (first, second) => second.lastSeenAt.localeCompare(first.lastSeenAt);
    case 'most-frequent':
      return (first, second) => second.occurrenceCount - first.occurrenceCount;
    case 'most-people':
      return (first, second) => second.affectedUserCount - first.affectedUserCount;
    case 'rising':
      return (first, second) => risingScore(second) - risingScore(first);
  }
}

/** How much busier the last 3 days were than the 11 before them, per day. */
export function risingScore(errorGroup: ErrorGroup): number {
  const recent = errorGroup.last14Days.slice(-3).reduce((sum, count) => sum + count, 0) / 3;
  const before = errorGroup.last14Days.slice(0, -3).reduce((sum, count) => sum + count, 0) / 11;
  return recent - before;
}
