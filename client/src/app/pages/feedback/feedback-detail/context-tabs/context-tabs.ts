import { JsonPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import type { ConsoleLevel, FeedbackDetail, NetworkRequest } from '@postcard/shared';

type ContextTabId = 'console' | 'network' | 'actions' | 'storage' | 'failed-requests' | 'raw-context';

const MAXIMUM_STORAGE_VALUE_LENGTH = 50;

/**
 * The background data captured with a piece of feedback, one tab per kind:
 * console output, network calls, user actions, storage, failed requests, and the raw JSON.
 */
@Component({
  selector: 'pc-context-tabs',
  imports: [JsonPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './context-tabs.html',
  styleUrl: './context-tabs.css',
})
export class ContextTabs {
  readonly detail = input.required<FeedbackDetail>();

  protected readonly activeTabId = signal<ContextTabId>('console');

  protected readonly tabs = computed(() => {
    const { context } = this.detail();
    return [
      { id: 'console', label: 'Console', count: context.console.length },
      { id: 'network', label: 'Network', count: context.requests.length },
      { id: 'actions', label: 'Actions', count: context.actions.length },
      { id: 'storage', label: 'Storage', count: context.storage.local.count + context.storage.session.count },
      { id: 'failed-requests', label: 'Failed requests', count: context.failedRequests.length },
      { id: 'raw-context', label: 'Raw context', count: null },
    ] satisfies { id: ContextTabId; label: string; count: number | null }[];
  });

  /** Failed requests first, then the rest in time order. */
  protected readonly sortedRequests = computed(() =>
    [...this.detail().context.requests].sort((first, second) => {
      const failedFirst = Number(isFailedRequest(second)) - Number(isFailedRequest(first));
      return failedFirst || first.startedAt.localeCompare(second.startedAt);
    }),
  );

  protected readonly storageAreas = computed(() => {
    const { storage } = this.detail().context;
    return [
      { name: 'Local storage', area: storage.local },
      { name: 'Session storage', area: storage.session },
    ];
  });

  protected readonly isFailedRequest = isFailedRequest;

  protected isErrorLevel(level: ConsoleLevel): boolean {
    return level === 'error' || level === 'uncaught' || level === 'unhandled-rejection';
  }

  protected shorten(value: string): string {
    return value.length > MAXIMUM_STORAGE_VALUE_LENGTH ? `${value.slice(0, MAXIMUM_STORAGE_VALUE_LENGTH)}…` : value;
  }

  protected timeOf(isoTimestamp: string): string {
    return new Date(isoTimestamp).toLocaleTimeString('en-GB');
  }

  /** A curl command that repeats the request, for reproducing it from a terminal. */
  protected copyAsCurl(request: NetworkRequest): void {
    const bodyPart = request.requestBody ? ` -H 'content-type: application/json' --data '${request.requestBody}'` : '';
    void navigator.clipboard.writeText(`curl -X ${request.method} '${request.url}'${bodyPart}`);
  }

  protected copyRawContext(): void {
    void navigator.clipboard.writeText(JSON.stringify(this.detail(), null, 2));
  }
}

function isFailedRequest(request: NetworkRequest): boolean {
  return request.status === 0 || request.status >= 400;
}
