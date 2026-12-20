import { Directive, ElementRef, inject, output } from '@angular/core';

/**
 * Emits when the user clicks anywhere outside this element, or presses Escape.
 * Used to close menus and popovers: `(pcCloseOnOutsideClick)="isOpen.set(false)"`.
 */
@Directive({
  selector: '[pcCloseOnOutsideClick]',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'pcCloseOnOutsideClick.emit()',
  },
})
export class CloseOnOutsideClick {
  readonly pcCloseOnOutsideClick = output<void>();

  private readonly hostElement: HTMLElement = inject(ElementRef).nativeElement;

  protected onDocumentClick(event: MouseEvent): void {
    if (!this.hostElement.contains(event.target as Node)) {
      this.pcCloseOnOutsideClick.emit();
    }
  }
}
