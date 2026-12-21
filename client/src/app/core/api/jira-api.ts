import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { JiraChoices, JiraIssueFields, JiraIssueUpdate, JiraLinkRequest, JiraOption } from '@postcard/shared';
import { firstValueFrom } from 'rxjs';

/** Editing issues, and the searches behind the autocompletes. All of it goes through Postcard's server to Jira. */
@Injectable({ providedIn: 'root' })
export class JiraApi {
  private readonly httpClient = inject(HttpClient);
  /** Priorities, types and components rarely change, so they're loaded once per project. */
  private readonly choicesByProject = new Map<string, Promise<JiraChoices>>();

  update(issueKey: string, update: JiraIssueUpdate): Promise<JiraIssueFields> {
    return firstValueFrom(this.httpClient.patch<JiraIssueFields>(`/api/jira/issues/${issueKey}`, update));
  }

  addLink(issueKey: string, link: JiraLinkRequest): Promise<JiraIssueFields> {
    return firstValueFrom(this.httpClient.post<JiraIssueFields>(`/api/jira/issues/${issueKey}/links`, link));
  }

  removeLink(issueKey: string, linkId: string): Promise<JiraIssueFields> {
    return firstValueFrom(this.httpClient.delete<JiraIssueFields>(`/api/jira/issues/${issueKey}/links/${linkId}`));
  }

  choices(issueKey: string): Promise<JiraChoices> {
    const project = issueKey.slice(0, issueKey.lastIndexOf('-'));
    let choices = this.choicesByProject.get(project);
    if (!choices) {
      choices = firstValueFrom(this.httpClient.get<JiraChoices>(`/api/jira/issues/${issueKey}/choices`));
      this.choicesByProject.set(project, choices);
      choices.catch(() => this.choicesByProject.delete(project));
    }
    return choices;
  }

  findUsers(issueKey: string, search: string): Promise<JiraOption[]> {
    return this.find(`issues/${issueKey}/users`, search);
  }

  findLabels(search: string): Promise<JiraOption[]> {
    return this.find('labels', search);
  }

  findEpics(search: string): Promise<JiraOption[]> {
    return this.find('epics', search);
  }

  findIssues(search: string): Promise<JiraOption[]> {
    return this.find('linkable-issues', search);
  }

  findProjects(search: string): Promise<JiraOption[]> {
    return this.find('projects', search);
  }

  findBoards(projectKey: string, search: string): Promise<JiraOption[]> {
    return this.find(`projects/${encodeURIComponent(projectKey)}/boards`, search);
  }

  private find(path: string, search: string): Promise<JiraOption[]> {
    return firstValueFrom(this.httpClient.get<JiraOption[]>(`/api/jira/${path}`, { params: { q: search } }));
  }
}
