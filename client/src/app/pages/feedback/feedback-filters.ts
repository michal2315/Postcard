import type { FeedbackSummary, TriageStatus } from '@postcard/shared';
import { countJiraFilters, jiraFilterCategories, matchesJiraFilters, NO_JIRA_FILTERS, type JiraFilters } from '../../shared/jira-fields/jira-filters';
import { allChoice, type FilterCategory } from '../../shared/filter-menu/filter-menu';
import { TRIAGE_STATUS_OPTIONS } from '../../shared/labels';

const OWN_CATEGORIES: readonly FilterCategory[] = [
  { key: 'status', title: 'Status', choices: [allChoice('All statuses'), ...TRIAGE_STATUS_OPTIONS] },
];

/** The status, then the Jira fields. */
export function feedbackFilterCategories(feedbackList: readonly FeedbackSummary[], filters: FeedbackFilters): FilterCategory[] {
  return [...OWN_CATEGORIES, ...jiraFilterCategories(feedbackList.map((feedback) => feedback.jira), filters)];
}

/** `any` means "don't filter on this". */
export interface FeedbackFilters extends JiraFilters {
  status: TriageStatus | 'any';
  hideHandled: boolean;
}

export const NO_FEEDBACK_FILTERS: FeedbackFilters = {
  ...NO_JIRA_FILTERS,
  status: 'any',
  hideHandled: false,
};

export function countActiveFilters(filters: FeedbackFilters): number {
  return countJiraFilters(filters) + [
    filters.status !== 'any',
    filters.hideHandled,
  ].filter(Boolean).length;
}

export function matchesFeedbackFilters(feedback: FeedbackSummary, filters: FeedbackFilters, searchText: string): boolean {
  const { triage } = feedback;
  if (filters.status !== 'any' && triage.status !== filters.status) return false;
  if (filters.hideHandled && triage.status === 'prod') return false;
  if (!matchesJiraFilters(feedback.jira, filters)) return false;
  return matchesSearch(feedback, searchText);
}

/** Free-text search across the message, the reporter, the page and the Jira issue. */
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
    feedback.jira.key,
    feedback.jira.title,
    feedback.pickedElementsSummary ?? '',
  ]
    .join(' ')
    .toLowerCase();
  return searchableText.includes(searchTerm);
}
