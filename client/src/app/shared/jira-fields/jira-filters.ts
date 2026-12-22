import type { JiraListItem } from '@postcard/shared';
import { allChoice, type FilterCategory, type FilterChoice } from '../filter-menu/filter-menu';
import type { IconName } from '../icon/icon-paths';

/** Jira's usual priorities, highest first. Any other name comes after them, without a colour of its own. */
export const PRIORITIES: readonly { name: string; iconName: IconName; color: string }[] = [
  { name: 'highest', iconName: 'chevrons-up', color: 'var(--kind-bug)' },
  { name: 'high', iconName: 'chevrons-up', color: 'var(--kind-confusing)' },
  { name: 'medium', iconName: 'equals', color: 'var(--status-in-progress)' },
  { name: 'low', iconName: 'minus', color: 'var(--gray)' },
  { name: 'lowest', iconName: 'chevron-down', color: 'var(--gray)' },
];

/** `any` means "don't filter on this", and null means "only those without one". */
export interface JiraFilters {
  priority: string | null;
  epic: string | null;
  label: string | null;
  component: string | null;
  notes: 'any' | boolean;
}

export const NO_JIRA_FILTERS: JiraFilters = {
  priority: 'any',
  epic: 'any',
  label: 'any',
  component: 'any',
  notes: 'any',
};

const KEYS = Object.keys(NO_JIRA_FILTERS) as (keyof JiraFilters)[];

export function countJiraFilters(filters: JiraFilters): number {
  return KEYS.filter((key) => filters[key] !== 'any').length;
}

/** `item` is null for an error without a Jira issue yet: it only matches "without one". */
export function matchesJiraFilters(item: JiraListItem | null, filters: JiraFilters): boolean {
  return (
    matchesOne(item?.priority ?? null, filters.priority) &&
    matchesOne(item?.epic?.key ?? null, filters.epic) &&
    matchesSome(item?.labels ?? [], filters.label) &&
    matchesSome(item?.components ?? [], filters.component) &&
    (filters.notes === 'any' || (item?.hasNotes ?? false) === filters.notes)
  );
}

function matchesOne(value: string | null, filter: string | null): boolean {
  return filter === 'any' || value === filter;
}

function matchesSome(values: readonly string[], filter: string | null): boolean {
  return filter === 'any' || (filter === null ? values.length === 0 : values.includes(filter));
}

/**
 * The Jira fields worth filtering by. The choices are what the loaded items have, plus
 * whatever is picked now, so a pick stays visible after switching to an app that doesn't have it.
 */
export function jiraFilterCategories(items: readonly (JiraListItem | null)[], filters: JiraFilters): FilterCategory[] {
  const issues = items.filter((item) => item !== null);
  const priorities = namesIn(issues.map((issue) => issue.priority), filters.priority).sort((first, second) => rank(first) - rank(second));
  const epics = titlesIn(issues.map((issue) => issue.epic), filters.epic);
  return [
    {
      key: 'priority',
      title: 'Priority',
      choices: [
        allChoice('All priorities'),
        ...priorities.map((name) => {
          const known = PRIORITIES.find((priority) => priority.name === name.toLowerCase());
          return choice(name, name, known?.iconName ?? 'minus', known?.color);
        }),
        choice(null, 'No priority', 'circle'),
      ],
    },
    {
      key: 'epic',
      title: 'Epic',
      choices: [allChoice('All epics'), ...epics.map(([key, title]) => choice(key, title || key, 'layers', 'var(--source-extension)')), choice(null, 'No epic', 'circle')],
    },
    { key: 'label', title: 'Label', choices: [allChoice('All labels'), ...named(issues.flatMap((issue) => issue.labels), filters.label, 'tag'), choice(null, 'No labels', 'circle')] },
    {
      key: 'component',
      title: 'Component',
      choices: [allChoice('All components'), ...named(issues.flatMap((issue) => issue.components), filters.component, 'puzzle'), choice(null, 'No component', 'circle')],
    },
    { key: 'notes', title: 'Notes', choices: [allChoice('With or without'), choice(true, 'Has notes', 'pencil'), choice(false, 'No notes', 'circle')] },
  ];
}

function choice(value: unknown, label: string, iconName: IconName, color = 'var(--gray)'): FilterChoice {
  return { value, label, iconName, color };
}

function named(names: readonly string[], picked: string | null, iconName: IconName): FilterChoice[] {
  return namesIn(names, picked).map((name) => choice(name, name, iconName));
}

function namesIn(names: readonly (string | null)[], picked: string | null): string[] {
  const found = new Set(names.filter((name) => name !== null));
  if (picked !== null && picked !== 'any') found.add(picked);
  return [...found].sort((first, second) => first.localeCompare(second));
}

function titlesIn(issues: readonly ({ key: string; title: string } | null)[], picked: string | null): [string, string][] {
  const titles = new Map<string, string>(picked !== null && picked !== 'any' ? [[picked, '']] : []);
  for (const issue of issues) if (issue) titles.set(issue.key, issue.title);
  return [...titles].sort(([, first], [, second]) => first.localeCompare(second));
}

function rank(name: string): number {
  const index = PRIORITIES.findIndex((priority) => priority.name === name.toLowerCase());
  return index < 0 ? PRIORITIES.length : index;
}
