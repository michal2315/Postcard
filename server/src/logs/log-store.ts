import type { LogWindow, ProblemLogs } from './log-documents';

/**
 * Where Postcard reads the apps' logs from. ElasticLogStore in production, FakeLogStore here,
 * holding documents in exactly the shape Elasticsearch returns them.
 */
export abstract class LogStore {
  /** Server lines at warn, error or fatal, and the browser events postcard-common sends for problems. */
  abstract findProblems(window: LogWindow): Promise<ProblemLogs>;
}
