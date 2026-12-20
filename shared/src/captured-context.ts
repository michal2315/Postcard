import type { Reporter } from './tracked-apps';

/**
 * The background snapshot an app captures when a user sends feedback:
 * where they were, what their browser looked like, and what had just happened.
 */
export interface CapturedContext {
  route: CapturedRoute;
  pickedElement: PickedElement | null;
  selectedText: string | null;
  browser: BrowserSnapshot;
  build: string;
  sessionSeconds: number;
  pageLoad: PageLoadTiming;
  console: ConsoleEntry[];
  requests: NetworkRequest[];
  actions: UserAction[];
  storage: StorageSnapshot;
  failedRequests: NetworkRequest[];
  /** The reporter as the server saw them at capture time. */
  serverSnapshot: Reporter;
}

export interface CapturedRoute {
  url: string;
  title: string;
  pattern: string;
  params: Record<string, string>;
  queryParams: Record<string, string>;
}

/** The on-screen element the reporter pointed at, if any. */
export interface PickedElement {
  summary: string;
  cssPath: string;
}

export interface BrowserSnapshot {
  userAgent: string;
  viewport: { width: number; height: number; devicePixelRatio: number };
  screen: { width: number; height: number };
  connection: { effectiveType: string; downlinkMbps: number; roundTripMs: number };
  memory: { usedHeapMb: number; heapLimitMb: number };
  domNodeCount: number;
  cpuCores: number;
  online: boolean;
  language: string;
  localTime: string;
}

export interface PageLoadTiming {
  type: 'navigate' | 'reload' | 'back-forward';
  domContentLoadedMs: number;
  loadMs: number;
  transferKb: number;
}

export type ConsoleLevel = 'log' | 'info' | 'warn' | 'error' | 'uncaught' | 'unhandled-rejection';

export interface ConsoleEntry {
  level: ConsoleLevel;
  time: string;
  message: string;
  page: string;
}

export interface NetworkRequest {
  method: string;
  url: string;
  status: number;
  statusText: string;
  startedAt: string;
  durationMs: number;
  route: string;
  error: string | null;
  requestBody: string | null;
  responseBody: string | null;
}

export interface UserAction {
  at: string;
  action: string;
  detail: string;
  route: string;
}

export interface StorageSnapshot {
  local: StorageArea;
  session: StorageArea;
  privateMode: boolean;
}

export interface StorageArea {
  items: StorageItem[];
  count: number;
  quotaUsedBytes: number;
  quotaLimitBytes: number;
}

export interface StorageItem {
  key: string;
  value: string;
}
