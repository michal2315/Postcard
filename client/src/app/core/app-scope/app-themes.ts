import type { AppScope } from '@postcard/shared';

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

/** The order apps appear in the app switcher. */
export const APP_SCOPE_ORDER: readonly AppScope[] = ['all', 'summer', 'smalltalk', 'redbook', 'oneshot'];

export const APP_THEMES: Record<AppScope, AppTheme> = {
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
    gradientStart: '#7950f2',
    gradientEnd: '#1c3d8f',
    accent: '#6741d9',
    accentSoft: '#f1edfe',
  },
};
