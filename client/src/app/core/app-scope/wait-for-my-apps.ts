import { inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { filter, firstValueFrom, race, timer } from 'rxjs';
import { AdminDirectory } from '../admin/admin-directory';

const LONGEST_WAIT_MS = 1500;

/**
 * Starts the site once it knows the user's apps, so a refresh doesn't flash another app's colours and data.
 * If the server is slow it starts anyway, and the menu fills in later.
 */
export function waitForMyApps(): Promise<unknown> {
  const isSettled = toObservable(inject(AdminDirectory).isSettled).pipe(filter(Boolean));
  return firstValueFrom(race(isSettled, timer(LONGEST_WAIT_MS)));
}
