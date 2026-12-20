import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { ErrorGroup } from '@postcard/shared';
import { AppTag } from '../../../shared/app-tag/app-tag';
import { Icon } from '../../../shared/icon/icon';
import { ERROR_KIND_OPTIONS, ERROR_SOURCE_OPTIONS, ERROR_STATUS_OPTIONS, findOption } from '../../../shared/labels';
import { ExactTimePipe, RelativeTimePipe } from '../../../shared/time-formatting';
import { describeError } from '../error-title';

/** One error in the list: what it is, where, when last, and how many times and people. */
@Component({
  selector: 'pc-error-list-item',
  imports: [Icon, AppTag, RelativeTimePipe, ExactTimePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './error-list-item.html',
  styleUrl: './error-list-item.css',
  host: {
    role: 'option',
    '[class.selected]': 'isSelected()',
    '[class.resolved]': "errorGroup().triage.status === 'fixed' || errorGroup().triage.status === 'ignored'",
    '[attr.aria-selected]': 'isSelected()',
  },
})
export class ErrorListItem {
  readonly errorGroup = input.required<ErrorGroup>();
  readonly isSelected = input(false);
  readonly showsApp = input(false);

  protected readonly errorTitle = computed(() => describeError(this.errorGroup()));
  protected readonly kindOption = computed(() => findOption(ERROR_KIND_OPTIONS, this.errorGroup().kind));
  protected readonly sourceOption = computed(() => findOption(ERROR_SOURCE_OPTIONS, this.errorGroup().source));
  protected readonly statusOption = computed(() => findOption(ERROR_STATUS_OPTIONS, this.errorGroup().triage.status));
}
