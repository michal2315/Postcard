import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DATE_RANGE_PRESETS, DateRangeState } from '../../core/date-range/date-range-state';
import { CloseOnOutsideClick } from '../../shared/close-on-outside-click';
import { Icon } from '../../shared/icon/icon';

/** The time button next to Refresh. Picks the date range every page uses. */
@Component({
  selector: 'pc-date-range-picker',
  imports: [Icon, CloseOnOutsideClick],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './date-range-picker.html',
  styleUrl: './date-range-picker.css',
})
export class DateRangePicker {
  protected readonly dateRangeState = inject(DateRangeState);
  protected readonly presets = DATE_RANGE_PRESETS;
  protected readonly isOpen = signal(false);

  /** The custom dates being edited, applied only on "Apply". */
  protected readonly draftFrom = signal('');
  protected readonly draftTo = signal('');

  protected toggle(): void {
    if (!this.isOpen()) {
      const { from, to } = this.dateRangeState.pickedRange();
      this.draftFrom.set(from ?? '');
      this.draftTo.set(to ?? '');
    }
    this.isOpen.update((isOpen) => !isOpen);
  }

  protected choosePreset(days: number | null): void {
    this.dateRangeState.selectPreset(days);
    this.isOpen.set(false);
  }

  protected applyCustom(): void {
    this.dateRangeState.setRange({ from: this.draftFrom() || null, to: this.draftTo() || null });
    this.isOpen.set(false);
  }
}
