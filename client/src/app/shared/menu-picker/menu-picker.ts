import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Icon } from '../icon/icon';
import type { IconName } from '../icon/icon-paths';
import { type ChoiceOption, findOption } from '../labels';
import { CloseOnOutsideClick } from '../close-on-outside-click';

/**
 * A button showing the current choice; clicking it opens a menu of all choices.
 * Used for the triage status picker.
 */
@Component({
  selector: 'pc-menu-picker',
  imports: [Icon, CloseOnOutsideClick],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './menu-picker.html',
  styleUrl: './menu-picker.css',
})
export class MenuPicker<Value> {
  readonly label = input.required<string>();
  /** Options with an icon show it (the same one as in filters and lists); others show a dot. */
  readonly options = input.required<readonly (ChoiceOption<Value> & { iconName?: IconName })[]>();
  readonly selectedValue = input.required<Value>();
  readonly selectionChange = output<Value>();

  protected readonly isOpen = signal(false);
  protected readonly selectedOption = computed(() => findOption(this.options(), this.selectedValue()));

  protected choose(value: Value): void {
    this.isOpen.set(false);
    if (value !== this.selectedValue()) {
      this.selectionChange.emit(value);
    }
  }
}
