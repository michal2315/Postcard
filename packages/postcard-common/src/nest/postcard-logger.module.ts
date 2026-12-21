import { DynamicModule, Global, MiddlewareConsumer, Module, NestModule, Provider } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { installCrashLogging } from './crash-logging.js';
import { PostcardExceptionFilter } from './exception-filter.js';
import { POSTCARD_LOGGER_OPTIONS, type PostcardLoggerOptions } from './options.js';
import { PostcardLogger } from './postcard-logger.js';
import { RequestContextMiddleware, RequestUserInterceptor } from './request-context.middleware.js';

/**
 * Import once, in the root module:
 *
 *   PostcardLoggerModule.forRoot({ project: 'smalltalk', component: 'server' })
 *
 * then, in main.ts, `NestFactory.create(AppModule, { bufferLogs: true })` and
 * `app.useLogger(app.get(PostcardLogger))`. Inject PostcardLogger wherever the old LoggerService was.
 */
@Global()
@Module({})
export class PostcardLoggerModule implements NestModule {
  static forRoot(options: PostcardLoggerOptions): DynamicModule {
    if (options.logCrashes ?? true) installCrashLogging();

    const providers: Provider[] = [
      { provide: POSTCARD_LOGGER_OPTIONS, useValue: options },
      PostcardLogger,
      { provide: APP_INTERCEPTOR, useClass: RequestUserInterceptor },
    ];
    if (options.catchErrors ?? true) providers.push({ provide: APP_FILTER, useClass: PostcardExceptionFilter });

    return { module: PostcardLoggerModule, providers, exports: [PostcardLogger] };
  }

  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
