import { InjectionToken } from '@angular/core';
import type { FeedbackKind, ProjectId } from '../contract/index.js';

export interface PostcardUser {
  email: string;
  displayName: string;
  uniqueId?: string;
}

export interface PostcardConfig {
  project: ProjectId;
  /** Default `web`. */
  component?: string;
  /** As the app spells it (prd59, production…). */
  environment: string;
  /** The app's build, e.g. a git tag or CI number. Shown on every error and feedback item. */
  release?: string;
  /** The user-monitor service's event endpoint, e.g. https://user-monitor.internal/api/event. */
  userMonitorUrl: string;
  /** Postcard's address, e.g. https://postcard.internal. Feedback goes to `<postcardUrl>/api/feedback`. */
  postcardUrl: string;
  /** The signed-in user, or null before sign-in. Called each time something is sent. */
  getUser: () => PostcardUser | null;
  /**
   * Takes a screenshot of the page as a PNG or JPEG data URL. Optional: without it the widget
   * offers no screenshot. The connect skill wires html-to-image here, so the package doesn't depend on it.
   */
  captureScreenshot?: () => Promise<string>;
  /** Turn off the automatic signals one by one. All default true. */
  capture?: { errors?: boolean; failedRequests?: boolean; rageClicks?: boolean; deadClicks?: boolean };
  /** The widget's words, for apps in another language. */
  texts?: Partial<PostcardTexts>;
}

export interface PostcardTexts {
  button: string;
  title: string;
  kinds: Record<FeedbackKind, string>;
  placeholder: string;
  includeScreenshot: string;
  pickElement: string;
  pickHint: string;
  picked: string;
  send: string;
  sending: string;
  cancel: string;
  thanks: string;
  failed: string;
  privacy: string;
}

export const DEFAULT_TEXTS: PostcardTexts = {
  button: 'Feedback',
  title: 'Send feedback',
  kinds: { bug: 'Something broke', confusing: 'Confusing', idea: 'Idea', other: 'Other' },
  placeholder: 'What happened, or what would make this better?',
  includeScreenshot: 'Include a screenshot',
  pickElement: 'Point at it',
  pickHint: 'Click the part of the page you mean. Esc to cancel.',
  picked: 'Pointing at',
  send: 'Send',
  sending: 'Sending…',
  cancel: 'Cancel',
  thanks: 'Thanks! The team got it',
  failed: "Couldn't send it. Try again in a moment.",
  privacy: 'Sends your message, the page address, recent errors and requests (without their contents), and the screenshot if you keep it.',
};

export const POSTCARD_CONFIG = new InjectionToken<PostcardConfig>('POSTCARD_CONFIG');
