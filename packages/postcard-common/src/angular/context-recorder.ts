import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import type { Breadcrumb, FeedbackContext } from '../contract/index.js';
import { describeElement } from './describe-element.js';
import { httpErrorText } from './http-error.js';
import { PostcardMonitor } from './postcard-monitor.js';
import { withoutQuery } from './route-pattern.js';

const KEEP = { console: 50, requests: 50, actions: 30, breadcrumbs: 20 };
const MAX_CONSOLE_TEXT = 500;

type ConsoleEntry = FeedbackContext['console'][number];
type RequestEntry = FeedbackContext['requests'][number];
type ActionEntry = FeedbackContext['actions'][number];

/**
 * Remembers the last few console lines, requests (method, address without query, status, time;
 * never bodies), clicks and page changes, in memory only. Nothing leaves the browser until an
 * error is reported (as breadcrumbs) or the user sends feedback (as context).
 */
@Injectable({ providedIn: 'root' })
export class ContextRecorder {
  private readonly monitor = inject(PostcardMonitor);
  private readonly router = inject(Router, { optional: true });
  private readonly startedAt = Date.now();
  private readonly consoleEntries: ConsoleEntry[] = [];
  private readonly requestEntries: RequestEntry[] = [];
  private readonly actionEntries: ActionEntry[] = [];
  private started = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop?.());
  }

  private stop?: () => void;

  start(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;
    const undo: (() => void)[] = [];

    for (const level of ['log', 'info', 'warn', 'error'] as const) {
      const original = console[level];
      console[level] = (...args: unknown[]) => {
        this.addConsole(level, args);
        original.apply(console, args);
      };
      undo.push(() => (console[level] = original));
    }

    const onError = (event: ErrorEvent) => {
      this.addConsole('uncaught', [event.error ?? event.message]);
      this.monitor.reportError(event.error ?? event.message, this.breadcrumbs());
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      this.addConsole('unhandled-rejection', [event.reason]);
      this.monitor.reportError(event.reason, this.breadcrumbs());
    };
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && !event.target.closest('postcard-feedback-widget')) {
        this.addAction('click', describeElement(event.target));
      }
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    document.addEventListener('click', onClick, { capture: true });
    undo.push(() => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      document.removeEventListener('click', onClick, { capture: true });
    });

    const navigation = this.router?.events.subscribe((event) => {
      if (event instanceof NavigationEnd) this.addAction('navigate', withoutQuery(event.urlAfterRedirects));
    });
    undo.push(() => navigation?.unsubscribe());
    this.stop = () => undo.forEach((step) => step());
  }

  /** Called by postcardInterceptor for every HttpClient request. */
  addRequest(request: Omit<RequestEntry, 'route'>): void {
    push(this.requestEntries, { ...request, url: withoutQuery(request.url), route: this.monitor.route() }, KEEP.requests);
  }

  addAction(action: string, detail: string): void {
    push(this.actionEntries, { at: new Date().toISOString(), action, detail, route: this.monitor.route() }, KEEP.actions);
  }

  /** The most recent requests, clicks and page changes, oldest first, one line each. */
  breadcrumbs(): Breadcrumb[] {
    const requests: Breadcrumb[] = this.requestEntries.map((request) => ({
      at: request.startedAt,
      kind: 'request',
      text: `${request.method} ${request.url} → ${request.status || 'no response'} (${request.durationMs} ms)`,
    }));
    const actions: Breadcrumb[] = this.actionEntries.map((action) => ({
      at: action.at,
      kind: action.action === 'navigate' ? 'navigation' : 'click',
      text: action.action === 'navigate' ? `Went to ${action.detail}` : `Clicked ${action.detail}`,
    }));
    return [...requests, ...actions].sort((first, second) => first.at.localeCompare(second.at)).slice(-KEEP.breadcrumbs);
  }

  /** Everything recorded, for a feedback item. */
  snapshot(pickedElements: FeedbackContext['pickedElements']): FeedbackContext {
    const selection = window.getSelection()?.toString().trim();
    return {
      route: { url: withoutQuery(location.pathname), title: document.title, pattern: this.monitor.route() },
      pickedElements,
      selectedText: selection ? selection.slice(0, 500) : null,
      browser: {
        userAgent: navigator.userAgent,
        viewport: { width: window.innerWidth, height: window.innerHeight, devicePixelRatio: window.devicePixelRatio },
        screen: { width: screen.width, height: screen.height },
        online: navigator.onLine,
        language: navigator.language,
        localTime: new Date().toString(),
      },
      sessionSeconds: Math.round((Date.now() - this.startedAt) / 1000),
      console: [...this.consoleEntries],
      requests: [...this.requestEntries],
      actions: [...this.actionEntries],
    };
  }

  private addConsole(level: ConsoleEntry['level'], args: unknown[]): void {
    const message = args.map(text).join(' ').slice(0, MAX_CONSOLE_TEXT);
    push(this.consoleEntries, { level, time: new Date().toISOString(), message, page: this.monitor.route() }, KEEP.console);
  }
}

function push<T>(list: T[], entry: T, keep: number): void {
  list.push(entry);
  if (list.length > keep) list.splice(0, list.length - keep);
}

function text(value: unknown): string {
  if (value instanceof HttpErrorResponse) return httpErrorText(value);
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
