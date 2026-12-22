import { computed, inject, Injectable } from '@angular/core';
import type { AppScope, ManagedApp, Team } from '@postcard/shared';
import { AdminDirectory } from '../admin/admin-directory';
import { CurrentUserState } from '../auth/current-user';
import { APP_THEMES, themeForApp, themeForTeam, type AppTheme } from './app-themes';

/** A line in the app menu: a team (all of its apps together) or one app. */
export interface AppMenuEntry {
  appScope: AppScope;
  theme: AppTheme;
  isTeam: boolean;
}

/** Tavor is the team Postcard was made for. Its scope is `all`, and it comes first. */
const HOME_TEAM_ID = 'tavor';

/** Shown when the teams can't be loaded, so Tavor can still read its feedback. */
const TAVOR_ENTRIES: readonly AppMenuEntry[] = Object.entries(APP_THEMES).map(([appScope, theme]) => ({
  appScope,
  theme,
  isTeam: appScope === 'all',
}));

/** The teams and apps the user can look at: those of the teams whose AD group they're in. Admins see them all. */
@Injectable({ providedIn: 'root' })
export class MyApps {
  private readonly directory = inject(AdminDirectory);
  private readonly currentUserState = inject(CurrentUserState);

  readonly teams = computed<Team[]>(() =>
    this.currentUserState.isAdmin()
      ? this.directory.teams()
      : this.directory.teams().filter((team) => this.currentUserState.isInGroup(team.adGroup)),
  );

  readonly apps = computed<ManagedApp[]>(() => {
    const teamIds = new Set(this.teams().map((team) => team.id));
    return this.directory.apps().filter((app) => teamIds.has(app.ownerTeamId));
  });

  /** Teams first, then apps. Tavor and its apps lead each part. */
  readonly menuEntries = computed<readonly AppMenuEntry[]>(() => {
    if (!this.directory.isLoaded()) {
      return TAVOR_ENTRIES;
    }
    const teams = this.teams().map((team) => ({
      appScope: team.id === HOME_TEAM_ID ? 'all' : `team:${team.id}`,
      theme: themeForTeam(team, this.apps().filter((app) => app.ownerTeamId === team.id)),
      isTeam: true,
      isHome: team.id === HOME_TEAM_ID,
    }));
    const apps = this.apps().map((app) => ({
      appScope: app.id,
      theme: themeForApp(app),
      isTeam: false,
      isHome: app.ownerTeamId === HOME_TEAM_ID,
    }));
    const homeFirst = (first: { isHome: boolean }, second: { isHome: boolean }): number => Number(second.isHome) - Number(first.isHome);
    return [...teams.sort(homeFirst), ...apps.sort(homeFirst)];
  });
}
