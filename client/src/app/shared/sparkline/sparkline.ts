import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** A tiny bar chart of daily counts, oldest first. Days with nothing leave just the baseline. */
@Component({
  selector: 'pc-sparkline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (bar of bars(); track $index) {
      <span class="bar" [class.empty]="bar === 0" [style.height.%]="bar"></span>
    }
  `,
  host: { '[attr.title]': 'title()', role: 'img', '[attr.aria-label]': 'title()' },
  styles: `
    :host { display: inline-flex; align-items: flex-end; gap: 1px; height: 16px; width: 58px; flex: none; border-bottom: 1px solid var(--line); }
    .bar { flex: 1; min-height: 2px; border-radius: 1.5px 1.5px 0 0; background: var(--navy); opacity: 0.55; }
    .bar.empty { visibility: hidden; }
  `,
})
export class Sparkline {
  readonly counts = input.required<readonly number[]>();
  /** What the counts are, for the hover text. */
  readonly label = input('in the last 14 days');

  protected readonly bars = computed(() => {
    const largest = Math.max(1, ...this.counts());
    return this.counts().map((count) => (count === 0 ? 0 : Math.max(14, (count / largest) * 100)));
  });

  protected readonly title = computed(() => `${this.counts().reduce((sum, count) => sum + count, 0)} ${this.label()}`);
}
