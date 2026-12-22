import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { FeedbackSummary, Triage } from '@postcard/shared';
import { injectListQuery } from '../../core/api/list-query';
import { AppScopeState } from '../../core/app-scope/app-scope-state';
import { reloadOnRefresh } from '../../core/refresh/refresh-ticker';
import { BoardLink } from '../../shared/board-link/board-link';
import { Icon } from '../../shared/icon/icon';
import { FeedbackApi, type TriageChange } from './feedback-api';
import { FeedbackBoard } from './feedback-board/feedback-board';
import { FeedbackDetail } from './feedback-detail/feedback-detail';
import { feedbackFilterCategories, countActiveFilters, matchesFeedbackFilters, NO_FEEDBACK_FILTERS, type FeedbackFilters } from './feedback-filters';
import { FilterMenu } from '../../shared/filter-menu/filter-menu';
import { FeedbackListItem } from './feedback-list-item/feedback-list-item';
import { RandomPostcard } from '../../shared/random-postcard/random-postcard';
import { PostcardLoader } from '../../shared/postcard-loader/postcard-loader';
import { jiraErrorMessage, SaveError } from '../../shared/save-error/save-error';
import { ScrollFade } from '../../shared/scroll-fade';

type ViewMode = 'list' | 'board';

/**
 * The feedback queue: every piece of feedback users sent, as a list with a
 * detail panel, or as a board grouped by triage status.
 */
@Component({
  selector: 'pc-feedback-page',
  imports: [BoardLink, Icon, FeedbackListItem, FeedbackDetail, FeedbackBoard, FilterMenu, PostcardLoader, RandomPostcard, SaveError, ScrollFade],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './feedback-page.html',
  styleUrl: './feedback-page.css',
  host: { '(document:keydown)': 'onKeyDown($event)' },
})
export class FeedbackPage {
  private readonly feedbackApi = inject(FeedbackApi);
  private readonly listQuery = injectListQuery();
  private readonly appScopeState = inject(AppScopeState);
  protected readonly isShowingAllApps = this.appScopeState.isShowingSeveralApps;

  protected readonly feedbackResource = httpResource<FeedbackSummary[]>(() => ({
    url: '/api/feedback',
    params: this.listQuery(),
  }));

  protected readonly viewMode = signal<ViewMode>('list');
  /** Becomes true on the first switch, so the views only animate when switched, not on the first load. */
  protected readonly hasSwitchedView = signal(false);
  protected readonly searchText = signal('');
  protected readonly filters = signal<FeedbackFilters>(NO_FEEDBACK_FILTERS);
  protected readonly selectedFeedbackId = signal<string | null>(null);
  protected readonly NO_FILTERS = NO_FEEDBACK_FILTERS;
  protected readonly filterCategories = computed(() => feedbackFilterCategories(this.feedbackResource.value() ?? [], this.filters()));
  protected readonly activeFilterCount = computed(() => countActiveFilters(this.filters()));

  protected readonly visibleFeedback = computed(() =>
    (this.feedbackResource.value() ?? []).filter((feedback) =>
      matchesFeedbackFilters(feedback, this.filters(), this.searchText()),
    ),
  );

  protected readonly selectedFeedback = computed(
    () => this.feedbackResource.value()?.find((feedback) => feedback.id === this.selectedFeedbackId()) ?? null,
  );

  constructor() {
    reloadOnRefresh(this.feedbackResource);
    this.openLinkedFeedback();
    // With nothing picked, the queue opens the top message. That includes after switching apps
    // or dates, when the picked message isn't in the newly loaded list any more.
    effect(() => {
      const firstFeedback = this.visibleFeedback()[0];
      const loadedFeedback = this.feedbackResource.value() ?? [];
      const selectedFeedbackId = untracked(this.selectedFeedbackId);
      const isSelectionGone = selectedFeedbackId === null || !loadedFeedback.some((feedback) => feedback.id === selectedFeedbackId);
      if (this.viewMode() === 'list' && firstFeedback && isSelectionGone) {
        this.selectedFeedbackId.set(firstFeedback.id);
      }
    });
  }

  /** `/feedback?open=<id>` (e.g. from an error's related feedback) opens that feedback once the list has it. */
  private openLinkedFeedback(): void {
    const linkedFeedbackId = inject(ActivatedRoute).snapshot.queryParamMap.get('open');
    if (!linkedFeedbackId) return;
    this.selectedFeedbackId.set(linkedFeedbackId);
    const scrollToIt = effect(() => {
      if (this.visibleFeedback().some((feedback) => feedback.id === linkedFeedbackId)) {
        untracked(() => setTimeout(() => document.getElementById(`feedback-${linkedFeedbackId}`)?.scrollIntoView({ block: 'center' })));
        scrollToIt.destroy();
      }
    });
  }

  protected changeFilter(key: string, value: unknown): void {
    this.filters.update((filters) => ({ ...filters, [key]: value }));
  }

  protected switchView(viewMode: ViewMode): void {
    if (viewMode !== this.viewMode()) {
      this.hasSwitchedView.set(true);
      this.viewMode.set(viewMode);
    }
  }

  /** Set when Jira didn't take a status change. */
  protected readonly statusError = signal<string | null>(null);

  protected async updateTriage({ feedbackId, update }: TriageChange): Promise<void> {
    this.statusError.set(null);
    let savedTriage: Triage;
    try {
      savedTriage = await this.feedbackApi.updateTriage(feedbackId, update);
    } catch (error) {
      this.statusError.set(jiraErrorMessage(error));
      return;
    }
    this.feedbackResource.update((feedbackList) =>
      feedbackList?.map((feedback) => (feedback.id === feedbackId ? { ...feedback, triage: savedTriage } : feedback)),
    );
  }

  /** ↑ / ↓ move through the visible list, D and P move the selected item to Dev and Prod, or back to To do. */
  protected onKeyDown(event: KeyboardEvent): void {
    if (this.viewMode() !== 'list' || isTypingInAField(event) || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.moveSelection(event.key === 'ArrowDown' ? 1 : -1);
    }
    const selectedFeedback = this.selectedFeedback();
    const status = ({ d: 'dev', p: 'prod' } as const)[event.key.toLowerCase()];
    if (status && selectedFeedback) {
      const isThere = selectedFeedback.triage.status === status;
      void this.updateTriage({ feedbackId: selectedFeedback.id, update: { status: isThere ? null : status } });
    }
  }

  private moveSelection(step: 1 | -1): void {
    const visibleFeedback = this.visibleFeedback();
    const currentIndex = visibleFeedback.findIndex((feedback) => feedback.id === this.selectedFeedbackId());
    const nextIndex = Math.min(Math.max(currentIndex + step, 0), visibleFeedback.length - 1);
    const nextFeedback = visibleFeedback[nextIndex];
    if (nextFeedback) {
      this.selectedFeedbackId.set(nextFeedback.id);
      document.getElementById(`feedback-${nextFeedback.id}`)?.scrollIntoView({ block: 'nearest' });
    }
  }
}

function isTypingInAField(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable;
}
