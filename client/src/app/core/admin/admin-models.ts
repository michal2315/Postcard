import type { OptionalPageId } from '@postcard/shared';

/**
 * What the admin page manages. Client-only for now: there is no backend yet,
 * so these live in the browser (see admin-directory.ts).
 */

/** People get a team's access through its AD group, which ADFS sends at login. */
export interface Team {
  id: string;
  name: string;
  adGroup: string;
}

export interface ManagedApp {
  id: string;
  name: string;
  /** Every app has exactly one owner team. */
  ownerTeamId: string;
  url: string;
  /**
   * An image url, or `null` to show the first letter on the app colour.
   * An uploaded logo is a data url for now; the server will store it and serve it from its own url.
   */
  logoPath: string | null;
  colour: string;
  /** Feedback, Errors and Dashboard are always on; these are the extras. */
  extraPages: OptionalPageId[];
}

