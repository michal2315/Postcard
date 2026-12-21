import type { AppScope, TrackedApp, TrackedAppId } from '@postcard/shared';

/** The team's apps. Add a new app here (and a theme + logo on the client). */
export const TRACKED_APPS: readonly TrackedApp[] = [
  { id: 'summer', displayName: 'Summer', description: 'Summaries' },
  { id: 'smalltalk', displayName: 'Smalltalk', description: 'Chat' },
  { id: 'redbook', displayName: 'Redbook', description: 'Mail' },
  { id: 'oneshot', displayName: 'Oneshot', description: 'Images' },
];

/**
 * Where each app lives, for links from Postcard into the app (e.g. "Open summary").
 * Placeholders: change them to the real addresses.
 */
export const APP_URLS: Record<TrackedAppId, string> = {
  summer: 'https://summer.tavor.local',
  smalltalk: 'https://smalltalk.tavor.local',
  redbook: 'https://redbook.tavor.local',
  oneshot: 'https://oneshot.tavor.local',
};

export const TRACKED_APP_IDS: readonly TrackedAppId[] = TRACKED_APPS.map((trackedApp) => trackedApp.id);

export const APP_SCOPES: readonly AppScope[] = ['all', ...TRACKED_APP_IDS];

export function isAppScope(value: unknown): value is AppScope {
  return APP_SCOPES.includes(value as AppScope);
}

/**
 * The team that owns each app, by team id. It decides which Jira project the app's issues go to.
 * Moves to the database with the apps.
 */
export const APP_OWNER_TEAMS: Record<TrackedAppId, string> = {
  summer: 'tavor',
  smalltalk: 'tavor',
  redbook: 'tavor',
  oneshot: 'tavor',
};
