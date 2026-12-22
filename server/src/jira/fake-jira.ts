import type { JiraBoard, JiraChoices, JiraLinkRequest, JiraOption } from '@postcard/shared';
import {
  FAKE_BOARDS,
  FAKE_COMPONENTS,
  FAKE_DEVELOPMENT_ISSUES,
  FAKE_PRIORITIES,
  FAKE_PROJECTS,
  FAKE_RELATIONS,
  FAKE_TYPES,
  FAKE_USERS,
} from './fake-jira-directory';
import { JIRA_CONFIG } from './jira-config';
import {
  JiraClient,
  JiraRejectedError,
  type JiraAttachment,
  type JiraAttachmentInfo,
  type JiraFieldChange,
  type JiraIssue,
  type JiraIssueQuery,
  type JiraIssueRef,
  type JiraStatusCategory,
  type NewJiraIssue,
} from './jira-client';

/** The fake workflow: every status reachable from every other, like a simple Jira board. */
const WORKFLOW: Record<string, JiraStatusCategory> = {
  [JIRA_CONFIG.statuses.toDo]: 'new',
  [JIRA_CONFIG.statuses.needsProduct]: 'new',
  [JIRA_CONFIG.statuses.inProgress]: 'indeterminate',
  [JIRA_CONFIG.statuses.blocked]: 'indeterminate',
  [JIRA_CONFIG.statuses.dev]: 'indeterminate',
  [JIRA_CONFIG.statuses.prod]: 'done',
};

const SUGGESTIONS = 12;

interface StoredIssue extends JiraIssue {
  files: Map<string, Buffer>;
  comments: string[];
}

/** An in-memory Jira, until Postcard runs on the internal network. Forgets everything on restart. */
export class FakeJira extends JiraClient {
  private readonly issues: StoredIssue[] = [];
  /** Each project counts its own issues. */
  private readonly lastNumbers = new Map<string, number>();
  private nextLink = 1;
  private nextAttachment = 1;

  constructor() {
    super();
    for (const { title, type } of FAKE_DEVELOPMENT_ISSUES) {
      this.seedIssue({ projectKey: 'TAV', component: '', summary: title, description: '', issueType: type, labels: [] }, '2026-11-02T08:00:00.000Z');
    }
  }

  async createIssue(issue: NewJiraIssue): Promise<JiraIssueRef> {
    return this.seedIssue(issue, new Date().toISOString());
  }

  /** For filling the fake with history: an issue created at a given time. */
  seedIssue(issue: NewJiraIssue, created: string): JiraIssueRef {
    const number = (this.lastNumbers.get(issue.projectKey) ?? 0) + 1;
    this.lastNumbers.set(issue.projectKey, number);
    const key = `${issue.projectKey}-${number}`;
    const stored: StoredIssue = {
      id: String(10_000 + this.issues.length),
      key,
      url: this.issueUrl(key),
      summary: issue.summary,
      description: issue.description,
      labels: [...issue.labels],
      type: issue.issueType,
      priority: 'Medium',
      components: FAKE_COMPONENTS.includes(issue.component) ? [issue.component] : [],
      assignee: null,
      epicKey: null,
      links: [],
      status: { name: JIRA_CONFIG.statuses.toDo, category: 'new' },
      created,
      statusChangedAt: null,
      resolvedAt: null,
      attachments: [],
      files: new Map(),
      comments: [],
    };
    this.issues.push(stored);
    return { id: stored.id, key, url: stored.url };
  }

  /** For filling the fake with history: a status set at a given time. */
  seedStatus(issueKey: string, statusName: string, changedAt: string): void {
    const issue = this.find(issueKey);
    const category = WORKFLOW[statusName] ?? 'indeterminate';
    issue.status = { name: statusName, category };
    issue.statusChangedAt = changedAt;
    issue.resolvedAt = category === 'done' ? changedAt : null;
  }

  async addAttachments(issueKey: string, attachments: JiraAttachment[]): Promise<void> {
    const issue = this.find(issueKey);
    for (const attachment of attachments) {
      const id = String(this.nextAttachment++);
      issue.attachments.push({ id, filename: attachment.filename, mimeType: attachment.contentType, size: attachment.content.length, contentUrl: '' });
      issue.files.set(id, attachment.content);
    }
  }

  async searchIssues(query: JiraIssueQuery): Promise<JiraIssue[]> {
    return this.issues
      .filter(
        (issue) =>
          query.projectKeys.some((projectKey) => issue.key.startsWith(`${projectKey}-`)) &&
          query.labels.every((label) => issue.labels.includes(label)) &&
          (!query.createdFrom || issue.created.slice(0, 10) >= query.createdFrom) &&
          (!query.createdTo || issue.created.slice(0, 10) < query.createdTo),
      )
      .sort((first, second) => second.created.localeCompare(first.created))
      .map(copy);
  }

  async getIssue(issueKey: string): Promise<JiraIssue | null> {
    const issue = this.issues.find((candidate) => candidate.key === issueKey);
    return issue ? copy(issue) : null;
  }

  async downloadAttachment(attachment: JiraAttachmentInfo): Promise<Buffer> {
    for (const issue of this.issues) {
      const content = issue.files.get(attachment.id);
      if (content) return content;
    }
    throw new Error(`No attachment ${attachment.id}`);
  }

  async moveToStatus(issueKey: string, statusName: string): Promise<void> {
    const issue = this.find(issueKey);
    const category = WORKFLOW[statusName];
    if (!category) throw new JiraRejectedError(`${issueKey} can't move to "${statusName}": the workflow has no such status.`);
    if (issue.status.name === statusName) return;
    this.seedStatus(issueKey, statusName, new Date().toISOString());
  }

