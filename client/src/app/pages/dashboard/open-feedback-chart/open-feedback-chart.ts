import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  input,
  signal,
  viewChild,
  afterNextRender,
} from '@angular/core';
import type { FeedbackKind, HourlyOpenFeedback } from '@postcard/shared';
import { BusRide } from '../../../easter-eggs/bus-ride/bus-ride';
import type { RoadPoint } from '../../../easter-eggs/bus-ride/bus-route';
import { prefersReducedMotion } from '../../../easter-eggs/prefers-reduced-motion';
import { FEEDBACK_KIND_OPTIONS } from '../../../shared/labels';
import { formatShortDate } from '../../../shared/time-formatting';

const MARGIN = { top: 10, right: 104, bottom: 26, left: 36 };
/** The chart never gets shorter than this, however little room is left. */
const MINIMUM_HEIGHT = 160;
/** End labels closer than this get pushed apart, with a leader line back to their line. */
const LABEL_SPACING = 15;
/** Day labels need roughly this much room each. */
const DAY_LABEL_WIDTH = 46;
/** Gridlines need roughly this much room each. */
const GRIDLINE_SPACING = 44;

interface Series {
  kind: FeedbackKind;
  label: string;
  color: string;
}

/**
 * How many feedback items were open over the picked range, one line per kind.
 * Counted per hour so the lines move as items come in and get done; labelled per day.
 * Fills the space its container gives it, and its y axis fits the data shown.
 * Plain SVG, no chart library.
 */
@Component({
  selector: 'pc-open-feedback-chart',
  imports: [BusRide],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './open-feedback-chart.html',
  styleUrl: './open-feedback-chart.css',
})
export class OpenFeedbackChart {
  readonly points = input.required<HourlyOpenFeedback[]>();

  protected readonly margin = MARGIN;
  protected readonly series: readonly Series[] = FEEDBACK_KIND_OPTIONS.map((option) => ({
    kind: option.value,
    label: option.label,
    color: option.color,
  }));

  private readonly chartArea = viewChild.required<ElementRef<HTMLElement>>('chartArea');
  protected readonly width = signal(800);
  protected readonly height = signal(260);
  protected readonly hoveredIndex = signal<number | null>(null);

  protected readonly plotWidth = computed(() => Math.max(100, this.width() - MARGIN.left - MARGIN.right));
  protected readonly plotHeight = computed(() => this.height() - MARGIN.top - MARGIN.bottom);

  /** A round step and top for the y axis, close above the largest value shown. */
  private readonly yScale = computed(() => {
    const largest = Math.max(1, ...this.points().flatMap((point) => Object.values(point.counts)));
    const wantedTicks = Math.max(2, Math.min(6, Math.floor(this.plotHeight() / GRIDLINE_SPACING)));
    const step = niceStep(largest / wantedTicks);
    // A little headroom so the highest line doesn't touch the top.
    const maximum = Math.ceil((largest * 1.04) / step) * step;
    return { step, maximum };
  });

  protected readonly yTicks = computed(() => {
    const { step, maximum } = this.yScale();
    const ticks = [];
    for (let value = 0; value <= maximum; value += step) {
      ticks.push({ value, y: this.yFor(value) });
    }
    return ticks;
  });

  /** One label per day (at its first point), thinned out when the chart is narrow or the range is long. */
  protected readonly dayTicks = computed(() => {
    const points = this.points();
    const dayStarts = points
      .map((point, index) => ({ point, index }))
      .filter(({ point }, index) => index > 0 && new Date(point.hour).toDateString() !== new Date(points[index - 1]!.hour).toDateString());
    const everyNthDay = Math.max(1, Math.ceil((dayStarts.length * DAY_LABEL_WIDTH) / this.plotWidth()));
    return dayStarts
      .filter((_dayStart, position) => position % everyNthDay === 0)
      .map(({ point, index }) => ({ x: this.xFor(index), label: formatShortDate(point.hour) }));
  });

