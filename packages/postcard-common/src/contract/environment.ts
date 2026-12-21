import type { EnvironmentTier } from './server-log.js';

/**
 * The environments, however an app spells them. Each app reads a different env var
 * (ENVIRONMENT, ENV, NODE_ENV, APP_ENV, DEPLOY_ENV) and uses different words, so Postcard compares tiers.
 */
const TIERS: Record<string, EnvironmentTier> = {
  prd: 'prod',
  prd59: 'prod',
  prod: 'prod',
  production: 'prod',
  stg: 'stg',
  stage: 'stg',
  staging: 'stg',
  dev: 'dev',
  develop: 'dev',
  development: 'dev',
  local: 'local',
  localhost: 'local',
  test: 'local',
};

export function environmentTier(raw: string | undefined | null): EnvironmentTier {
  if (!raw) return 'other';
  return TIERS[raw.trim().toLowerCase()] ?? 'other';
}

/** The env vars the apps use today, in the order postcard-common reads them when none is given. */
export const ENVIRONMENT_VARIABLES = ['ENVIRONMENT', 'ENV', 'APP_ENV', 'DEPLOY_ENV', 'NODE_ENV'] as const;

/** The user-monitor service rejects (400) any environment outside this list. */
export type UserMonitorEnvironment = 'prd' | 'prd59' | 'stg' | 'dev' | 'local';

/** Maps an app's own spelling onto one the user-monitor service accepts. Unknown values are left out rather than rejected. */
export function userMonitorEnvironment(raw: string | undefined | null): UserMonitorEnvironment | undefined {
  const value = raw?.trim().toLowerCase();
  if (value === 'prd59') return 'prd59';
  switch (environmentTier(value)) {
    case 'prod':
      return 'prd';
    case 'stg':
      return 'stg';
    case 'dev':
      return 'dev';
    case 'local':
      return 'local';
    default:
      return undefined;
  }
}
