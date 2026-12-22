import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  AppScope,
  FeedbackKind,
  JiraBoardLinks,
  JiraChoices,
  JiraIssueFields,
  JiraIssueUpdate,
  JiraLinkRequest,
  JiraOption,
} from '@postcard/shared';
import { matchesAppScope } from '../common/list-filter';
import { TeamsService } from '../teams/teams.service';
import { TRACKED_APP_IDS } from '../tracked-apps/tracked-apps.catalog';
import { readDescription, replaceNotes } from './issue-description';
import { FEEDBACK_LABEL, isPostcardLabel, JiraClient, JiraRejectedError, labelValue, POSTCARD_LABEL, type JiraIssue } from './jira-client';

const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-\d+$/;
const KINDS: readonly FeedbackKind[] = ['bug', 'confusing', 'idea', 'other'];
const KIND_PREFIX = 'kind-';
const MAX_TITLE = 255;
const MAX_NOTES = 20_000;

/** Reads and edits the fields of Postcard's own issues, the same way for feedback and errors. */
@Injectable()
export class JiraIssuesService {
  /** Goes up with every change made here, so whoever keeps a copy of the issues knows to read them again. */
  changeCount = 0;

  constructor(
    private readonly jira: JiraClient,
    private readonly teams: TeamsService,
  ) {}

  async read(issueKey: string): Promise<JiraIssueFields> {
    return this.toFields(await this.findIssue(issueKey));
  }

  async update(issueKey: string, body: unknown): Promise<JiraIssueFields> {
    const update = readUpdate(body);
    const issue = await this.findIssue(issueKey);
    const { notes } = readDescription(issue.description);
    if (update.notes !== undefined && update.previousNotes !== undefined && update.previousNotes.trim() !== notes && update.notes.trim() !== notes) {
      throw new ConflictException("Someone else changed these notes in the meantime, so yours weren't saved. Copy them, then refresh to see theirs.");
    }
    if (update.epic === issueKey) throw new BadRequestException("An issue can't be its own epic");
    const labels = labelChange(issue, update);

    await this.changing(async () => {
      await this.jira.updateFields(issueKey, {
        ...(update.title !== undefined ? { summary: update.title.trim() } : {}),
        ...(update.notes !== undefined ? { description: replaceNotes(issue.description, update.notes) } : {}),
        ...(update.type !== undefined ? { type: update.type } : {}),
        ...(update.priority !== undefined ? { priority: update.priority } : {}),
        ...(update.components !== undefined ? { components: update.components } : {}),
        ...(update.assignee !== undefined ? { assignee: update.assignee } : {}),
        ...(update.epic !== undefined ? { epicKey: update.epic } : {}),
      });
      await this.jira.updateLabels(issueKey, labels);
    });
    return this.read(issueKey);
  }

  async addLink(issueKey: string, body: unknown): Promise<JiraIssueFields> {
    const link = (body ?? {}) as Partial<JiraLinkRequest>;
    if (typeof link.typeName !== 'string' || (link.direction !== 'outward' && link.direction !== 'inward') || !ISSUE_KEY.test(String(link.issueKey))) {
      throw new BadRequestException('A link needs a type, a direction and an issue key');
    }
    if (link.issueKey === issueKey) throw new BadRequestException("An issue can't be linked to itself");
    await this.findIssue(issueKey);
    await this.changing(() => this.jira.addLink(issueKey, link as JiraLinkRequest));
    return this.read(issueKey);
  }

  async removeLink(issueKey: string, linkId: string): Promise<JiraIssueFields> {
    const issue = await this.findIssue(issueKey);
    if (!issue.links.some((link) => link.id === linkId)) throw new NotFoundException(`${issueKey} has no link ${linkId}`);
    await this.changing(() => this.jira.removeLink(linkId));
    return this.read(issueKey);
  }

  /** The issue's project decides which priorities, types and components there are. */
  choices(issueKey: string): Promise<JiraChoices> {
    return this.asked(() => this.jira.choices(projectOf(issueKey)));
  }

  findUsers(issueKey: string, search: string): Promise<JiraOption[]> {
    return this.asked(() => this.jira.findUsers(projectOf(issueKey), search));
  }

  async findLabels(search: string): Promise<JiraOption[]> {
    return (await this.asked(() => this.jira.findLabels(search))).filter((label) => !isPostcardLabel(label.value));
  }

  findEpics(search: string): Promise<JiraOption[]> {
    return this.asked(() => this.jira.findEpics(search));
  }

  findIssues(search: string): Promise<JiraOption[]> {
    return this.asked(() => this.jira.findIssues(search));
  }

  findProjects(search: string): Promise<JiraOption[]> {
    return this.asked(() => this.jira.findProjects(search));
  }

  async findBoards(projectKey: string, search: string): Promise<JiraOption[]> {
    const boards = await this.asked(() => this.jira.findBoards(projectKey, search));
    return boards.map((board) => ({ value: String(board.id), label: board.name, hint: null }));
  }

