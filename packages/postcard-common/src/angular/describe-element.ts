const TAG_NAMES: Record<string, string> = {
  a: 'link', p: 'text', span: 'text', label: 'label', h1: 'heading', h2: 'heading', h3: 'heading', h4: 'heading',
  img: 'image', svg: 'icon', li: 'list item', td: 'cell', th: 'column header', tr: 'row', input: 'field',
  textarea: 'text box', select: 'dropdown', nav: 'menu', table: 'table', form: 'form', dialog: 'dialog',
};

/** A short, human name for an element: `button 'Save'`, `link 'Settings'`, `#export-menu`. */
export function describeElement(element: Element): string {
  const role = element.getAttribute('role');
  const tag = element.tagName.toLowerCase();
  const kind = role ?? TAG_NAMES[tag] ?? tag;
  const label = (element.getAttribute('aria-label') ?? element.getAttribute('title') ?? (element as HTMLElement).innerText ?? '').trim().replace(/\s+/g, ' ');
  if (label) return `${kind} '${label.length > 40 ? `${label.slice(0, 39)}…` : label}'`;
  if (element.id) return `${kind}#${element.id}`;
  return kind;
}

/** A CSS path precise enough to find the element again in the same page. */
export function cssPath(element: Element): string {
  const parts: string[] = [];
  let current: Element | null = element;
  while (current && current !== document.body && parts.length < 6) {
    if (current.id) {
      parts.unshift(`#${CSS.escape(current.id)}`);
      break;
    }
    const parent: Element | null = current.parentElement;
    const sameTag = parent ? [...parent.children].filter((child) => child.tagName === current!.tagName) : [];
    const index = sameTag.length > 1 ? `:nth-of-type(${sameTag.indexOf(current) + 1})` : '';
    parts.unshift(`${current.tagName.toLowerCase()}${index}`);
    current = parent;
  }
  return parts.join(' > ');
}

/** The nearest element someone would think of as clickable. */
export function clickableAncestor(target: EventTarget | null): Element | null {
  return target instanceof Element ? target.closest('button, a[href], [role="button"], [role="link"], [role="menuitem"], [role="tab"], summary') : null;
}
