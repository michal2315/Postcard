import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { JiraBoardLinks } from '@postcard/shared';
import { AppScopeState } from '../../core/app-scope/app-scope-state';
import { Icon } from '../icon/icon';

/** Opens the team's Jira board for this page. Not there when the team hasn't set one (Admin → Teams). */
@Component({
  selector: 'pc-board-link',
  imports: [Icon],
  template: `
    @if (url(); as boardUrl) {
      <a class="button" [href]="boardUrl" target="_blank" rel="noopener" title="Open the board in Jira" aria-label="Open the board in Jira">
        <pc-icon name="external-link" [size]="16" />
      </a>
    }
  `,
  styles: `
    a { padding: 7px 9px; border-radius: 9px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BoardLink {
  readonly page = input.required<keyof JiraBoardLinks>();

  private readonly appScopeState = inject(AppScopeState);
  private readonly links = httpResource<JiraBoardLinks>(() => ({
    url: '/api/jira/board-links',
    params: { app: this.appScopeState.selectedScope() },
  }));

  protected readonly url = computed(() => (this.links.hasValue() ? this.links.value()[this.page()] : null));
}
