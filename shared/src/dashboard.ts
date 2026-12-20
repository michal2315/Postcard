import type { FeedbackKind, TriageStatus } from './feedback';
import type { TrackedAppId } from './tracked-apps';

/**
 * Everything the dashboard shows for the picked app and date range.
 * The chart covers the whole range. Everything else counts feedback reported in the range, as it stands now.
 */
export interface DashboardSummary {
  /** How many feedback items were open at the end of each hour (or every few hours on long ranges), by kind. Oldest first. */
  openFeedbackByHour: HourlyOpenFeedback[];
  stats: FeedbackStats;
  /** Open feedback only. `null` status means "To do". */
  openByStatus: { status: Exclude<TriageStatus, 'done'>; count: number }[];
  openByAge: RankedItem[];
  /** Only filled in when every app is selected. */
  openByApp: { appId: TrackedAppId; count: number }[];
  topReporters: RankedItem[];
  aiSuggestionOutcomes: { accepted: number; edited: number; rejected: number };
}

export interface HourlyOpenFeedback {
  /** The end of the hour, as an ISO timestamp. */
  hour: string;
  counts: Record<FeedbackKind, number>;
}

export interface FeedbackStats {
  /** Reported in the range. */
  reported: number;
  /** Reported in the range and not done yet. */
  openFeedback: number;
  /** Open and nobody has looked at it yet. */
  toDo: number;
  needsProduct: number;
  blocked: number;
  /** When the oldest open item came in, or null when nothing is open. */
  oldestOpenCreatedAt: string | null;
  /** Median time from report to done, for items reported in the range and done. Null when none are. */
  medianSecondsToDone: number | null;
}

export interface RankedItem {
  label: string;
  count: number;
}
