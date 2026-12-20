import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Triage, TriageUpdate } from '@postcard/shared';
import { firstValueFrom } from 'rxjs';

/** A triage edit, and which feedback it belongs to. */
export interface TriageChange {
  feedbackId: string;
  update: TriageUpdate;
}

/** The feedback calls that change something. Reads use `httpResource` in the components. */
@Injectable({ providedIn: 'root' })
export class FeedbackApi {
  private readonly httpClient = inject(HttpClient);

  updateTriage(feedbackId: string, update: TriageUpdate): Promise<Triage> {
    return firstValueFrom(this.httpClient.post<Triage>(`/api/feedback/${feedbackId}/triage`, update));
  }

  screenshotUrl(feedbackId: string): string {
    return `/api/feedback/${feedbackId}/screenshot`;
  }
}
