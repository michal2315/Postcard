import type { ErrorGroup } from '@postcard/shared';

export interface ErrorTitle {
  /** What it is, short: "TypeError", "504 Gateway Timeout", "Rage click". */
  title: string;
  /** The rest of the message, or null when the title says it all. */
  detail: string | null;
}

const ERROR_TYPE = /^(\w*(?:Error|Exception)):\s*(.+)$/;
const UNHANDLED_REJECTION = /^Unhandled promise rejection:\s*(.+)$/;
const FAILED_REQUEST = /^(GET|POST|PUT|PATCH|DELETE) (\S+) failed with (\d{3} .+)$/;
const NO_RESPONSE = /^(GET|POST|PUT|PATCH|DELETE) (\S+) failed \(no response\)$/;

/**
 * Splits an error message into a short title and its detail, the way issue trackers like Sentry
 * show them: the error type or HTTP status first, then what exactly happened.
 */
export function describeError({ kind, message }: Pick<ErrorGroup, 'kind' | 'message'>): ErrorTitle {
  // The source already says it came from the extension.
  const text = message.replace(/^Summer extension:\s*/, '');

  if (kind === 'http') {
    const failed = FAILED_REQUEST.exec(text);
    if (failed) return { title: failed[3]!, detail: `${failed[1]} ${failed[2]}` };
    const noResponse = NO_RESPONSE.exec(text);
    if (noResponse) return { title: 'No response', detail: `${noResponse[1]} ${noResponse[2]}` };
  }
  if (kind === 'rage-click') return { title: 'Rage click', detail: text.replace(/^Rapid clicks on /, 'Rapid clicks on ') };
  if (kind === 'dead-click') return { title: 'Dead click', detail: text };

  const typed = ERROR_TYPE.exec(text);
  if (typed) return { title: typed[1]!, detail: typed[2]! };
  const rejection = UNHANDLED_REJECTION.exec(text);
  if (rejection) return { title: 'Unhandled rejection', detail: rejection[1]! };
  const colon = text.indexOf(': ');
  if (colon > 0 && colon < 48) return { title: text.slice(0, colon), detail: text.slice(colon + 2) };
  return { title: text, detail: null };
}
