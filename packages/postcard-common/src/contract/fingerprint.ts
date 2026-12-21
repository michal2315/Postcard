/**
 * A short, deterministic hash that works the same in the browser and in Node, with no crypto import.
 * Two 32-bit FNV-1a passes with different offsets give 16 hex characters, plenty for grouping errors.
 */
export function shortHash(text: string): string {
  return fnv1a(text, 0x811c9dc5) + fnv1a(text, 0x01000193 ^ 0x5bd1e995);
}

function fnv1a(text: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export interface FingerprintParts {
  project: string;
  component: string;
  messageTemplate: string;
  /** The Error's class name, e.g. TypeError, when there was one. */
  errorType?: string;
}

/** The id of an error group: the same mistake in the same place gets the same fingerprint, whatever ids it mentions. */
export function errorFingerprint(parts: FingerprintParts): string {
  return shortHash([parts.project, parts.component, parts.errorType ?? '', parts.messageTemplate].join('␟'));
}
