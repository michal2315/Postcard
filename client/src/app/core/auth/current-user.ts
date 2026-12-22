import { computed, inject, Injectable, signal } from '@angular/core';
import { AdminDirectory } from '../admin/admin-directory';
import { readLoggedInUser } from './login-token';

/** Who is logged in. ADFS sends the username and AD groups in the login token. */
export interface CurrentUser {
  username: string;
  fullName: string;
  adGroups: readonly string[];
}

/** Made-up users to switch between while there is no login token. */
export const MOCK_USERS: readonly [CurrentUser, ...CurrentUser[]] = [
  { username: 'nlevi', fullName: 'Noa Levi (Tavor + Atlas)', adGroups: ['Team-Tavor', 'Team-Atlas'] },
  { username: 'tavraham', fullName: 'Tal Avraham (Harbor)', adGroups: ['Team-Harbor'] },
  { username: 'rshapiro', fullName: 'Roni Shapiro (admin)', adGroups: [] },
];

/**
 * The logged-in user, from the token in localStorage. Without a token it's a made-up user:
 * once everyone logs in, send people without a token to the ADFS login instead.
 */
@Injectable({ providedIn: 'root' })
export class CurrentUserState {
  private readonly adminDirectory = inject(AdminDirectory);
  private readonly loggedInUser = readLoggedInUser(localStorage);
  private readonly userSignal = signal<CurrentUser>(this.loggedInUser ?? MOCK_USERS[0]);

  readonly user = this.userSignal.asReadonly();
  readonly isMockUser = this.loggedInUser === null;
  /** Admins are a list of usernames kept by Postcard, not an AD group. */
  readonly isAdmin = computed(() => this.adminDirectory.adminUsernames().includes(this.userSignal().username));

  /** Like AD itself, this doesn't care about capital letters. */
  isInGroup(adGroup: string): boolean {
    return this.userSignal().adGroups.some((group) => group.toLowerCase() === adGroup.toLowerCase());
  }

  /** Mock only: switch to another made-up user. */
  switchMockUser(username: string): void {
    const user = MOCK_USERS.find((mockUser) => mockUser.username === username);
    if (user && this.isMockUser) {
      this.userSignal.set(user);
    }
  }
}