  async updateLabels(issueKey: string, change: { add?: string[]; remove?: string[] }): Promise<void> {
    const issue = this.find(issueKey);
    issue.labels = [...new Set([...issue.labels.filter((label) => !change.remove?.includes(label)), ...(change.add ?? [])])];
  }

  async addComment(issueKey: string, body: string): Promise<void> {
    this.find(issueKey).comments.push(body);
  }

  async updateFields(issueKey: string, change: JiraFieldChange): Promise<void> {
    const issue = this.find(issueKey);
    if (change.priority !== undefined) requireKnown(change.priority, FAKE_PRIORITIES, 'priority');
    if (change.type !== undefined) requireKnown(change.type, FAKE_TYPES, 'issuetype');
    for (const component of change.components ?? []) requireKnown(component, FAKE_COMPONENTS, 'components');
    const assignee = change.assignee ? FAKE_USERS.find((user) => user.username === change.assignee) : null;
    if (change.assignee && !assignee) throw new JiraRejectedError(`User '${change.assignee}' does not exist.`, ['assignee']);
    if (change.epicKey && this.issues.find((other) => other.key === change.epicKey)?.type !== 'Epic') {
      throw new JiraRejectedError(`${change.epicKey} is not an epic.`, ['epic']);
    }
    if (change.summary !== undefined) issue.summary = change.summary;
    if (change.description !== undefined) issue.description = change.description;
    if (change.type !== undefined) issue.type = change.type;
    if (change.priority !== undefined) issue.priority = change.priority;
    if (change.components !== undefined) issue.components = [...change.components];
    if (change.assignee !== undefined) issue.assignee = assignee ?? null;
    if (change.epicKey !== undefined) issue.epicKey = change.epicKey;
  }

  async addLink(issueKey: string, link: JiraLinkRequest): Promise<void> {
    const other = this.issues.find((issue) => issue.key === link.issueKey);
    if (!other) throw new JiraRejectedError(`Issue Does Not Exist: ${link.issueKey}`);
    const labelFor = (direction: string): string | undefined => {
      const relations = FAKE_RELATIONS.filter((relation) => relation.typeName === link.typeName);
      return (relations.find((relation) => relation.direction === direction) ?? relations[0])?.label;
    };
    const here = labelFor(link.direction);
    const there = labelFor(link.direction === 'outward' ? 'inward' : 'outward');
    if (!here || !there) throw new JiraRejectedError(`No issue link type with name '${link.typeName}' found.`);
    const issue = this.find(issueKey);
    const id = String(this.nextLink++);
    // Both issues show the link, each from its own side.
    issue.links.push({ id, relation: here, issueKey: other.key, issueTitle: other.summary });
    other.links.push({ id, relation: there, issueKey: issue.key, issueTitle: issue.summary });
  }

  async removeLink(linkId: string): Promise<void> {
    for (const issue of this.issues) issue.links = issue.links.filter((link) => link.id !== linkId);
  }

  async choices(): Promise<JiraChoices> {
    return { priorities: FAKE_PRIORITIES, types: FAKE_TYPES, components: FAKE_COMPONENTS, relations: FAKE_RELATIONS };
  }

  async findUsers(_projectKey: string, search: string): Promise<JiraOption[]> {
    return FAKE_USERS.filter((user) => contains(search, user.fullName, user.username)).map((user) => ({ value: user.username, label: user.fullName, hint: user.username }));
  }

  async findLabels(search: string): Promise<JiraOption[]> {
    const labels = new Set(['regression', 'quick-win', 'needs-design', 'accessibility', ...this.issues.flatMap((issue) => issue.labels)]);
    return [...labels].filter((label) => contains(search, label)).sort().map((label) => ({ value: label, label, hint: null }));
  }

  async findEpics(search: string): Promise<JiraOption[]> {
    return this.findByTitle(search, (issue) => issue.type === 'Epic');
  }

  async findIssues(search: string): Promise<JiraOption[]> {
    return this.findByTitle(search, (issue) => issue.type !== 'Epic');
  }

  async findProjects(search: string): Promise<JiraOption[]> {
    return FAKE_PROJECTS.filter((project) => contains(search, project.key, project.name)).map((project) => ({ value: project.key, label: project.key, hint: project.name }));
  }

  async findBoards(projectKey: string, search: string): Promise<JiraBoard[]> {
    return FAKE_BOARDS.filter((board) => board.projectKey === projectKey && contains(search, board.name)).map(({ id, name }) => ({ id, name }));
  }

  issueUrl(issueKey: string): string {
    return `https://jira.invalid/browse/${issueKey}`;
  }

  boardUrl(boardId: number): string {
    return `https://jira.invalid/secure/RapidBoard.jspa?rapidView=${boardId}`;
  }

  private findByTitle(search: string, isWanted: (issue: StoredIssue) => boolean): JiraOption[] {
    return this.issues
      .filter((issue) => isWanted(issue) && contains(search, issue.key, issue.summary))
      .slice(0, SUGGESTIONS)
      .map((issue) => ({ value: issue.key, label: issue.key, hint: issue.summary }));
  }

  private find(issueKey: string): StoredIssue {
    const issue = this.issues.find((candidate) => candidate.key === issueKey);
    if (!issue) throw new Error(`No issue ${issueKey}`);
    return issue;
  }
}

function contains(search: string, ...texts: string[]): boolean {
  return texts.some((text) => text.toLowerCase().includes(search.trim().toLowerCase()));
}

function requireKnown(value: string, known: string[], field: string): void {
  if (!known.includes(value)) throw new JiraRejectedError(`"${value}" is not a valid ${field}.`, [field]);
}

function copy({ files: _files, comments: _comments, ...issue }: StoredIssue): JiraIssue {
  return structuredClone(issue);
}
