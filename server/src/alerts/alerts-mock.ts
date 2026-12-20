import type {
  AlertsHourlyPoint,
  AlertsProblem,
  AlertsStageId,
  AlertsTrace,
  AlertsTraceOutcome,
  AlertsTraceStep,
  AlertsTraceSummary,
} from '@postcard/shared';
import { SeededRandom } from '../mock-data/seeded-random';

/**
 * Made-up but believable numbers for the alerts pipeline, until Postcard reads the alerts
 * server's logs from Elasticsearch and queue depth from RabbitMQ's management API.
 * Everything is worked out from the app and the hour, so the same hour always gives the same numbers.
 */

export type AlertsAppId = 'smalltalk' | 'oneshot';
export const ALERTS_APP_IDS: readonly AlertsAppId[] = ['smalltalk', 'oneshot'];

export const HOUR_MS = 3_600_000;

interface AlertsAppProfile {
  queueName: string;
  deadLetterQueueName: string;
  /** Rule changes per busy hour (people creating and editing alerts). */
  ruleChangesPerHour: number;
  /** Hours ago when Redis was unreachable, with the minutes it was down in that hour. */
  cacheOutages: readonly { hoursAgo: number; minutes: number }[];
  /** Hours ago when a bad publish sent messages the alerts server could not read. */
  badMessageHoursAgo: readonly number[];
  databaseName: string;
  /** Messages published per busy hour. */
  publishedPerHour: number;
  /** Share of messages that match at least one alert rule. */
  matchRate: number;
  /** People per matched message, on average. */
  peoplePerMatch: number;
  /** Messages the alerts server can handle per hour when catching up. */
  catchUpPerHour: number;
  itemTitles: readonly string[];
  /** Hours ago (from the current hour) when the alerts server was down. */
  outageHoursAgo: readonly number[];
  /** Hours ago when the mail server was failing. */
  emailTroubleHoursAgo: readonly number[];
}

export const ALERTS_PROFILES: Record<AlertsAppId, AlertsAppProfile> = {
  smalltalk: {
    queueName: 'smalltalk.alerts.incoming',
    deadLetterQueueName: 'smalltalk.alerts.incoming.dlq',
    ruleChangesPerHour: 45,
    cacheOutages: [{ hoursAgo: 380, minutes: 12 }],
    badMessageHoursAgo: [],
    databaseName: 'smalltalk',
    publishedPerHour: 1200,
    matchRate: 0.22,
    peoplePerMatch: 3.1,
    catchUpPerHour: 6000,
    itemTitles: [
      'New message in #release-planning',
      'New message in #support-escalations',
      'Reply in thread "Q1 roadmap"',
      'New message in #ops-oncall',
      'Mention in #design-review',
      'New message in #team-offsite',
      'File shared in #finance',
      'New message in #random',
    ],
    outageHoursAgo: [],
    emailTroubleHoursAgo: [122, 121, 120, 119],
  },
  oneshot: {
    queueName: 'oneshot.alerts.incoming',
    deadLetterQueueName: 'oneshot.alerts.incoming.dlq',
    ruleChangesPerHour: 16,
    cacheOutages: [{ hoursAgo: 214, minutes: 35 }, { hoursAgo: 213, minutes: 25 }],
    badMessageHoursAgo: [51],
    databaseName: 'oneshot',
    publishedPerHour: 420,
    matchRate: 0.15,
    peoplePerMatch: 1.8,
    catchUpPerHour: 2600,
    itemTitles: [
      'Image added to album "Team offsite 2026"',
      'Image added to album "Product shots"',
      'Comment on "Booth layout v3"',
      'Image added to album "Site visit, Haifa"',
      'Album "Brand refresh" shared with you',
      'Image added to album "Product shots"',
      'Tagged in "Holiday party"',
      'Image added to album "Archive 2025"',
    ],
    outageHoursAgo: [71, 70],
    emailTroubleHoursAgo: [],
  },
};

export function isAlertsAppId(value: unknown): value is AlertsAppId {
  return ALERTS_APP_IDS.includes(value as AlertsAppId);
}

function seedFor(appId: AlertsAppId, salt: number): number {
  let hash = 2166136261;
  for (const character of `${appId}:${salt}`) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  }
  return hash >>> 0;
}

