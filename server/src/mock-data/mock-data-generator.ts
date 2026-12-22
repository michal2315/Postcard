import type {
  AiSuggestionEvent,
  ErrorTriage,
  FeedbackDetail,
  FeedbackKind,
  SurveyResponse,
  Triage,
  TrackedAppId,
} from '@postcard/shared';
import { summarisePickedElements } from '../feedback/feedback-issue';
import type { ErrorOccurrenceRecord, MockFeedback } from './mock-database';
import { fillRoutePattern, generateCapturedContext } from './captured-context-generator';
import {
  SAMPLE_CONTENT,
  SAMPLE_REPORTERS,
  SURVEY_QUESTIONS,
  type AppSampleContent,
  type SampleErrorGroup,
} from './sample-content';
import { addSeconds, SeededRandom } from './seeded-random';
import { APP_URLS, TRACKED_APP_IDS } from '../tracked-apps/tracked-apps.catalog';

const DAY_MS = 86_400_000;

type ErrorPattern = 'steady' | 'rising' | 'new' | 'fixed' | 'back-again';

/** The apps release every 3 days; versions are named after the release date, e.g. 2026.12.06, so they sort as text. */
export function releaseRunningAt(time: Date): string {
  const dayNumber = Math.floor(time.getTime() / DAY_MS);
  const releaseDay = new Date((dayNumber - (dayNumber % 3)) * DAY_MS);
  const twoDigits = (value: number): string => String(value).padStart(2, '0');
  return `${releaseDay.getUTCFullYear()}.${twoDigits(releaseDay.getUTCMonth() + 1)}.${twoDigits(releaseDay.getUTCDate())}`;
}

/** How many days back the mock data goes. */
const HISTORY_DAYS = 30;
/**
 * Feedback goes back further, so the dashboard's 30-day "open feedback" chart
 * starts with a backlog instead of at zero.
 */
const FEEDBACK_HISTORY_DAYS = 60;
/** Feedback older than this is mostly done by now. */
const SETTLED_FEEDBACK_AGE_SECONDS = 30 * 86400;

export interface GeneratedMockData {
  feedback: MockFeedback[];
  errorOccurrences: ErrorOccurrenceRecord[];
  /** The team's starting triage on some error groups, by fingerprint. */
  errorTriage: Map<string, ErrorTriage>;
  aiSuggestionEvents: AiSuggestionEvent[];
  surveyResponses: SurveyResponse[];
}

/** Builds a month of believable data for every tracked app. */
export function generateMockData(seed: number, now: Date): GeneratedMockData {
  const random = new SeededRandom(seed);
  const generated: GeneratedMockData = {
    feedback: [],
    errorOccurrences: [],
    errorTriage: new Map(),
    aiSuggestionEvents: [],
    surveyResponses: [],
  };

  for (const appId of TRACKED_APP_IDS) {
    const generator = new AppMockDataGenerator(appId, SAMPLE_CONTENT[appId], random, now);
    generated.feedback.push(...generator.generateFeedback(random.integerBetween(44, 68)));
    generator.generateErrors(generated.errorOccurrences, generated.errorTriage);
    // Only Summer has AI suggestions.
    if (appId === 'summer') {
      generated.aiSuggestionEvents.push(...generator.generateAiSuggestionEvents(random.integerBetween(30, 50)));
    }
    generated.surveyResponses.push(...generator.generateSurveyResponses(random.integerBetween(5, 12)));
  }
  return generated;
}

class AppMockDataGenerator {
  constructor(
    private readonly appId: TrackedAppId,
    private readonly content: AppSampleContent,
    private readonly random: SeededRandom,
    private readonly now: Date,
  ) {}

  generateFeedback(count: number): MockFeedback[] {
    return Array.from({ length: count }, () => {
      const kind = this.random.pickWeighted<FeedbackKind>({ bug: 4, idea: 3, other: 1 });
      const reporter = this.random.pickOne(SAMPLE_REPORTERS);
      const createdAt = this.random.timestampInLastDays(FEEDBACK_HISTORY_DAYS, this.now);
      const routePattern = this.random.pickOne(this.content.routes);
      const context = generateCapturedContext({
        random: this.random,
        content: this.content,
        reporter,
        createdAt,
        routePattern,
        hasFailedRequests: kind === 'bug' && this.random.chance(0.6),
      });

      return {
        id: this.random.uuid(),
        appId: this.appId,
        createdAt,
        kind,
        message: this.random.pickOne(this.content.feedbackMessages[kind]),
        route: context.route.url,
        reporter,
        hasScreenshot: this.random.chance(0.85),
        problemCount: context.failedRequests.length,
        pickedElementsSummary: summarisePickedElements(context.pickedElements),
        triage: this.generateTriage(createdAt),
        userAgent: context.browser.userAgent,
        context,
      };
    });
  }

