import { NgTemplateOutlet } from '@angular/common';
import type { JiraOption, TeamJiraSettings } from '@postcard/shared';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AdminDirectory } from '../../core/admin/admin-directory';
import type { ManagedApp, Team } from '../../core/admin/admin-models';
import { JiraApi } from '../../core/api/jira-api';
import { CurrentUserState, MOCK_USERS } from '../../core/auth/current-user';
import { Autocomplete } from '../../shared/autocomplete/autocomplete';
import { Icon } from '../../shared/icon/icon';
import { teamErrorMessage, SaveError } from '../../shared/save-error/save-error';
import { AppCard } from './app-card/app-card';

type AdminTab = 'apps' | 'teams' | 'admins';

const NO_JIRA: TeamJiraSettings = { projectKey: null, feedbackBoard: null, errorsBoard: null };

const NEW_APP: ManagedApp = { id: '', name: '', ownerTeamId: '', url: '', logoPath: null, colour: '#3b3bb3', extraPages: [] };

/**
 * The apps Postcard tracks and the teams that own them. Everyone sees their own teams' apps;
 * only admins see every team and can create and edit. Teams, with their Jira project and boards,
 * are saved on the server; apps and admins are still mock data in the browser.
 */
@Component({
  selector: 'pc-admin-page',
  imports: [Autocomplete, Icon, AppCard, NgTemplateOutlet, SaveError],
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
  protected readonly teamDraft = signal<Omit<Team, 'id'>>({ name: '', adGroup: '', jira: NO_JIRA });
  protected readonly isSavingTeam = signal(false);
  protected readonly teamError = signal<string | null>(null);

  private readonly jiraApi = inject(JiraApi);
  protected readonly findProjects = (text: string) => this.jiraApi.findProjects(text);
  protected readonly findBoards = (text: string) => this.jiraApi.findBoards(this.teamDraft().jira.projectKey!, text);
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

  protected boardNames(team: Team): string {
    return [team.jira.feedbackBoard?.name, team.jira.errorsBoard?.name].filter(Boolean).join(', ') || 'No boards';
  }

  protected boardValue(board: TeamJiraSettings['feedbackBoard']): string | null {
    return board ? String(board.id) : null;
  }

  protected editTeam(team: Team | null): void {
    this.editingTeamId.set(team?.id ?? 'new');
    this.teamDraft.set({ name: team?.name ?? '', adGroup: team?.adGroup ?? '', jira: team?.jira ?? NO_JIRA });
    this.teamError.set(null);
  }

  protected updateTeamDraft(change: Partial<Omit<Team, 'id'>>): void {
    this.teamDraft.update((draft) => ({ ...draft, ...change }));
  }

  /** Boards belong to a project, so another project starts without any. */
  protected setProject(projectKey: string | null): void {
    this.updateTeamDraft({ jira: { ...NO_JIRA, projectKey } });
  }

  protected setBoard(board: 'feedbackBoard' | 'errorsBoard', option: JiraOption | null): void {
    this.updateTeamDraft({ jira: { ...this.teamDraft().jira, [board]: option ? { id: Number(option.value), name: option.label } : null } });
  }

  protected async saveTeam(): Promise<void> {
    const teamId = this.editingTeamId();
    if (!teamId || !this.canSaveTeam() || this.isSavingTeam()) {
      return;
    }
    const draft = this.teamDraft();
    const values = { name: draft.name.trim(), adGroup: draft.adGroup.trim(), jira: draft.jira };
    await this.changeTeams(() => (teamId === 'new' ? this.directory.addTeam(values) : this.directory.saveTeam({ id: teamId, ...values })));
  }

  protected async removeTeam(teamId: string): Promise<void> {
    await this.changeTeams(() => this.directory.removeTeam(teamId));
  }

  /** Closes the form when it worked, and keeps it open with the reason when it didn't. */
  private async changeTeams(change: () => Promise<void>): Promise<void> {
    this.isSavingTeam.set(true);
    this.teamError.set(null);
    try {
      await change();
      this.editingTeamId.set(null);
    } catch (error) {
      this.teamError.set(teamErrorMessage(error));
    } finally {
      this.isSavingTeam.set(false);
    }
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
