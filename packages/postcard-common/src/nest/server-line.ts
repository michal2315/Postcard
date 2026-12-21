import {
  POSTCARD_COMMON_VERSION,
  environmentTier,
  errorFingerprint,
  fillTemplate,
  messageText,
  templateFromMessage,
  type LogContext,
  type LogLevel,
  type ServerLogLine,
} from '../contract/index.js';
import type { RequestUser } from './options.js';

export const ECS_VERSION = '8.10.0';

export interface LineInput {
  level: LogLevel;
  logContext: LogContext;
  /** May hold `{name}` placeholders, filled from extraData: then the raw text is kept as the template. */
  message: unknown;
  extraData?: Record<string, unknown>;
  error?: unknown;
  /** Top-level fields, for monitoring lines (feature, runningDuration, extractor output). */
  fields?: Record<string, unknown>;
  user?: RequestUser;
  trace?: { traceId: string; spanId: string };
  now?: Date;
}

export interface LineSettings {
  project: ServerLogLine['project'];
  component: string;
  environment: string;
}

const PLACEHOLDER = /\{\w+\}/;

/** Builds one log line in the Tavor shape. Pure, so it can be tested without a logger. */
export function buildServerLine(settings: LineSettings, input: LineInput): ServerLogLine {
  const rawMessage = messageText(input.message);
  const usesPlaceholders = typeof input.message === 'string' && PLACEHOLDER.test(rawMessage);
  const message = usesPlaceholders ? fillTemplate(rawMessage, input.extraData) : rawMessage;
  const error = serializeError(input.error);
  const isProblem = input.level !== 'info';

  const line: ServerLogLine = {
    '@timestamp': (input.now ?? new Date()).toISOString(),
    'log.level': input.level,
    message,
    'ecs.version': ECS_VERSION,
    project: settings.project,
    component: settings.component,
    environment: settings.environment,
    logContext: input.logContext,
    user: input.user?.displayName ? { displayName: input.user.displayName } : {},
    ...(input.user?.authType ? { auth: { type: input.user.authType, ...(input.user.apiKeyOwner ? { apiKeyOwner: input.user.apiKeyOwner } : {}) } } : {}),
    ...input.fields,
    ...(input.extraData && Object.keys(input.extraData).length ? { extraData: plain(input.extraData) as Record<string, unknown> } : {}),
    ...(error ? { error } : {}),
    ...(input.trace ? { trace: { id: input.trace.traceId }, span: { id: input.trace.spanId } } : {}),
    postcard: { version: POSTCARD_COMMON_VERSION, environment: environmentTier(settings.environment) },
  };

  if (isProblem) {
    const messageTemplate = usesPlaceholders ? rawMessage : templateFromMessage(message);
    line.postcard.messageTemplate = messageTemplate;
    line.postcard.fingerprint = errorFingerprint({
      project: settings.project,
      component: settings.component,
      messageTemplate,
      errorType: error?.type,
    });
  }
  return line;
}

const MAX_STACK = 16_000;

/** ECS error fields. Keeps the stack (today's loggers drop it) and follows `cause` chains. */
export function serializeError(error: unknown): ServerLogLine['error'] | undefined {
  if (error === undefined || error === null) return undefined;
  if (!(error instanceof Error)) return { type: typeof error, message: messageText(error) };
  let stack = error.stack ?? `${error.name}: ${error.message}`;
  let cause = (error as { cause?: unknown }).cause;
  for (let depth = 0; cause instanceof Error && depth < 5; depth++) {
    stack += `\nCaused by: ${cause.stack ?? `${cause.name}: ${cause.message}`}`;
    cause = (cause as { cause?: unknown }).cause;
  }
  return {
    type: error.constructor?.name && error.constructor.name !== 'Object' ? error.constructor.name : error.name,
    message: error.message,
    stack_trace: stack.length > MAX_STACK ? stack.slice(0, MAX_STACK) + '\n…' : stack,
  };
}

/** Makes extraData safe to stringify: no cycles, Errors as their fields, no functions. */
function plain(value: unknown, seen = new WeakSet<object>(), depth = 0): unknown {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'function' || typeof value === 'symbol') return undefined;
    if (typeof value === 'bigint') return value.toString();
    return value;
  }
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) return serializeError(value);
  if (seen.has(value) || depth > 8) return '[…]';
  seen.add(value);
  if (Array.isArray(value)) return value.map((item) => plain(item, seen, depth + 1));
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    const converted = plain(item, seen, depth + 1);
    if (converted !== undefined) result[key] = converted;
  }
  return result;
}
