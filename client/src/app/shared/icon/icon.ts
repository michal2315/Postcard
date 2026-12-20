import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ICON_PATHS, type IconName } from './icon-paths';

/** Draws one icon from ICON_PATHS, e.g. `<pc-icon name="feedback" />`. */
@Component({
  selector: 'pc-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      viewBox="0 0 24 24"
      [attr.width]="size()"
      [attr.height]="size()"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path [attr.d]="pathData()" />
    </svg>
  `,
  styles: `:host { display: inline-flex; flex: none; }`,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(18);

  protected readonly pathData = computed(() => ICON_PATHS[this.name()]);
}
