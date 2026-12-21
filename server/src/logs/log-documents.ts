import type { ServerLogDocument, UserMonitorEvent } from 'postcard-common';

export type { ServerLogDocument };

/** A user-monitor event as it sits in the shared events index: the request body under `parsed`. */
export interface UserMonitorEventDocument {
  '@timestamp': string;
  parsed: UserMonitorEvent;
}

/** A hit: the document and its Elasticsearch id. */
export interface LogHit<TDocument> {
  id: string;
  document: TDocument;
}

/** What the errors page reads: problem lines from the servers, problem events from the browsers. */
export interface ProblemLogs {
  serverLines: LogHit<ServerLogDocument>[];
  clientEvents: LogHit<UserMonitorEventDocument>[];
  /** True when there were more than Postcard reads in one go: counts are then lower bounds. */
  truncated: boolean;
}

/** Which logs to read. `from` is inclusive and `to` exclusive, as yyyy-mm-dd, like ListFilter. */
export interface LogWindow {
  from: string | null;
  to: string | null;
  projects: string[];
}
