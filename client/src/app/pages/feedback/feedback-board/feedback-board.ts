import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import type { FeedbackSummary, TriageStatus } from '@postcard/shared';
import { AppTag } from '../../../shared/app-tag/app-tag';
import { Icon } from '../../../shared/icon/icon';
import { KindBadge } from '../../../shared/kind-badge/kind-badge';
import { TRIAGE_STATUS_OPTIONS } from '../../../shared/labels';
import { ScrollFade } from '../../../shared/scroll-fade';
import { RelativeTimePipe } from '../../../shared/time-formatting';
import type { TriageChange } from '../feedback-api';
import { FeedbackDetail } from '../feedback-detail/feedback-detail';

/**
 * The feedback as a board: one column per triage status.
 * Dragging a card to another column changes its status straight away.
 */
@Component({
  selector: 'pc-feedback-board',
  imports: [KindBadge, AppTag, Icon, RelativeTimePipe, FeedbackDetail, ScrollFade],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './feedback-board.html',
  styleUrl: './feedback-board.css',
  host: { '(document:keydown.escape)': 'openFeedbackId.set(null)' },
})
export class FeedbackBoard {
  readonly feedbackList = input.required<FeedbackSummary[]>();
  readonly showsApp = input(false);
  readonly triageChange = output<TriageChange>();

  protected readonly draggedFeedbackId = signal<string | null>(null);
  protected readonly dropTargetStatus = signal<TriageStatus | undefined>(undefined);
  protected readonly openFeedbackId = signal<string | null>(null);

  protected readonly columns = computed(() =>
    TRIAGE_STATUS_OPTIONS.map((statusOption) => ({
      ...statusOption,
      cards: this.feedbackList().filter((feedback) => feedback.triage.status === statusOption.value),
    })),
  );

  protected readonly openFeedback = computed(
    () => this.feedbackList().find((feedback) => feedback.id === this.openFeedbackId()) ?? null,
  );

  protected startDrag(feedbackId: string, event: DragEvent): void {
    this.draggedFeedbackId.set(feedbackId);
    event.dataTransfer?.setData('text/plain', feedbackId);
  }

  protected dragOver(status: TriageStatus, event: DragEvent): void {
    event.preventDefault();
    this.dropTargetStatus.set(status);
  }

  protected drop(status: TriageStatus, event: DragEvent): void {
    event.preventDefault();
    const feedbackId = this.draggedFeedbackId();
    const draggedFeedback = this.feedbackList().find((feedback) => feedback.id === feedbackId);
    if (draggedFeedback && draggedFeedback.triage.status !== status) {
      this.triageChange.emit({ feedbackId: draggedFeedback.id, update: { status } });
    }
    this.endDrag();
  }

  protected endDrag(): void {
    this.draggedFeedbackId.set(null);
    this.dropTargetStatus.set(undefined);
  }
}
