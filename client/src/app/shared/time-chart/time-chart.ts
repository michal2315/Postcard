import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { formatShortDate } from '../time-formatting';

/** A stretch of time to shade, e.g. an outage. Indexes into `times`, inclusive. */
export interface TimeBand {
  startIndex: number;
  endIndex: number;
  label: string;
}

export interface TimeSeries {
  key: string;
  label: string;
  color: string;
  values: readonly number[];
  dashed?: boolean;
}

const MARGIN = { top: 8, right: 12, bottom: 24, left: 48 };
const GRIDLINE_SPACING = 36;
const DAY_LABEL_WIDTH = 46;

/**
 * Lines over time, one point per hour, on a single y axis. Hover shows every series at that hour.
 * Fills its container. `formatValue` turns axis and tooltip numbers into text (e.g. seconds → "4 min").
 */
@Component({
  selector: 'pc-time-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (series().length > 1) {
      <div class="legend">
        @for (line of series(); track line.key) {
          <span class="legend-item"><span class="legend-key" [class.dashed]="line.dashed" [style.border-color]="line.color"></span>{{ line.label }}</span>
        }
      </div>
    }
    <div class="chart-area" #chartArea>
      <svg [attr.width]="width()" [attr.height]="height()" role="img" [attr.aria-label]="ariaLabel()">
        <g [attr.transform]="'translate(' + margin.left + ',' + margin.top + ')'">
          @for (tick of yTicks(); track tick.value) {
            <line class="grid" x1="0" [attr.x2]="plotWidth()" [attr.y1]="tick.y" [attr.y2]="tick.y" />
            <text class="axis-label" x="-8" [attr.y]="tick.y" text-anchor="end" dominant-baseline="middle">{{ tick.label }}</text>
          }
          @for (tick of dayTicks(); track tick.x) {
            <text class="axis-label" [attr.x]="tick.x" [attr.y]="plotHeight() + 16" text-anchor="middle">{{ tick.label }}</text>
          }
          @for (band of bandRects(); track band.x) {
            <rect class="band" [attr.x]="band.x" y="0" [attr.width]="band.width" [attr.height]="plotHeight()"><title>{{ band.label }}</title></rect>
          }
          @for (line of paths(); track line.key) {
            <path class="series-line" [class.dashed]="line.dashed" [attr.d]="line.path" [attr.stroke]="line.color" />
          }
          @if (hovered(); as hovered) {
            <line class="crosshair" [attr.x1]="hovered.x" [attr.x2]="hovered.x" y1="0" [attr.y2]="plotHeight()" />
            @for (row of hovered.rows; track row.key) {
              <circle class="hover-dot" [attr.cx]="hovered.x" [attr.cy]="row.y" r="4" [attr.fill]="row.color" />
            }
          }
          <rect class="hit-area" x="0" y="0" [attr.width]="plotWidth()" [attr.height]="plotHeight()"
            (pointermove)="onPointerMove($event)" (pointerleave)="hoveredIndex.set(null)" />
        </g>
      </svg>
      @if (hovered(); as hovered) {
        <div class="tooltip" [style.left.px]="hovered.tooltipLeft" [style.top.px]="margin.top">
          <div class="tooltip-time">{{ hovered.time }}</div>
          @for (row of hovered.rows; track row.key) {
            <div class="tooltip-row">
              <span class="legend-key" [class.dashed]="row.dashed" [style.border-color]="row.color"></span>
              <span>{{ row.label }}</span>
              <span class="tooltip-value">{{ row.text }}</span>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 0; }
    .legend { display: flex; flex-wrap: wrap; gap: 14px; font-size: 12px; margin-bottom: 6px; }
    .legend-item { display: inline-flex; align-items: center; gap: 6px; }
    .legend-key { display: inline-block; width: 14px; border-top: 2px solid; }
    .legend-key.dashed { border-top-style: dashed; }
    .chart-area { position: relative; flex: 1; min-height: 140px; }
    svg { position: absolute; inset: 0; display: block; overflow: visible; }
    .grid { stroke: var(--line); stroke-width: 1; }
    .band { fill: var(--kind-bug); opacity: 0.3; }
    .axis-label { font-size: 11px; fill: var(--gray); font-variant-numeric: tabular-nums; }
    .series-line { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
    .series-line.dashed { stroke-dasharray: 4 4; stroke-width: 1.6; }
    .hover-dot { stroke: var(--surface); stroke-width: 2; }
    .crosshair { stroke: var(--gray); stroke-width: 1; }
    .hit-area { fill: transparent; cursor: crosshair; }
    .tooltip {
      position: absolute; width: 180px; pointer-events: none; z-index: 5; padding: 8px 10px; font-size: 12px;
      background: var(--surface); border: 1px solid var(--line); border-radius: 8px; box-shadow: 0 6px 20px rgba(5, 4, 61, 0.12);
    }
    .tooltip-time { font-weight: 600; margin-bottom: 6px; }
    .tooltip-row { display: grid; grid-template-columns: 14px 1fr auto; align-items: center; gap: 6px; padding: 1px 0; }
    .tooltip-value { font-weight: 600; font-variant-numeric: tabular-nums; }
  `,
})
export class TimeChart {
  /** One ISO timestamp per point, shared by every series. */
  readonly times = input.required<readonly string[]>();
  readonly series = input.required<readonly TimeSeries[]>();
  readonly formatValue = input<(value: number) => string>((value) => value.toLocaleString('en-US'));
  readonly ariaLabel = input('Chart');
  readonly bands = input<readonly TimeBand[]>([]);

  protected readonly margin = MARGIN;
  private readonly chartArea = viewChild.required<ElementRef<HTMLElement>>('chartArea');
  protected readonly width = signal(600);
  protected readonly height = signal(160);
  protected readonly hoveredIndex = signal<number | null>(null);

  protected readonly plotWidth = computed(() => Math.max(100, this.width() - MARGIN.left - MARGIN.right));
  protected readonly plotHeight = computed(() => Math.max(60, this.height() - MARGIN.top - MARGIN.bottom));

  private readonly yScale = computed(() => {
    const largest = Math.max(1, ...this.series().flatMap((line) => line.values));
    const wantedTicks = Math.max(2, Math.min(5, Math.floor(this.plotHeight() / GRIDLINE_SPACING)));
    const step = niceStep(largest / wantedTicks);
    return { step, maximum: Math.ceil((largest * 1.05) / step) * step };
  });

  protected readonly yTicks = computed(() => {
    const { step, maximum } = this.yScale();
    const ticks = [];
    for (let value = 0; value <= maximum + step / 2; value += step) {
      ticks.push({ value, y: this.yFor(value), label: this.formatValue()(value) });
    }
    return ticks;
  });

  protected readonly dayTicks = computed(() => {
    const times = this.times();
    const dayStarts = times
      .map((time, index) => ({ time, index }))
      .filter(({ time }, index) => index > 0 && new Date(time).toDateString() !== new Date(times[index - 1]!).toDateString());
    const everyNth = Math.max(1, Math.ceil((dayStarts.length * DAY_LABEL_WIDTH) / this.plotWidth()));
    return dayStarts
      .filter((_dayStart, position) => position % everyNth === 0)
      .map(({ time, index }) => ({ x: this.xFor(index), label: formatShortDate(time) }));
  });

  /** At least 6px wide, so a one-hour outage still shows on a month-long chart. */
  protected readonly bandRects = computed(() =>
    this.bands().map((band) => {
      const x = this.xFor(band.startIndex);
      const width = Math.max(6, this.xFor(band.endIndex + 1) - x);
      return { x: Math.min(x, this.plotWidth() - width), width, label: band.label };
    }),
  );

  protected readonly paths = computed(() =>
    this.series().map((line) => ({
      ...line,
      path: line.values.map((value, index) => `${index === 0 ? 'M' : 'L'}${this.xFor(index).toFixed(1)},${this.yFor(value).toFixed(1)}`).join(''),
    })),
  );

  protected readonly hovered = computed(() => {
    const index = this.hoveredIndex();
    const time = index === null ? undefined : this.times()[index];
    if (index === null || !time) return null;
    const x = this.xFor(index);
    return {
      x,
      time: new Date(time).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
      rows: this.series().map((line) => ({
        ...line,
        y: this.yFor(line.values[index] ?? 0),
        text: this.formatValue()(line.values[index] ?? 0),
      })),
      tooltipLeft: x + MARGIN.left > this.width() - 200 ? x + MARGIN.left - 192 : x + MARGIN.left + 12,
    };
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const chartArea = this.chartArea().nativeElement;
      const measure = (): void => {
        this.width.set(Math.round(chartArea.clientWidth));
        this.height.set(Math.round(chartArea.clientHeight));
      };
      measure();
      const resizeObserver = new ResizeObserver(measure);
      resizeObserver.observe(chartArea);
      destroyRef.onDestroy(() => resizeObserver.disconnect());
    });
  }

  protected onPointerMove(event: PointerEvent): void {
    const plot = (event.currentTarget as SVGRectElement).getBoundingClientRect();
    const lastIndex = this.times().length - 1;
    const fraction = (event.clientX - plot.left) / plot.width;
    this.hoveredIndex.set(Math.min(lastIndex, Math.max(0, Math.round(fraction * lastIndex))));
  }

  private xFor(index: number): number {
    return (index / Math.max(1, this.times().length - 1)) * this.plotWidth();
  }

  private yFor(value: number): number {
    return this.plotHeight() - (value / this.yScale().maximum) * this.plotHeight();
  }
}

/** The nearest 1, 2 or 5 times a power of ten. */
function niceStep(roughStep: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, roughStep)));
  return [1, 2, 5, 10]
    .map((factor) => factor * magnitude)
    .reduce((best, candidate) => (Math.abs(candidate - roughStep) < Math.abs(best - roughStep) ? candidate : best));
}
