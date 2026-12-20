import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { CurrentPageState } from './core/pages/current-page-state';
import { PageVisibilityState } from './core/pages/page-visibility-state';
import { NavRail } from './layout/nav-rail/nav-rail';
import { TopBar } from './layout/top-bar/top-bar';

/** The shell: header on top, navigation on the left, the open page beside it. */
@Component({
  selector: 'pc-root',
  imports: [RouterOutlet, TopBar, NavRail],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pc-top-bar />
    <div class="shell">
      <pc-nav-rail />
      <main class="page-slot">
        <router-outlet />
      </main>
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: 100vh; }
    .shell { flex: 1; display: flex; min-height: 0; }
    .page-slot { flex: 1; min-width: 0; overflow: auto; position: relative; }
  `,
})
export class App {
  private readonly router = inject(Router);
  private readonly currentPageState = inject(CurrentPageState);
  private readonly pageVisibilityState = inject(PageVisibilityState);

  constructor() {
    effect(() => this.leavePageIfHidden());
  }

  /** If the open page isn't available for the selected app, go to the feedback queue. */
  private leavePageIfHidden(): void {
    const currentPageId = this.currentPageState.currentPageId();
    if (!currentPageId) {
      return;
    }
    const isVisible = this.pageVisibilityState.visiblePages().some((page) => page.id === currentPageId);
    if (!isVisible) {
      void this.router.navigate(['/feedback'], { queryParamsHandling: 'preserve' });
    }
  }
}
