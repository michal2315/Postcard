const logged = new WeakSet<object>();

/** Remembers an error that has its own error line, so throwing it on doesn't log it again. */
export function markLogged(error: unknown): void {
  if (typeof error === 'object' && error !== null) logged.add(error);
}

/** Also true for a new error made from a logged one with `cause`. */
export function wasLogged(error: unknown): boolean {
  let current = error;
  for (let depth = 0; typeof current === 'object' && current !== null && depth < 5; depth++) {
    if (logged.has(current)) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
