import { HttpErrorResponse } from '@angular/common/http';
import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import { Router } from '@angular/router';
import {
  POSTCARD_COMMON_VERSION,
  POSTCARD_EVENTS,
  environmentTier,
  errorFingerprint,
  templateFromMessage,
  userMonitorEnvironment,
  type Breadcrumb,
  type ClickSignalData,
  type ClientErrorData,
  type PostcardEventFields,
  type RequestFailedData,
  type UserMonitorEvent,
} from '../contract/index.js';
import { POSTCARD_CONFIG, type PostcardUser } from './config.js';
import { httpErrorText, isRequestProblem } from './http-error.js';
import { routePattern, withoutQuery } from './route-pattern.js';

/** The same problem is sent at most once in this long, so a loop can't flood the index. */
const REPEAT_WINDOW_MS = 10_000;
const MAX_STACK = 8_000;

/**
 * Sends events to the user-monitor service, the only way a browser reaches Elasticsearch.
 * Everything extra goes inside `event.data`: the service drops undeclared fields.
 *
 * `sendLog({ name, data })` is the apps' existing UserMonitoringService call, so swapping
 * services keeps every existing event working.
 */
@Injectable({ providedIn: 'root' })
export class PostcardMonitor {
  private readonly config = inject(POSTCARD_CONFIG);
  private readonly router = inject(Router, { optional: true });
  private readonly injector = inject(EnvironmentInjector);
  private readonly sessionId = crypto.randomUUID();
  private readonly lastSent = new Map<string, number>();
  private readonly reportedErrors = new WeakSet<object>();

  /** The apps' existing call: any event name, any data. */
  sendLog(log: { name: string; data?: Record<string, unknown> }): void {
    this.send(log.name, log.data);
  }

  /** An error nothing caught. Called by the ErrorHandler and the window listeners; each error object is sent once. */
  reportError(error: unknown, breadcrumbs: Breadcrumb[]): void {
    if (this.config.capture?.errors === false) return;
    if (typeof error === 'object' && error !== null) {
      if (this.reportedErrors.has(error)) return;
      this.reportedErrors.add(error);
    }
    const original = originalError(error);
    // The interceptor already reported this one as a failed request.
    if (original instanceof HttpErrorResponse && isRequestProblem(original.status)) return;
    const { type, message, stack } = errorParts(original);
    const messageTemplate = templateFromMessage(`${type}: ${message}`);
    const data: ClientErrorData = {
      route: this.route(),
      error: { type, message, ...(stack ? { stack: stack.slice(0, MAX_STACK) } : {}) },
      breadcrumbs,
      postcard: this.fields(messageTemplate, type),
    };
    this.sendOnce(data.postcard.fingerprint!, POSTCARD_EVENTS.clientError, data);
  }

  requestFailed(request: RequestFailedData['request']): void {
    if (this.config.capture?.failedRequests === false) return;
    const url = withoutQuery(request.url);
    const messageTemplate = templateFromMessage(`${request.method} ${url} failed with ${request.status}`);
    const data: RequestFailedData = { route: this.route(), request: { ...request, url }, postcard: this.fields(messageTemplate, 'http') };
    this.sendOnce(data.postcard.fingerprint!, POSTCARD_EVENTS.requestFailed, data);
  }

  clickSignal(kind: 'rage' | 'dead', target: string, clicks: number): void {
    const enabled = kind === 'rage' ? this.config.capture?.rageClicks : this.config.capture?.deadClicks;
    if (enabled === false) return;
    const name = kind === 'rage' ? POSTCARD_EVENTS.rageClick : POSTCARD_EVENTS.deadClick;
    const route = this.route();
    const data: ClickSignalData = { route, target, clicks, postcard: this.fields(`${kind} click ${route} ${target}`, `${kind}-click`) };
    this.sendOnce(data.postcard.fingerprint!, name, data);
  }

  /** Records that feedback was sent. The feedback itself went to Postcard. */
  feedbackSubmitted(kind: string, issueKey?: string): void {
    this.send(POSTCARD_EVENTS.feedbackSubmitted, { route: this.route(), kind, ...(issueKey ? { issueKey } : {}), postcard: this.fields() });
  }

  /** The signed-in user. getUser runs in an injection context, so it can inject() the app's auth service. */
  user(): PostcardUser | null {
    return safely(() => runInInjectionContext(this.injector, () => this.config.getUser()));
  }

  route(): string {
    return routePattern(this.router);
  }

  private fields(messageTemplate?: string, errorType?: string): PostcardEventFields {
    const component = this.config.component ?? 'web';
    return {
      version: POSTCARD_COMMON_VERSION,
      environment: environmentTier(this.config.environment),
      ...(this.config.release ? { release: this.config.release } : {}),
      ...(messageTemplate
        ? { messageTemplate, fingerprint: errorFingerprint({ project: this.config.project, component, messageTemplate, errorType }) }
        : {}),
    };
  }

  private sendOnce(key: string, name: string, data: object): void {
    const now = Date.now();
    if (now - (this.lastSent.get(key) ?? 0) < REPEAT_WINDOW_MS) return;
    this.lastSent.set(key, now);
    this.send(name, data as Record<string, unknown>);
  }

  private send(name: string, data?: Record<string, unknown>): void {
    const user = this.user();
    if (!user) return; // The service requires a user; before sign-in there is nobody to attribute it to.
    const body: UserMonitorEvent = {
      project: this.config.project,
      component: this.config.component ?? 'web',
      event: { name, url: location.pathname, ...(data ? { data } : {}) },
      user,
      ...(userMonitorEnvironment(this.config.environment) ? { environment: userMonitorEnvironment(this.config.environment) } : {}),
      sessionId: this.sessionId,
      browser: navigator.userAgent,
      logContext: 'app-monitoring',
    };
    // keepalive lets the last events of a closing tab still arrive. Failing to log must never break the app.
    fetch(this.config.userMonitorUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => undefined);
  }
}

/** Angular wraps some errors; the original is the useful one. */
function originalError(error: unknown): unknown {
  const wrapper = error as { rejection?: unknown; originalError?: unknown } | null | undefined;
  return wrapper?.rejection ?? wrapper?.originalError ?? error;
}

function errorParts(original: unknown): { type: string; message: string; stack?: string } {
  if (original instanceof HttpErrorResponse) return { type: 'HttpErrorResponse', message: httpErrorText(original) };
  if (original instanceof Error) return { type: original.name || original.constructor.name, message: original.message, stack: original.stack };
  if (typeof original === 'string') return { type: 'Error', message: original };
  try {
    return { type: 'NonError', message: JSON.stringify(original).slice(0, 500) };
  } catch {
    return { type: 'NonError', message: String(original) };
  }
}

function safely<T>(read: () => T): T | null {
  try {
    return read();
  } catch {
    return null;
  }
}
