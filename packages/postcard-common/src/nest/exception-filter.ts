import { ArgumentsHost, Catch, HttpException, HttpStatus } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { PostcardLogger } from './postcard-logger.js';

const LOGGED = Symbol.for('postcard-common.logged');

/**
 * Logs every exception that reaches Nest, exactly once (RedBook logs failed requests twice today),
 * then answers exactly as Nest would. 5xx and unknown errors are `error` lines with their stack;
 * 4xx are `warn` lines, so client mistakes stay visible without paging anyone.
 */
@Catch()
export class PostcardExceptionFilter extends BaseExceptionFilter {
  override catch(exception: unknown, host: ArgumentsHost): void {
    logOnce(exception, host);

    if (host.getType() !== 'http') throw exception;
    // Unknown errors go to Nest as a plain 500, so Nest doesn't log them a second time.
    super.catch(exception instanceof HttpException ? exception : NEST_DEFAULT_500(), host);
  }
}

function logOnce(exception: unknown, host: ArgumentsHost): void {
  const logger = PostcardLogger.current();
  if (!logger) return;
  if (typeof exception === 'object' && exception !== null) {
    if ((exception as Record<symbol, unknown>)[LOGGED]) return;
    Object.defineProperty(exception, LOGGED, { value: true });
  }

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
