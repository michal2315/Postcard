import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import type { ActivatedRouteSnapshot, ViewTransitionInfo } from '@angular/router';
import { findPageId } from '../pages/current-page-state';
import { PAGE_CATALOG } from '../pages/page-catalog';

/**
 * The kind of animation running, set on <html data-transition="…"> while it plays.
 * The CSS in styles.css ("View transitions") reads it.
 *  - page-down / page-up: another page opened; the page slides in that direction.
 *  - app: another app was picked; its colours spread out from the app button.
 */
type TransitionKind = 'page-down' | 'page-up' | 'app';

/**
 * Called by the router at the start of every navigation's view transition.
 * Picks the kind of animation, or skips it when nothing worth animating changed
 * (for example a filter in the url) or the user prefers reduced motion.
 */
export function onViewTransitionCreated({ transition, from, to }: ViewTransitionInfo): void {
  const document = inject(DOCUMENT);
  const kind = transitionKind(from, to);
  const prefersReducedMotion = document.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches ?? false;

  if (kind === null || prefersReducedMotion) {
    transition.skipTransition();
    return;
  }

  const root = document.documentElement;
  root.dataset['transition'] = kind;
  void transition.finished.finally(() => {
    // A newer transition may have replaced this one; only clear our own marker.
    if (root.dataset['transition'] === kind) {
      delete root.dataset['transition'];
    }
  });
}

function transitionKind(from: ActivatedRouteSnapshot, to: ActivatedRouteSnapshot): TransitionKind | null {
  if ((from.queryParamMap.get('app') ?? 'all') !== (to.queryParamMap.get('app') ?? 'all')) {
    return 'app';
  }
  const fromIndex = pageIndex(from);
  const toIndex = pageIndex(to);
  if (fromIndex === toIndex || fromIndex === -1 || toIndex === -1) {
    return null;
  }
  return toIndex > fromIndex ? 'page-down' : 'page-up';
}

/** Where the page sits in the side navigation, or -1. */
function pageIndex(route: ActivatedRouteSnapshot): number {
  const pageId = findPageId(route);
  return PAGE_CATALOG.findIndex((page) => page.id === pageId);
}

/**
 * Remembers where the app colours should spread from: the centre of the given element,
 * with a radius big enough to reach the farthest corner of the window.
 */
export function setColourRevealOrigin(element: HTMLElement): void {
  const document = element.ownerDocument;
  const window = document.defaultView!;
  const box = element.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--reveal-x', `${Math.round(x)}px`);
  rootStyle.setProperty('--reveal-y', `${Math.round(y)}px`);
  rootStyle.setProperty('--reveal-radius', `${Math.ceil(radius)}px`);
}
