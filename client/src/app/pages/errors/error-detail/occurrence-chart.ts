import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

export interface DayCount {
  day: string;
  count: number;
}

const DAY_LABEL = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

function formatDay(day: string): string {
  return DAY_LABEL.format(new Date(`${day}T12:00:00`));
}

/**
 * Occurrences per day as bars, with a hover tooltip per day.
 * An optional dashed line marks the day the fix went to production.
 */
@Component({
  selector: 'pc-occurrence-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="plot" (mouseleave)="hoveredIndex.set(null)">
      <span class="y-max">{{ largest() }}</span>
      <div class="bars">
        @for (bar of bars(); track bar.day; let index = $index) {
          <div class="column" [class.hovered]="hoveredIndex() === index" (mouseenter)="hoveredIndex.set(index)">
            <span class="bar" [class.empty]="bar.count === 0" [style.height.%]="bar.heightPercent" [style.background]="color()"></span>
          </div>
        }
        @if (markerPercent() !== null) {
          <span class="marker" [style.left.%]="markerPercent()">
            <span class="marker-label">{{ markerLabel() }}</span>
          </span>
        }
      </div>
      @if (hoveredBar(); as bar) {
        <div class="tooltip" [style.left.%]="bar.centerPercent">
          <strong>{{ bar.count }}</strong> {{ bar.count === 1 ? 'time' : 'times' }} · {{ bar.label }}
        </div>
      }
    </div>
    <div class="x-axis">
      @for (tick of ticks(); track tick.label) {
        <span [style.left.%]="tick.percent">{{ tick.label }}</span>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .plot { position: relative; height: 120px; padding-left: 26px; }
    .y-max { position: absolute; left: 0; top: -6px; font-size: 11px; color: var(--gray); }
    .bars {
      position: relative; height: 100%; display: flex; align-items: stretch; gap: 2px;
      border-bottom: 1px solid var(--line); background: linear-gradient(var(--line), var(--line)) 0 0 / 100% 1px no-repeat;
    }
    .column { flex: 1; min-width: 0; display: flex; align-items: flex-end; cursor: default; }
    .column.hovered { background: rgba(5, 4, 61, 0.04); }
    .bar { width: 100%; border-radius: 4px 4px 0 0; }
    .bar.empty { height: 0; }
    .marker { position: absolute; top: -4px; bottom: 0; border-left: 1.5px dashed var(--kind-idea); pointer-events: none; }
    .marker-label {
      position: absolute; top: -4px; left: 4px; white-space: nowrap; font-size: 10px; font-weight: 600;
      color: var(--kind-idea); background: var(--surface); padding: 0 3px; border-radius: 4px;
    }
    .tooltip {
      position: absolute; top: -30px; transform: translateX(-50%); padding: 4px 8px; border-radius: 6px; white-space: nowrap;
      background: var(--navy); color: #fff; font-size: 12px; pointer-events: none; z-index: 1;
    }
    .x-axis { position: relative; height: 18px; margin-left: 26px; font-size: 11px; color: var(--gray); }
    .x-axis span { position: absolute; top: 3px; transform: translateX(-50%); white-space: nowrap; }
    .x-axis span:first-child { transform: none; }
    .x-axis span:last-child:not(:first-child) { transform: translateX(-100%); }
  `,
})
export class OccurrenceChart {
  readonly days = input.required<readonly DayCount[]>();
  readonly color = input('var(--navy)');
  /** A day (yyyy-mm-dd) to mark with a dashed line, e.g. when the fix went to production. */
  readonly markerDay = input<string | null>(null);
  readonly markerLabel = input('');

  protected readonly hoveredIndex = signal<number | null>(null);
  protected readonly largest = computed(() => Math.max(1, ...this.days().map((day) => day.count)));

  protected readonly bars = computed(() => {
    const days = this.days();
    return days.map((day, index) => ({
      ...day,
      label: formatDay(day.day),
      heightPercent: (day.count / this.largest()) * 100,
      centerPercent: ((index + 0.5) / days.length) * 100,
    }));
  });

  protected readonly hoveredBar = computed(() => {
    const index = this.hoveredIndex();
    return index === null ? null : (this.bars()[index] ?? null);
  });

  /** First, last, and up to three evenly spaced days between. */
  protected readonly ticks = computed(() => {
    const days = this.days();
    if (days.length === 0) return [];
    const tickCount = Math.min(days.length, 5);
    const indexes = new Set(
      Array.from({ length: tickCount }, (_, tick) => Math.round((tick * (days.length - 1)) / Math.max(1, tickCount - 1))),
    );
    return [...indexes].map((index) => ({
      label: formatDay(days[index]!.day),
      percent: tickCount === 1 ? 0 : (index / (days.length - 1)) * 100,
    }));
  });

  protected readonly markerPercent = computed(() => {
    const markerDay = this.markerDay();
    const index = markerDay ? this.days().findIndex((day) => day.day === markerDay) : -1;
    return index < 0 ? null : ((index + 1) / this.days().length) * 100;
  });
}
