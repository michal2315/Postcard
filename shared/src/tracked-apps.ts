/** The team apps that send feedback into Postcard. */
export type TrackedAppId = 'summer' | 'smalltalk' | 'redbook' | 'oneshot';

/**
 * What the user is looking at: one app by its id, a team's apps together (`team:atlas`), or `all`,
 * which is shown as "Tavor". Apps registered on the Admin page count too, though nothing is collected for them yet.
 */
export type AppScope = TrackedAppId | 'all' | `team:${string}` | (string & {});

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
