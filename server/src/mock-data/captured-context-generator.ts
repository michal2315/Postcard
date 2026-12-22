import type {
  CapturedContext,
  ConsoleEntry,
  NetworkRequest,
  PickedElement,
  Reporter,
  StorageArea,
  UserAction,
} from '@postcard/shared';
import { addSeconds, type SeededRandom } from './seeded-random';
import type { AppSampleContent } from './sample-content';
import { SAMPLE_BROWSERS } from './sample-content';

/** Turns a route pattern like /chats/:chatId into a real-looking url. */
export function fillRoutePattern(routePattern: string, random: SeededRandom): {
  url: string;
  params: Record<string, string>;
} {
  const params: Record<string, string> = {};
  const url = routePattern.replace(/:(\w+)/g, (_match, parameterName: string) => {
    const value = String(random.integerBetween(100, 999));
    params[parameterName] = value;
    return value;
  });
  return { url, params };
}

/** Builds the background snapshot an app would capture alongside a piece of feedback. */
export function generateCapturedContext(options: {
  random: SeededRandom;
  content: AppSampleContent;
  reporter: Reporter;
  createdAt: string;
  routePattern: string;
  hasFailedRequests: boolean;
}): CapturedContext {
  const { random, content, reporter, createdAt, routePattern, hasFailedRequests } = options;
  const { url, params } = fillRoutePattern(routePattern, random);
  const browser = random.pickOne(SAMPLE_BROWSERS);
  const requests = generateRequests(random, content, createdAt, url, hasFailedRequests);

  return {
    route: {
      url,
      title: routePattern.split('/')[1]?.replace(/^\w/, (letter) => letter.toUpperCase()) ?? 'Home',
      pattern: routePattern,
      params,
      queryParams: random.chance(0.3) ? { tab: 'recent' } : {},
    },
    pickedElements: random.chance(0.5) ? generatePickedElements(random, content.pickableElements) : [],
    selectedText: random.chance(0.2) ? 'the part I highlighted before sending' : null,
    browser: {
      userAgent: browser.userAgent,
      viewport: { width: random.pickOne([1366, 1440, 1536, 1920]), height: random.pickOne([768, 864, 900, 1080]), devicePixelRatio: random.pickOne([1, 1.25, 1.5, 2]) },
      screen: { width: 1920, height: 1080 },
      connection: { effectiveType: '4g', downlinkMbps: random.integerBetween(5, 90), roundTripMs: random.integerBetween(20, 180) },
      memory: { usedHeapMb: random.integerBetween(40, 420), heapLimitMb: 4096 },
      domNodeCount: random.integerBetween(800, 9000),
      cpuCores: random.pickOne([4, 8, 12, 16]),
      online: true,
      language: 'he-IL',
      localTime: createdAt,
    },
    build: `2026.12.${random.integerBetween(1, 16)}-${random.integerBetween(1000, 9999)}`,
    sessionSeconds: random.integerBetween(30, 5400),
    pageLoad: {
      type: random.pickOne(['navigate', 'reload', 'back-forward'] as const),
      domContentLoadedMs: random.integerBetween(300, 2400),
      loadMs: random.integerBetween(600, 4800),
      transferKb: random.integerBetween(200, 3200),
    },
    console: generateConsoleEntries(random, createdAt, url, hasFailedRequests),
    requests,
    actions: generateUserActions(random, content, createdAt),
    storage: {
      local: generateStorageArea(random, ['theme', 'lastFolder', 'draft', 'featureFlags']),
      session: generateStorageArea(random, ['tabId', 'scrollPosition']),
      privateMode: random.chance(0.05),
    },
    failedRequests: requests.filter((request) => request.status === 0 || request.status >= 400),
    serverSnapshot: reporter,
  };
}