/** Busy in working hours, quiet at night. */
function busyness(hourStart: number): number {
  const hour = new Date(hourStart).getHours();
  const day = new Date(hourStart).getDay();
  const weekend = day === 5 || day === 6 ? 0.35 : 1;
  const curve = hour >= 8 && hour < 19 ? 1 : hour >= 19 && hour < 23 ? 0.35 : 0.08;
  return curve * weekend;
}

/**
 * One point per hour from `start` to `end` (both hour-aligned). Starts a day early so the
 * queue's backlog carries over correctly into the first hour shown.
 */
export function buildHourly(appId: AlertsAppId, start: number, end: number, now: number): AlertsHourlyPoint[] {
  const profile = ALERTS_PROFILES[appId];
  const currentHour = Math.floor(now / HOUR_MS) * HOUR_MS;
  const points: AlertsHourlyPoint[] = [];
  let backlog = 0;
  for (let hourStart = start - 24 * HOUR_MS; hourStart < end; hourStart += HOUR_MS) {
    const random = new SeededRandom(seedFor(appId, hourStart / HOUR_MS));
    const hoursAgo = Math.round((currentHour - hourStart) / HOUR_MS);
    const published = Math.round(profile.publishedPerHour * busyness(hourStart) * (0.85 + random.nextFraction() * 0.3));

    // The alerts server keeps up, unless it was down; then it catches up as fast as it can.
    const isDown = profile.outageHoursAgo.includes(hoursAgo);
    // When the alerts server dies mid-message, those messages are handed out again.
    const wasDownBefore = profile.outageHoursAgo.includes(hoursAgo + 1) && !isDown;
    const redelivered = wasDownBefore ? random.integerBetween(30, 60) : random.chance(0.08) ? 1 : 0;
    const badMessages = profile.badMessageHoursAgo.includes(hoursAgo) ? 14 : 0;
    const deadLettered = badMessages + (random.chance(0.02 * busyness(hourStart)) ? 1 : 0);
    const cacheOutage = profile.cacheOutages.find((outage) => outage.hoursAgo === hoursAgo);
    const cacheDownMinutes = cacheOutage?.minutes ?? 0;
    const cacheUpdates = Math.round(profile.ruleChangesPerHour * busyness(hourStart) * (0.6 + random.nextFraction() * 0.8) * (1 - cacheDownMinutes / 60));
    const handled = isDown ? 0 : Math.min(backlog + published, profile.catchUpPerHour);
    backlog = backlog + published - handled;

    const matched = Math.round(handled * profile.matchRate);
    const notifications = Math.round(matched * profile.peoplePerMatch);
    const emails = Math.round(notifications * 0.3);
    const emailTrouble = profile.emailTroubleHoursAgo.includes(hoursAgo);
    // Usually about 0.6% fail (rounded by chance, so small hours still see the odd failure).
    const emailsFailed = Math.min(emails, Math.floor(emails * (emailTrouble ? 0.42 + random.nextFraction() * 0.1 : 0.006) + random.nextFraction()));

    // Normally a second or two; while catching up, about as long as the queue takes to drain.
    const waitSeconds = backlog > 0 || isDown ? (backlog / profile.catchUpPerHour) * 3600 + (isDown ? 1800 : 0) : 0;
    const delayP50Seconds = round1(0.8 + random.nextFraction() * 0.6 + waitSeconds * 0.5);
    const delayP95Seconds = round1(2.4 + random.nextFraction() * 1.8 + waitSeconds);

    if (hourStart >= start) {
      points.push({
        hour: new Date(hourStart).toISOString(),
        published,
        backlog,
        redelivered,
        deadLettered,
        cacheUpdates,
        cacheDownMinutes,
        delayP50Seconds,
        delayP95Seconds,
        notifications,
        emailsSent: emails - emailsFailed,
        emailsFailed,
      });
    }
  }
  return points;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

const SMALL_PROBLEMS: readonly { stage: AlertsStageId; severity: 'warning' | 'error'; message: string }[] = [
  { stage: 'email', severity: 'warning', message: 'Email bounced: mailbox full' },
  { stage: 'matcher', severity: 'warning', message: 'Matching took 12.4 s for one item (rule with 4,000 subscribers)' },
  { stage: 'cache', severity: 'warning', message: 'Change stream reconnected after a Mongo primary step-down' },
  { stage: 'notifications', severity: 'warning', message: 'Slow write to notifications collection (2.1 s)' },
];

/** Problems in the window, newest first: the known incidents plus a few small ones a day. */
export function buildProblems(appId: AlertsAppId, start: number, end: number, now: number): AlertsProblem[] {
  const profile = ALERTS_PROFILES[appId];
  const currentHour = Math.floor(now / HOUR_MS) * HOUR_MS;
  const problems: AlertsProblem[] = [];
  const at = (hoursAgo: number, minute: number): string => new Date(currentHour - hoursAgo * HOUR_MS + minute * 60_000).toISOString();

  if (profile.outageHoursAgo.length > 0) {
    const first = Math.max(...profile.outageHoursAgo);
    problems.push({ id: `${appId}-outage-down`, at: at(first, 12), stage: 'matcher', severity: 'error', message: 'Alerts server stopped consuming: both instances restarting (OOMKilled)', count: 1 });
    problems.push({ id: `${appId}-outage-backlog`, at: at(first, 40), stage: 'queue', severity: 'warning', message: `${profile.queueName} backlog over 500 messages`, count: 1 });
  }
  if (profile.emailTroubleHoursAgo.length > 0) {
    const first = Math.max(...profile.emailTroubleHoursAgo);
    problems.push({ id: `${appId}-smtp`, at: at(first, 5), stage: 'email', severity: 'error', message: 'Mail server refused connections (421 too many connections)', count: 318 });
  }
  for (const outage of profile.cacheOutages.filter((candidate, index, all) => !all.some((other) => other.hoursAgo === candidate.hoursAgo + 1))) {
    problems.push({ id: `${appId}-redis-${outage.hoursAgo}`, at: at(outage.hoursAgo, 60 - outage.minutes), stage: 'cache', severity: 'error', message: 'Redis unreachable: alerts server could not read the rules cache', count: 1 });
  }
  for (const hoursAgo of profile.badMessageHoursAgo) {
    problems.push({ id: `${appId}-bad-${hoursAgo}`, at: at(hoursAgo, 22), stage: 'deadletter', severity: 'error', message: "14 messages dead-lettered: missing field 'albumId' (published by the new upload service)", count: 14 });
  }

  // A couple of small ones a day.
  for (let day = 0; day < 60; day++) {
    const random = new SeededRandom(seedFor(appId, 100_000 + day));
    const count = random.integerBetween(0, 2);
    for (let index = 0; index < count; index++) {
      const problem = random.pickOne(SMALL_PROBLEMS);
      problems.push({
        id: `${appId}-small-${day}-${index}`,
        at: at(day * 24 + random.integerBetween(1, 23), random.integerBetween(0, 59)),
        ...problem,
        count: problem.stage === 'email' ? random.integerBetween(1, 4) : 1,
      });
    }
  }

  return problems
    .filter((problem) => {
      const time = Date.parse(problem.at);
      return time >= start && time < end && time <= now;
    })
    .sort((first, second) => second.at.localeCompare(first.at));
}

const OUTCOMES: Record<AlertsAppId, readonly AlertsTraceOutcome[]> = {
  smalltalk: ['delivered', 'delivered', 'no-match', 'delivered', 'email-failed', 'delivered', 'delivered', 'no-match'],
  oneshot: ['delivered', 'delivered', 'no-match', 'delivered', 'delivered', 'email-failed', 'delivered', 'dead-lettered'],
};

/** The newest few items saved in the app, and what happened to each. */
export function buildRecentItems(appId: AlertsAppId, now: number): AlertsTrace[] {
  const profile = ALERTS_PROFILES[appId];
  let createdAt = now - 90_000;
  return OUTCOMES[appId].map((outcome, index) => {
    const random = new SeededRandom(seedFor(appId, 200_000 + index));
    createdAt -= random.integerBetween(2, 14) * 60_000;
    const matchedPeople = outcome === 'no-match' || outcome === 'dead-lettered' ? 0 : random.integerBetween(1, 5);
    const summary: AlertsTraceSummary = {
      itemId: `${appId === 'smalltalk' ? 'msg' : 'img'}_${(random.integerBetween(100000, 999999)).toString(36)}`,
      itemTitle: profile.itemTitles[index % profile.itemTitles.length]!,
      createdAt: new Date(createdAt).toISOString(),
      matchedPeople,
      outcome,
    };
    return { ...summary, steps: buildSteps(appId, summary, random) };
  });
}

function buildSteps(appId: AlertsAppId, item: AlertsTraceSummary, random: SeededRandom): AlertsTraceStep[] {
  const profile = ALERTS_PROFILES[appId];
  const start = Date.parse(item.createdAt);
  let elapsedMs = 0;
  const after = (minimumMs: number, maximumMs: number): string => {
    elapsedMs += random.integerBetween(minimumMs, maximumMs);
    return new Date(start + elapsedMs).toISOString();
  };
  const appName = appId === 'smalltalk' ? 'Smalltalk' : 'Oneshot';
  const steps: AlertsTraceStep[] = [
    { at: item.createdAt, stage: 'app', title: `Saved in ${appName}'s database`, detail: item.itemTitle, status: 'ok' },
    { at: after(20, 120), stage: 'queue', title: `Published to ${profile.queueName}`, detail: null, status: 'ok' },
    { at: after(150, 900), stage: 'matcher', title: `Picked up by alerts-server-${random.integerBetween(1, 2)}`, detail: null, status: 'ok' },
  ];

  if (item.outcome === 'dead-lettered') {
    const error = "TypeError: Cannot read properties of undefined (reading 'albumId')";
    steps.push(
      { at: after(5, 40), stage: 'matcher', title: 'Matching failed', detail: error, status: 'failed' },
      { at: after(800, 2000), stage: 'queue', title: 'Handed out again (try 2 of 3)', detail: error, status: 'failed' },
      { at: after(800, 2000), stage: 'queue', title: 'Handed out again (try 3 of 3)', detail: error, status: 'failed' },
      { at: after(10, 60), stage: 'deadletter', title: `Moved to ${profile.deadLetterQueueName}`, detail: 'Delivery limit reached. Nobody was alerted.', status: 'failed' },
    );
    return steps;
  }
  steps.push({ at: after(5, 40), stage: 'cache', title: 'Read alert rules from the Redis cache', detail: null, status: 'ok' });
  if (item.outcome === 'no-match') {
    steps.push({ at: after(20, 200), stage: 'matcher', title: 'No alert rule matched', detail: 'Nothing more to do.', status: 'ok' });
    return steps;
  }
  steps.push({ at: after(20, 200), stage: 'matcher', title: `Matched ${item.matchedPeople} ${item.matchedPeople === 1 ? 'person' : 'people'}`, detail: null, status: 'ok' });

  steps.push({ at: after(30, 160), stage: 'notifications', title: `In-app notification saved for ${item.matchedPeople} ${item.matchedPeople === 1 ? 'person' : 'people'}`, detail: null, status: 'ok' });
  const withEmail = Math.max(1, Math.floor(item.matchedPeople / 2));
  if (item.outcome === 'email-failed') {
    steps.push({ at: after(800, 2400), stage: 'email', title: `Email to ${withEmail} failed`, detail: '550 5.1.1 Mailbox unavailable (Noa Levi). Retried 3 times.', status: 'failed' });
  } else {
    const emailOff = item.matchedPeople - withEmail;
    steps.push({
      at: after(800, 2400),
      stage: 'email',
      title: `Email sent to ${withEmail}`,
      detail: emailOff > 0 ? `${emailOff} ${emailOff === 1 ? 'has' : 'have'} email alerts switched off.` : null,
      status: 'ok',
    });
  }
  return steps;
}

const DEAD_LETTER_SAMPLES: readonly { reason: 'rejected' | 'delivery_limit' | 'expired'; deliveryCount: number; error: string }[] = [
  { reason: 'delivery_limit', deliveryCount: 3, error: 'Matching timed out after 30 s (rule with 4,000 subscribers)' },
  { reason: 'rejected', deliveryCount: 1, error: 'Unknown item type "poll"' },
  { reason: 'expired', deliveryCount: 0, error: 'Waited longer than the 24 h message TTL' },
];

/**
 * What is in the dead-letter queue now: messages from the last 7 days nobody has replayed or
 * discarded yet. Built from the same hourly numbers as the charts, so they agree.
 */
export function buildDeadLetters(appId: AlertsAppId, now: number): import('@postcard/shared').DeadLetter[] {
  const profile = ALERTS_PROFILES[appId];
  const currentHour = Math.floor(now / HOUR_MS) * HOUR_MS;
  const hourly = buildHourly(appId, currentHour - 7 * 24 * HOUR_MS, currentHour + HOUR_MS, now);
  const deadLetters: import('@postcard/shared').DeadLetter[] = [];
  for (const point of hourly) {
    const hoursAgo = Math.round((currentHour - Date.parse(point.hour)) / HOUR_MS);
    const isBadPublish = profile.badMessageHoursAgo.includes(hoursAgo);
    for (let index = 0; index < point.deadLettered; index++) {
      const random = new SeededRandom(seedFor(appId, 300_000 + hoursAgo * 100 + index));
      const sample = isBadPublish && index < 14
        ? { reason: 'rejected' as const, deliveryCount: 1, error: "Missing field 'albumId' in message body" }
        : random.pickOne(DEAD_LETTER_SAMPLES);
      deadLetters.push({
        messageId: random.uuid(),
        itemId: sample.reason === 'rejected' && isBadPublish ? null : `${appId === 'smalltalk' ? 'msg' : 'img'}_${random.integerBetween(100000, 999999).toString(36)}`,
        at: new Date(Date.parse(point.hour) + random.integerBetween(0, 59) * 60_000 + random.integerBetween(0, 59) * 1000).toISOString(),
        ...sample,
      });
    }
  }
  // Recent items that ended in dead letters (see the trace) are in there too.
  for (const item of buildRecentItems(appId, now).filter((recent) => recent.outcome === 'dead-lettered')) {
    deadLetters.push({
      messageId: `${item.itemId}-message`,
      itemId: item.itemId,
      at: item.steps.at(-1)!.at,
      reason: 'delivery_limit',
      deliveryCount: 3,
      error: "TypeError: Cannot read properties of undefined (reading 'albumId')",
    });
  }
  return deadLetters.filter((deadLetter) => Date.parse(deadLetter.at) <= now).sort((first, second) => second.at.localeCompare(first.at));
}

/** Redis outages in the window, newest first. Back-to-back outage hours count as one outage. */
export function buildCacheOutages(appId: AlertsAppId, start: number, end: number, now: number): import('@postcard/shared').CacheOutage[] {
  const profile = ALERTS_PROFILES[appId];
  const currentHour = Math.floor(now / HOUR_MS) * HOUR_MS;
  const outages: import('@postcard/shared').CacheOutage[] = [];
  const sorted = [...profile.cacheOutages].sort((first, second) => second.hoursAgo - first.hoursAgo);
  for (const outage of sorted) {
    const previous = outages.at(-1);
    const continuesPrevious = previous && sorted.some((other) => other.hoursAgo === outage.hoursAgo + 1);
    if (previous && continuesPrevious) {
      previous.minutes += outage.minutes;
    } else {
      // The first hour's outage runs to the end of that hour.
      const startTime = currentHour - outage.hoursAgo * HOUR_MS + (60 - outage.minutes) * 60_000;
      outages.push({ start: new Date(startTime).toISOString(), minutes: outage.minutes, changesCaughtUp: 0 });
    }
  }
  return outages
    .map((outage) => ({ ...outage, changesCaughtUp: Math.max(3, Math.round((profile.ruleChangesPerHour * outage.minutes) / 60)) }))
    .filter((outage) => {
      const time = Date.parse(outage.start);
      return time >= start && time < end;
    })
    .reverse();
}

/** The checks every benchmark run makes, in order, with the limit each is held to. */
const BENCHMARK_CHECKS: readonly {
  id: import('@postcard/shared').BenchmarkCheckId;
  name: string;
  description: string;
  /** Typical result, for the made-up timings. Null for checks that count rather than time. */
  typicalSeconds: number | null;
  limitSeconds: number | null;
  /** Checks that can't run when this one fails. */
  needs?: import('@postcard/shared').BenchmarkCheckId;
}[] = [
  {
    id: 'full-trip',
    name: 'Full trip',
    description: 'Saves a test item that matches the benchmark user\'s rule and waits for the notification in Mongo.',
    typicalSeconds: 2.4,
    limitSeconds: 10,
  },
  {
    id: 'email',
    name: 'Email arrives',
    description: 'The same item, for a rule with email on: waits for the email in the test mailbox.',
    typicalSeconds: 18,
    limitSeconds: 120,
    needs: 'full-trip',
  },
  {
    id: 'no-match',
    name: 'No match, no alert',
    description: 'Saves an item no rule matches and checks no notification or email appears within a minute.',
    typicalSeconds: null,
    limitSeconds: null,
  },
  {
    id: 'rule-to-cache',
    name: 'Rule reaches Redis',
    description: 'Creates a rule in Mongo and times how long the change stream takes to put it in the Redis cache.',
    typicalSeconds: 0.6,
    limitSeconds: 5,
  },
  {
    id: 'deleted-rule',
    name: 'Deleted rule stops alerts',
    description: 'Deletes that rule, saves a matching item, and checks nobody is alerted.',
    typicalSeconds: null,
    limitSeconds: null,
    needs: 'rule-to-cache',
  },
  {
    id: 'duplicate',
    name: 'Same message twice',
    description: 'Publishes one message twice and checks only one notification is made.',
    typicalSeconds: null,
    limitSeconds: null,
    needs: 'full-trip',
  },
  {
    id: 'bad-message',
    name: 'Bad message is dead-lettered',
    description: 'Publishes a message with a missing field and checks it lands in the dead-letter queue, not in a retry loop.',
    typicalSeconds: 4,
    limitSeconds: 30,
  },
  {
    id: 'golden-set',
    name: 'Matching golden set',
    description: 'Runs 412 known item and rule pairs through matching and compares every decision with the expected one.',
    typicalSeconds: null,
    limitSeconds: null,
  },
];

/** Failures to show, by runs ago (0 = the latest run), lined up with the incidents above. */
const BENCHMARK_FAILURES: Record<AlertsAppId, readonly { runsAgo: number; check: import('@postcard/shared').BenchmarkCheckId; measured: string; note: string }[]> = {
  smalltalk: [
    { runsAgo: 5, check: 'email', measured: 'no email after 2 min', note: 'The mail server answered 421 Too many connections.' },
  ],
  oneshot: [
    { runsAgo: 1, check: 'golden-set', measured: '411 of 412 right', note: 'Rule "album contains Haifa" missed "Site visit, haifa": matching is case-sensitive.' },
    { runsAgo: 3, check: 'full-trip', measured: 'no notification after 60 s', note: 'The alerts server was restarting after being OOMKilled.' },
    { runsAgo: 9, check: 'rule-to-cache', measured: 'not in Redis after 60 s', note: 'Redis was unreachable.' },
  ],
};

/** Runs where the replay produced a different number of notifications than expected. */
const BENCHMARK_DIFFERENCES: Record<AlertsAppId, readonly { runsAgo: number; alerts: readonly import('@postcard/shared').BenchmarkAlertDifference[] }[]> = {
  smalltalk: [
    {
      runsAgo: 5,
      alerts: [
        { alertName: 'Mentions of me', subscribers: 214, difference: -7 },
        { alertName: '#ops-oncall: any message', subscribers: 38, difference: -3 },
        { alertName: 'Keyword "outage"', subscribers: 61, difference: -2 },
      ],
    },
  ],
  oneshot: [
    {
      runsAgo: 1,
      alerts: [{ alertName: 'Album contains "Haifa"', subscribers: 12, difference: -1 }],
    },
    {
      runsAgo: 3,
      alerts: [
        { alertName: 'Tagged in a photo', subscribers: 480, difference: -21 },
        { alertName: 'New image in a shared album', subscribers: 155, difference: -11 },
        { alertName: 'Comment on my image', subscribers: 302, difference: -4 },
        { alertName: 'Album "Product shots" changed', subscribers: 9, difference: -1 },
      ],
    },
    {
      runsAgo: 9,
      alerts: [{ alertName: 'Album "Archive 2024" changed (deleted)', subscribers: 4, difference: 4 }],
    },
  ],
};

const BENCHMARK_HOUR = 6;

function formatBenchmarkSeconds(seconds: number): string {
  return seconds < 10 ? `${seconds.toFixed(1)} s` : `${Math.round(seconds)} s`;
}

/** The daily benchmark runs (at 06:00) between `start` and `end`, oldest first. */
export function buildBenchmark(appId: AlertsAppId, start: number, end: number, now: number): import('@postcard/shared').AlertsBenchmark {
  const latest = new Date(now);
  latest.setHours(BENCHMARK_HOUR, 0, 0, 0);
  if (latest.getTime() > now) latest.setDate(latest.getDate() - 1);
  const next = new Date(latest);
  next.setDate(next.getDate() + 1);

  const runs: import('@postcard/shared').BenchmarkRun[] = [];
  for (let runsAgo = 0; runsAgo < 120; runsAgo++) {
    const startedAt = new Date(latest);
    startedAt.setDate(startedAt.getDate() - runsAgo);
    const at = startedAt.getTime();
    if (at < start) break;
    if (at >= end) continue;

    const random = new SeededRandom(seedFor(appId, 7000 + Math.floor(at / HOUR_MS)));
    const failures = BENCHMARK_FAILURES[appId].filter((failure) => failure.runsAgo === runsAgo);
    const failed = new Set<string>();
    const checks = BENCHMARK_CHECKS.map((check): import('@postcard/shared').BenchmarkCheck => {
      const limit = check.limitSeconds === null ? null : `under ${check.limitSeconds} s`;
      if (check.needs && failed.has(check.needs)) {
        return { id: check.id, name: check.name, description: check.description, status: 'skipped', measured: null, limit, note: 'Skipped: needs the check above.' };
      }
      const failure = failures.find((candidate) => candidate.check === check.id);
      if (failure) {
        failed.add(check.id);
        return { id: check.id, name: check.name, description: check.description, status: 'failed', measured: failure.measured, limit, note: failure.note };
      }
      if (check.typicalSeconds === null) {
        const measured = check.id === 'golden-set' ? '412 of 412 right' : check.id === 'duplicate' ? '1 notification' : 'nothing sent';
        return { id: check.id, name: check.name, description: check.description, status: 'passed', measured, limit, note: null };
      }
      const slow = random.chance(0.04);
      const seconds = slow ? check.limitSeconds! * (1.2 + random.nextFraction()) : check.typicalSeconds * (0.6 + random.nextFraction() * 0.9);
      return {
        id: check.id,
        name: check.name,
        description: check.description,
        status: slow ? 'slow' : 'passed',
        measured: formatBenchmarkSeconds(seconds),
        limit,
        note: slow ? 'Worked, but took longer than the limit.' : null,
      };
    });
    // Each run replays the whole day before it.
    const periodEnd = new Date(startedAt);
    periodEnd.setHours(0, 0, 0, 0);
    const periodStart = new Date(periodEnd);
    periodStart.setDate(periodStart.getDate() - 1);
    const durationSeconds = Math.round(1100 + random.nextFraction() * 700);
    const profile = ALERTS_PROFILES[appId];
    const expectedNotifications = Math.round(profile.publishedPerHour * 14 * profile.matchRate * profile.peoplePerMatch * (0.85 + random.nextFraction() * 0.3));
    const difference = BENCHMARK_DIFFERENCES[appId].find((candidate) => candidate.runsAgo === runsAgo);
    runs.push({
      id: `run-${startedAt.toISOString().slice(0, 10)}`,
      startedAt: startedAt.toISOString(),
      durationSeconds,
      status: difference ? 'failed' : 'passed',
      checks,
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
      expectedNotifications,
      actualNotifications: expectedNotifications + (difference?.alerts ?? []).reduce((total, alert) => total + alert.difference, 0),
      alertDifferences: [...(difference?.alerts ?? [])].sort((first, second) => Math.abs(second.difference) - Math.abs(first.difference)),
    });
  }

  return {
    schedule: `Every day at ${String(BENCHMARK_HOUR).padStart(2, '0')}:00`,
    nextRunAt: end > now ? next.toISOString() : null,
    runs: runs.reverse(),
  };
}
