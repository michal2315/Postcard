import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { ErrorStatus, ErrorTriage } from '@postcard/shared';
import { firstValueFrom } from 'rxjs';

/** The error calls that change something. Reads use `httpResource` in the components. */
@Injectable({ providedIn: 'root' })
export class ErrorsApi {
  private readonly httpClient = inject(HttpClient);

  updateStatus(fingerprint: string, status: ErrorStatus): Promise<ErrorTriage> {
    return firstValueFrom(
      this.httpClient.post<ErrorTriage>(`/api/errors/${encodeURIComponent(fingerprint)}/triage`, { status }),
    );
  }
}
