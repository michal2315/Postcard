import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { type ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import type { PageId } from '@postcard/shared';
import { filter, map } from 'rxjs';
import type { PageRouteData } from '../../app.routes';
import { findPage, type PageDefinition } from './page-catalog';

/** Which page is open right now, read from the route's data. */
@Injectable({ providedIn: 'root' })
export class CurrentPageState {
  private readonly router = inject(Router);

  readonly currentPageId = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => findPageId(this.router.routerState.snapshot.root)),
    ),
    { initialValue: null },
  );

  readonly currentPage = computed<PageDefinition | null>(() => {
    const pageId = this.currentPageId();
    return pageId ? findPage(pageId) : null;
  });
}

export function findPageId(route: ActivatedRouteSnapshot): PageId | null {
  let deepestRoute = route;
  while (deepestRoute.firstChild) {
    deepestRoute = deepestRoute.firstChild;
  }
  return (deepestRoute.data as Partial<PageRouteData>).pageId ?? null;
}
