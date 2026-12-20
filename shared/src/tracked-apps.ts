/** The team apps that send feedback into Postcard. */
export type TrackedAppId = 'summer' | 'smalltalk' | 'redbook' | 'oneshot';

/**
 * Which apps the user is looking at: one app, or `all` of them.
 * In the UI, `all` is shown as "Tavor".
 */
export type AppScope = TrackedAppId | 'all';

export interface TrackedApp {
  id: TrackedAppId;
  displayName: string;
  description: string;
}

/** Who sent something. Captured at send time, so it survives the user being deleted. */
export interface Reporter {
  userId: string;
  fullName: string;
  department: string;
}
