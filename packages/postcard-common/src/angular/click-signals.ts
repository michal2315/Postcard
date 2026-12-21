import { Injectable, inject } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { clickableAncestor, describeElement } from './describe-element.js';
import { PostcardMonitor } from './postcard-monitor.js';

const RAGE = { clicks: 3, withinMs: 1000, radiusPx: 30 };
const DEAD_AFTER_MS = 1000;

/**
 * Rage clicks: 3+ clicks within a second on the same element, in the same spot.
 * Dead clicks: a click on a button or link after which, for a second, nothing changed on the page,
 * no request started and the route didn't change.
 */
@Injectable({ providedIn: 'root' })
export class ClickSignals {
  private readonly monitor = inject(PostcardMonitor);
  private readonly router = inject(Router, { optional: true });
  private recent: { time: number; x: number; y: number; target: Element }[] = [];
  private rageReportedAt = 0;
  private lastActivity = 0;
  private started = false;

  /** Called by the interceptor and the router: anything that counts as the app reacting. */
  noteActivity(): void {
    this.lastActivity = performance.now();
  }

  start(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;
    new MutationObserver(() => this.noteActivity()).observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
    this.router?.events.subscribe((event) => {
      if (event instanceof NavigationStart) this.noteActivity();
    });
    document.addEventListener('click', (event) => this.onClick(event), { capture: true });
  }

  private onClick(event: MouseEvent): void {
    if (!(event.target instanceof Element) || event.target.closest('postcard-feedback-widget')) return;
    const now = performance.now();

    const target = clickableAncestor(event.target) ?? event.target;
    this.recent = [...this.recent.filter((click) => now - click.time < RAGE.withinMs), { time: now, x: event.clientX, y: event.clientY, target }];
    const near = this.recent.filter((click) => click.target === target && Math.hypot(click.x - event.clientX, click.y - event.clientY) <= RAGE.radiusPx);
    if (near.length >= RAGE.clicks && now - this.rageReportedAt > RAGE.withinMs) {
      this.rageReportedAt = now;
      this.monitor.clickSignal('rage', describeElement(target), near.length);
    }

    const clickable = clickableAncestor(event.target);
    if (!clickable || clickable.matches(':disabled, [aria-disabled="true"]') || (clickable instanceof HTMLAnchorElement && clickable.target === '_blank')) return;
    const clickedAt = now;
    const url = location.href;
    // Let the click's own handlers run first, then watch for a reaction.
    setTimeout(() => {
      const reacted = this.lastActivity > clickedAt || location.href !== url || !clickable.isConnected;
      if (!reacted) this.monitor.clickSignal('dead', describeElement(clickable), 1);
    }, DEAD_AFTER_MS);
  }
}
