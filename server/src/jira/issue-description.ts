/**
 * How Postcard lays out a Jira description:
 *
 *   the team's notes (free text, anyone can edit them in Postcard or Jira)
 *   ----
 *   h4. Captured by Postcard
 *   what the app sent: the user's words, or the error
 *   ----
 *   *Name:* value · *Name:* value     (facts, read back by Postcard)
 *
 * Editing the notes only ever replaces the part above the heading, so what was captured stays as it was.
 */
const HEADING = 'h4. Captured by Postcard';
const DIVIDER = '----';

export interface CapturedDescription {
  /** Jira markup, already escaped where needed. */
  body: string;
  facts: string[];
}

export interface ParsedDescription {
  notes: string;
  body: string;
  facts: Map<string, string>;
}

export function buildDescription({ body, facts }: CapturedDescription): string {
  return [HEADING, body, DIVIDER, ...facts].join('\n');
}

export function readDescription(description: string): ParsedDescription {
  const lines = toLines(description);
  const heading = lines.indexOf(HEADING);
  // Someone removed Postcard's part in Jira: everything left is theirs.
  if (heading < 0) return { notes: description.trim(), body: '', facts: new Map() };

  const above = lines.slice(0, heading);
  const captured = lines.slice(heading + 1);
  const divider = captured.lastIndexOf(DIVIDER);
  const facts = new Map<string, string>();
  for (const line of divider >= 0 ? captured.slice(divider + 1) : []) {
    for (const part of line.split(' · ')) {
      const fact = /^\*([^*]+):\*\s*(.*)$/.exec(part.trim());
      if (fact) facts.set(fact[1]!, unescapeWiki(fact[2]!.replace(/^\{\{(.*)\}\}$/, '$1')));
    }
  }
  return {
    notes: withoutDivider(above).join('\n').trim(),
    body: unescapeWiki((divider >= 0 ? captured.slice(0, divider) : captured).join('\n').trim()),
    facts,
  };
}

/** The same description with other notes. */
export function replaceNotes(description: string, notes: string): string {
  const lines = toLines(description);
  const heading = lines.indexOf(HEADING);
  // The heading marks where the notes end, so it can't also be in them.
  const cleaned = toLines(notes).filter((line) => line !== HEADING).join('\n').trim();
  if (heading < 0) return cleaned;
  return [...(cleaned ? [cleaned, DIVIDER] : []), ...lines.slice(heading)].join('\n');
}

export function escapeWiki(text: string): string {
  return text.replace(/([{}[\]|*_])/g, '\\$1');
}

function unescapeWiki(text: string): string {
  return text.replace(/\\([{}[\]|*_])/g, '$1');
}

function toLines(text: string): string[] {
  return text.replace(/\r\n/g, '\n').split('\n').map((line) => (line.trim() === HEADING || line.trim() === DIVIDER ? line.trim() : line));
}

/** Drops the divider between the notes and the heading, and blank lines around it. */
function withoutDivider(lines: string[]): string[] {
  const kept = [...lines];
  while (kept.length && !kept.at(-1)!.trim()) kept.pop();
  if (kept.at(-1) === DIVIDER) kept.pop();
  return kept;
}
