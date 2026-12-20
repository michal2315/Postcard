import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { CloseOnOutsideClick } from '../close-on-outside-click';
import { Icon } from '../icon/icon';
import type { IconName } from '../icon/icon-paths';

export interface FilterChoice {
  value: unknown;
  label: string;
  color: string;
  iconName: IconName;
}

/** One thing to filter by. Its first choice is the "All …" one, which means "don't filter on this". */
export interface FilterCategory {
  key: string;
  title: string;
  choices: readonly FilterChoice[];
}

/** Starts a category's choices with "All …". */
export function allChoice(label: string): FilterChoice {
  return { value: 'any', label, color: 'var(--gray)', iconName: 'list' };
}

/**
 * The funnel button next to a search. Its menu has two panes: what to filter by on the left,
 * and the choices for it on the right, with an on/off switch and "Clear all" underneath.
 * Used by the feedback and errors pages.
 */
@Component({
  selector: 'pc-filter-menu',
  imports: [Icon, CloseOnOutsideClick],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './filter-menu.html',
  styleUrl: './filter-menu.css',
})
export class FilterMenu {
  readonly categories = input.required<readonly FilterCategory[]>();
  /** The picked value for each category, by key. */
  readonly values = input.required<object>();
  readonly switchLabel = input.required<string>();
  readonly isSwitchOn = input.required<boolean>();
  /** Shown on the button; 0 hides it and disables "Clear all". */
  readonly activeCount = input.required<number>();

  readonly valueChange = output<{ key: string; value: unknown }>();
  readonly switchChange = output<boolean>();
  readonly clearAll = output<void>();

  protected readonly isOpen = signal(false);
  protected readonly openCategoryKey = signal<string | null>(null);

  private readonly openCategory = computed(() => {
    const categories = this.categories();
    return categories.find((category) => category.key === this.openCategoryKey()) ?? categories[0]!;
  });

  protected readonly categorySummaries = computed(() =>
    this.categories().map((category) => {
      const value = (this.values() as Record<string, unknown>)[category.key];
      const current = category.choices.find((choice) => choice.value === value) ?? category.choices[0]!;
      return {
        key: category.key,
        title: category.title,
        currentLabel: current.label,
        isFiltered: current !== category.choices[0],
        isOpen: category === this.openCategory(),
      };
    }),
  );

  protected readonly openCategoryTitle = computed(() => this.openCategory().title);

  protected readonly openOptions = computed(() => {
    const category = this.openCategory();
    const value = (this.values() as Record<string, unknown>)[category.key];
    return category.choices.map((choice) => ({ ...choice, isSelected: choice.value === value }));
  });

  protected choose(value: unknown): void {
    this.valueChange.emit({ key: this.openCategory().key, value });
  }
}
