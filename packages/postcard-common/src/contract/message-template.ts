/**
 * Messages with ids baked in ("Chatroom 6650f1c2… not found") make every occurrence look different.
 * postcard-common keeps two things: the readable message, and a template with placeholders that is
 * the same every time. Callers can give the template themselves; otherwise it is derived.
 */

/** Fills `{name}` placeholders from values. Unknown placeholders are left as they are. */
export function fillTemplate(template: string, values: Record<string, unknown> | undefined): string {
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = values[name];
    if (value === undefined || value === null) return match;
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  });
}

const REPLACEMENTS: [RegExp, string][] = [
  [/https?:\/\/[^\s"'<>)]+/gi, '{url}'],
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '{email}'],
  [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '{uuid}'],
  [/\b[0-9a-f]{24}\b/gi, '{id}'],
  [/\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{12,}\b/gi, '{hex}'],
  [/\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?\b/g, '{time}'],
  [/"[^"\n]{1,200}"/g, '"{text}"'],
  [/'[^'\n]{1,200}'/g, "'{text}'"],
  [/(?<![\w{])-?\d+(\.\d+)?(?![\w}])/g, '{n}'],
];

/**
 * A best-effort template for a message that came without one, e.g. lines written before an app
 * adopted postcard-common, or third-party errors. Strips urls, emails, ids, timestamps, quoted text and numbers.
 */
export function templateFromMessage(message: string): string {
  let template = message.trim();
  for (const [pattern, placeholder] of REPLACEMENTS) template = template.replace(pattern, placeholder);
  return template.replace(/\s+/g, ' ').slice(0, 500);
}

/** RedBook passes objects to error(); everything else passes strings. Turns either into one line of text. */
export function messageText(message: unknown): string {
  if (typeof message === 'string') return message;
  if (message instanceof Error) return message.message;
  if (message === undefined || message === null) return '';
  try {
    return JSON.stringify(message);
  } catch {
    return String(message);
  }
}
