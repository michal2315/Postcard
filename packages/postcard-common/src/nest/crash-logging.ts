import { PostcardLogger } from './postcard-logger.js';

let installed = false;

/**
 * Logs a crash as fatal before the process dies. Uses the *monitor* event, so Node still crashes
 * exactly as it did: this only watches.
 */
export function installCrashLogging(): void {
  if (installed) return;
  installed = true;
  process.on('uncaughtExceptionMonitor', (error, origin) => {
    PostcardLogger.current()?.fatal(origin === 'unhandledRejection' ? 'Unhandled promise rejection' : 'Uncaught exception', error);
  });
}
