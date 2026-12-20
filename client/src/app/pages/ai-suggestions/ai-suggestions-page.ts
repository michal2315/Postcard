import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import type { AiSuggestionAction, AiSuggestionEvent } from '@postcard/shared';
import { injectListQuery } from '../../core/api/list-query';
import { reloadOnRefresh } from '../../core/refresh/refresh-ticker';
import { Icon } from '../../shared/icon/icon';
import { AI_ACTION_OPTIONS, findOption } from '../../shared/labels';
import { ExactTimePipe, RelativeTimePipe } from '../../shared/time-formatting';
import { RandomPostcard } from '../../shared/random-postcard/random-postcard';
import { PostcardLoader } from '../../shared/postcard-loader/postcard-loader';

const AI_ACTION_ICONS = { accepted: 'check', edited: 'pencil', rejected: 'close' } as const;

/** What Summer users did with AI-written suggestions for their summaries: accepted, edited or rejected. */
@Component({
  selector: 'pc-ai-suggestions-page',
  imports: [Icon, ExactTimePipe, RelativeTimePipe, PostcardLoader, RandomPostcard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ai-suggestions-page.html',
  styleUrl: './ai-suggestions-page.css',
})
export class AiSuggestionsPage {
  private readonly listQuery = injectListQuery();

  protected readonly actionOptions = AI_ACTION_OPTIONS;
  protected readonly actionFilter = signal<AiSuggestionAction | 'any'>('any');

  protected readonly eventsResource = httpResource<AiSuggestionEvent[]>(() => ({
    url: '/api/ai-suggestions',
    params: this.listQuery(),
  }));

  protected readonly visibleEvents = computed(() =>
    (this.eventsResource.value() ?? []).filter((event) => this.actionFilter() === 'any' || event.action === this.actionFilter()),
  );

  protected readonly countsByAction = computed(() => {
    const events = this.eventsResource.value() ?? [];
    return AI_ACTION_OPTIONS.map((option) => ({
      ...option,
      count: events.filter((event) => event.action === option.value).length,
    }));
  });

  /** Accepted + edited: suggestions people kept in some form. */
  protected readonly outcomeSummary = computed(() => {
    const counts = this.countsByAction();
    const total = counts.reduce((sum, option) => sum + option.count, 0);
    const percent = (count: number) => (total === 0 ? 0 : Math.round((count / total) * 100));
    const kept = counts.filter((option) => option.value !== 'rejected').reduce((sum, option) => sum + option.count, 0);
    return {
      total,
      keptPercent: percent(kept),
      segments: counts.map((option) => ({ ...option, percent: percent(option.count), share: total === 0 ? 0 : option.count / total })),
    };
  });

  constructor() {
    reloadOnRefresh(this.eventsResource);
  }

  protected actionLabel(action: AiSuggestionAction): string {
    return findOption(AI_ACTION_OPTIONS, action).label;
  }

  protected actionIcon(action: AiSuggestionAction) {
    return AI_ACTION_ICONS[action];
  }
}
