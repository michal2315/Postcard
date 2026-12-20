import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { FeedbackKind } from '@postcard/shared';
import { Icon } from '../icon/icon';
import { FEEDBACK_KIND_OPTIONS, findOption } from '../labels';

/** The coloured "Bug" / "Unclear" / "Idea" / "Other" label. */
@Component({
  selector: 'pc-kind-badge',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="badge" [class]="kind()">
      <pc-icon [name]="option().iconName" [size]="12" />
      {{ option().label }}
    </span>
  `,
})
export class KindBadge {
  readonly kind = input.required<FeedbackKind>();

  protected readonly option = computed(() => findOption(FEEDBACK_KIND_OPTIONS, this.kind()));
}
