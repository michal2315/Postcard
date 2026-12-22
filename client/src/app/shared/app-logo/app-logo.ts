import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { ManagedApp } from '@postcard/shared';
import { drawAppLogo } from '../../core/logos/logo-drawing';

/** An app's logo: the one it uploaded, or else its postcard in its colour. */
@Component({
  selector: 'pc-app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<img [src]="imageUrl()" alt="" [width]="size()" [height]="size()" />`,
  styles: `
    :host { display: inline-flex; flex: none; }
    img { border-radius: 22%; }
  `,
})
export class AppLogo {
  readonly app = input.required<Pick<ManagedApp, 'logoPath' | 'sceneId' | 'colour'>>();
  readonly size = input(36);

  protected readonly imageUrl = computed(() => this.app().logoPath ?? drawAppLogo(this.app().sceneId, this.app().colour));
}
