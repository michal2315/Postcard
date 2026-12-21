import type { JiraBoard, JiraRelationOption } from '@postcard/shared';

/** Made-up people, epics, boards and development issues, so the fake Jira has something to search. */

export const FAKE_PRIORITIES = ['Highest', 'High', 'Medium', 'Low', 'Lowest'];
export const FAKE_TYPES = ['Bug', 'Task', 'Story'];
export const FAKE_COMPONENTS = ['Summer', 'Smalltalk', 'Redbook', 'Oneshot'];

export const FAKE_RELATIONS: JiraRelationOption[] = [
  { typeName: 'Relates', direction: 'outward', label: 'relates to' },
  { typeName: 'Blocks', direction: 'outward', label: 'blocks' },
  { typeName: 'Blocks', direction: 'inward', label: 'is blocked by' },
  { typeName: 'Duplicate', direction: 'outward', label: 'duplicates' },
  { typeName: 'Duplicate', direction: 'inward', label: 'is duplicated by' },
];

export const FAKE_USERS = [
  { username: 'nlevi', fullName: 'Noa Levi' },
  { username: 'dcohen', fullName: 'Daniel Cohen' },
  { username: 'mfriedman', fullName: 'Maya Friedman' },
  { username: 'ishapiro', fullName: 'Itay Shapiro' },
  { username: 'erosen', fullName: 'Eitan Rosen' },
  { username: 'tavraham', fullName: 'Tamar Avraham' },
];

export const FAKE_PROJECTS = [
  { key: 'PC', name: 'Postcard' },
  { key: 'TAV', name: 'Tavor development' },
  { key: 'ATL', name: 'Atlas' },
];

export const FAKE_BOARDS: readonly (JiraBoard & { projectKey: string })[] = [
  { id: 41, name: 'Feedback', projectKey: 'PC' },
  { id: 42, name: 'Errors', projectKey: 'PC' },
  { id: 7, name: 'Tavor sprint', projectKey: 'TAV' },
  { id: 12, name: 'Atlas kanban', projectKey: 'ATL' },
];

/** Issues in the development project, for epics and links. */
export const FAKE_DEVELOPMENT_ISSUES: readonly { title: string; type: 'Epic' | 'Story' | 'Bug' }[] = [
  { title: 'Faster search in every app', type: 'Epic' },
  { title: 'Summaries that finish', type: 'Epic' },
  { title: 'Dark mode', type: 'Epic' },
  { title: 'Upload limits and large files', type: 'Epic' },
  { title: 'Keep the folder tree position after a rename', type: 'Bug' },
  { title: 'Stream summaries instead of waiting for the whole answer', type: 'Story' },
  { title: 'Show the upload limit before a file is picked', type: 'Story' },
  { title: 'Retry Mongo reads once on a server selection timeout', type: 'Story' },
  { title: 'Reconnect the chat socket after sleep', type: 'Bug' },
];
