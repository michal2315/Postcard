import type { OptionalPageId } from './pages';

/** The pictures an app can have on its postcard logo. The client draws them, in shades of the app's colour. */
export type SceneId =
  | 'mountains' | 'balloon' | 'sailboat' | 'lighthouse' | 'big-ben' | 'london-bus' | 'rocket' | 'cactus' | 'whale' | 'tent';

/** An app as registered on the Admin page. */
export interface ManagedApp {
  id: string;
  name: string;
  /** Every app has exactly one owner team. */
  ownerTeamId: string;
  url: string;
  /** The app's own logo, as a path or a data url, or `null` to use its postcard. */
  logoPath: string | null;
  /** The picture on the app's postcard. Its team's logo shows it too. */
  sceneId: SceneId;
  /** `#rrggbb`. The postcard is drawn in shades of it. */
  colour: string;
  /** Feedback, Errors and Dashboard are always on; these are the extras. */
  extraPages: OptionalPageId[];
}
