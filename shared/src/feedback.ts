import type { CapturedContext } from './captured-context';
import type { JiraListItem } from './jira';
import type { Reporter, TrackedAppId } from './tracked-apps';

export type FeedbackKind = 'bug' | 'confusing' | 'idea' | 'other';

/** `null` means nobody has looked at it yet (shown as "To do"). */
export type TriageStatus = 'blocked' | 'needs-product' | 'in-progress' | 'done' | null;

/** The team's shared triage annotations on one feedback item. */
export interface Triage {
  status: TriageStatus;
  handledAt: string | null;
}

/** The Jira issue that holds an item. Jira is where feedback and error statuses live. */
export interface JiraIssueLink {
  key: string;
  url: string;
}

/** What the feedback list needs for one row. */
export interface FeedbackSummary {
  id: string;
  appId: TrackedAppId;
  createdAt: string;
  kind: FeedbackKind;
  message: string;
  route: string;
  reporter: Reporter;
  hasScreenshot: boolean;
  problemCount: number;
  pickedElementSummary: string | null;
  triage: Triage;
  /** The issue this item is. Its key is also the item's id. */
  jira: JiraListItem;
}

/** Everything about one feedback item, for the detail view. */
export interface FeedbackDetail extends FeedbackSummary {
  userAgent: string;
  context: CapturedContext;
}

/** A partial triage change sent from the client. Omitted fields stay as they are. */
export interface TriageUpdate {
  status?: TriageStatus;
}
