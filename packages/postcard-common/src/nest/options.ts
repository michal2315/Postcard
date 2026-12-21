import type { ProjectId } from '../contract/index.js';

/** Who made the request, as the app's auth knows them. */
export interface RequestUser {
  displayName?: string;
  authType?: 'jwt' | 'apikey' | 'local' | 'unknown';
  /** For API-key calls: who the key belongs to. */
  apiKeyOwner?: string;
}

export interface PostcardLoggerOptions {
  project: ProjectId;
  /** e.g. server, alert, files. */
  component: string;
  /** As the app spells it. Default: the first of ENVIRONMENT, ENV, APP_ENV, DEPLOY_ENV, NODE_ENV that is set. */
  environment?: string;
  /** The app's build, e.g. a git tag. Default: RELEASE or APP_VERSION, when set. */
  release?: string;
  /**
   * Reads the signed-in user off the request, after the app's guards ran.
   * Default: `request.user.displayName`, else `request.user.name`, as jwt.
   */
  resolveUser?: (request: any) => RequestUser | undefined;
  /** Log every exception that reaches Nest, once (default true). */
  catchErrors?: boolean;
  /** Log crashes (uncaught exceptions and unhandled rejections) as fatal before the process exits (default true). */
  logCrashes?: boolean;
  /** Write lines at all. oneshot-alerts passes `process.env.LOGS_ENABLED === 'true'` (default true). */
  enabled?: boolean;
  /** Keep Nest's own startup chatter (InstanceLoader, RoutesResolver...). Default false: only its warnings and errors. */
  frameworkLogs?: boolean;
  /** Where lines go. Default stdout. For tests. */
  write?: (line: string) => void;
}

export const POSTCARD_LOGGER_OPTIONS = Symbol('POSTCARD_LOGGER_OPTIONS');
