import type { JiraBoard, JiraChoices, JiraLinkRequest, JiraOption } from '@postcard/shared';

export interface NewJiraIssue {
  projectKey: string;
  /** The app's name. Left off, with a warning, if the Jira project has no such component. */
  component: string;
  summary: string;
  /** Jira wiki markup (Server and Data Center, REST v2). */
  description: string;
  issueType: string;
  /**
   * Always includes `postcard` and one `postcard-id-<id>` label: Postcard finds its own issues
   * by them, so running the sync twice never makes a second issue.
   */
  labels: string[];
}

export interface JiraIssueRef {
  id: string;
  key: string;
  /** The issue's page, for people. */
  url: string;
}

/** Jira groups every workflow status into one of three categories; Postcard falls back on them for statuses it doesn't know by name. */
export type JiraStatusCategory = 'new' | 'indeterminate' | 'done';

export interface JiraAttachmentInfo {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  /** Where Jira serves the file. Empty in the fake. */
  contentUrl: string;
}

/** An issue as Postcard reads it back. */
export interface JiraIssue extends JiraIssueRef {
  type: string;
  priority: string | null;
  components: string[];
  assignee: { username: string; fullName: string } | null;
  epicKey: string | null;
  links: { id: string; relation: string; issueKey: string; issueTitle: string }[];
  summary: string;
  description: string;
  labels: string[];
  status: { name: string; category: JiraStatusCategory };
  created: string;
  /** When the status last moved to another category (Jira's statuscategorychangedate). */
  statusChangedAt: string | null;
  resolvedAt: string | null;
  attachments: JiraAttachmentInfo[];
}

export interface JiraAttachment {
  filename: string;
  contentType: string;
  content: Buffer;
}

/** Which issues to read. All labels must be on the issue; dates are yyyy-mm-dd, `to` exclusive. */
export interface JiraIssueQuery {
  projectKeys: string[];
  labels: string[];
  createdFrom?: string | null;
  createdTo?: string | null;
}

/** A partial change to an issue's own fields. Omitted ones stay as they are; null clears. */
export interface JiraFieldChange {
  summary?: string;
  description?: string;
  type?: string;
  priority?: string;
  components?: string[];
  assignee?: string | null;
  epicKey?: string | null;
}

/** What Postcard needs from Jira. HttpJiraClient for the real one, FakeJira here. */
export abstract class JiraClient {
  abstract createIssue(issue: NewJiraIssue): Promise<JiraIssueRef>;
  abstract addAttachments(issueKey: string, attachments: JiraAttachment[]): Promise<void>;
  abstract searchIssues(query: JiraIssueQuery): Promise<JiraIssue[]>;
  abstract getIssue(issueKey: string): Promise<JiraIssue | null>;
  abstract downloadAttachment(attachment: JiraAttachmentInfo): Promise<Buffer>;
  /** Moves the issue to the status with this name, through whichever transition leads there. */
  abstract moveToStatus(issueKey: string, statusName: string): Promise<void>;
  abstract updateLabels(issueKey: string, change: { add?: string[]; remove?: string[] }): Promise<void>;
  abstract addComment(issueKey: string, body: string): Promise<void>;
  abstract updateFields(issueKey: string, change: JiraFieldChange): Promise<void>;
  abstract addLink(issueKey: string, link: JiraLinkRequest): Promise<void>;
  abstract removeLink(linkId: string): Promise<void>;

  /** Lookups for the autocompletes. An empty search gives the first few. */
  abstract choices(projectKey: string): Promise<JiraChoices>;
  abstract findUsers(projectKey: string, search: string): Promise<JiraOption[]>;
  abstract findLabels(search: string): Promise<JiraOption[]>;
  abstract findEpics(search: string): Promise<JiraOption[]>;
  abstract findIssues(search: string): Promise<JiraOption[]>;
  abstract findProjects(search: string): Promise<JiraOption[]>;
  abstract findBoards(projectKey: string, search: string): Promise<JiraBoard[]>;
  /** The page of an issue or board, for people. */
  abstract issueUrl(issueKey: string): string;
  abstract boardUrl(boardId: number): string;
}

export const POSTCARD_LABEL = 'postcard';
export const FEEDBACK_LABEL = 'postcard-feedback';
export const ERROR_LABEL = 'postcard-error';
/** On an error issue in To Do: the team decided not to fix it. Boards leave these out by this label. */
export const IGNORED_LABEL = 'postcard-ignored';

export function postcardIdLabel(postcardId: string): string {
  return `postcard-id-${postcardId}`;
}

export function postcardIdOf(issue: Pick<JiraIssue, 'labels'>): string | null {
  return issue.labels.find((label) => label.startsWith('postcard-id-'))?.slice('postcard-id-'.length) ?? null;
}

/** Labels Postcard keeps for itself: people don't see or edit them in Postcard. */
export function isPostcardLabel(label: string): boolean {
  return label === POSTCARD_LABEL || /^(postcard-|app-|kind-|env-)/.test(label);
}

export function appLabel(appId: string): string {
  return `app-${appId}`;
}

export function labelValue(issue: Pick<JiraIssue, 'labels'>, prefix: string): string | null {
  return issue.labels.find((label) => label.startsWith(prefix))?.slice(prefix.length) ?? null;
}

/** Jira understood but said no: a status the workflow doesn't allow, a value it doesn't know. The message is fit to show. */
export class JiraRejectedError extends Error {
  constructor(
    message: string,
    /** The fields Jira objected to, by its own names. */
    readonly fields: string[] = [],
  ) {
    super(message);
  }
}
