import { computed, Injectable, signal } from '@angular/core';
import type { DateRange } from '@postcard/shared';
import { formatShortDate } from '../../shared/time-formatting';

/** Quick picks in the date range popover. `days: null` means all time. */
export const DATE_RANGE_PRESETS: readonly { label: string; days: number | null }[] = [
  { label: 'Today', days: 1 },
  { label: 'Last 7 days', days: 7 },
  { label: 'Last 30 days', days: 30 },
  { label: 'Last 90 days', days: 90 },
  { label: 'All time', days: null },
];

const DEFAULT_PRESET_DAYS = 7;

/**
 * The date range picked in the header. It applies to every page, the dashboard included.
 * Starts at the last 7 days.
 */
@Injectable({ providedIn: 'root' })
export class DateRangeState {
  /** What the user picked. Both ends are inclusive, as shown in the UI. */
  readonly pickedRange = signal<DateRange>(rangeForLastDays(DEFAULT_PRESET_DAYS));

  /** "Last 30 days", "All time", or the dates themselves for a custom range. */
  readonly label = computed(() => {
    const picked = this.pickedRange();
    const preset = DATE_RANGE_PRESETS.find((candidate) => isSameRange(rangeForLastDays(candidate.days), picked));
    if (preset) return preset.label;
    const { from, to } = picked;
    if (from && to) return from === to ? formatShortDate(from) : `${formatShortDate(from)} – ${formatShortDate(to)}`;
    if (from) return `Since ${formatShortDate(from)}`;
    return `Until ${formatShortDate(to!)}`;
  });

  /**
   * The range the server expects: the end date is exclusive, so the day
   * after the picked end date is sent. That way "through today" includes today.
   */
  readonly rangeForServer = computed<DateRange>(() => {
    const { from, to } = this.pickedRange();
    return { from, to: to === null ? null : addDays(to, 1) };
  });

  setRange(dateRange: DateRange): void {
    this.pickedRange.set(dateRange);
  }

  selectPreset(days: number | null): void {
    this.pickedRange.set(rangeForLastDays(days));
  }

  isPresetSelected(days: number | null): boolean {
    return isSameRange(rangeForLastDays(days), this.pickedRange());
  }
}

/** The last `days` days, today included. `null` means all time. */
function rangeForLastDays(days: number | null): DateRange {
  if (days === null) {
    return { from: null, to: null };
  }
  const today = localIsoDate(new Date());
  return { from: addDays(today, -(days - 1)), to: today };
}

function isSameRange(first: DateRange, second: DateRange): boolean {
  return first.from === second.from && first.to === second.to;
}

/** yyyy-mm-dd in the browser's time zone. */
function localIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
