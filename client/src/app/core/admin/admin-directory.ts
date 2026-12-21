import { Injectable, signal } from '@angular/core';
import { MOCK_ADMIN_USERNAMES, MOCK_APPS, MOCK_TEAMS } from './admin-mock-data';
import type { ManagedApp, Team } from './admin-models';

/**
 * Teams, apps and Postcard admins, held in the browser until there is a backend (the database's collections).
 * Changes last until the page is reloaded.
 */
@Injectable({ providedIn: 'root' })
export class AdminDirectory {
  private readonly teamsSignal = signal<Team[]>(structuredClone(MOCK_TEAMS));
  private readonly appsSignal = signal<ManagedApp[]>(structuredClone(MOCK_APPS));

  readonly teams = this.teamsSignal.asReadonly();
  readonly apps = this.appsSignal.asReadonly();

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

  addTeam(team: Omit<Team, 'id'>): void {
    this.teamsSignal.update((teams) => [...teams, { ...team, id: uniqueId(team.name, teams) }]);
  }

  saveTeam(changedTeam: Team): void {
    this.teamsSignal.update((teams) => teams.map((team) => (team.id === changedTeam.id ? changedTeam : team)));
  }

  /** Only a team that owns no apps can be removed: move its apps first. */
  removeTeam(teamId: string): void {
    if (this.appsSignal().some((app) => app.ownerTeamId === teamId)) {
      return;
    }
    this.teamsSignal.update((teams) => teams.filter((team) => team.id !== teamId));
  }

  addApp(app: Omit<ManagedApp, 'id'>): void {
    this.appsSignal.update((apps) => [...apps, { ...app, id: uniqueId(app.name, apps) }]);
  }

  saveApp(changedApp: ManagedApp): void {
    this.appsSignal.update((apps) => apps.map((app) => (app.id === changedApp.id ? changedApp : app)));
  }

  removeApp(appId: string): void {
    this.appsSignal.update((apps) => apps.filter((app) => app.id !== appId));
  }
}

/** A url-safe id from a name, with a number added if it's taken. */
function uniqueId(name: string, existing: readonly { id: string }[]): string {
  const base = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
  let id = base;
  for (let suffix = 2; existing.some((item) => item.id === id); suffix++) {
    id = `${base}-${suffix}`;
  }
  return id;
}
