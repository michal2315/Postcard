import type { AppScope, OptionalPageId, PageId, TrackedAppId } from '@postcard/shared';
import type { IconName } from '../../shared/icon/icon-paths';

export interface PageDefinition {
  id: PageId;
  label: string;
  iconName: IconName;
  /** Only these apps have this page; unset means every app (and Tavor). Empty means none right now. */
  onlyForApps?: readonly TrackedAppId[];
}

/** Every page, in the order the side navigation shows them. Admin and the dashboard sit at the bottom. */
export const PAGE_CATALOG: readonly PageDefinition[] = [
  { id: 'feedback', label: 'Feedback queue', iconName: 'feedback' },
  { id: 'errors', label: 'Errors', iconName: 'errors' },
  { id: 'alerts', label: 'Alerts', iconName: 'bell', onlyForApps: ['smalltalk', 'oneshot'] },
  { id: 'ai-suggestions', label: 'AI suggestions', iconName: 'sparkles', onlyForApps: ['summer'] },
  { id: 'survey', label: 'Survey', iconName: 'survey', onlyForApps: [] },
  { id: 'admin', label: 'Admin', iconName: 'settings' },
  { id: 'dashboard', label: 'Dashboard', iconName: 'dashboard' },
];

/** The pages only some apps have, in catalog order. */
export const OPTIONAL_PAGES = PAGE_CATALOG.filter(
  (page): page is PageDefinition & { id: OptionalPageId } => page.onlyForApps !== undefined,
);

export function isPageAvailableFor(page: PageDefinition, appScope: AppScope): boolean {
  return !page.onlyForApps || (appScope !== 'all' && page.onlyForApps.includes(appScope));
}

export function findPage(pageId: PageId): PageDefinition {
  return PAGE_CATALOG.find((page) => page.id === pageId)!;
}
