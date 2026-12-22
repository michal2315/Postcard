import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import type { AppScope } from '@postcard/shared';
import { filter, map } from 'rxjs';
import { NO_APPS_THEME, type AppTheme } from './app-themes';
import { MyApps } from './my-apps';

/**
 * Which app (or all of them) the user is looking at.
 *
 * The selection lives in the url as `?app=summer`, so links and refreshes
 * keep it. While it changes, the theme colours on the page change with it.
 */
@Injectable({ providedIn: 'root' })
export class AppScopeState {
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly myApps = inject(MyApps);

  /**
   * `?app=` from the url. Starts from the address bar itself: the router only reads the url
   * after the first navigation, and until then it would report "no app" and flash the
   * all-apps theme on every refresh.
   */
  private readonly appQueryParameter = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.routerState.snapshot.root.queryParamMap.get('app')),
    ),
    { initialValue: new URLSearchParams(this.document.defaultView?.location.search ?? '').get('app') },
  );

  /** The app in the url if the user can see it, otherwise the first one in their menu. */
  private readonly selectedEntry = computed(() => {
    const entries = this.myApps.menuEntries();
    return entries.find((entry) => entry.appScope === this.appQueryParameter()) ?? entries[0];
  });

  /** `none` for someone who isn't in any team. It's no app's id, so nothing shows. */
  readonly selectedScope = computed<AppScope>(() => this.selectedEntry()?.appScope ?? 'none');
  readonly selectedTheme = computed<AppTheme>(() => this.selectedEntry()?.theme ?? NO_APPS_THEME);
  readonly isShowingSeveralApps = computed(() => this.selectedEntry()?.isTeam ?? false);

  constructor() {
    effect(() => this.applyThemeColours(this.selectedTheme()));
  }

  selectScope(appScope: AppScope): void {
    void this.router.navigate([], {
      queryParams: { app: appScope === this.myApps.menuEntries()[0]?.appScope ? null : appScope },
      queryParamsHandling: 'merge',
    });
  }

  private applyThemeColours(theme: AppTheme): void {
    const rootStyle = this.document.documentElement.style;
    rootStyle.setProperty('--theme-gradient-start', theme.gradientStart);
    rootStyle.setProperty('--theme-gradient-end', theme.gradientEnd);
    rootStyle.setProperty('--theme-accent', theme.accent);
    rootStyle.setProperty('--theme-accent-soft', theme.accentSoft);
    this.document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.setAttribute('href', theme.logoPath);
    this.document.title = `${theme.displayName} · Postcard`;
  }
}
