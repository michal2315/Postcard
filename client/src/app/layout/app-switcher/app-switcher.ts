import { ChangeDetectionStrategy, Component, type ElementRef, inject, signal, viewChild } from '@angular/core';
import type { AppScope } from '@postcard/shared';
import { AppScopeState } from '../../core/app-scope/app-scope-state';
import { APP_SCOPE_ORDER, APP_THEMES } from '../../core/app-scope/app-themes';
import { setColourRevealOrigin } from '../../core/transitions/page-transitions';
import { FlyingLogo } from '../../easter-eggs/flying-logo/flying-logo';
import { CloseOnOutsideClick } from '../../shared/close-on-outside-click';
import { Icon } from '../../shared/icon/icon';
import { RouterLink } from '@angular/router';

/** "[logo] Postcards from [app]" in the header. The app name opens a menu to switch apps. */
@Component({
  selector: 'pc-app-switcher',
  imports: [Icon, CloseOnOutsideClick, FlyingLogo, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app-switcher.html',
  styleUrl: './app-switcher.css',
})
export class AppSwitcher {
  protected readonly appScopeState = inject(AppScopeState);
  protected readonly isOpen = signal(false);
  private readonly appButton = viewChild.required<ElementRef<HTMLButtonElement>>('appButton');

  /** Teams come first and carry a team icon, so they read differently from single apps. Today the only team is Tavor (`all`). */
  protected readonly menuEntries = APP_SCOPE_ORDER.map((appScope) => ({
    appScope,
    theme: APP_THEMES[appScope],
    isTeam: appScope === 'all',
  }));

  protected choose(appScope: AppScope): void {
    this.isOpen.set(false);
    // The new app's colours spread out from the app name button.
    setColourRevealOrigin(this.appButton().nativeElement);
    this.appScopeState.selectScope(appScope);
  }
}
