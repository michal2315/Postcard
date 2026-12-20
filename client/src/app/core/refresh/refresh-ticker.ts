import { DestroyRef, effect, inject, Injectable, signal, untracked, type Resource } from '@angular/core';

const AUTO_REFRESH_INTERVAL_MS = 30_000;

/**
 * Ticks every 30 seconds, and whenever someone presses the refresh button.
 * Pages reload their data on every tick.
 */
@Injectable({ providedIn: 'root' })
export class RefreshTicker {
  readonly tickCount = signal(0);
  readonly lastRefreshedAt = signal(new Date());

  constructor() {
    const intervalId = setInterval(() => this.refreshNow(), AUTO_REFRESH_INTERVAL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(intervalId));
  }

  refreshNow(): void {
    this.tickCount.update((count) => count + 1);
    this.lastRefreshedAt.set(new Date());
  }
}

/**
 * Reloads a resource on every refresh tick, keeping the current data on
 * screen while the new data loads. Call it from a component's constructor.
 */
export function reloadOnRefresh(resource: Resource<unknown> & { reload(): boolean }): void {
  const refreshTicker = inject(RefreshTicker);
  let isFirstRun = true;
  effect(() => {
    refreshTicker.tickCount();
    if (isFirstRun) {
      isFirstRun = false;
      return;
    }
    untracked(() => resource.reload());
  });
}
