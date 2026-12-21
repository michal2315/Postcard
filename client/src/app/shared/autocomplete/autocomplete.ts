import { ChangeDetectionStrategy, Component, type ElementRef, effect, input, output, signal, viewChild } from '@angular/core';
import type { JiraOption } from '@postcard/shared';
import { CloseOnOutsideClick } from '../close-on-outside-click';
import { Icon } from '../icon/icon';
import type { IconName } from '../icon/icon-paths';

const TYPING_PAUSE_MS = 200;

/**
 * A button that opens a search box with suggestions under it, for picking one thing from Jira.
 * The button shows whatever is put inside the element. ↑ ↓ and Enter work, Escape closes.
 */
@Component({
  selector: 'pc-autocomplete',
  imports: [CloseOnOutsideClick, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './autocomplete.html',
  styleUrl: './autocomplete.css',
})
export class Autocomplete {
  /** What is being picked, for the search box and screen readers, e.g. "Epic". */
  readonly label = input.required<string>();
  /** Finds suggestions. An empty search should give the first few. */
  readonly search = input.required<(text: string) => Promise<JiraOption[]>>();
  readonly selectedValue = input<string | null>(null);
  /** Shows a "clear" row with these words when something is selected. */
  readonly clearLabel = input<string | null>(null);
  /** Lets people use what they typed even if Jira doesn't know it yet (labels). */
  readonly allowsNew = input(false);
  readonly iconFor = input<((option: JiraOption) => { name: IconName; color: string } | null) | null>(null);
  readonly disabled = input(false);

  readonly picked = output<JiraOption>();
  readonly cleared = output<void>();

  protected readonly isOpen = signal(false);
  protected readonly text = signal('');
  protected readonly options = signal<JiraOption[]>([]);
  protected readonly state = signal<'loading' | 'ready' | 'failed'>('loading');
  protected readonly activeIndex = signal(0);

  private readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('searchBox');
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private typingTimer?: ReturnType<typeof setTimeout>;
  private latestSearch = 0;

  constructor() {
    effect(() => this.searchBox()?.nativeElement.focus());
  }

  protected toggle(): void {
    if (this.isOpen()) {
      this.close();
      return;
    }
    this.text.set('');
    this.options.set([]);
    this.isOpen.set(true);
    void this.load();
  }

  protected type(text: string): void {
    this.text.set(text);
    // What's listed no longer matches, so Enter must wait for the new suggestions.
    this.state.set('loading');
    clearTimeout(this.typingTimer);
    this.typingTimer = setTimeout(() => void this.load(), TYPING_PAUSE_MS);
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const last = this.options().length - 1;
      this.activeIndex.update((index) => Math.max(0, Math.min(last, index + (event.key === 'ArrowDown' ? 1 : -1))));
    } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      const option = this.options()[this.activeIndex()];
      if (option && this.state() === 'ready') this.pick(option);
    } else if (event.key === 'Escape') {
      // Only this closes, not the drawer it may be in.
      event.stopPropagation();
      this.close();
      this.trigger().nativeElement.focus();
    }
  }

  protected pick(option: JiraOption): void {
    this.close();
    if (option.value !== this.selectedValue()) this.picked.emit(option);
  }

  protected clear(): void {
    this.close();
    this.cleared.emit();
  }

  protected close(): void {
    clearTimeout(this.typingTimer);
    this.latestSearch++;
    this.isOpen.set(false);
  }

  private async load(): Promise<void> {
    const search = ++this.latestSearch;
    const text = this.text().trim();
    this.state.set('loading');
    try {
      const found = await this.search()(text);
      // A slower, older answer must not replace a newer one.
      if (search !== this.latestSearch) return;
      const isNew = this.allowsNew() && text && !/\s/.test(text) && !found.some((option) => option.value.toLowerCase() === text.toLowerCase());
      this.options.set(isNew ? [...found, { value: text, label: text, hint: 'New' }] : found);
      this.activeIndex.set(0);
      this.state.set('ready');
    } catch {
      if (search !== this.latestSearch) return;
      this.options.set([]);
      this.state.set('failed');
    }
  }
}
