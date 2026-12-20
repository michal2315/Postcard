import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { TrackedAppId } from '@postcard/shared';
import { APP_THEMES } from '../../core/app-scope/app-themes';

/** A tiny logo + app name, shown on rows when looking at all apps at once. */
@Component({
  selector: 'pc-app-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <img [src]="theme().logoPath" alt="" width="16" height="16" />
    {{ theme().displayName }}
  `,
  styles: `
    :host { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; color: var(--gray); white-space: nowrap; }
    img { border-radius: 4px; }
  `,
})
export class AppTag {
  readonly appId = input.required<TrackedAppId>();

  protected readonly theme = computed(() => APP_THEMES[this.appId()]);
}
