/**
 * The data contract shared by the Postcard server and client.
 *
 * Only types live here (no runtime values), so both sides can `import type`
 * from this file without any build step or runtime path mapping.
 */

export * from './tracked-apps';
export * from './feedback';
export * from './captured-context';
export * from './errors';
export * from './telemetry';
export * from './pages';
export * from './dashboard';
export * from './date-range';
export * from './alerts';
export * from './jira';
export * from './teams';
export * from './managed-apps';
