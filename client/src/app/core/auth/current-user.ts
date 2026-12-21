import { computed, inject, Injectable, signal } from '@angular/core';
import { AdminDirectory } from '../admin/admin-directory';

/** Who is logged in. On the internal network ADFS sends the username and AD groups at login. */
export interface CurrentUser {
  username: string;
  fullName: string;
  adGroups: readonly string[];
}

/** Made-up users to switch between until there is a real login. */
export const MOCK_USERS: readonly CurrentUser[] = [
  { username: 'nlevi', fullName: 'Noa Levi (Tavor + Atlas)', adGroups: ['Team-Tavor', 'Team-Atlas'] },
  { username: 'tavraham', fullName: 'Tal Avraham (Harbor)', adGroups: ['Team-Harbor'] },
  { username: 'rshapiro', fullName: 'Roni Shapiro (admin)', adGroups: [] },
];

/**
 * The logged-in user. A mock for now: replace with the user from the ADFS login
 * (the server should hand it over, e.g. from `/api/me`).
 */
@Injectable({ providedIn: 'root' })
export class CurrentUserState {
  private readonly adminDirectory = inject(AdminDirectory);
  private readonly userSignal = signal<CurrentUser>(MOCK_USERS[0]);

  readonly user = this.userSignal.asReadonly();
  /** Admins are a list of usernames kept by Postcard, not an AD group. */
  readonly isAdmin = computed(() => this.adminDirectory.adminUsernames().includes(this.userSignal().username));

  isInGroup(adGroup: string): boolean {
    return this.userSignal().adGroups.includes(adGroup);
  }

  /** Mock only: switch to another made-up user. */
  switchMockUser(username: string): void {
    const user = MOCK_USERS.find((mockUser) => mockUser.username === username);
    if (user) {
      this.userSignal.set(user);
    }
  }
}