  protected readonly lines = computed(() =>
    this.series.map((series) => ({
      ...series,
      path: this.points()
        .map((point, index) => `${index === 0 ? 'M' : 'L'}${this.xFor(index).toFixed(1)},${this.yFor(point.counts[series.kind]).toFixed(1)}`)
        .join(''),
    })),
  );

  /** Name and current count at the end of each line, nudged apart when they would overlap. */
  protected readonly endLabels = computed(() => {
    const lastPoint = this.points().at(-1);
    if (!lastPoint) {
      return [];
    }
    const lastX = this.xFor(this.points().length - 1);
    const labels = this.series
      .map((series) => {
        const lineY = this.yFor(lastPoint.counts[series.kind]);
        return { ...series, value: lastPoint.counts[series.kind], lineX: lastX, lineY, labelY: lineY };
      })
      .sort((first, second) => first.lineY - second.lineY);

    for (let index = 1; index < labels.length; index++) {
      labels[index]!.labelY = Math.max(labels[index]!.labelY, labels[index - 1]!.labelY + LABEL_SPACING);
    }
    // If the stack ran off the bottom, shift it back up.
    const overflow = labels.at(-1)!.labelY - this.plotHeight() - 4;
    if (overflow > 0) {
      for (const label of labels) {
        label.labelY -= overflow;
      }
    }
    return labels.map((label) => ({ ...label, isNudged: Math.abs(label.labelY - label.lineY) > 2 }));
  });

  protected readonly hovered = computed(() => {
    const index = this.hoveredIndex();
    const point = index === null ? undefined : this.points()[index];
    if (index === null || !point) {
      return null;
    }
    const x = this.xFor(index);
    return {
      x,
      time: formatHour(point.hour),
      total: Object.values(point.counts).reduce((sum, count) => sum + count, 0),
      rows: this.series.map((series) => ({ ...series, value: point.counts[series.kind], y: this.yFor(point.counts[series.kind]) })),
      /** Keep the tooltip inside the chart: flip it to the left of the crosshair near the right edge. */
      tooltipLeft: x + MARGIN.left > this.width() - 190 ? x + MARGIN.left - 172 : x + MARGIN.left + 12,
    };
  });

  /** Easter egg: a bus drives along the Bug line. */
  protected readonly isBusDriving = signal(false);
  protected readonly busRoad = computed<RoadPoint[]>(() =>
    this.points().map((point, index) => ({ x: this.xFor(index), y: this.yFor(point.counts.bug) })),
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const chartArea = this.chartArea().nativeElement;
      const measure = (): void => {
        this.width.set(Math.round(chartArea.clientWidth));
        this.height.set(Math.max(MINIMUM_HEIGHT, Math.round(chartArea.clientHeight)));
      };
      measure();
      const resizeObserver = new ResizeObserver(measure);
      resizeObserver.observe(chartArea);
      destroyRef.onDestroy(() => resizeObserver.disconnect());
    });
  }

  startBusRide(): void {
    if (this.points().length > 1 && !prefersReducedMotion()) {
      this.isBusDriving.set(true);
    }
  }

  protected onPointerMove(event: PointerEvent): void {
    const plot = (event.currentTarget as SVGRectElement).getBoundingClientRect();
    const fraction = (event.clientX - plot.left) / plot.width;
    const lastIndex = this.points().length - 1;
    this.hoveredIndex.set(Math.min(lastIndex, Math.max(0, Math.round(fraction * lastIndex))));
  }

  private xFor(index: number): number {
    return (index / Math.max(1, this.points().length - 1)) * this.plotWidth();
  }

  private yFor(value: number): number {
    return this.plotHeight() - (value / this.yScale().maximum) * this.plotHeight();
  }
}

/** The nearest whole 1, 2 or 5 times a power of ten: 1, 2, 5, 10, 20, 50… */
function niceStep(roughStep: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, roughStep)));
  const candidates = [1, 2, 5, 10].map((factor) => factor * magnitude);
  return candidates.reduce((best, candidate) =>
    Math.abs(candidate - roughStep) < Math.abs(best - roughStep) ? candidate : best,
  );
}

/** "Thu 17 Dec, 14:00" */
function formatHour(isoTimestamp: string): string {
  return new Date(isoTimestamp).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
