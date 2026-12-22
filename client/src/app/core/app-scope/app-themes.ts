import type { ManagedApp, Team, TrackedAppId } from '@postcard/shared';
import { shadesOf } from '../logos/colour-shades';
import { drawAppLogo, drawTeamLogo } from '../logos/logo-drawing';

/** How Postcard looks while an app scope is selected. */
export interface AppTheme {
  /** Shown in the header. "Tavor" is the name for all apps together. */
  displayName: string;
  logoPath: string;
  /** The header gradient runs from this colour... */
  gradientStart: string;
  /** ...to this one. */
  gradientEnd: string;
  /** Selected rows, active underlines, focus outlines. */
  accent: string;
  /** A very light tint of the accent for selected backgrounds. */
  accentSoft: string;
}

/** Tavor and its apps have themes picked by hand. The others get theirs from the colour they registered with. */
export const APP_THEMES: Record<TrackedAppId | 'all', AppTheme> = {
  all: {
    displayName: 'Tavor',
    logoPath: 'logos/all-apps.svg',
    gradientStart: '#01004f',
    gradientEnd: '#3b3bb3',
    accent: '#3b3bb3',
    accentSoft: '#eeeefb',
  },
  summer: {
    displayName: 'Summer',
    logoPath: 'logos/summer.svg',
    gradientStart: '#ffb02e',
    gradientEnd: '#ff4056',
    accent: '#f5b000',
    accentSoft: '#fff6d9',
  },
  smalltalk: {
    displayName: 'Smalltalk',
    logoPath: 'logos/smalltalk.svg',
    gradientStart: '#14b89a',
    gradientEnd: '#0a7f69',
    accent: '#0f9e84',
    accentSoft: '#e8f8f3',
  },
  redbook: {
    displayName: 'Redbook',
    logoPath: 'logos/redbook.svg',
    gradientStart: '#ff4a4a',
    gradientEnd: '#d6001c',
    accent: '#e5142a',
    accentSoft: '#fff0f0',
  },
  oneshot: {
    displayName: 'Oneshot',
    logoPath: 'logos/oneshot.svg',
    gradientStart: '#339af0',
    gradientEnd: '#1c3d8f',
    accent: '#1c7ed6',
    accentSoft: '#e7f3fd',
  },
};

/** For someone who isn't in any team: "Postcards from nowhere yet". */
export const NO_APPS_THEME: AppTheme = { ...APP_THEMES.all, displayName: 'nowhere yet' };

export function themeForApp(app: ManagedApp): AppTheme {
  const handPickedTheme = (APP_THEMES as Partial<Record<string, AppTheme>>)[app.id];
  const colours = handPickedTheme?.accent === app.colour ? handPickedTheme : themeColours(app.colour);
  return { ...colours, displayName: app.name, logoPath: app.logoPath ?? drawAppLogo(app.sceneId, app.colour) };
}

/** Teams share Postcard's navy, and their logo shows their apps' colours. */
export function themeForTeam(team: Team, apps: readonly ManagedApp[]): AppTheme {
  return { ...APP_THEMES.all, displayName: team.name, logoPath: teamLogo(team.id, apps) };
}

/** Tavor's logo is drawn by hand. */
export function teamLogo(teamId: string, apps: readonly ManagedApp[]): string {
  return teamId === 'tavor' ? APP_THEMES.all.logoPath : drawTeamLogo(apps);
}

function themeColours(colour: string): Omit<AppTheme, 'displayName' | 'logoPath'> {
  const shades = shadesOf(colour);
  return { gradientStart: shades.main, gradientEnd: shades.deep, accent: shades.main, accentSoft: shades.pale };
}
