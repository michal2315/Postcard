import { HttpClient, httpResource } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { ManagedApp, Team } from '@postcard/shared';
import { MOCK_ADMIN_USERNAMES } from './admin-mock-data';

/**
 * Teams, apps and Postcard admins. Teams and apps are in the server's database; admins are held in the
 * browser until they have a backend too, so changes to them last until the page is reloaded.
 */
@Injectable({ providedIn: 'root' })
export class AdminDirectory {
  private readonly httpClient = inject(HttpClient);
  private readonly teamsResource = httpResource<Team[]>(() => '/api/teams');
  private readonly appsResource = httpResource<ManagedApp[]>(() => '/api/apps');

  readonly teams = computed(() => (this.teamsResource.hasValue() ? this.teamsResource.value() : []));
  readonly couldNotLoadTeams = computed(() => this.teamsResource.error() !== undefined);
  readonly apps = computed(() => (this.appsResource.hasValue() ? this.appsResource.value() : []));
  readonly couldNotLoadApps = computed(() => this.appsResource.error() !== undefined);
  readonly isLoaded = computed(() => this.teamsResource.hasValue() && this.appsResource.hasValue());
  /** Both have loaded or failed. */
  readonly isSettled = computed(() => (this.teamsResource.hasValue() || this.couldNotLoadTeams()) && (this.appsResource.hasValue() || this.couldNotLoadApps()));

  private readonly adminUsernamesSignal = signal<string[]>([...MOCK_ADMIN_USERNAMES]);
  /** Usernames of the people who can create and edit teams and apps. They also see every team. */
  readonly adminUsernames = this.adminUsernamesSignal.asReadonly();

  addAdmin(username: string): void {
    const normalised = username.trim().toLowerCase();
    if (normalised && !this.adminUsernamesSignal().includes(normalised)) {
      this.adminUsernamesSignal.update((usernames) => [...usernames, normalised]);
    }
  }

  /** The last admin can't be removed, or nobody could edit anything. (The page also stops admins removing themselves.) */
  removeAdmin(username: string): void {
    if (this.adminUsernamesSignal().length > 1) {
      this.adminUsernamesSignal.update((usernames) => usernames.filter((existing) => existing !== username));
    }
  }

  async addTeam(team: Omit<Team, 'id'>): Promise<void> {
    await firstValueFrom(this.httpClient.post<Team>('/api/teams', team));
    this.teamsResource.reload();
  }

  async saveTeam(changedTeam: Team): Promise<void> {
    const saved = await firstValueFrom(this.httpClient.put<Team>(`/api/teams/${encodeURIComponent(changedTeam.id)}`, changedTeam));
    this.teamsResource.update((teams) => teams?.map((team) => (team.id === saved.id ? saved : team)));
  }

  /** Only a team that owns no apps can be removed: move its apps first. */
  async removeTeam(teamId: string): Promise<void> {
    if (this.apps().some((app) => app.ownerTeamId === teamId)) {
      return;
    }
    await firstValueFrom(this.httpClient.delete(`/api/teams/${encodeURIComponent(teamId)}`));
    this.teamsResource.reload();
  }

  async addApp(app: Omit<ManagedApp, 'id'>): Promise<void> {
    const saved = await firstValueFrom(this.httpClient.post<ManagedApp>('/api/apps', app));
    this.appsResource.update((apps) => [...(apps ?? []), saved].sort((first, second) => first.name.localeCompare(second.name)));
  }

  async saveApp(changedApp: ManagedApp): Promise<void> {
    const saved = await firstValueFrom(this.httpClient.put<ManagedApp>(`/api/apps/${encodeURIComponent(changedApp.id)}`, changedApp));
    this.appsResource.update((apps) => apps?.map((app) => (app.id === saved.id ? saved : app)));
  }

  async removeApp(appId: string): Promise<void> {
    await firstValueFrom(this.httpClient.delete(`/api/apps/${encodeURIComponent(appId)}`));
    this.appsResource.update((apps) => apps?.filter((app) => app.id !== appId));
  }
}
