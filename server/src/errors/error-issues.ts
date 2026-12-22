import { ConflictException, Injectable } from '@nestjs/common';
import type { ErrorGroup, ErrorStatus } from '@postcard/shared';
import { ERROR_LABEL, IGNORED_LABEL, JiraClient, JiraRejectedError, POSTCARD_LABEL, postcardIdOf, type JiraIssue } from '../jira/jira-client';
import { JiraEpics } from '../jira/jira-epics';
import { JiraIssuesService } from '../jira/jira-issues.service';
import { TeamsService } from '../teams/teams.service';
import { errorIssue, errorStatusTarget } from './error-issue';

const CACHE_MS = 30_000;

/**
 * Postcard's error issues in Jira, by fingerprint. Read in one search and kept for 30 seconds,
 * so listing errors doesn't ask Jira once per group. Every write clears it.
 */
@Injectable()
export class ErrorIssues {
  private cached: { at: number; changeCount: number; issues: Promise<Map<string, JiraIssue>> } | null = null;

  constructor(
    private readonly jira: JiraClient,
    private readonly teams: TeamsService,
    private readonly fields: JiraIssuesService,
    private readonly epics: JiraEpics,
  ) {}

  byFingerprint(): Promise<Map<string, JiraIssue>> {
    const { changeCount } = this.fields;
    if (!this.cached || this.cached.changeCount !== changeCount || Date.now() - this.cached.at > CACHE_MS) {
      const issues = this.search().then((found) => {
        const map = new Map<string, JiraIssue>();
        for (const issue of found) {
          const fingerprint = postcardIdOf(issue);
          // Oldest first wins, should Jira ever hold two for one group.
          if (fingerprint && (!map.has(fingerprint) || map.get(fingerprint)!.created > issue.created)) map.set(fingerprint, issue);
        }
        return map;
      });
      const cached = { at: Date.now(), changeCount, issues };
      this.cached = cached;
      issues.catch(() => {
        if (this.cached === cached) this.cached = null;
      });
    }
    return this.cached.issues;
  }

  async epicTitles(): Promise<Map<string, string>> {
    return this.epics.titlesFor([...(await this.byFingerprint()).values()]);
  }

  /** Reads from Jira again next time. */
  forget(): void {
    this.cached = null;
  }

  private async search(): Promise<JiraIssue[]> {
    return this.jira.searchIssues({ projectKeys: await this.teams.projectKeys(), labels: [POSTCARD_LABEL, ERROR_LABEL] });
  }

  /** False when the owner team has no Jira project yet: there is nowhere to open it. */
  async open(group: ErrorGroup): Promise<boolean> {
    const projectKey = (await this.teams.jiraFor(group.appId))?.projectKey;
    if (!projectKey) return false;
    await this.jira.createIssue(errorIssue(group, projectKey));
    this.forget();
    return true;
  }

  async setStatus(issue: JiraIssue, status: ErrorStatus): Promise<void> {
    const target = errorStatusTarget(status);
    try {
      await this.jira.moveToStatus(issue.key, target.statusName);
      if (target.ignored !== issue.labels.includes(IGNORED_LABEL)) {
        await this.jira.updateLabels(issue.key, target.ignored ? { add: [IGNORED_LABEL] } : { remove: [IGNORED_LABEL] });
      }
    } catch (error) {
      if (error instanceof JiraRejectedError) throw new ConflictException(error.message);
      throw error;
    } finally {
      this.forget();
    }
  }

  async reopen(issue: JiraIssue, comment: string): Promise<void> {
    await this.setStatus(issue, 'open');
    await this.jira.addComment(issue.key, comment);
  }
}
