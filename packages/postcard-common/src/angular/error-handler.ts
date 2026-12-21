import { ErrorHandler, Injectable, inject } from '@angular/core';
import { ContextRecorder } from './context-recorder.js';
import { PostcardMonitor } from './postcard-monitor.js';

/** Angular's own handler (still logs to the console), plus a 'client error' event with the stack and what led to it. */
@Injectable()
export class PostcardErrorHandler extends ErrorHandler {
  private readonly monitor = inject(PostcardMonitor);
  private readonly recorder = inject(ContextRecorder);

  override handleError(error: unknown): void {
    super.handleError(error);
    try {
      this.monitor.reportError(error, this.recorder.breadcrumbs());
    } catch {
      // Reporting an error must never cause another one.
    }
  }
}
