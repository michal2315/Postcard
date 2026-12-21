/**
 * Elasticsearch settings, from the environment. Without ELASTIC_URL Postcard uses fake logs.
 * Never put the key in code or docs: it comes from the deployment's secret.
 */
export const ELASTIC_CONFIG = {
  url: process.env['ELASTIC_URL'] ?? null,
  apiKey: process.env['ELASTIC_API_KEY'] ?? null,
  /** Server logs, all apps and environments: logs-openshift.otel-<project>-<env>[-<cluster>]. */
  serverLogsIndex: process.env['ELASTIC_SERVER_LOGS_INDEX'] ?? 'logs-openshift.otel-*',
  /** The user-monitor service's events index (the `toha-monitor` Kibana space). */
  eventsIndex: process.env['ELASTIC_EVENTS_INDEX'] ?? null,
  /** The most documents read per index per request. */
  maxDocuments: Number(process.env['ELASTIC_MAX_DOCUMENTS'] ?? 5000),
} as const;
