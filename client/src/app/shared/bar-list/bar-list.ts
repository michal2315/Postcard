import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Icon } from '../icon/icon';
import type { IconName } from '../icon/icon-paths';

export interface BarListItem {
  label: string;
  count: number;
  color?: string;
  /** A small icon before the label. */
  iconName?: IconName;
  /** Or a small picture before the label, such as an app logo. */
  imageSrc?: string;
}

/** A simple ranked list with a horizontal bar behind each count. */
@Component({
  selector: 'pc-bar-list',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (item of items(); track item.label) {
      <div class="bar-row" [class.compact]="compact()">
        <span class="bar-label" [title]="item.label">
          @if (item.imageSrc) {
            <img class="bar-image" [src]="item.imageSrc" alt="" width="16" height="16" />
          } @else if (item.iconName) {
            <pc-icon class="bar-icon" [name]="item.iconName" [size]="14" />
          }
          <span class="bar-label-text">{{ item.label }}</span>
        </span>
        <span class="bar-track">
          <span
            class="bar-fill"
            [style.width.%]="(item.count / largestCount()) * 100"
            [style.background]="item.color ?? 'var(--theme-accent)'"
          ></span>
        </span>
        <span class="bar-count">{{ item.count }}</span>
      </div>
    } @empty {
      <p class="muted">Nothing yet.</p>
    }
  `,
  styles: `
    .bar-row { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) 36px; align-items: center; gap: 10px; padding: 5px 0; }
    .bar-row.compact { padding: 3px 0; gap: 8px; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) 28px; }
    .bar-label { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 13px; }
    .bar-label-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bar-icon { color: var(--gray); }
    .bar-image { border-radius: 4px; flex: none; }
    .bar-track { height: 8px; border-radius: 4px; background: var(--background); overflow: hidden; }
    .bar-fill { display: block; height: 100%; border-radius: 4px; transition: width 0.3s ease; }
    .bar-count { text-align: right; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
  `,
})
export class BarList {
  readonly items = input.required<readonly BarListItem[]>();
  /** Tighter rows, for dashboards that must fit on one screen. */
  readonly compact = input(false);

  protected readonly largestCount = computed(() => Math.max(1, ...this.items().map((item) => item.count)));
}
