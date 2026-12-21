import { CallHandler, ExecutionContext, Inject, Injectable, NestInterceptor, NestMiddleware } from '@nestjs/common';
import type { Observable } from 'rxjs';
import { POSTCARD_LOGGER_OPTIONS, type PostcardLoggerOptions, type RequestUser } from './options.js';
import { currentRequest, requestContext } from './request-context.js';

/** Opens a context for each request, before anything else runs. */
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(request: { method?: string; originalUrl?: string; url?: string }, _response: unknown, next: () => void): void {
    requestContext.run({ method: request.method, url: request.originalUrl ?? request.url }, next);
  }
}

/** Fills in the user once the app's guards have signed them in, so every later line carries them. */
@Injectable()
export class RequestUserInterceptor implements NestInterceptor {
  constructor(@Inject(POSTCARD_LOGGER_OPTIONS) private readonly options: PostcardLoggerOptions) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const store = currentRequest();
    if (store && context.getType() === 'http') {
      try {
        store.user = (this.options.resolveUser ?? defaultUser)(context.switchToHttp().getRequest());
      } catch {
        // An odd request object shouldn't break the request; the line just goes without a user.
      }
    }
    return next.handle();
  }
}

function defaultUser(request: { user?: Record<string, unknown> }): RequestUser | undefined {
  const user = request.user;
  if (!user) return undefined;
  const displayName = (user.displayName ?? user.name ?? user.username) as string | undefined;
  return displayName ? { displayName, authType: 'jwt' } : undefined;
}
