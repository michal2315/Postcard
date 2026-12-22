/** Where an element is on the screen. */
export interface PickerBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function boxOf(element: Element): PickerBox {
  const { top, left, width, height } = element.getBoundingClientRect();
  return { top, left, width, height };
}

/**
 * "Point at it" mode: the cursor becomes a crosshair everywhere, and the next click picks what is under it.
 * That click never reaches the page, so nothing gets pressed by accident. Returns a function that stops it.
 */
export function startElementPicker(options: {
  isIgnored: (element: Element) => boolean;
  onHover: (box: PickerBox | null) => void;
  onPick: (element: Element) => void;
}): () => void {
  const elementUnder = (event: Event) => (event.target instanceof Element && !options.isIgnored(event.target) ? event.target : null);
  const swallow = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const onMove = (event: PointerEvent) => {
    const element = elementUnder(event);
    options.onHover(element ? boxOf(element) : null);
  };
  const onClick = (event: MouseEvent) => {
    swallow(event);
    const element = elementUnder(event);
    if (element) options.onPick(element);
  };

  const crosshair = new CSSStyleSheet();
  crosshair.replaceSync('* { cursor: crosshair !important; }');
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, crosshair];
  document.addEventListener('pointermove', onMove, true);
  document.addEventListener('pointerdown', swallow, true);
  document.addEventListener('mousedown', swallow, true);
  document.addEventListener('click', onClick, true);
  return () => {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== crosshair);
    document.removeEventListener('pointermove', onMove, true);
    document.removeEventListener('pointerdown', swallow, true);
    document.removeEventListener('mousedown', swallow, true);
    document.removeEventListener('click', onClick, true);
  };
}
