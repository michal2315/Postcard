import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import type { ErrorGroup, ErrorGroupDetail, ErrorTriage } from '@postcard/shared';
import { injectListQuery } from '../../core/api/list-query';
import { AppScopeState } from '../../core/app-scope/app-scope-state';
import { reloadOnRefresh } from '../../core/refresh/refresh-ticker';
import { BoardLink } from '../../shared/board-link/board-link';
import { CloseOnOutsideClick } from '../../shared/close-on-outside-click';
import { FilterMenu } from '../../shared/filter-menu/filter-menu';
import { Icon } from '../../shared/icon/icon';
import { PostcardLoader } from '../../shared/postcard-loader/postcard-loader';
import { RandomPostcard } from '../../shared/random-postcard/random-postcard';
import { jiraErrorMessage, SaveError } from '../../shared/save-error/save-error';
import { ScrollFade } from '../../shared/scroll-fade';
import { ErrorBoard, type ErrorStatusChange } from './error-board/error-board';
import { ErrorDetail } from './error-detail/error-detail';
import {
  compareErrorGroups,
  countActiveErrorFilters,
  DEFAULT_ERROR_FILTERS,
  errorFilterCategories,
  ERROR_SORT_OPTIONS,
  type ErrorSortOrder,
  matchesErrorFilters,
  type ErrorFilters,
} from './error-filters';
import { ErrorListItem } from './error-list-item/error-list-item';
import { ErrorsApi } from './errors-api';

type ViewMode = 'list' | 'board';

/**
 * Problems the apps caught on their own, one row per problem: as a list with a detail panel,
 * or as a board with a column per status.
 * The ones fixed in production and the ignored ones are hidden until asked for; a fixed one that happens again
 * in production comes back as open.
 */
