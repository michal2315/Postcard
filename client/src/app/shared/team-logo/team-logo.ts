import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { ManagedApp } from '@postcard/shared';
import { teamLogo } from '../../core/app-scope/app-themes';

/** A team's logo: a postcard with a small picture for each of its apps, in the apps' colours. */
@Component({
  selector: 'pc-team-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<img [src]="imageUrl()" alt="" [width]="size()" [height]="size()" />`,
  styles: `
    :host { display: inline-flex; flex: none; }
    img { border-radius: 22%; }
  `,
})
export class TeamLogo {
  readonly teamId = input.required<string>();
  readonly apps = input.required<readonly ManagedApp[]>();
  readonly size = input(44);

  protected readonly imageUrl = computed(() => teamLogo(this.teamId(), this.apps()));
}
