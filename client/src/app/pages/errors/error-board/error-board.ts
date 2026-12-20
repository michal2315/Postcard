import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import type { ErrorGroup, ErrorGroupDetail, ErrorStatus } from '@postcard/shared';
import { AppTag } from '../../../shared/app-tag/app-tag';
import { Icon } from '../../../shared/icon/icon';
import { ERROR_KIND_OPTIONS, ERROR_STATUS_OPTIONS, findOption } from '../../../shared/labels';
import { ScrollFade } from '../../../shared/scroll-fade';
import { RelativeTimePipe } from '../../../shared/time-formatting';
import { ErrorDetail } from '../error-detail/error-detail';
import { describeError } from '../error-title';

export interface ErrorStatusChange {
  fingerprint: string;
  status: ErrorStatus;
}

/**
 * The errors as a board: one column per status.
 * Dragging a card to another column changes its status straight away; clicking one opens its detail.
 */
@Component({
  selector: 'pc-error-board',
  imports: [Icon, AppTag, RelativeTimePipe, ScrollFade, ErrorDetail],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './error-board.html',
  styleUrl: './error-board.css',
  host: { '(document:keydown.escape)': 'openChange.emit(null)' },
})
export class ErrorBoard {
  readonly errorGroups = input.required<ErrorGroup[]>();
  readonly showsApp = input(false);
  readonly openFingerprint = input<string | null>(null);
  readonly detail = input<ErrorGroupDetail | null>(null);
  readonly isDetailLoading = input(false);
  readonly statusChange = output<ErrorStatusChange>();
  readonly openChange = output<string | null>();

  protected readonly draggedFingerprint = signal<string | null>(null);
  protected readonly dropTargetStatus = signal<ErrorStatus | null>(null);

  protected readonly columns = computed(() =>
    ERROR_STATUS_OPTIONS.map((statusOption) => ({
      ...statusOption,
      cards: this.errorGroups().filter((errorGroup) => errorGroup.triage.status === statusOption.value),
    })),
  );

  protected readonly openErrorGroup = computed(
    () => this.errorGroups().find((errorGroup) => errorGroup.fingerprint === this.openFingerprint()) ?? null,
  );

  protected kindOption(errorGroup: ErrorGroup) {
    return findOption(ERROR_KIND_OPTIONS, errorGroup.kind);
  }

  protected titleOf(errorGroup: ErrorGroup) {
    return describeError(errorGroup);
  }

  protected startDrag(fingerprint: string, event: DragEvent): void {
    this.draggedFingerprint.set(fingerprint);
    event.dataTransfer?.setData('text/plain', fingerprint);
  }

  protected dragOver(status: ErrorStatus, event: DragEvent): void {
    event.preventDefault();
    this.dropTargetStatus.set(status);
  }

  protected drop(status: ErrorStatus, event: DragEvent): void {
    event.preventDefault();
    const dragged = this.errorGroups().find((errorGroup) => errorGroup.fingerprint === this.draggedFingerprint());
    if (dragged && dragged.triage.status !== status) {
      this.statusChange.emit({ fingerprint: dragged.fingerprint, status });
    }
    this.endDrag();
  }

  protected endDrag(): void {
    this.draggedFingerprint.set(null);
    this.dropTargetStatus.set(null);
  }
}