@Component({
  selector: 'pc-errors-page',
  imports: [BoardLink, Icon, CloseOnOutsideClick, FilterMenu, ErrorListItem, ErrorDetail, ErrorBoard, SaveError, ScrollFade, PostcardLoader, RandomPostcard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './errors-page.html',
  styleUrl: './errors-page.css',
  host: { '(document:keydown)': 'onKeyDown($event)' },
})
export class ErrorsPage {
  private readonly errorsApi = inject(ErrorsApi);
  private readonly listQuery = injectListQuery();
  private readonly appScopeState = inject(AppScopeState);
  protected readonly isShowingAllApps = this.appScopeState.isShowingSeveralApps;

  protected readonly filterCategories = computed(() => errorFilterCategories(this.errorGroupsResource.value() ?? [], this.filters()));
  protected readonly sortOptions = ERROR_SORT_OPTIONS;
  protected readonly isSortMenuOpen = signal(false);
  protected readonly currentSort = computed(() => ERROR_SORT_OPTIONS.find((option) => option.value === this.filters().sort)!);
  protected readonly searchText = signal('');
  protected readonly filters = signal<ErrorFilters>(DEFAULT_ERROR_FILTERS);
  protected readonly activeFilterCount = computed(() => countActiveErrorFilters(this.filters()));
  protected readonly selectedFingerprint = signal<string | null>(null);
  protected readonly viewMode = signal<ViewMode>('list');
  /** Becomes true on the first switch, so the views only animate when switched, not on the first load. */
  protected readonly hasSwitchedView = signal(false);
  /** The card opened in the board's drawer. Separate from the list's selection, so the drawer starts closed. */
  protected readonly boardOpenFingerprint = signal<string | null>(null);
  /** Whichever error is being looked at in the current view. */
  private readonly activeFingerprint = computed(() =>
    this.viewMode() === 'list' ? this.selectedFingerprint() : this.boardOpenFingerprint(),
  );

  protected readonly errorGroupsResource = httpResource<ErrorGroup[]>(() => ({
    url: '/api/errors',
    params: this.listQuery(),
  }));

  protected readonly detailResource = httpResource<ErrorGroupDetail>(() => {
    const fingerprint = this.activeFingerprint();
    return fingerprint ? { url: `/api/errors/${encodeURIComponent(fingerprint)}`, params: this.listQuery() } : undefined;
  });

  /** Keeps the last detail on screen while the next one loads, so the panel doesn't flash empty. */
  protected readonly latestDetail = linkedSignal<ErrorGroupDetail | undefined, ErrorGroupDetail | null>({
    source: () => (this.detailResource.hasValue() ? this.detailResource.value() : undefined),
    computation: (detail, previous) => detail ?? previous?.value ?? null,
  });

  protected readonly visibleErrorGroups = computed(() => {
    const filters = this.filters();
    return (this.errorGroupsResource.value() ?? [])
      .filter((errorGroup) => matchesErrorFilters(errorGroup, filters, this.searchText()))
      .sort(compareErrorGroups(filters.sort));
  });

  /** The board shows every status as a column, so only kind, "show" and search apply to it. */
  protected readonly boardErrorGroups = computed(() => {
    const filters = { ...this.filters(), status: 'any' as const, hideResolved: false };
    return (this.errorGroupsResource.value() ?? [])
      .filter((errorGroup) => matchesErrorFilters(errorGroup, filters, this.searchText()))
      .sort(compareErrorGroups(filters.sort));
  });

  /** How many the "hide prod & ignored" switch is hiding, for the footer. */
  protected readonly hiddenResolvedCount = computed(() => {
    const filters = this.filters();
    if (!filters.hideResolved || filters.status !== 'any') return 0;
    return (this.errorGroupsResource.value() ?? []).filter(
      (errorGroup) =>
        (errorGroup.triage.status === 'prod' || errorGroup.triage.status === 'ignored') &&
        matchesErrorFilters(errorGroup, { ...filters, hideResolved: false }, this.searchText()),
    ).length;
  });

  protected readonly selectedErrorGroup = computed(
    () => this.errorGroupsResource.value()?.find((errorGroup) => errorGroup.fingerprint === this.selectedFingerprint()) ?? null,
  );

  constructor() {
    reloadOnRefresh(this.errorGroupsResource);
    reloadOnRefresh(this.detailResource);
    // With nothing picked, open the top error. That includes after switching apps or dates,
    // when the picked error isn't in the newly loaded list any more.
    effect(() => {
      const firstErrorGroup = this.visibleErrorGroups()[0];
      const loadedErrorGroups = this.errorGroupsResource.value() ?? [];
      const selectedFingerprint = untracked(this.selectedFingerprint);
      const isSelectionGone =
        selectedFingerprint === null || !loadedErrorGroups.some((errorGroup) => errorGroup.fingerprint === selectedFingerprint);
      if (firstErrorGroup && isSelectionGone) {
        this.selectedFingerprint.set(firstErrorGroup.fingerprint);
      }
    });
  }

  protected switchView(viewMode: ViewMode): void {
    if (viewMode !== this.viewMode()) {
      this.hasSwitchedView.set(true);
      this.boardOpenFingerprint.set(null);
      this.viewMode.set(viewMode);
    }
  }

  protected chooseSort(sort: ErrorSortOrder): void {
    this.isSortMenuOpen.set(false);
    this.changeFilter('sort', sort);
  }

  protected changeFilter(key: string, value: unknown): void {
    this.filters.update((filters) => ({ ...filters, [key]: value }));
  }

  /** Clears the filters but keeps the sort order. */
  protected clearFilters(): void {
    this.filters.update((filters) => ({ ...DEFAULT_ERROR_FILTERS, sort: filters.sort }));
  }

  /** Set when Jira didn't take a status change. */
  protected readonly statusError = signal<string | null>(null);

  protected async changeStatus({ fingerprint, status }: ErrorStatusChange): Promise<void> {
    this.statusError.set(null);
    let savedTriage: ErrorTriage;
    try {
      savedTriage = await this.errorsApi.updateStatus(fingerprint, status);
    } catch (error) {
      this.statusError.set(jiraErrorMessage(error));
      return;
    }
    this.errorGroupsResource.update((errorGroups) =>
      errorGroups?.map((errorGroup) =>
        errorGroup.fingerprint === fingerprint ? { ...errorGroup, triage: savedTriage } : errorGroup,
      ),
    );
  }

  /** ↑ / ↓ move through the visible list. */
  protected onKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (this.viewMode() !== 'list' || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) {
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.moveSelection(event.key === 'ArrowDown' ? 1 : -1);
    }
  }

  private moveSelection(step: 1 | -1): void {
    const visible = this.visibleErrorGroups();
    const currentIndex = visible.findIndex((errorGroup) => errorGroup.fingerprint === this.selectedFingerprint());
    const next = visible[Math.min(Math.max(currentIndex + step, 0), visible.length - 1)];
    if (next) {
      this.selectedFingerprint.set(next.fingerprint);
      document.getElementById(`error-${next.fingerprint}`)?.scrollIntoView({ block: 'nearest' });
    }
  }
}
