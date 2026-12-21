import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AdminDirectory } from '../../core/admin/admin-directory';
import type { ManagedApp, Team } from '../../core/admin/admin-models';
import { CurrentUserState, MOCK_USERS } from '../../core/auth/current-user';
import { Icon } from '../../shared/icon/icon';
import { AppCard } from './app-card/app-card';

type AdminTab = 'apps' | 'teams' | 'admins';

const NEW_APP: ManagedApp = { id: '', name: '', ownerTeamId: '', url: '', logoPath: null, colour: '#3b3bb3', extraPages: [] };

/**
 * The apps Postcard tracks and the teams that own them. Everyone sees their own teams' apps;
 * only admins see every team and can create and edit. Client-only for now, on mock data.
 */
@Component({
  selector: 'pc-admin-page',
  imports: [Icon, AppCard, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-page.html',
  styleUrl: './admin-page.css',
})
export class AdminPage {
  protected readonly directory = inject(AdminDirectory);
  protected readonly currentUserState = inject(CurrentUserState);
  protected readonly mockUsers = MOCK_USERS;
  protected readonly newApp = NEW_APP;

  /** Admins see every team; everyone else sees the teams whose AD group they're in. */
  protected readonly visibleTeams = computed(() =>
    this.currentUserState.isAdmin()
      ? this.directory.teams()
      : this.directory.teams().filter((team) => this.currentUserState.isInGroup(team.adGroup)),
  );

  /** The apps owned by the visible teams. */
  protected readonly visibleApps = computed(() => {
    const teamIds = new Set(this.visibleTeams().map((team) => team.id));
    return this.directory.apps().filter((app) => teamIds.has(app.ownerTeamId));
  });

  /** Only admins create and edit teams and apps; everyone else sees theirs read-only. */
  protected readonly canEdit = this.currentUserState.isAdmin;

  protected readonly tab = signal<AdminTab>('apps');
  protected readonly tabs = computed(() => [
    { value: 'apps' as const, label: 'Apps', count: this.visibleApps().length },
    { value: 'teams' as const, label: 'Teams', count: this.visibleTeams().length },
    ...(this.canEdit() ? [{ value: 'admins' as const, label: 'Admins', count: this.directory.adminUsernames().length }] : []),
  ]);

  protected readonly adminDraft = signal('');

  protected readonly isAddingApp = signal(false);

  /** The team being edited (or `new`), and its form values. */
  protected readonly editingTeamId = signal<string | null>(null);
  protected readonly teamDraft = signal<Omit<Team, 'id'>>({ name: '', adGroup: '' });
  protected readonly canSaveTeam = computed(() => !!this.teamDraft().name.trim() && !!this.teamDraft().adGroup.trim());

  protected readonly appsByTeam = computed(() => {
    const appsByTeam = new Map<string, ManagedApp[]>();
    for (const app of this.directory.apps()) {
      appsByTeam.set(app.ownerTeamId, [...(appsByTeam.get(app.ownerTeamId) ?? []), app]);
    }
    return appsByTeam;
  });

  protected teamApps(teamId: string): ManagedApp[] {
    return this.appsByTeam().get(teamId) ?? [];
  }

  protected addApp(app: ManagedApp): void {
    const { id: _unusedId, ...newApp } = app;
    this.directory.addApp(newApp);
    this.isAddingApp.set(false);
  }

  protected editTeam(team: Team | null): void {
    this.editingTeamId.set(team?.id ?? 'new');
    this.teamDraft.set({ name: team?.name ?? '', adGroup: team?.adGroup ?? '' });
  }

  protected updateTeamDraft(change: Partial<Omit<Team, 'id'>>): void {
    this.teamDraft.update((draft) => ({ ...draft, ...change }));
  }

  protected saveTeam(): void {
    const teamId = this.editingTeamId();
    if (!teamId || !this.canSaveTeam()) {
      return;
    }
    const values = { name: this.teamDraft().name.trim(), adGroup: this.teamDraft().adGroup.trim() };
    if (teamId === 'new') {
      this.directory.addTeam(values);
    } else {
      this.directory.saveTeam({ id: teamId, ...values });
    }
    this.editingTeamId.set(null);
  }

  protected removeTeam(teamId: string): void {
    this.directory.removeTeam(teamId);
    this.editingTeamId.set(null);
  }

  protected addAdmin(): void {
    this.directory.addAdmin(this.adminDraft());
    this.adminDraft.set('');
  }

  protected switchMockUser(username: string): void {
    this.isAddingApp.set(false);
    this.editingTeamId.set(null);
    this.currentUserState.switchMockUser(username);
    if (!this.canEdit() && this.tab() === 'admins') {
      this.tab.set('apps');
    }
  }

  protected valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}
