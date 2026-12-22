import type { ManagedApp } from '@postcard/shared';

/** What an empty apps collection starts with. Ledger is made up, for the admin page. */
export const FIRST_APPS: readonly ManagedApp[] = [
  { id: 'summer', name: 'Summer', ownerTeamId: 'tavor', url: 'https://summer.internal', logoPath: 'logos/summer.svg', sceneId: 'sailboat', colour: '#f5b000', extraPages: ['ai-suggestions'] },
  { id: 'smalltalk', name: 'Smalltalk', ownerTeamId: 'tavor', url: 'https://smalltalk.internal', logoPath: 'logos/smalltalk.svg', sceneId: 'whale', colour: '#0f9e84', extraPages: ['alerts'] },
  { id: 'redbook', name: 'Redbook', ownerTeamId: 'tavor', url: 'https://redbook.internal', logoPath: 'logos/redbook.svg', sceneId: 'lighthouse', colour: '#e5142a', extraPages: [] },
  { id: 'oneshot', name: 'Oneshot', ownerTeamId: 'tavor', url: 'https://oneshot.internal', logoPath: 'logos/oneshot.svg', sceneId: 'balloon', colour: '#1c7ed6', extraPages: ['alerts'] },
  { id: 'ledger', name: 'Ledger', ownerTeamId: 'atlas', url: 'https://ledger.internal', logoPath: null, sceneId: 'mountains', colour: '#7b5cd6', extraPages: [] },
];
