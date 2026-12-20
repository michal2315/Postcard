import { inject } from '@angular/core';
import { AppScopeState } from '../app-scope/app-scope-state';
import { DateRangeState } from '../date-range/date-range-state';

export type QueryParameters = Record<string, string>;

/**
 * Returns a function that builds the query every list endpoint understands:
 * the selected app and, optionally, the picked date range.
 *
 * Call it in a component's constructor or field initialiser, then use the
 * returned function inside an `httpResource` so the list reloads whenever
 * the app or the dates change.
 */
export function injectListQuery(): (options?: { useDateRange?: boolean }) => QueryParameters {
  const appScopeState = inject(AppScopeState);
  const dateRangeState = inject(DateRangeState);

  return ({ useDateRange = true } = {}) => {
    const queryParameters: QueryParameters = {};
    const appScope = appScopeState.selectedScope();
    if (appScope !== 'all') {
      queryParameters['app'] = appScope;
    }
    if (useDateRange) {
      const { from, to } = dateRangeState.rangeForServer();
      if (from) queryParameters['from'] = from;
      if (to) queryParameters['to'] = to;
    }
    return queryParameters;
  };
}
