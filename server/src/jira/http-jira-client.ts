import { Logger } from '@nestjs/common';
import type { JiraBoard, JiraChoices, JiraLinkRequest, JiraOption } from '@postcard/shared';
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

const FIELDS = [
  'summary', 'description', 'labels', 'status', 'created', 'statuscategorychangedate', 'resolutiondate', 'attachment',
  'issuetype', 'priority', 'components', 'assignee', 'issuelinks',
];
const PAGE_SIZE = 500;
const SUGGESTIONS = 12;
/** How Jira Software marks its Epic Link field; the field's id differs per Jira. */
const EPIC_LINK_TYPE = 'com.pyxis.greenhopper.jira:gh-epic-link';
const ISSUE_KEY = /^[A-Za-z][A-Za-z0-9_]*-\d+$/;

interface RawIssue {
  id: string;
  key: string;
  fields: {
    summary: string;
    description: string | null;
    labels: string[];
    status: { name: string; statusCategory: { key: string } };
    created: string;
    statuscategorychangedate?: string | null;
    resolutiondate: string | null;
    issuetype: { name: string };
    priority?: { name: string } | null;
    components?: { name: string }[];
    assignee?: { name: string; displayName: string } | null;
    issuelinks?: {
      id: string;
      type: { inward: string; outward: string };
      inwardIssue?: { key: string; fields: { summary: string } };
      outwardIssue?: { key: string; fields: { summary: string } };
    }[];
    [customField: `customfield_${string}`]: unknown;
    attachment?: { id: string; filename: string; mimeType: string; size: number; content: string }[];
  };
}

/** Jira Server / Data Center over REST v2, signed in with a personal access token. */
export class HttpJiraClient extends JiraClient {
  private readonly logger = new Logger('Jira');
  private epicField: Promise<string | null> | null = null;

  async createIssue(issue: NewJiraIssue): Promise<JiraIssueRef> {
    const fields = {
      project: { key: issue.projectKey },
      summary: issue.summary,
      description: issue.description,
      issuetype: { name: issue.issueType },
      labels: issue.labels,
    };
    const create = (body: object) => this.request<{ id: string; key: string }>('POST', '/rest/api/2/issue', { fields: body });
    let created: { id: string; key: string };
    try {
      created = await create({ ...fields, components: [{ name: issue.component }] });
    } catch (error) {
      // Losing the component is better than losing someone's feedback. The app label still says which app it is.
      if (!(error instanceof JiraRejectedError) || !error.fields.includes('components')) throw error;
      this.logger.warn(`${issue.projectKey} doesn't take the component "${issue.component}": opening the issue without it`);
      created = await create(fields);
    }
    return { id: created.id, key: created.key, url: browseUrl(created.key) };
  }

  async addAttachments(issueKey: string, attachments: JiraAttachment[]): Promise<void> {
    if (!attachments.length) return;
    const form = new FormData();
    for (const attachment of attachments) {
      form.append('file', new Blob([new Uint8Array(attachment.content)], { type: attachment.contentType }), attachment.filename);
    }
    // Jira refuses uploads without this header (its XSRF check).
    await this.request('POST', `/rest/api/2/issue/${encodeURIComponent(issueKey)}/attachments`, form, { 'X-Atlassian-Token': 'no-check' });
  }

  async searchIssues(query: JiraIssueQuery): Promise<JiraIssue[]> {
    if (!query.projectKeys.length) return [];
    const [jql, epicField] = [toJql(query), await this.epicLinkField()];
    const issues: JiraIssue[] = [];
    // Jira may cap pages below what was asked for, so go on from what actually arrived.
    for (;;) {
      const page = await this.request<{ issues: RawIssue[]; total: number }>(
        'GET',
        `/rest/api/2/search?jql=${encodeURIComponent(jql)}&fields=${fieldList(epicField)}&startAt=${issues.length}&maxResults=${PAGE_SIZE}`,
      );
      issues.push(...page.issues.map((raw) => toIssue(raw, epicField)));
      if (!page.issues.length || issues.length >= page.total) return issues;
    }
  }

  async getIssue(issueKey: string): Promise<JiraIssue | null> {
    const epicField = await this.epicLinkField();
    try {
      return toIssue(await this.request<RawIssue>('GET', `/rest/api/2/issue/${encodeURIComponent(issueKey)}?fields=${fieldList(epicField)}`), epicField);
    } catch (error) {
      if (error instanceof JiraHttpError && error.status === 404) return null;
      throw error;
    }
  }

