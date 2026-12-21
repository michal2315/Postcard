import { resolve } from 'node:path';

/** Everything the server can be configured with, in one place. */
export const SERVER_CONFIG = {
  port: Number(process.env['PORT'] ?? 4321),
  host: process.env['HOST'] ?? '127.0.0.1',

  /** Biggest JSON body accepted: feedback with a screenshot. */
  maxBodySize: '15mb',

  /** Every API route lives under this prefix, e.g. /api/feedback. */
  apiPrefix: 'api',

  /**
   * Where the built Angular app is. The compiled server runs from
   * server/dist/server/src, so the project root is four folders up.
   */
  clientBuildDirectory: resolve(__dirname, '..', '..', '..', '..', 'client', 'dist', 'browser'),
} as const;
