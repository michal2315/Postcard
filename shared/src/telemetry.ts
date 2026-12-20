import type { Reporter, TrackedAppId } from './tracked-apps';

export type AiSuggestionAction = 'accepted' | 'edited' | 'rejected';

/** What a user did with one AI-generated suggestion. */
export interface AiSuggestionEvent {
  id: string;
  appId: TrackedAppId;
  createdAt: string;
  action: AiSuggestionAction;
  suggestedText: string;
  finalText: string;
  route: string;
  /** The summary the suggestion was for. */
  subjectTitle: string;
  /** A link to that summary in the app. */
  subjectUrl: string;
  reporter: Reporter;
}

export interface SurveyResponse {
  id: string;
  appId: TrackedAppId;
  createdAt: string;
  surveyName: string;
  answers: SurveyAnswer[];
  reporter: Reporter;
}

export interface SurveyAnswer {
  question: string;
  answer: string;
}
