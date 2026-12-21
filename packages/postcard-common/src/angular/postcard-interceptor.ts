import { HttpErrorResponse, HttpResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { ClickSignals } from './click-signals.js';
import { ContextRecorder } from './context-recorder.js';
import { PostcardMonitor } from './postcard-monitor.js';

/** Statuses that mean something went wrong on our side or on the way: not 401/403/404, which apps handle. */
function isProblem(status: number): boolean {
  return status === 0 || status === 408 || status === 413 || status === 429 || status >= 500;
}

/**
 * Records every HttpClient request (without bodies) for breadcrumbs and feedback context, and sends
 * a 'request failed' event for no response, timeouts, payload-too-large and 5xx.
 *
 *   provideHttpClient(withInterceptors([postcardInterceptor]))
 */
export const postcardInterceptor: HttpInterceptorFn = (request, next) => {
  const recorder = inject(ContextRecorder);
  const monitor = inject(PostcardMonitor);
  // A request counts as the app reacting to a click.
  inject(ClickSignals).noteActivity();
  const startedAt = new Date();
  const started = performance.now();

  const record = (status: number, statusText: string, error: string | null) => {
    const durationMs = Math.round(performance.now() - started);
    recorder.addRequest({ method: request.method, url: request.urlWithParams, status, statusText, startedAt: startedAt.toISOString(), durationMs, error });
    if (isProblem(status)) {
      monitor.requestFailed({ method: request.method, url: request.url, status, statusText: status ? statusText : 'No response', durationMs });
    }
  };

  return next(request).pipe(
    tap({
      next: (event) => {
        if (event instanceof HttpResponse) record(event.status, event.statusText, null);
      },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse) record(error.status, error.statusText, error.status ? null : 'No response');
      },
    }),
  );
};
