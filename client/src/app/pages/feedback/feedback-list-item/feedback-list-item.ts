import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { FeedbackSummary } from '@postcard/shared';
import { AppTag } from '../../../shared/app-tag/app-tag';
import { Icon } from '../../../shared/icon/icon';
import { FEEDBACK_KIND_OPTIONS, findOption, TRIAGE_STATUS_OPTIONS } from '../../../shared/labels';
import { RelativeTimePipe } from '../../../shared/time-formatting';

/** One row in the feedback list. */
@Component({
  selector: 'pc-feedback-list-item',
  imports: [Icon, AppTag, RelativeTimePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './feedback-list-item.html',
  styleUrl: './feedback-list-item.css',
  host: {
    role: 'option',
    '[class.selected]': 'isSelected()',
    '[class.done]': "feedback().triage.status === 'done'",
    '[attr.aria-selected]': 'isSelected()',
  },
})
export class FeedbackListItem {
  readonly feedback = input.required<FeedbackSummary>();
  readonly isSelected = input(false);
  readonly showsApp = input(false);

  protected readonly kindOption = computed(() => findOption(FEEDBACK_KIND_OPTIONS, this.feedback().kind));
  /** The same icon the status filter and picker use. */
  protected readonly statusOption = computed(() => findOption(TRIAGE_STATUS_OPTIONS, this.feedback().triage.status));
}