  /**
   * Each error group follows a believable pattern over the last 30 days, so trends and
   * tags have something to show: steady, rising, brand new, fixed (stopped), or fixed
   * and then back again. Some groups also start with the team's triage on them.
   */
  generateErrors(occurrences: ErrorOccurrenceRecord[], triage: Map<string, ErrorTriage>): void {
    const patterns: ErrorPattern[] = ['steady', 'rising', 'new', 'fixed', 'back-again'];
    // Shuffle so each app gets the patterns on different errors.
    for (let index = patterns.length - 1; index > 0; index--) {
      const swapIndex = this.random.integerBetween(0, index);
      [patterns[index], patterns[swapIndex]] = [patterns[swapIndex]!, patterns[index]!];
    }

    this.content.errorGroups.forEach((errorGroup, groupIndex) => {
      const fingerprint = `${this.appId}-${errorGroup.kind}-${groupIndex}`;
      const pattern = patterns[groupIndex % patterns.length]!;
      const days = this.errorDays(pattern);
      for (const daysAgo of days) {
        occurrences.push(this.generateErrorOccurrence(errorGroup, fingerprint, daysAgo));
      }

      const daysAgoToIso = (daysAgo: number): string => new Date(this.now.getTime() - daysAgo * DAY_MS).toISOString();
      if (pattern === 'fixed') {
        triage.set(fingerprint, { status: 'prod', statusChangedAt: daysAgoToIso(11) });
      } else if (pattern === 'back-again') {
        triage.set(fingerprint, { status: 'prod', statusChangedAt: daysAgoToIso(13) });
      } else if (pattern === 'steady' && errorGroup.kind === 'dead-click') {
        triage.set(fingerprint, { status: 'ignored', statusChangedAt: daysAgoToIso(20) });
      } else if (pattern === 'rising') {
        triage.set(fingerprint, { status: this.random.chance(0.5) ? 'investigating' : 'dev', statusChangedAt: daysAgoToIso(2) });
      }
    });
  }

  /** How many days ago each occurrence happened, for one pattern. */
  private errorDays(pattern: ErrorPattern): number[] {
    const count = (minimum: number, maximum: number): number => this.random.integerBetween(minimum, maximum);
    const between = (oldest: number, newest: number): number => this.random.integerBetween(newest, oldest);
    switch (pattern) {
      case 'steady':
        return Array.from({ length: count(12, 30) }, () => between(29, 0));
      case 'rising':
        // More and more often: most occurrences are recent.
        return Array.from({ length: count(25, 45) }, () => Math.floor(30 * this.random.nextFraction() ** 2.2));
      case 'new':
        return Array.from({ length: count(6, 18) }, () => between(2, 0));
      case 'fixed':
        return Array.from({ length: count(10, 25) }, () => between(29, 12));
      case 'back-again':
        return [
          ...Array.from({ length: count(10, 20) }, () => between(29, 14)),
          ...Array.from({ length: count(3, 8) }, () => between(2, 0)),
        ];
    }
  }

