/** A Jira board. Boards are only views: which issues they show is up to their filter in Jira. */
export interface JiraBoard {
  id: number;
  name: string;
}

/** Where a team's issues go in Jira. */
export interface TeamJiraSettings {
  /** e.g. PC. Null until set: nothing is sent to Jira for the team's apps before that. */
  projectKey: string | null;
  feedbackBoard: JiraBoard | null;
  errorsBoard: JiraBoard | null;
}

/** People get a team's access through its AD group, which ADFS sends at login. */
export interface Team {
  id: string;
  name: string;
  adGroup: string;
  jira: TeamJiraSettings;
}
