import { HttpErrorResponse } from '@angular/common/http';
import { withoutQuery } from './route-pattern.js';

/** Statuses that mean something went wrong on our side or on the way: not 401/403/404, which apps handle. */
export function isRequestProblem(status: number): boolean {
  return status === 0 || status === 408 || status === 413 || status === 429 || status >= 500;
}

/** An HttpErrorResponse in one line. It carries the response's contents and headers, which must never be sent. */
export function httpErrorText(error: HttpErrorResponse): string {
  const url = error.url ? withoutQuery(error.url) : 'unknown address';
  return `Request to ${url} failed with ${error.status || 'no response'}`;
}
