import { Pipe, type PipeTransform } from '@angular/core';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** "just now", "5m ago", "3h ago", "2d ago", or a date for anything older than a week. */
export function formatRelativeTime(isoTimestamp: string, now = new Date()): string {
  const elapsedMs = now.getTime() - new Date(isoTimestamp).getTime();
  if (elapsedMs < MINUTE_MS) return 'just now';
  if (elapsedMs < HOUR_MS) return `${Math.floor(elapsedMs / MINUTE_MS)}m ago`;
  if (elapsedMs < DAY_MS) return `${Math.floor(elapsedMs / HOUR_MS)}h ago`;
  if (elapsedMs < 7 * DAY_MS) return `${Math.floor(elapsedMs / DAY_MS)}d ago`;
  return formatShortDate(isoTimestamp);
}

/** "17 Dec 2026, 14:05" */
export function formatExactTime(isoTimestamp: string): string {
  return new Date(isoTimestamp).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "17 Dec" */
export function formatShortDate(isoTimestamp: string): string {
  return new Date(isoTimestamp).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** "4m 12s", "1h 30m" */
export function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

@Pipe({ name: 'relativeTime' })
export class RelativeTimePipe implements PipeTransform {
  transform(isoTimestamp: string): string {
    return formatRelativeTime(isoTimestamp);
  }
}

@Pipe({ name: 'exactTime' })
export class ExactTimePipe implements PipeTransform {
  transform(isoTimestamp: string): string {
    return formatExactTime(isoTimestamp);
  }
}
