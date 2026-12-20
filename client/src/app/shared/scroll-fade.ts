import { afterNextRender, DestroyRef, Directive, ElementRef, inject, signal } from '@angular/core';

/** How close to an edge counts as "at" it, so rounding never leaves a stray fade. */
const EDGE_TOLERANCE = 2;

/**
 * For a scrolling area without a scrollbar: fades the top and/or bottom edge while there is
 * more to scroll that way (CSS class `scroll-fade` in styles.css). The page can also read
 * `canScrollUp()` / `canScrollDown()` to draw its own edge effect.
 *
 * Usage: `<div pcScrollFade #fade="pcScrollFade">…</div>`, then `fade.canScrollDown()`.
 */
@Directive({
  selector: '[pcScrollFade]',
  exportAs: 'pcScrollFade',
  host: {
    class: 'scroll-fade',
    '[class.fade-top]': 'canScrollUp()',
    '[class.fade-bottom]': 'canScrollDown()',
    '(scroll)': 'measure()',
  },
})
export class ScrollFade {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly canScrollUp = signal(false);
  readonly canScrollDown = signal(false);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      this.measure();
      // Re-measure when the area is resized or its content changes.
      const resizeObserver = new ResizeObserver(() => this.measure());
      resizeObserver.observe(this.element);
      const mutationObserver = new MutationObserver(() => this.measure());
      mutationObserver.observe(this.element, { childList: true, subtree: true });
      destroyRef.onDestroy(() => {
        resizeObserver.disconnect();
        mutationObserver.disconnect();
      });
    });
  }

  protected measure(): void {
    const { scrollTop, scrollHeight, clientHeight } = this.element;
    this.canScrollUp.set(scrollTop > EDGE_TOLERANCE);
    this.canScrollDown.set(scrollTop + clientHeight < scrollHeight - EDGE_TOLERANCE);
  }
}