  private generateErrorOccurrence(errorGroup: SampleErrorGroup, fingerprint: string, daysAgo: number): ErrorOccurrenceRecord {
    const timestamp = new Date(this.now.getTime() - daysAgo * DAY_MS);
    timestamp.setHours(this.random.integerBetween(8, 18), this.random.integerBetween(0, 59), this.random.integerBetween(0, 59), 0);
    if (timestamp > this.now) {
      timestamp.setTime(this.now.getTime() - this.random.integerBetween(1, 120) * 60_000);
    }
    const createdAt = timestamp.toISOString();
    // Mostly on its own page, sometimes on another one.
    const routePattern = this.random.chance(0.85) ? errorGroup.route : this.random.pickOne(this.content.routes);
    const { url } = fillRoutePattern(routePattern, this.random);
    const isRequestError = errorGroup.kind === 'http';
    return {
      id: this.random.uuid(),
      appId: this.appId,
      fingerprint,
      kind: errorGroup.kind,
      message: errorGroup.message,
      createdAt,
      route: url,
      routePattern,
      reporter: this.random.pickOne(SAMPLE_REPORTERS),
      release: releaseRunningAt(timestamp),
      requestId: isRequestError ? this.random.uuid() : null,
      source: errorGroup.source ?? null,
      stack: errorGroup.source === 'extension'
        ? `${errorGroup.message.replace('Summer extension: ', '')}\n    at captureSelection (chrome-extension://summer-extension/content-script.js:1:${this.random.integerBetween(1000, 9999)})\n    at MessagePort.onMessage (chrome-extension://summer-extension/content-script.js:1:${this.random.integerBetween(1000, 9999)})`
        : errorGroup.kind === 'error'
        ? `${errorGroup.message}\n    at renderView (main.js:1:${this.random.integerBetween(1000, 99999)})\n    at onDataLoaded (main.js:1:${this.random.integerBetween(1000, 99999)})\n    at HttpClient.subscribe (vendor.js:2:${this.random.integerBetween(1000, 99999)})`
        : null,
      failedRequest: isRequestError
        ? {
            method: errorGroup.message.split(' ')[0] ?? 'GET',
            url: errorGroup.message.split(' ')[1] ?? '/api',
            status: Number(/\d{3}/.exec(errorGroup.message)?.[0] ?? 0),
            statusText: errorGroup.message.split(/\d{3} /)[1] ?? 'No response',
            startedAt: createdAt,
            durationMs: this.random.integerBetween(1000, 30000),
            route: url,
            error: errorGroup.message.includes('no response') ? 'net::ERR_CONNECTION_RESET' : null,
            requestBody: null,
            responseBody: null,
          }
        : null,
    };
  }

  generateAiSuggestionEvents(count: number): AiSuggestionEvent[] {
    return Array.from({ length: count }, () => {
      const action = this.random.pickWeighted({ accepted: 6, edited: 3, rejected: 2 });
      const route = `/summaries/${this.random.integerBetween(100, 999)}`;
      const suggestedText = this.random.pickOne(this.content.aiSuggestions);
      return {
        id: this.random.uuid(),
        appId: this.appId,
        createdAt: this.timestamp(),
        action,
        suggestedText,
        finalText: action === 'edited' ? `${suggestedText.replace(/\.$/, '')}, with a few changes.` : action === 'accepted' ? suggestedText : '',
        route,
        subjectTitle: this.random.pickOne(this.content.aiSubjects),
        subjectUrl: `${APP_URLS[this.appId]}${route}`,
        reporter: this.random.pickOne(SAMPLE_REPORTERS),
      };
    });
  }

  generateSurveyResponses(count: number): SurveyResponse[] {
    return Array.from({ length: count }, () => ({
      id: this.random.uuid(),
      appId: this.appId,
      createdAt: this.timestamp(),
      surveyName: 'Pilot wrap-up survey',
      answers: SURVEY_QUESTIONS.map(({ question, answers }) => ({ question, answer: this.random.pickOne(answers) })),
      reporter: this.random.pickOne(SAMPLE_REPORTERS),
    }));
  }

  private generateTriage(createdAt: string): Triage {
    const ageSeconds = (this.now.getTime() - new Date(createdAt).getTime()) / 1000;
    const isSettled = ageSeconds > SETTLED_FEEDBACK_AGE_SECONDS;
    let status = this.random.pickWeighted(
      isSettled
        ? { untouched: 1, 'in-progress': 1, blocked: 1, 'needs-product': 1, dev: 2, prod: 14 }
        : { untouched: 5, 'in-progress': 2, blocked: 1, 'needs-product': 1, dev: 1, prod: 2 },
    );
    // In production somewhere between an hour and ten days after it came in, but never in the future.
    const handledAt = addSeconds(createdAt, this.random.integerBetween(3600, 86400 * 10));
    if (status === 'prod' && new Date(handledAt) > this.now) {
      status = 'dev';
    }
    const isInProduction = status === 'prod';
    // Priority and notes were removed. These draws stay so the rest of the mock data doesn't shift.
    this.random.pickWeighted({ none: 4, high: 1, medium: 2, low: 2 });
    this.random.chance(0.2);
    return {
      status: status === 'untouched' ? null : status,
      handledAt: isInProduction ? handledAt : null,
    };
  }

  private timestamp(): string {
    return this.random.timestampInLastDays(HISTORY_DAYS, this.now);
  }
}