  async downloadAttachment(attachment: JiraAttachmentInfo): Promise<Buffer> {
    const response = await fetch(attachment.contentUrl, { headers: this.headers(), signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new JiraHttpError(response.status, `Jira answered ${response.status} for attachment ${attachment.id}`);
    return Buffer.from(await response.arrayBuffer());
  }

  async moveToStatus(issueKey: string, statusName: string): Promise<void> {
    const issue = await this.getIssue(issueKey);
    if (issue?.status.name.toLowerCase() === statusName.toLowerCase()) return;
    const path = `/rest/api/2/issue/${encodeURIComponent(issueKey)}/transitions`;
    const { transitions } = await this.request<{
      transitions: { id: string; to: { name: string }; fields?: Record<string, { required: boolean; allowedValues?: { name: string }[] }> }[];
    }>('GET', `${path}?expand=transitions.fields`);
    const transition = transitions.find((candidate) => candidate.to.name.toLowerCase() === statusName.toLowerCase());
    if (!transition) {
      throw new JiraRejectedError(
        `${issueKey} can't move to "${statusName}" from "${issue?.status.name}". It can go to: ${transitions.map((candidate) => candidate.to.name).join(', ') || 'nowhere'}.`,
      );
    }
    // Some workflows ask for a resolution on the way to a closed status.
    const resolution = transition.fields?.['resolution'];
    const fields = resolution?.required ? { resolution: { name: resolution.allowedValues?.[0]?.name ?? 'Done' } } : undefined;
    await this.request('POST', path, { transition: { id: transition.id }, ...(fields ? { fields } : {}) });
  }

  async updateLabels(issueKey: string, change: { add?: string[]; remove?: string[] }): Promise<void> {
    const labels = [...(change.add ?? []).map((label) => ({ add: label })), ...(change.remove ?? []).map((label) => ({ remove: label }))];
    if (labels.length) await this.request('PUT', `/rest/api/2/issue/${encodeURIComponent(issueKey)}`, { update: { labels } });
  }

  async addComment(issueKey: string, body: string): Promise<void> {
    await this.request('POST', `/rest/api/2/issue/${encodeURIComponent(issueKey)}/comment`, { body });
  }

  async updateFields(issueKey: string, change: JiraFieldChange): Promise<void> {
    const fields: Record<string, unknown> = {};
    if (change.summary !== undefined) fields['summary'] = change.summary;
    if (change.description !== undefined) fields['description'] = change.description;
    if (change.type !== undefined) fields['issuetype'] = { name: change.type };
    if (change.priority !== undefined) fields['priority'] = { name: change.priority };
    if (change.components !== undefined) fields['components'] = change.components.map((name) => ({ name }));
    if (change.assignee !== undefined) fields['assignee'] = change.assignee === null ? null : { name: change.assignee };
    if (change.epicKey !== undefined) {
      const epicField = await this.epicLinkField();
      if (!epicField) throw new JiraRejectedError('This Jira has no Epic Link field.');
      fields[epicField] = change.epicKey;
    }
    if (Object.keys(fields).length) await this.request('PUT', `/rest/api/2/issue/${encodeURIComponent(issueKey)}`, { fields });
  }

  async addLink(issueKey: string, link: JiraLinkRequest): Promise<void> {
    // Jira links go from inwardIssue to outwardIssue: "inwardIssue blocks outwardIssue".
    const [from, to] = link.direction === 'outward' ? [issueKey, link.issueKey] : [link.issueKey, issueKey];
    await this.request('POST', '/rest/api/2/issueLink', { type: { name: link.typeName }, inwardIssue: { key: from }, outwardIssue: { key: to } });
  }

  async removeLink(linkId: string): Promise<void> {
    await this.request('DELETE', `/rest/api/2/issueLink/${encodeURIComponent(linkId)}`);
  }

  async choices(projectKey: string): Promise<JiraChoices> {
    const [priorities, project, links] = await Promise.all([
      this.request<{ name: string }[]>('GET', '/rest/api/2/priority'),
      this.request<{ issueTypes: { name: string; subtask: boolean }[]; components: { name: string }[] }>('GET', `/rest/api/2/project/${encodeURIComponent(projectKey)}`),
      this.request<{ issueLinkTypes: { name: string; inward: string; outward: string }[] }>('GET', '/rest/api/2/issueLinkType'),
    ]);
    return {
      priorities: priorities.map((priority) => priority.name),
      types: project.issueTypes.filter((type) => !type.subtask && type.name !== 'Epic').map((type) => type.name),
      components: project.components.map((component) => component.name),
      relations: links.issueLinkTypes.flatMap((type) => [
        { typeName: type.name, direction: 'outward' as const, label: type.outward },
        // "relates to" reads the same both ways, so it's offered once.
        ...(type.inward === type.outward ? [] : [{ typeName: type.name, direction: 'inward' as const, label: type.inward }]),
      ]),
    };
  }

  async findUsers(projectKey: string, search: string): Promise<JiraOption[]> {
    const params = new URLSearchParams({ project: projectKey, maxResults: String(SUGGESTIONS), ...(search ? { username: search } : {}) });
    const users = await this.request<{ name: string; displayName: string }[]>('GET', `/rest/api/2/user/assignable/search?${params}`);
    return users.map((user) => ({ value: user.name, label: user.displayName, hint: user.name }));
  }

  async findLabels(search: string): Promise<JiraOption[]> {
    const { suggestions } = await this.request<{ suggestions: { label: string }[] }>('GET', `/rest/api/1.0/labels/suggest?query=${encodeURIComponent(search)}`);
    return suggestions.map(({ label }) => ({ value: label, label, hint: null }));
  }

  findEpics(search: string): Promise<JiraOption[]> {
    return this.findByTitle(search, ['issuetype = Epic', 'resolution = EMPTY']);
  }

  findIssues(search: string): Promise<JiraOption[]> {
    return this.findByTitle(search, ['issuetype != Epic']);
  }

  async findProjects(search: string): Promise<JiraOption[]> {
    const wanted = search.toLowerCase();
    const projects = await this.request<{ key: string; name: string }[]>('GET', '/rest/api/2/project');
    return projects
      .filter((project) => project.key.toLowerCase().includes(wanted) || project.name.toLowerCase().includes(wanted))
      .slice(0, SUGGESTIONS)
      .map((project) => ({ value: project.key, label: project.key, hint: project.name }));
  }

  async findBoards(projectKey: string, search: string): Promise<JiraBoard[]> {
    const params = new URLSearchParams({ projectKeyOrId: projectKey, maxResults: String(SUGGESTIONS), ...(search ? { name: search } : {}) });
    const { values } = await this.request<{ values: JiraBoard[] }>('GET', `/rest/agile/1.0/board?${params}`);
    return values.map(({ id, name }) => ({ id, name }));
  }

  issueUrl(issueKey: string): string {
    return browseUrl(issueKey);
  }

  boardUrl(boardId: number): string {
    return `${JIRA_CONFIG.url}/secure/RapidBoard.jspa?rapidView=${boardId}`;
  }

  /** A whole key finds that issue; anything else searches titles, most recently changed first. */
  private async findByTitle(search: string, clauses: string[]): Promise<JiraOption[]> {
    if (ISSUE_KEY.test(search)) {
      const issue = await this.getIssue(search.toUpperCase());
      return issue ? [{ value: issue.key, label: issue.key, hint: issue.summary }] : [];
    }
    // Only lowercase words reach the query (AND, OR and NOT are operators in capitals), so nothing typed can change its meaning.
    const words = search.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const jql = [...clauses, ...(words ? [`summary ~ "${words}*"`] : [])].join(' AND ');
    const { issues } = await this.request<{ issues: { key: string; fields: { summary: string } }[] }>(
      'GET',
      `/rest/api/2/search?jql=${encodeURIComponent(`${jql} ORDER BY updated DESC`)}&fields=summary&maxResults=${SUGGESTIONS}`,
    );
    return issues.map((issue) => ({ value: issue.key, label: issue.key, hint: issue.fields.summary }));
  }

  /** Looked up once. Null on a Jira without Jira Software. */
  private epicLinkField(): Promise<string | null> {
    this.epicField ??= this.request<{ id: string; schema?: { custom?: string } }[]>('GET', '/rest/api/2/field')
      .then((fields) => fields.find((field) => field.schema?.custom === EPIC_LINK_TYPE)?.id ?? null)
      .catch((error: unknown) => {
        this.epicField = null;
        throw error;
      });
    return this.epicField;
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return { accept: 'application/json', authorization: `Bearer ${JIRA_CONFIG.token}`, ...extra };
  }

  private async request<T = unknown>(method: string, path: string, body?: unknown, extraHeaders: Record<string, string> = {}): Promise<T> {
    const isForm = body instanceof FormData;
    const response = await fetch(`${JIRA_CONFIG.url}${path}`, {
      method,
      headers: this.headers({ ...(body !== undefined && !isForm ? { 'content-type': 'application/json' } : {}), ...extraHeaders }),
      ...(body !== undefined ? { body: isForm ? body : JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      const answer = await response.text();
      const rejection = response.status === 400 ? readRejection(answer) : null;
      if (rejection) throw rejection;
      throw new JiraHttpError(response.status, `Jira answered ${response.status} for ${method} ${path.split('?')[0]}: ${answer.slice(0, 500)}`);
    }
    const text = await response.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }
}

class JiraHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Labels are quoted; dates are compared in Jira's own time zone. */
export function toJql(query: JiraIssueQuery): string {
  const clauses = [`project in (${query.projectKeys.map((key) => `"${key}"`).join(', ')})`, ...query.labels.map((label) => `labels = "${label}"`)];
  if (query.createdFrom) clauses.push(`created >= "${query.createdFrom}"`);
  if (query.createdTo) clauses.push(`created < "${query.createdTo}"`);
  return `${clauses.join(' AND ')} ORDER BY created DESC`;
}

function fieldList(epicField: string | null): string {
  return [...FIELDS, ...(epicField ? [epicField] : [])].join(',');
}

/** Jira's own explanation of a 400, e.g. {"errors":{"priority":"..."}}. */
function readRejection(answer: string): JiraRejectedError | null {
  try {
    const { errorMessages = [], errors = {} } = JSON.parse(answer) as { errorMessages?: string[]; errors?: Record<string, string> };
    const messages = [...errorMessages, ...Object.values(errors)];
    return messages.length ? new JiraRejectedError(messages.join(' '), Object.keys(errors)) : null;
  } catch {
    return null;
  }
}

function toIssue(raw: RawIssue, epicField: string | null): JiraIssue {
  // Not every Jira version has statuscategorychangedate; for closed issues the resolution date does the same job.
  const statusChanged = raw.fields.statuscategorychangedate ?? raw.fields.resolutiondate;
  const category = raw.fields.status.statusCategory.key;
  return {
    id: raw.id,
    key: raw.key,
    url: browseUrl(raw.key),
    summary: raw.fields.summary,
    description: raw.fields.description ?? '',
    labels: raw.fields.labels,
    type: raw.fields.issuetype.name,
    priority: raw.fields.priority?.name ?? null,
    components: (raw.fields.components ?? []).map((component) => component.name),
    assignee: raw.fields.assignee ? { username: raw.fields.assignee.name, fullName: raw.fields.assignee.displayName } : null,
    epicKey: epicField ? ((raw.fields[epicField as `customfield_${string}`] as string | null | undefined) ?? null) : null,
    links: (raw.fields.issuelinks ?? []).flatMap((link) => {
      const other = link.outwardIssue ?? link.inwardIssue;
      return other
        ? [{ id: link.id, relation: link.outwardIssue ? link.type.outward : link.type.inward, issueKey: other.key, issueTitle: other.fields.summary }]
        : [];
    }),
    status: { name: raw.fields.status.name, category: (['new', 'indeterminate', 'done'].includes(category) ? category : 'new') as JiraStatusCategory },
    created: new Date(raw.fields.created).toISOString(),
    statusChangedAt: statusChanged ? new Date(statusChanged).toISOString() : null,
    resolvedAt: raw.fields.resolutiondate ? new Date(raw.fields.resolutiondate).toISOString() : null,
    attachments: (raw.fields.attachment ?? []).map((attachment) => ({
      id: attachment.id,
      filename: attachment.filename,
      mimeType: attachment.mimeType,
      size: attachment.size,
      contentUrl: attachment.content,
    })),
  };
}

function browseUrl(key: string): string {
  return `${JIRA_CONFIG.url}/browse/${key}`;
}
