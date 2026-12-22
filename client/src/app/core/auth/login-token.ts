import type { CurrentUser } from './current-user';

/** Where the login keeps the ADFS token in localStorage, the same as in Summer. */
const TOKEN_KEY = 'tokenKey';

/** The names ADFS can give each claim, depending on how the login is set up there. */
const USERNAME_CLAIMS = ['unique_name', 'winaccountname', 'upn', 'sub'];
const FULL_NAME_CLAIMS = ['name', 'commonname', 'displayname'];
const GROUP_CLAIMS = ['group', 'groups', 'http://schemas.xmlsoap.org/claims/Group'];

const NOBODY: CurrentUser = { username: '', fullName: '', adGroups: [] };

/**
 * The user in the saved login token, or `null` when there is no token.
 * An expired or broken token gives a user without any groups, so it never shows more than it should.
 *
 * This only decides what the page shows. The browser can't check that a token is genuine:
 * the server has to do that before it hands out a team's data.
 */
export function readLoggedInUser(storage: Storage, now = Date.now()): CurrentUser | null {
  const savedToken = storage.getItem(TOKEN_KEY);
  if (!savedToken) {
    return null;
  }
  try {
    const claims = readClaims(savedToken);
    const expiresAt = Number(claims['exp'] ?? Infinity) * 1000;
    if (!(expiresAt > now)) {
      return NOBODY;
    }
    const username = withoutDomain(findText(claims, USERNAME_CLAIMS)).toLowerCase();
    return { username, fullName: findText(claims, FULL_NAME_CLAIMS) || username, adGroups: findGroups(claims) };
  } catch {
    return NOBODY;
  }
}

/** The middle part of a token holds its claims: JSON, as url-safe base64. */
function readClaims(savedToken: string): Record<string, unknown> {
  // Summer saves the token as JSON, so it can have quotes around it.
  const token = savedToken.startsWith('"') ? (JSON.parse(savedToken) as string) : savedToken;
  const base64 = token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}

function findText(claims: Record<string, unknown>, names: readonly string[]): string {
  const value = names.map((name) => claims[name]).find((claim) => typeof claim === 'string' && claim !== '');
  return (value as string | undefined) ?? '';
}

/** ADFS sends one group as text and several as a list. */
function findGroups(claims: Record<string, unknown>): string[] {
  return GROUP_CLAIMS.flatMap((name) => claims[name] ?? [])
    .filter((group) => typeof group === 'string')
    .map(withoutDomain);
}

/** `DOMAIN\Team-Tavor` or `someone@domain` without the domain. */
function withoutDomain(name: string): string {
  return name.slice(name.lastIndexOf('\\') + 1).split('@')[0]!;
}
