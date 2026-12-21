import type { ManagedApp, Team } from './admin-models';

/** Made-up teams and AD group names, one made-up app and made-up admins, so the admin page has something to show. */

export const MOCK_TEAMS: Team[] = [
  { id: 'tavor', name: 'Tavor', adGroup: 'Team-Tavor' },
  { id: 'atlas', name: 'Atlas', adGroup: 'Team-Atlas' },
  { id: 'harbor', name: 'Harbor', adGroup: 'Team-Harbor' },
];

export const MOCK_APPS: ManagedApp[] = [
  { id: 'summer', name: 'Summer', ownerTeamId: 'tavor', url: 'https://summer.internal', logoPath: 'logos/summer.svg', colour: '#f5b000', extraPages: ['ai-suggestions'] },
  { id: 'smalltalk', name: 'Smalltalk', ownerTeamId: 'tavor', url: 'https://smalltalk.internal', logoPath: 'logos/smalltalk.svg', colour: '#0f9e84', extraPages: ['alerts'] },
  { id: 'redbook', name: 'Redbook', ownerTeamId: 'tavor', url: 'https://redbook.internal', logoPath: 'logos/redbook.svg', colour: '#e5142a', extraPages: [] },
  { id: 'oneshot', name: 'Oneshot', ownerTeamId: 'tavor', url: 'https://oneshot.internal', logoPath: 'logos/oneshot.svg', colour: '#1c7ed6', extraPages: ['alerts'] },
  { id: 'ledger', name: 'Ledger', ownerTeamId: 'atlas', url: 'https://ledger.internal', logoPath: null, colour: '#7b5cd6', extraPages: [] },
];

export const MOCK_ADMIN_USERNAMES: readonly string[] = ['rshapiro'];
