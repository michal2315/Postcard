import { ArgumentsHost, Catch, HttpException, HttpStatus } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { throwError, type Observable } from 'rxjs';
import { markLogged, wasLogged } from './logged-errors.js';
import { PostcardLogger } from './postcard-logger.js';

/**
 * Logs every exception that reaches Nest, unless the app already logged that error itself
 * (RedBook logs failed requests twice today),
 * then answers exactly as Nest would. 5xx and unknown errors are `error` lines with their stack;
 * 4xx are `warn` lines, so client mistakes stay visible without paging anyone.
 */
@Catch()
export class PostcardExceptionFilter extends BaseExceptionFilter {
  override catch(exception: unknown, host: ArgumentsHost): void | Observable<never> {
    logOnce(exception, host);

    // Message handlers must answer with a stream; throwing here would take the process down.
    if (host.getType() === 'rpc') return throwError(() => rpcAnswer(exception));
    if (host.getType() !== 'http') throw exception;
    // Unknown errors go to Nest as a plain 500, so Nest doesn't log them a second time.
    super.catch(exception instanceof HttpException ? exception : NEST_DEFAULT_500(), host);
  }
}

/** What Nest itself would answer: an RpcException's own content, or a plain internal error. */
function rpcAnswer(exception: unknown): unknown {
  const own = exception as { getError?: () => unknown } | null;
  return typeof own?.getError === 'function' ? own.getError() : { status: 'error', message: 'Internal server error' };
}

function logOnce(exception: unknown, host: ArgumentsHost): void {
  const logger = PostcardLogger.current();
  if (!logger) return;
  if (wasLogged(exception)) return;
  markLogged(exception);

  const status = exception instanceof HttpException ? exception.getStatus() : 500;
  const request = host.getType() === 'http' ? host.switchToHttp().getRequest() : undefined;
  const extraData: Record<string, unknown> = { status };
  if (request) {
    extraData.method = request.method;
    // The route pattern (/summaries/:id), not the url, so the same failure groups across ids.
    extraData.route = request.route?.path ?? request.routerPath ?? request.url?.split('?')[0];
  }

  const message = exception instanceof Error ? exception.message : 'Non-error thrown';
  if (status >= 500) logger.error(message, extraData, exception);
  else logger.warn(message, extraData);
}

/** The body Nest sends for an unknown error, word for word, so clients see no difference. */
function NEST_DEFAULT_500(): HttpException {
  return new HttpException({ statusCode: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Internal server error' }, HttpStatus.INTERNAL_SERVER_ERROR);
}
