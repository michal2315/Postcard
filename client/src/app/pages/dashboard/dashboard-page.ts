import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, linkedSignal } from '@angular/core';
import type { DashboardSummary, TriageStatus } from '@postcard/shared';
import { injectListQuery } from '../../core/api/list-query';
import { reloadOnRefresh } from '../../core/refresh/refresh-ticker';
import { BarList, type BarListItem } from '../../shared/bar-list/bar-list';
import { findOption, TRIAGE_STATUS_OPTIONS } from '../../shared/labels';
import { OpenFeedbackChart } from './open-feedback-chart/open-feedback-chart';
import { PostcardLoader } from '../../shared/postcard-loader/postcard-loader';

/** An overview of the selected app over the date range picked in the header. */
@Component({
  selector: 'pc-dashboard-page',
  imports: [OpenFeedbackChart, BarList, PostcardLoader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.css',
})
export class DashboardPage {
  private readonly listQuery = injectListQuery();

  protected readonly summaryResource = httpResource<DashboardSummary>(() => ({
    url: '/api/dashboard',
    params: this.listQuery(),
  }));

  /**
   * The latest summary. While a new one loads (another app or date range), the previous one
   * stays on screen instead of flashing "Loading…", so the app colour change has a page to spread over.
   */
  private readonly latestSummary = linkedSignal<DashboardSummary | undefined, DashboardSummary | undefined>({
    source: () => (this.summaryResource.hasValue() ? this.summaryResource.value() : undefined),
    computation: (summary, previous) => summary ?? previous?.value,
  });

  /** The summary, but only when the server sent the current shape (an old server build sends something else). */
  protected readonly summary = computed(() => {
    const summary = this.latestSummary();
    return summary && Array.isArray(summary.openFeedbackByHour) ? summary : null;
  });
  protected readonly isServerOutdated = computed(() => this.latestSummary() !== undefined && this.summary() === null);

  protected readonly openByStatus = computed<BarListItem[]>(() =>
    (this.summary()?.openByStatus ?? []).map(({ status, count }) => {
      const option = findOption<TriageStatus, (typeof TRIAGE_STATUS_OPTIONS)[number]>(TRIAGE_STATUS_OPTIONS, status);
      return { label: option.label, count, color: option.color, iconName: option.iconName };
    }),
  );

  constructor() {
    reloadOnRefresh(this.summaryResource);
  }
}
