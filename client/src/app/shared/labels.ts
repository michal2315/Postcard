import type {
  AiSuggestionAction,
  ErrorKind,
  ErrorSource,
  ErrorStatus,
  FeedbackKind,
  TriageStatus,
} from '@postcard/shared';
import type { IconName } from './icon/icon-paths';

/** The words and colours Postcard shows for each kind of data. */

export interface ChoiceOption<Value> {
  value: Value;
  label: string;
  color: string;
}

export const FEEDBACK_KIND_OPTIONS: readonly (ChoiceOption<FeedbackKind> & { iconName: IconName })[] = [
  { value: 'bug', label: 'Bug', color: 'var(--kind-bug)', iconName: 'bug' },
  { value: 'idea', label: 'Idea', color: 'var(--kind-idea)', iconName: 'idea' },
  { value: 'other', label: 'Other', color: 'var(--kind-other)', iconName: 'other' },
];

export const TRIAGE_STATUS_OPTIONS: readonly (ChoiceOption<TriageStatus> & { iconName: IconName })[] = [
  { value: null, label: 'To do', color: 'var(--gray)', iconName: 'circle' },
  { value: 'blocked', label: 'Blocked', color: 'var(--kind-bug)', iconName: 'ban' },
  { value: 'needs-product', label: 'Needs product', color: 'var(--amber)', iconName: 'hourglass' },
  { value: 'in-progress', label: 'In progress', color: 'var(--status-in-progress)', iconName: 'progress' },
  { value: 'dev', label: 'Dev', color: 'var(--source-extension)', iconName: 'flask' },
  { value: 'prod', label: 'Prod', color: 'var(--kind-idea)', iconName: 'check' },
];

export const ERROR_KIND_OPTIONS: readonly (ChoiceOption<ErrorKind> & { hint: string; iconName: IconName })[] = [
  { value: 'error', label: 'Error', color: 'var(--kind-bug)', iconName: 'alert-circle', hint: 'JavaScript errors: uncaught errors and unhandled promises.' },
  { value: 'http', label: 'Failed request', color: 'var(--error-http)', iconName: 'request-failed', hint: 'API calls with no response, or a 400, 413 or 5xx.' },
  { value: 'rage-click', label: 'Rage click', color: 'var(--amber)', iconName: 'zap', hint: '3+ fast clicks on the same spot.' },
  { value: 'dead-click', label: 'Dead click', color: 'var(--kind-other)', iconName: 'pointer', hint: 'A click on something clickable after which nothing changed for a second.' },
  { value: 'server', label: 'Server error', color: 'var(--error-http)', iconName: 'server', hint: 'Errors and warnings the app\'s servers logged.' },
];

/**
 * What broke. Colour by where it lives: the app (blue), the extension (purple),
 * the server and its services (red), the network (amber). The label says exactly which.
 */
export const ERROR_SOURCE_OPTIONS: readonly (ChoiceOption<ErrorSource> & { hint: string; iconName: IconName })[] = [
  { value: 'frontend', label: 'Front end', color: 'var(--status-in-progress)', iconName: 'monitor', hint: 'Happened in the app itself, or the server refused what the app sent (4xx).' },
  { value: 'extension', label: 'Summer extension', color: 'var(--source-extension)', iconName: 'puzzle', hint: 'Happened in the Summer extension, which runs inside every app.' },
  { value: 'backend', label: 'Back end', color: 'var(--error-http)', iconName: 'server', hint: 'The server failed to handle the request (5xx).' },
  { value: 'postgres', label: 'Postgres', color: 'var(--error-http)', iconName: 'database', hint: 'The server failed because Postgres did, as the server reported.' },
  { value: 'mongo', label: 'MongoDB', color: 'var(--error-http)', iconName: 'database', hint: 'The server failed because MongoDB did, as the server reported.' },
  { value: 'redis', label: 'Redis', color: 'var(--error-http)', iconName: 'database', hint: 'The server failed because Redis did, as the server reported.' },
  { value: 'elastic', label: 'Elasticsearch', color: 'var(--error-http)', iconName: 'database', hint: 'The server failed because Elasticsearch did, as the server reported.' },
  { value: 'network', label: 'Network', color: 'var(--amber)', iconName: 'wifi-off', hint: 'The request got no response at all: network, proxy or the server was down.' },
];

export const ERROR_STATUS_OPTIONS: readonly (ChoiceOption<ErrorStatus> & { iconName: IconName })[] = [
  { value: 'open', label: 'Open', color: 'var(--gray)', iconName: 'circle' },
  { value: 'investigating', label: 'Investigating', color: 'var(--status-in-progress)', iconName: 'search' },
  { value: 'dev', label: 'Dev', color: 'var(--source-extension)', iconName: 'flask' },
  { value: 'prod', label: 'Prod', color: 'var(--kind-idea)', iconName: 'check' },
  { value: 'ignored', label: 'Ignored', color: 'var(--kind-other)', iconName: 'eye-off' },
];

export const AI_ACTION_OPTIONS: readonly ChoiceOption<AiSuggestionAction>[] = [
  { value: 'accepted', label: 'Accepted', color: 'var(--kind-idea)' },
  { value: 'edited', label: 'Edited', color: 'var(--status-in-progress)' },
  { value: 'rejected', label: 'Rejected', color: 'var(--error-http)' },
];

/** Finds the option for a value, e.g. the label and colour of a status. */
export function findOption<Value, Option extends ChoiceOption<Value>>(options: readonly Option[], value: Value): Option {
  return options.find((option) => option.value === value) ?? options[0]!;
}
