import type { FeedbackKind } from './feedback';

/** One choice in an autocomplete, from Jira. */
export interface JiraOption {
  /** What gets saved: a name, a username or an issue key. */
  value: string;
  label: string;
  /** A second, quieter line: an issue's title, a person's username. */
  hint: string | null;
}

/** Another issue, as shown on a chip. */
export interface JiraIssueRefSummary {
  key: string;
  title: string;
  url: string;
}

/** A link to another issue, read from this issue's side: "blocks PC-12". */
export interface JiraIssueRelation {
  id: string;
  /** How this issue relates to the other one, in Jira's words, e.g. "is blocked by". */
  relation: string;
  issue: JiraIssueRefSummary;
}

/** Everything about an issue that can be changed from Postcard, apart from its status. */
export interface JiraIssueFields {
  key: string;
  url: string;
  title: string;
  /** The team's own text: the top of the Jira description, above what Postcard captured. */
  notes: string;
  /** Only feedback has a kind. */
  kind: FeedbackKind | null;
  type: string;
  priority: string | null;
  /** The first one that is an app's name decides which app feedback belongs to. */
  components: string[];
  assignee: { username: string; fullName: string } | null;
  /** Without the labels Postcard keeps for itself. */
  labels: string[];
  epic: JiraIssueRefSummary | null;
  links: JiraIssueRelation[];
}

/** A partial change. Omitted fields stay as they are; null clears. */
export interface JiraIssueUpdate {
  title?: string;
  notes?: string;
  /** The notes the edit started from, so nobody's change in Jira is overwritten unseen. */
  previousNotes?: string;
  kind?: FeedbackKind;
  type?: string;
  priority?: string;
  components?: string[];
  assignee?: string | null;
  labels?: string[];
  epic?: string | null;
}

/** One direction of a Jira link type: "blocks" and "is blocked by" are two of these. */
export interface JiraRelationOption {
  typeName: string;
  direction: 'outward' | 'inward';
  label: string;
}

export interface JiraLinkRequest {
  typeName: string;
  direction: 'outward' | 'inward';
  issueKey: string;
}

/** The choices short enough to load at once. The rest are searched as people type. */
export interface JiraChoices {
  priorities: string[];
  types: string[];
  components: string[];
  relations: JiraRelationOption[];
}

/** The Jira issue behind a row in the feedback or errors list, with what the list can be filtered by. */
export interface JiraListItem {
  key: string;
  url: string;
  title: string;
  priority: string | null;
  components: string[];
  /** Without the labels Postcard keeps for itself. */
  labels: string[];
  epic: { key: string; title: string } | null;
  hasNotes: boolean;
}

/** The boards to link to from the feedback and errors pages. Null when the team hasn't set one. */
export interface JiraBoardLinks {
  feedback: string | null;
  errors: string | null;
}
