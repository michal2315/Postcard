/**
 * Jira settings, from the environment. Without JIRA_URL Postcard uses an in-memory fake Jira.
 * The token is a personal access token of Postcard's service user: it comes from the deployment's secret, never from code.
 */
export const JIRA_CONFIG = {
  url: process.env['JIRA_URL']?.replace(/\/$/, '') ?? null,
  token: process.env['JIRA_TOKEN'] ?? null,
  /** The project Tavor starts with when there are no teams stored yet. After that it's set on the team. */
  projectKey: process.env['JIRA_PROJECT_KEY'] ?? null,
  feedbackIssueType: process.env['JIRA_FEEDBACK_ISSUE_TYPE'] ?? 'Task',
  errorIssueType: process.env['JIRA_ERROR_ISSUE_TYPE'] ?? 'Bug',
  /**
   * The workflow's status names for each of Postcard's statuses. Override with JIRA_STATUSES as JSON,
   * e.g. {"inProgress":"In Development"}. Statuses not listed are read by their Jira category.
   */
  statuses: {
    toDo: 'To Do',
    inProgress: 'In Progress',
    blocked: 'Blocked',
    needsProduct: 'Needs Product',
    /** Released to dev. Must not be in Jira's Done category, or the move to Prod has no date of its own. */
    dev: 'Dev',
    /** Released to production. The only status in Jira's Done category. */
    prod: 'Prod',
    ...(JSON.parse(process.env['JIRA_STATUSES'] ?? '{}') as Record<string, string>),
  },
  /** How often new error groups are given an issue. */
  errorSyncMinutes: Number(process.env['JIRA_ERROR_SYNC_MINUTES'] ?? 5),
} as const;

/** Postcard's address, for links from Jira back to it. */
export const POSTCARD_PUBLIC_URL = process.env['POSTCARD_PUBLIC_URL']?.replace(/\/$/, '') ?? null;
