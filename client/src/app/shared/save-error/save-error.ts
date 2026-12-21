import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from '../icon/icon';

/** Shown when Jira didn't take a change, at the bottom of the page until dismissed. */
@Component({
  selector: 'pc-save-error',
  imports: [Icon],
  template: `
    <span>{{ message() }}</span>
    <button type="button" aria-label="Dismiss" (click)="dismissed.emit()"><pc-icon name="close" [size]="14" /></button>
  `,
  styles: `
    :host {
      position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); z-index: 50; max-width: min(560px, 90vw);
      display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 10px;
      background: var(--navy); color: #fff; font-size: 14px; box-shadow: 0 8px 28px rgb(0 0 0 / 0.25);
    }
    button { display: inline-flex; padding: 4px; border: 0; background: none; color: inherit; cursor: pointer; }
  `,
  host: { role: 'alert' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SaveError {
  readonly message = input.required<string>();
  readonly dismissed = output<void>();
}

/** What to tell people: Jira's own reason when it refused, otherwise that it didn't work. */
export function jiraErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse && [400, 409].includes(error.status) && typeof error.error?.message === 'string') {
    return error.error.message;
  }
  return "It wasn't saved: Jira didn't answer. Try again in a moment.";
}

export function teamErrorMessage(error: unknown): string {
  const reason = error instanceof HttpErrorResponse ? error.error?.message : null;
  return typeof reason === 'string' ? reason : "It wasn't saved: Postcard's server didn't answer. Try again in a moment.";
}
