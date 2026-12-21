import { Injectable } from '@nestjs/common';
import type {
  AiSuggestionEvent,
  ErrorKind,
  ErrorOccurrence,
  ErrorTriage,
  FeedbackDetail,
  SurveyResponse,
  TrackedAppId,
} from '@postcard/shared';
import type { EnvironmentTier } from 'postcard-common';
import { generateMockData } from './mock-data-generator';

/** A mock feedback item: what the fake Jira is filled with. The Jira link comes from the issue. */
export type MockFeedback = Omit<FeedbackDetail, 'jira'>;

/** One stored error occurrence. The errors page groups these by fingerprint. */
export interface ErrorOccurrenceRecord extends ErrorOccurrence {
  appId: TrackedAppId;
  kind: ErrorKind;
  message: string;
  /** Which environment it was logged in, when the log says. */
  environment?: EnvironmentTier;
}

/**
 * An in-memory stand-in for the real database.
 *
 * Every feature service reads and writes through this class, so connecting
 * a real database later means replacing this one class. Changes last until
 * the server restarts.
 */
@Injectable()
export class MockDatabase {
  readonly feedback: MockFeedback[];
  readonly errorOccurrences: ErrorOccurrenceRecord[];
  /** The team's triage per error group, by fingerprint. Groups without an entry are "open". */
  readonly errorTriage: Map<string, ErrorTriage>;
  readonly aiSuggestionEvents: AiSuggestionEvent[];
  readonly surveyResponses: SurveyResponse[];

  constructor() {
    const generated = generateMockData(2026, new Date());
    this.feedback = generated.feedback;
    this.errorOccurrences = generated.errorOccurrences;
    this.errorTriage = generated.errorTriage;
    this.aiSuggestionEvents = generated.aiSuggestionEvents;
    this.surveyResponses = generated.surveyResponses;
  }
}
