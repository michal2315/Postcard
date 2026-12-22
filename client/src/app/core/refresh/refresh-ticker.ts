import { computed, DestroyRef, effect, inject, Injectable, signal, untracked, type Resource } from '@angular/core';

const AUTO_REFRESH_INTERVAL_MS = 30_000;

/**
 * Ticks every 30 seconds, and whenever someone presses the refresh button.
 * Pages reload their data on every tick.
 */
@Injectable({ providedIn: 'root' })
export class RefreshTicker {
  readonly tickCount = signal(0);
  readonly lastRefreshedAt = signal(new Date());

  /** The resources the open pages reload on each tick (see reloadOnRefresh). */
  private readonly watchedResources = signal<ReadonlySet<Resource<unknown>>>(new Set());

  /** True while any of the open pages' data is loading, e.g. right after a refresh. */
  readonly isRefreshing = computed(() => [...this.watchedResources()].some((resource) => resource.isLoading()));

  constructor() {
    const intervalId = setInterval(() => this.refreshNow(), AUTO_REFRESH_INTERVAL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(intervalId));
  }

  refreshNow(): void {
    this.tickCount.update((count) => count + 1);
    this.lastRefreshedAt.set(new Date());
  }

  watch(resource: Resource<unknown>): void {
    this.watchedResources.update((resources) => new Set(resources).add(resource));
  }

  unwatch(resource: Resource<unknown>): void {
    this.watchedResources.update((resources) => {
      const remaining = new Set(resources);
      remaining.delete(resource);
      return remaining;
    });
  }
}

/**
 * Reloads a resource on every refresh tick, keeping the current data on
 * screen while the new data loads. Its loading also spins the refresh button.
 * Call it from a component's constructor.
 */
export function reloadOnRefresh(resource: Resource<unknown> & { reload(): boolean }): void {
  const refreshTicker = inject(RefreshTicker);
  refreshTicker.watch(resource);
  inject(DestroyRef).onDestroy(() => refreshTicker.unwatch(resource));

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
