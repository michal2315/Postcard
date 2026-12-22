import { provideHttpClient, withFetch } from '@angular/common/http';
import { type ApplicationConfig, provideAppInitializer } from '@angular/core';
import { provideRouter, withComponentInputBinding, withViewTransitions } from '@angular/router';
import { APP_ROUTES } from './app.routes';
import { waitForMyApps } from './core/app-scope/wait-for-my-apps';
import { onViewTransitionCreated } from './core/transitions/page-transitions';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(
      APP_ROUTES,
      withComponentInputBinding(),
      // Animates page changes and app changes. See core/transitions/page-transitions.ts.
      withViewTransitions({ skipInitialTransition: true, onViewTransitionCreated }),
    ),
    provideHttpClient(withFetch()),
    provideAppInitializer(waitForMyApps),
  ],
};
