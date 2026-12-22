import type { ProjectId, EnvironmentTier } from './server-log.js';

export type FeedbackKind = 'bug' | 'idea' | 'other';

/**
 * What the feedback widget POSTs to Postcard (`<postcardUrl>/api/feedback`).
 * Postcard opens a Jira issue from it straight away: the message becomes the description,
 * the screenshot and `context` become attachments.
 */
export interface FeedbackSubmission {
  project: ProjectId;
  component: string;
  environment: string;
  environmentTier: EnvironmentTier;
  release?: string;
  kind: FeedbackKind;
  message: string;
  user: { email: string; displayName: string; uniqueId?: string };
  /** A PNG or JPEG data URL, when the app can take one. */
  screenshot?: string;
  context: FeedbackContext;
  postcardVersion: string;
}

/** The answer to a FeedbackSubmission. */
export interface FeedbackReceipt {
  id: string;
  issueKey: string;
  issueUrl: string;
}

/**
 * What the app saw around the moment the user wrote in. Same field names as Postcard's CapturedContext,
 * minus the parts a browser can't fill honestly (server snapshot) or shouldn't send (storage values, bodies).
 */
export interface FeedbackContext {
  route: { url: string; title: string; pattern: string };
  /** The parts of the page the user pointed at, in the order they picked them. */
  pickedElements: { summary: string; cssPath: string }[];
  selectedText: string | null;
  browser: {
    userAgent: string;
    viewport: { width: number; height: number; devicePixelRatio: number };
    screen: { width: number; height: number };
    online: boolean;
    language: string;
    localTime: string;
  };
  sessionSeconds: number;
  console: { level: 'log' | 'info' | 'warn' | 'error' | 'uncaught' | 'unhandled-rejection'; time: string; message: string; page: string }[];
  requests: {
    method: string;
    url: string;
    status: number;
    statusText: string;
    startedAt: string;
    durationMs: number;
    route: string;
    error: string | null;
  }[];
  actions: { at: string; action: string; detail: string; route: string }[];
}
