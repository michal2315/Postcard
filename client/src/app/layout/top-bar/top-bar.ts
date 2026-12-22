import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { RefreshTicker } from '../../core/refresh/refresh-ticker';
import { Icon } from '../../shared/icon/icon';
import { AppSwitcher } from '../app-switcher/app-switcher';
import { DateRangePicker } from '../date-range-picker/date-range-picker';

/** How long a spin lasts when animations are turned off and no turn can end it (see stopSpinningIfDone). */
const SPIN_FALLBACK_MS = 800;

@Component({
  selector: 'pc-top-bar',
  imports: [AppSwitcher, DateRangePicker, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './top-bar.html',
  styleUrl: './top-bar.css',
})
export class TopBar {
  protected readonly refreshTicker = inject(RefreshTicker);

  protected readonly lastRefreshedTime = computed(() =>
    this.refreshTicker.lastRefreshedAt().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
  );

  /**
   * The refresh icon spins while data loads. It starts on the click itself, always makes at least
   * one full turn (so a quick refresh still shows), and stops only at the end of a turn.
   */
  protected readonly isSpinning = signal(false);
  private fallbackTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      if (this.refreshTicker.isRefreshing()) {
        this.startSpinning();
      }
    });
  }

  protected refresh(): void {
    this.startSpinning();
    this.refreshTicker.refreshNow();
  }

  /** Called at the end of every turn of the icon. */
  protected stopSpinningIfDone(): void {
    if (!this.refreshTicker.isRefreshing()) {
      this.isSpinning.set(false);
    }
  }

  private startSpinning(): void {
    this.isSpinning.set(true);
    // With animations turned off no turn ever ends, so stop on a timer instead.
    clearTimeout(this.fallbackTimer);
    this.fallbackTimer = setTimeout(() => this.stopWhenLoaded(), SPIN_FALLBACK_MS);
  }

  private stopWhenLoaded(): void {
    if (this.refreshTicker.isRefreshing()) {
      this.fallbackTimer = setTimeout(() => this.stopWhenLoaded(), SPIN_FALLBACK_MS);
    } else if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.isSpinning.set(false);
    }
  }
}
