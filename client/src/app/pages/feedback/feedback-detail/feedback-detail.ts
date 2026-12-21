import { httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type {
  FeedbackDetail as FeedbackDetailData,
  FeedbackSummary,
  TriageStatus,
} from '@postcard/shared';
import { AppTag } from '../../../shared/app-tag/app-tag';
import { Icon } from '../../../shared/icon/icon';
import { JiraFields } from '../../../shared/jira-fields/jira-fields';
import { JiraLink } from '../../../shared/jira-link/jira-link';
import { KindBadge } from '../../../shared/kind-badge/kind-badge';
import { TRIAGE_STATUS_OPTIONS } from '../../../shared/labels';
import { MenuPicker } from '../../../shared/menu-picker/menu-picker';
import { ExactTimePipe, RelativeTimePipe } from '../../../shared/time-formatting';
import { FeedbackApi, type TriageChange } from '../feedback-api';
import { ContextTabs } from './context-tabs/context-tabs';
import { PostcardLoader } from '../../../shared/postcard-loader/postcard-loader';

/** Everything about one piece of feedback, plus the triage controls. */
@Component({
  selector: 'pc-feedback-detail',
  imports: [JiraFields, JiraLink, KindBadge, MenuPicker, ContextTabs, AppTag, Icon, ExactTimePipe, RelativeTimePipe, PostcardLoader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './feedback-detail.html',
  styleUrl: './feedback-detail.css',
  host: { '(document:keydown.escape)': 'isScreenshotEnlarged.set(false)' },
})
export class FeedbackDetail {
  /** The list row. Its triage is the source of truth for the pickers. */
  readonly feedback = input.required<FeedbackSummary>();
  readonly showsApp = input(false);
  readonly triageChange = output<TriageChange>();

  private readonly feedbackApi = inject(FeedbackApi);

  /** The full detail (captured context, user agent), loaded separately because it is big. */
  protected readonly detailResource = httpResource<FeedbackDetailData>(() => `/api/feedback/${this.feedback().id}`);

  protected readonly statusOptions = TRIAGE_STATUS_OPTIONS;
  protected readonly screenshotUrl = computed(() => this.feedbackApi.screenshotUrl(this.feedback().id));
  /** Hidden until asked for; the choice stays while moving between items. */
  protected readonly isScreenshotShown = signal(false);
  protected readonly isScreenshotEnlarged = signal(false);

  protected changeStatus(status: TriageStatus): void {
    this.triageChange.emit({ feedbackId: this.feedback().id, update: { status } });
  }
}
