import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { ErrorTrace, TraceSpan } from '@postcard/shared';

interface SpanRow extends TraceSpan {
  depth: number;
  leftPercent: number;
  widthPercent: number;
  color: string;
  label: string;
  /** Where the duration goes: after the bar, inside a long bar that reaches the end, or before a short one there. */
  labelPlace: 'after' | 'inside' | 'before';
}

/** "640 ms", "4.2 s", "26 s" */
export function formatMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.round(ms / 1000)} s`;
}

/** Browser and extension, our servers, and the data stores behind them: one colour each. */
function tierColor(service: string): string {
  if (service.endsWith('-web') || service.includes('extension')) return 'var(--status-in-progress)';
  if (service.endsWith('-api') || service.endsWith('-worker')) return '#7b6fd6';
  return '#3f9a8c';
}

/**
 * A trace as a waterfall: each span is a row, indented under its parent, with a bar showing
 * when it ran and for how long. Failed spans are red, with their error underneath.
 */
@Component({
  selector: 'pc-trace-waterfall',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="scale" aria-hidden="true">
      <span class="scale-label-spacer"></span>
      <span class="ticks">
        @for (tick of ticks(); track tick.percent) {
          <span class="tick" [style.left.%]="tick.percent">{{ tick.label }}</span>
        }
      </span>
    </div>
    <ol class="spans">
      @for (row of rows(); track row.id) {
        <li class="span" [class.failed]="row.status === 'error'">
          <span class="span-label" [style.padding-left.px]="row.depth * 14" [title]="row.service + ' · ' + row.operation">
            <span class="service">{{ row.service }}</span>
            <span class="operation">{{ row.operation }}</span>
          </span>
          <span class="track">
            @for (tick of ticks(); track tick.percent) {
              <span class="gridline" [style.left.%]="tick.percent"></span>
            }
            <span class="bar" [style.left.%]="row.leftPercent" [style.width.%]="row.widthPercent" [style.background]="row.color" [title]="row.operation + ' · ' + row.label + ' (starts at ' + formatMs(row.startMs) + ')'"></span>
            @if (row.labelPlace === 'inside') {
              <span class="duration inside" [style.right.%]="100 - row.leftPercent - row.widthPercent">{{ row.label }}</span>
            } @else if (row.labelPlace === 'before') {
              <span class="duration before" [style.right.%]="100 - row.leftPercent">{{ row.label }}</span>
            } @else {
              <span class="duration" [style.left.%]="row.leftPercent + row.widthPercent">{{ row.label }}</span>
            }
          </span>
          @if (row.detail) {
            <span class="span-error" [style.padding-left.px]="row.depth * 14">{{ row.detail }}</span>
          }
        </li>
      }
    </ol>
    <div class="legend">
      <span><i style="background: var(--status-in-progress)"></i>Browser / extension</span>
      <span><i style="background: #7b6fd6"></i>Our servers</span>
      <span><i style="background: #3f9a8c"></i>Databases and caches</span>
      <span><i style="background: var(--kind-bug)"></i>Failed</span>
    </div>
  `,
  styles: `
    :host { display: block; font-size: 12px; }
    .scale, .span { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); column-gap: 12px; }
    .ticks { position: relative; height: 16px; }
    .tick { position: absolute; transform: translateX(-50%); color: var(--gray); font-size: 11px; white-space: nowrap; }
    .tick:first-child { transform: none; }
    .tick:last-child { transform: translateX(-100%); }
    .spans { list-style: none; margin: 0; padding: 0; }
    .span { align-items: center; padding: 4px 0; border-top: 1px solid var(--line); }
    .span-label { display: flex; flex-direction: column; min-width: 0; }
    .service { font-size: 11px; color: var(--gray); }
    .operation { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-family: ui-monospace, Consolas, monospace; font-size: 12px; }
    .track { position: relative; height: 18px; }
    .gridline { position: absolute; top: -4px; bottom: -4px; border-left: 1px solid var(--line); }
    .bar { position: absolute; top: 3px; height: 12px; border-radius: 3px; min-width: 2px; opacity: 0.85; }
    .span.failed .bar { background: var(--kind-bug) !important; opacity: 1; }
    .duration { position: absolute; top: 1px; padding-left: 6px; color: var(--gray); font-size: 11px; white-space: nowrap; }
    .duration.before { padding: 0 6px 0 0; }
    .duration.inside { top: 3px; padding: 0 6px 0 0; color: #fff; font-size: 10px; line-height: 12px; }
    .legend { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 10px; color: var(--gray); font-size: 11px; }
    .legend span { display: inline-flex; align-items: center; gap: 5px; }
    .legend i { width: 10px; height: 10px; border-radius: 3px; }
    .span-error { grid-column: 1 / -1; color: var(--kind-bug); font-size: 12px; margin-top: 2px; overflow-wrap: anywhere; }
  `,
})
export class TraceWaterfall {
  readonly trace = input.required<ErrorTrace>();
  protected readonly formatMs = formatMs;

  protected readonly rows = computed<SpanRow[]>(() => {
    const { spans, totalMs } = this.trace();
    const depthById = new Map<string, number>();
    return spans.map((span) => {
      const depth = span.parentId ? (depthById.get(span.parentId) ?? 0) + 1 : 0;
      depthById.set(span.id, depth);
      const leftPercent = (span.startMs / totalMs) * 100;
      const widthPercent = Math.min(Math.max((span.durationMs / totalMs) * 100, 0.3), 100 - leftPercent);
      return {
        ...span,
        depth,
        leftPercent,
        widthPercent,
        color: tierColor(span.service),
        label: formatMs(span.durationMs),
        labelPlace: leftPercent + widthPercent <= 85 ? 'after' : widthPercent > 12 ? 'inside' : 'before',
      };
    });
  });

  protected readonly ticks = computed(() =>
    [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({ percent: fraction * 100, label: formatMs(fraction * this.trace().totalMs) })),
  );
}
