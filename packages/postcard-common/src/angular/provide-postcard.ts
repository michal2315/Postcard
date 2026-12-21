import { ErrorHandler, inject, makeEnvironmentProviders, provideAppInitializer, type EnvironmentProviders } from '@angular/core';
import { ClickSignals } from './click-signals.js';
import { POSTCARD_CONFIG, type PostcardConfig } from './config.js';
import { ContextRecorder } from './context-recorder.js';
import { PostcardErrorHandler } from './error-handler.js';

/**
 * Connects an app to Postcard. In app.config.ts:
 *
 *   providers: [
 *     providePostcard({ project: 'smalltalk', environment: env.name, release: env.version,
 *                       userMonitorUrl: env.userMonitorUrl, postcardUrl: env.postcardUrl,
 *                       getUser: () => inject(AuthService).user() }),
 *     provideHttpClient(withInterceptors([postcardInterceptor])),
 *   ]
 *
 * and put <postcard-feedback-widget /> once in the root component's template.
 */
export function providePostcard(config: PostcardConfig): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: POSTCARD_CONFIG, useValue: config },
    { provide: ErrorHandler, useClass: PostcardErrorHandler },
    provideAppInitializer(() => {
      inject(ContextRecorder).start();
      inject(ClickSignals).start();
    }),
  ]);
}
