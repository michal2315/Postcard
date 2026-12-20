import { computed, inject, Injectable } from '@angular/core';
import { AppScopeState } from '../app-scope/app-scope-state';
import { isPageAvailableFor, PAGE_CATALOG, type PageDefinition } from './page-catalog';

/** Which pages the side navigation shows for the selected app, from the page catalog. */
@Injectable({ providedIn: 'root' })
export class PageVisibilityState {
  private readonly appScopeState = inject(AppScopeState);

  readonly visiblePages = computed<PageDefinition[]>(() => {
    const appScope = this.appScopeState.selectedScope();
    return PAGE_CATALOG.filter((page) => isPageAvailableFor(page, appScope));
  });
}