  /** The boards of the apps' team. With several teams in view there is no single board to open. */
  async boardLinks(appScope: AppScope): Promise<JiraBoardLinks> {
    const settings = await Promise.all(TRACKED_APP_IDS.filter((appId) => matchesAppScope(appId, appScope)).map((appId) => this.teams.jiraFor(appId)));
    const link = (ids: (number | undefined)[]): string | null => {
      const id = ids[0];
      return id !== undefined && ids.every((other) => other === id) ? this.jira.boardUrl(id) : null;
    };
    return { feedback: link(settings.map((jira) => jira?.feedbackBoard?.id)), errors: link(settings.map((jira) => jira?.errorsBoard?.id)) };
  }

  private async toFields(issue: JiraIssue): Promise<JiraIssueFields> {
    const epic = issue.epicKey ? await this.jira.getIssue(issue.epicKey) : null;
    return {
      key: issue.key,
      url: issue.url,
      title: issue.summary,
      notes: readDescription(issue.description).notes,
      kind: issue.labels.includes(FEEDBACK_LABEL) ? ((labelValue(issue, KIND_PREFIX) as FeedbackKind | null) ?? 'other') : null,
      type: issue.type,
      priority: issue.priority,
      components: issue.components,
      assignee: issue.assignee,
      labels: issue.labels.filter((label) => !isPostcardLabel(label)),
      epic: issue.epicKey ? { key: issue.epicKey, title: epic?.summary ?? '', url: this.jira.issueUrl(issue.epicKey) } : null,
      links: issue.links.map((link) => ({
        id: link.id,
        relation: link.relation,
        issue: { key: link.issueKey, title: link.issueTitle, url: this.jira.issueUrl(link.issueKey) },
      })),
    };
  }

  /** Only issues Postcard opened: it isn't a way to edit the rest of Jira. */
  private async findIssue(issueKey: string): Promise<JiraIssue> {
    const issue = ISSUE_KEY.test(issueKey) ? await this.jira.getIssue(issueKey) : null;
    if (!issue?.labels.includes(POSTCARD_LABEL)) throw new NotFoundException(`No Postcard issue ${issueKey}`);
    return issue;
  }

  private async changing(change: () => Promise<void>): Promise<void> {
    try {
      await this.asked(change);
    } finally {
      // Also when it failed: part of it may have gone through.
      this.changeCount++;
    }
  }

  /** Passes on Jira's own reason when it refuses. */
  private async asked<Result>(call: () => Promise<Result>): Promise<Result> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof JiraRejectedError) throw new ConflictException(error.message);
      throw error;
    }
  }
}

function projectOf(issueKey: string): string {
  if (!ISSUE_KEY.test(issueKey)) throw new BadRequestException(`"${issueKey}" is not an issue key`);
  return issueKey.slice(0, issueKey.lastIndexOf('-'));
}

/** Only the difference, so labels someone adds in Jira at the same time aren't lost. */
function labelChange(issue: JiraIssue, update: JiraIssueUpdate): { add: string[]; remove: string[] } {
  const add: string[] = [];
  const remove: string[] = [];
  if (update.labels) {
    const wanted = update.labels;
    const current = issue.labels.filter((label) => !isPostcardLabel(label));
    add.push(...wanted.filter((label) => !current.includes(label)));
    remove.push(...current.filter((label) => !wanted.includes(label)));
  }
  if (update.kind) {
    if (!issue.labels.includes(FEEDBACK_LABEL)) throw new BadRequestException('Only feedback has a kind');
    const wanted = `${KIND_PREFIX}${update.kind}`;
    remove.push(...issue.labels.filter((label) => label.startsWith(KIND_PREFIX) && label !== wanted));
    if (!issue.labels.includes(wanted)) add.push(wanted);
  }
  return { add, remove };
}

const isText = (value: unknown): boolean => typeof value === 'string' && value.length > 0;
const isList = (value: unknown): boolean => Array.isArray(value) && value.every(isText);

const FIELD_CHECKS: Record<keyof JiraIssueUpdate, (value: unknown) => boolean> = {
  title: (value) => typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_TITLE && !value.includes('\n'),
  notes: (value) => typeof value === 'string' && value.length <= MAX_NOTES,
  previousNotes: (value) => typeof value === 'string',
  kind: (value) => KINDS.includes(value as FeedbackKind),
  type: isText,
  priority: isText,
  components: isList,
  assignee: (value) => value === null || isText(value),
  // Jira labels can't hold spaces, and Postcard's own labels aren't for people to set.
  labels: (value) => isList(value) && (value as string[]).every((label) => !/\s/.test(label) && !isPostcardLabel(label)),
  epic: (value) => value === null || ISSUE_KEY.test(String(value)),
};

function readUpdate(body: unknown): JiraIssueUpdate {
  if (!body || typeof body !== 'object') throw new BadRequestException('Send the change as JSON');
  const update = body as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const [name, isValid] of Object.entries(FIELD_CHECKS)) {
    if (update[name] === undefined) continue;
    if (!isValid(update[name])) throw new BadRequestException(`These ${name} can't be used in Jira`);
    result[name] = update[name];
  }
  return result as JiraIssueUpdate;
}
