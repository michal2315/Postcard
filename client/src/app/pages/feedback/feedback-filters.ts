import type { FeedbackKind, FeedbackSummary, TriageStatus } from '@postcard/shared';
import { allChoice, type FilterCategory } from '../../shared/filter-menu/filter-menu';
import { FEEDBACK_KIND_OPTIONS, TRIAGE_STATUS_OPTIONS } from '../../shared/labels';

export const FEEDBACK_FILTER_CATEGORIES: readonly FilterCategory[] = [
  { key: 'kind', title: 'Kind', choices: [allChoice('All kinds'), ...FEEDBACK_KIND_OPTIONS] },
  { key: 'status', title: 'Status', choices: [allChoice('All statuses'), ...TRIAGE_STATUS_OPTIONS] },
];

/** `any` means "don't filter on this". */
export interface FeedbackFilters {
  kind: FeedbackKind | 'any';
  status: TriageStatus | 'any';
  hideHandled: boolean;
}

export const NO_FEEDBACK_FILTERS: FeedbackFilters = {
  kind: 'any',
  status: 'any',
  hideHandled: false,
};

export function countActiveFilters(filters: FeedbackFilters): number {
  return [
    filters.kind !== 'any',
    filters.status !== 'any',
    filters.hideHandled,
  ].filter(Boolean).length;
}

export function matchesFeedbackFilters(feedback: FeedbackSummary, filters: FeedbackFilters, searchText: string): boolean {
  const { triage } = feedback;
  if (filters.kind !== 'any' && feedback.kind !== filters.kind) return false;
  if (filters.status !== 'any' && triage.status !== filters.status) return false;
  if (filters.hideHandled && triage.status === 'done') return false;
  return matchesSearch(feedback, searchText);
}

/** Free-text search across the message, the reporter and the page. */
function matchesSearch(feedback: FeedbackSummary, searchText: string): boolean {
  const searchTerm = searchText.trim().toLowerCase();
  if (!searchTerm) {
    return true;
  }
  const searchableText = [
    feedback.message,
    feedback.reporter.fullName,
    feedback.reporter.department,
    feedback.route,
    feedback.pickedElementSummary ?? '',
  ]
    .join(' ')
    .toLowerCase();
  return searchableText.includes(searchTerm);
}
