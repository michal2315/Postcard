import { Injectable, Logger } from '@nestjs/common';
import type { JiraListItem } from '@postcard/shared';
import { readDescription } from './issue-description';
import { isPostcardLabel, JiraClient, type JiraIssue } from './jira-client';

const KEEP_MS = 5 * 60_000;

/** The titles of the epics issues are in. Jira only gives the epic's key, so each title is looked up once and kept a while. */
@Injectable()
export class JiraEpics {
  private readonly logger = new Logger('Jira');
  private readonly known = new Map<string, { title: string; at: number }>();

  constructor(private readonly jira: JiraClient) {}

  /** By epic key. An epic that can't be read is left out: people then see its key. */
  async titlesFor(issues: readonly JiraIssue[]): Promise<Map<string, string>> {
    const keys = [...new Set(issues.map((issue) => issue.epicKey).filter((key) => key !== null))];
    await Promise.all(
      keys
        .filter((key) => Date.now() - (this.known.get(key)?.at ?? 0) > KEEP_MS)
        .map(async (key) => {
          try {
            const epic = await this.jira.getIssue(key);
            if (epic) this.known.set(key, { title: epic.summary, at: Date.now() });
          } catch (error) {
            this.logger.warn(`Could not read epic ${key}: ${String(error)}`);
          }
        }),
    );
    return new Map(keys.flatMap((key) => (this.known.has(key) ? [[key, this.known.get(key)!.title]] : [])));
  }
}

/** The part of an issue the lists show, search and filter by. */
export function toListItem(issue: JiraIssue, epicTitles: ReadonlyMap<string, string>): JiraListItem {
  return {
    key: issue.key,
    url: issue.url,
    title: issue.summary,
    priority: issue.priority,
    components: issue.components,
    labels: issue.labels.filter((label) => !isPostcardLabel(label)),
    epic: issue.epicKey ? { key: issue.epicKey, title: epicTitles.get(issue.epicKey) ?? '' } : null,
    hasNotes: readDescription(issue.description).notes !== '',
  };
}