function generateRequests(
  random: SeededRandom,
  content: AppSampleContent,
  createdAt: string,
  pageUrl: string,
  hasFailedRequests: boolean,
): NetworkRequest[] {
  const requestCount = random.integerBetween(4, 10);
  const requests = Array.from({ length: requestCount }, (_unused, index): NetworkRequest => ({
    method: index % 3 === 0 ? 'POST' : 'GET',
    url: random.pickOne(content.apiPaths),
    status: 200,
    statusText: 'OK',
    startedAt: addSeconds(createdAt, -(requestCount - index) * random.integerBetween(2, 20)),
    durationMs: random.integerBetween(40, 900),
    route: pageUrl,
    error: null,
    requestBody: index % 3 === 0 ? '{"page":1}' : null,
    responseBody: '{"ok":true}',
  }));

  if (hasFailedRequests) {
    const failedRequest = requests[requests.length - 1]!;
    const failure = random.pickOne([
      { status: 500, statusText: 'Internal Server Error', error: null },
      { status: 504, statusText: 'Gateway Timeout', error: null },
      { status: 413, statusText: 'Payload Too Large', error: null },
      { status: 0, statusText: '', error: 'net::ERR_CONNECTION_RESET' },
    ]);
    Object.assign(failedRequest, failure, { durationMs: random.integerBetween(2000, 30000), responseBody: null });
  }
  return requests;
}

function generateConsoleEntries(
  random: SeededRandom,
  createdAt: string,
  pageUrl: string,
  hasFailedRequests: boolean,
): ConsoleEntry[] {
  const entries: ConsoleEntry[] = [
    { level: 'info', time: addSeconds(createdAt, -90), message: 'App started', page: pageUrl },
    { level: 'log', time: addSeconds(createdAt, -60), message: 'Loaded user preferences', page: pageUrl },
  ];
  if (random.chance(0.5)) {
    entries.push({ level: 'warn', time: addSeconds(createdAt, -30), message: 'Slow render: list took 840ms', page: pageUrl });
  }
  if (hasFailedRequests) {
    entries.push({ level: 'error', time: addSeconds(createdAt, -10), message: 'Request failed, showing cached data instead', page: pageUrl });
  }
  if (random.chance(0.2)) {
    entries.push({ level: 'uncaught', time: addSeconds(createdAt, -5), message: "TypeError: Cannot read properties of undefined (reading 'id')", page: pageUrl });
  }
  return entries;
}

function generateUserActions(random: SeededRandom, content: AppSampleContent, createdAt: string): UserAction[] {
  const actionNames = ['navigate', 'click', 'search', 'open-menu', 'scroll', 'open-feedback'];
  const actionCount = random.integerBetween(3, 8);
  return Array.from({ length: actionCount }, (_unused, index) => ({
    at: addSeconds(createdAt, -(actionCount - index) * random.integerBetween(5, 40)),
    action: index === actionCount - 1 ? 'open-feedback' : random.pickOne(actionNames),
    detail: random.pickOne(content.pickableElements),
    route: random.pickOne(content.routes),
  }));
}

/** One or two different parts of the page, next to each other in the sample list. */
function generatePickedElements(random: SeededRandom, pickableElements: readonly string[]): PickedElement[] {
  const first = random.integerBetween(0, pickableElements.length - 2);
  return pickableElements.slice(first, first + random.integerBetween(1, 2)).map((summary) => ({
    summary,
    cssPath: `main > section:nth-of-type(${random.integerBetween(1, 3)}) > button.primary`,
  }));
}

function generateStorageArea(random: SeededRandom, possibleKeys: readonly string[]): StorageArea {
  const items = possibleKeys
    .filter(() => random.chance(0.7))
    .map((key) => ({ key, value: key === 'featureFlags' ? '{"newTimeline":true,"darkMode":false}' : `value-${random.integerBetween(1, 99)}` }));
  return { items, count: items.length, quotaUsedBytes: random.integerBetween(2_000, 900_000), quotaLimitBytes: 5_242_880 };
}
