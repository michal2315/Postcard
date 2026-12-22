import { Inject, Injectable, type LoggerService } from '@nestjs/common';
import { ENVIRONMENT_VARIABLES, type LogContext, type LogLevel } from '../contract/index.js';
import { POSTCARD_LOGGER_OPTIONS, type PostcardLoggerOptions } from './options.js';
import { markLogged } from './logged-errors.js';
import { currentRequest } from './request-context.js';
import { buildServerLine, type LineSettings } from './server-line.js';
import { activeTraceIds } from './trace-context.js';

/** Nest's own log contexts. Their info lines are startup chatter, dropped unless `frameworkLogs`. */
const FRAMEWORK_CONTEXTS = new Set([
  'NestFactory',
  'InstanceLoader',
  'RoutesResolver',
  'RouterExplorer',
  'NestApplication',
  'NestMicroservice',
  'WebSocketsController',
]);

const STACK_LINE = /\n\s+at /;

let active: PostcardLogger | undefined;

/**
 * The one logger an app needs. Writes the Tavor log shape (ECS JSON on stdout, collected into
 * `logs-openshift.otel-<project>-*`), with the user, the trace id and the error stack filled in.
 *
 * Same calls as the apps' LoggerService today: log, warn, error, verbose, logAppMonitoring.
 * Also a Nest LoggerService, so `app.useLogger(app.get(PostcardLogger))` routes Nest's own logs through it.
 *
 * Messages may use placeholders filled from extraData:
 *   logger.warn('Summary cited unknown message ids for chatroom {chatroomId}', { chatroomId })
 * The text is filled for people, the template is kept for grouping.
 */
@Injectable()
export class PostcardLogger implements LoggerService {
  private readonly settings: LineSettings;
  private readonly write: (line: string) => void;
  private readonly enabled: boolean;

  constructor(@Inject(POSTCARD_LOGGER_OPTIONS) private readonly options: PostcardLoggerOptions) {
    this.settings = {
      project: options.project,
      component: options.component,
      environment: options.environment ?? environmentFromProcess(),
    };
    this.write = options.write ?? ((line) => process.stdout.write(line + '\n'));
    this.enabled = options.enabled ?? true;
    active = this;
  }

  /** The logger the module created, for code that runs outside Nest's injector (decorators, crash handlers). */
  static current(): PostcardLogger | undefined {
    return active;
  }

  /** What happened. */
  log(message: unknown, ...details: unknown[]): void {
    this.workflow('info', message, details);
  }

  /** Extra detail. There is no debug level in the protocol, so this is info too. */
  verbose(message: unknown, ...details: unknown[]): void {
    this.workflow('info', message, details);
  }

  debug(message: unknown, ...details: unknown[]): void {
    this.workflow('info', message, details);
  }

  warn(message: unknown, ...details: unknown[]): void {
    this.workflow('warn', message, details);
  }

  /** Pass the Error itself, not its message: the stack is what makes the line useful, and throwing it on won't log it twice. */
  error(message: unknown, ...details: unknown[]): void {
    this.workflow('error', message, details);
  }

  /** For crashes only. */
  fatal(message: unknown, ...details: unknown[]): void {
    this.workflow('fatal', message, details);
  }

  /**
   * One monitored operation (what @AppMonitored writes). `runningDuration` is in seconds.
   * A success puts its fields at the top level; a failure is an error line with them under extraData.
   */
  logAppMonitoring(feature: string, runningDuration: number, fields: Record<string, unknown> = {}, error?: unknown): void {
    const seconds = Math.round(runningDuration * 1000) / 1000;
    if (error === undefined) {
      this.emit('info', 'app-monitoring', feature, { fields: { feature, runningDuration: seconds, success: true, ...fields } });
    } else {
      this.emit('error', 'app-monitoring', feature, {
        extraData: { feature, runningDuration: seconds, success: false, ...fields },
        error,
      });
      markLogged(error);
    }
  }

  private workflow(level: LogLevel, message: unknown, details: unknown[]): void {
    const { extraData, error, nestContext } = readDetails(details);
    if (level === 'info' && nestContext && FRAMEWORK_CONTEXTS.has(nestContext) && !this.options.frameworkLogs) return;
    if (nestContext) extraData.context = nestContext;
    this.emit(level, 'app-workflow', message, { extraData, error });
    // A warning isn't the last word on an error that is then thrown on; an error line is.
    if (level === 'error' || level === 'fatal') markLogged(error);
  }

  private emit(
    level: LogLevel,
    logContext: LogContext,
    message: unknown,
    parts: { extraData?: Record<string, unknown>; error?: unknown; fields?: Record<string, unknown> },
  ): void {
    if (!this.enabled) return;
    try {
      const request = currentRequest();
      const line = buildServerLine(this.settings, {
        level,
        logContext,
        message,
        extraData: parts.extraData,
        error: parts.error,
        fields: parts.fields,
        user: request?.user,
        trace: activeTraceIds(),
      });
      this.write(JSON.stringify(line));
    } catch (failure) {
      // Logging must never take the app down. Say so once, plainly, and carry on.
      process.stderr.write(`postcard-common: could not write a log line: ${String(failure)}\n`);
    }
  }
}

/**
 * Sorts a log call's extra arguments. Today's apps pass (message, extraData), (message, error) or
 * Nest's (message, stack, context); all three keep working.
 */
function readDetails(details: unknown[]): { extraData: Record<string, unknown>; error?: unknown; nestContext?: string } {
  const extraData: Record<string, unknown> = {};
  let error: unknown;
  let stack: string | undefined;
  let nestContext: string | undefined;

  for (const detail of details) {
    if (detail === undefined || detail === null) continue;
    if (detail instanceof Error) error ??= detail;
    else if (typeof detail === 'string') {
      if (STACK_LINE.test(detail)) stack = detail;
      else nestContext = detail;
    } else if (typeof detail === 'object' && !Array.isArray(detail)) Object.assign(extraData, detail);
    else extraData.detail = detail;
  }

  if (!error && stack) {
    const recovered = new Error(stack.split('\n')[0]);
    recovered.stack = stack;
    error = recovered;
  }
  return { extraData, error, nestContext };
}

function environmentFromProcess(): string {
  for (const name of ENVIRONMENT_VARIABLES) {
    const value = process.env[name];
    if (value) return value;
  }
  return 'unknown';
}
