import { AsyncLocalStorage } from 'node:async_hooks';
import type { RequestUser } from './options.js';

/** Per request: filled in two steps, because the user is known only after the app's guards ran. */
export interface RequestContext {
  method?: string;
  url?: string;
  user?: RequestUser;
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

export function currentRequest(): RequestContext | undefined {
  return requestContext.getStore();
}
