import type { Team } from '@postcard/shared';
import { FAKE_BOARDS } from '../jira/fake-jira-directory';
import { JIRA_CONFIG } from '../jira/jira-config';

const NO_JIRA = { projectKey: null, feedbackBoard: null, errorsBoard: null };

/**
 * What an empty teams collection starts with. Atlas and Harbor are made up, for the admin page.
 * With the real Jira, Tavor starts with only JIRA_PROJECT_KEY; its boards are picked on the admin page.
 */
export const FIRST_TEAMS: readonly Team[] = [
  {
    id: 'tavor',
    name: 'Tavor',
    adGroup: 'Team-Tavor',
    jira: JIRA_CONFIG.url
      ? { ...NO_JIRA, projectKey: JIRA_CONFIG.projectKey }
      : { projectKey: JIRA_CONFIG.projectKey ?? 'PC', feedbackBoard: FAKE_BOARDS[0]!, errorsBoard: FAKE_BOARDS[1]! },
  },
  { id: 'atlas', name: 'Atlas', adGroup: 'Team-Atlas', jira: NO_JIRA },
  { id: 'harbor', name: 'Harbor', adGroup: 'Team-Harbor', jira: NO_JIRA },
];
