import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { RankedItem } from '@postcard/shared';
import { Icon } from '../../../shared/icon/icon';

/** A compact list of who sent the most feedback. The top reporter gets a crown. */
@Component({
  selector: 'pc-top-reporters',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="reporters">
      @for (reporter of reporters(); track reporter.label; let isFirst = $first) {
        <li [class.first]="isFirst">
          <span class="badge-slot">
            @if (isFirst) {
              <pc-icon name="crown" [size]="14" class="crown" />
            }
          </span>
          <span class="name" [title]="reporter.label">{{ reporter.label }}</span>
          <span class="count">{{ reporter.count }}</span>
        </li>
      } @empty {
        <li class="muted">Nothing yet.</li>
      }
    </ol>
  `,
  styles: `
    .reporters { list-style: none; margin: 0; padding: 0; font-size: 12px; }
    li { display: grid; grid-template-columns: 16px minmax(0, 1fr) auto; align-items: center; gap: 6px; padding: 3px 0; }
    li + li { border-top: 1px solid var(--line); }
    .badge-slot { display: inline-flex; }
    .crown { color: #d99a00; }
    .first .name { font-weight: 600; }
    .name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .count { color: var(--gray); font-variant-numeric: tabular-nums; }
  `,
})
export class TopReporters {
  readonly reporters = input.required<readonly RankedItem[]>();
}
