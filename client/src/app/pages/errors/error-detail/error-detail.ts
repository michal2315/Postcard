import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ErrorGroup, ErrorGroupDetail, ErrorStatus } from '@postcard/shared';
import { AppTag } from '../../../shared/app-tag/app-tag';
import type { BarListItem } from '../../../shared/bar-list/bar-list';
import { BarList } from '../../../shared/bar-list/bar-list';
import { Icon } from '../../../shared/icon/icon';
import { JiraFields } from '../../../shared/jira-fields/jira-fields';
import { JiraLink } from '../../../shared/jira-link/jira-link';
import { ERROR_KIND_OPTIONS, ERROR_SOURCE_OPTIONS, ERROR_STATUS_OPTIONS, FEEDBACK_KIND_OPTIONS, findOption } from '../../../shared/labels';
import { MenuPicker } from '../../../shared/menu-picker/menu-picker';
import { PostcardLoader } from '../../../shared/postcard-loader/postcard-loader';
import { ExactTimePipe, RelativeTimePipe } from '../../../shared/time-formatting';
import { describeError } from '../error-title';
import { OccurrenceChart } from './occurrence-chart';
import { formatMs, TraceWaterfall } from './trace-waterfall';

/**
 * Everything about one error, laid out like an issue in Sentry: what it is, how often it happens,
 * the latest event with its trace and stack, where it happens and feedback sent around then.
 */
@Component({
  selector: 'pc-error-detail',
  imports: [Icon, JiraFields, JiraLink, AppTag, MenuPicker, BarList, OccurrenceChart, TraceWaterfall, PostcardLoader, RouterLink, RelativeTimePipe, ExactTimePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './error-detail.html',
  styleUrl: './error-detail.css',
})
export class ErrorDetail {
  /** The row from the list: shown straight away. */
  readonly errorGroup = input.required<ErrorGroup>();
  /** The full detail: arrives a moment later. */
  readonly detail = input.required<ErrorGroupDetail | null>();
  readonly isLoading = input(false);
  readonly showsApp = input(false);
  readonly statusChange = output<ErrorStatus>();

  protected readonly statusOptions = ERROR_STATUS_OPTIONS;
  protected readonly kindOption = computed(() => findOption(ERROR_KIND_OPTIONS, this.errorGroup().kind));
  protected readonly sourceOption = computed(() => findOption(ERROR_SOURCE_OPTIONS, this.errorGroup().source));
  protected readonly errorTitle = computed(() => describeError(this.errorGroup()));
  /** Server errors happen in a route or a background component, not on a page someone was looking at. */
  protected readonly placeLabel = computed(() => (this.errorGroup().kind === 'server' ? 'Where' : 'Page'));
  protected readonly formatMs = formatMs;
  protected readonly copiedRequestId = signal<string | null>(null);

  /** Only use the detail if it belongs to the error shown (the old one stays while the new one loads). */
  protected readonly currentDetail = computed(() => {
    const detail = this.detail();
    return detail?.fingerprint === this.errorGroup().fingerprint ? detail : null;
  });

  protected readonly latestOccurrence = computed(() => this.currentDetail()?.recentOccurrences[0] ?? null);

  protected readonly pageItems = computed<BarListItem[]>(() =>
    (this.currentDetail()?.routes ?? []).map((route) => ({ label: route.routePattern, count: route.count, color: this.kindOption().color })),
  );

  /** The day the fix went to production, for the chart's dashed line. */
  protected readonly fixedDay = computed(() => {
    const { triage } = this.errorGroup();
    return triage.status === 'prod' && triage.statusChangedAt ? triage.statusChangedAt.slice(0, 10) : null;
  });

  protected feedbackKindOption(kind: ErrorGroupDetail['relatedFeedback'][number]['kind']) {
    return findOption(FEEDBACK_KIND_OPTIONS, kind);
  }

  protected formatGap(minutes: number): string {
    if (minutes < 1) return 'at the same time';
    if (minutes < 60) return `within ${minutes} min`;
    return `within ${Math.round(minutes / 60)} h`;
  }

  protected async copyRequestId(requestId: string): Promise<void> {
    await navigator.clipboard?.writeText(requestId);
    this.copiedRequestId.set(requestId);
    setTimeout(() => this.copiedRequestId.set(null), 1500);
  }
}
