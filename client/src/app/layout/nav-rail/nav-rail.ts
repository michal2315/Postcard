import { afterNextRender, afterRenderEffect, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CurrentPageState } from '../../core/pages/current-page-state';
import { PageVisibilityState } from '../../core/pages/page-visibility-state';
import { Icon } from '../../shared/icon/icon';

/**
 * The icon navigation on the left. Shows only the pages available for the selected app,
 * with admin and the dashboard at the bottom.
 */
@Component({
  selector: 'pc-nav-rail',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './nav-rail.html',
  styleUrl: './nav-rail.css',
})
export class NavRail {
  protected readonly pageVisibilityState = inject(PageVisibilityState);
  protected readonly currentPageState = inject(CurrentPageState);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);

  /** The catalog lists admin and the dashboard last, so they land at the bottom. */
  protected readonly navPages = this.pageVisibilityState.visiblePages;

  /** Where the open page's button sits, measured, since the bottom button's place depends on the rail's height. */
  protected readonly highlightTop = signal<number | null>(null);

  constructor() {
    afterRenderEffect(() => {
      this.currentPageState.currentPageId();
      this.navPages();
      this.measureHighlight();
    });
    const resizeObserver = new ResizeObserver(() => this.measureHighlight());
    afterNextRender(() => resizeObserver.observe(this.host.nativeElement));
    inject(DestroyRef).onDestroy(() => resizeObserver.disconnect());
  }

  private measureHighlight(): void {
    const activeButton = this.host.nativeElement.querySelector<HTMLElement>('.nav-button[aria-current="page"]');
    this.highlightTop.set(activeButton ? activeButton.offsetTop : null);
  }
}
