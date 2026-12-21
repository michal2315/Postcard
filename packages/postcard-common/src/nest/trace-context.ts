import { createRequire } from 'node:module';

interface OtelApi {
  trace: { getActiveSpan(): { spanContext(): { traceId: string; spanId: string } } | undefined };
}

let otel: OtelApi | null | undefined;

/** @opentelemetry/api is optional: apps with tracing get trace ids on their lines, apps without lose nothing. */
function loadOtel(): OtelApi | null {
  if (otel !== undefined) return otel;
  try {
    otel = createRequire(__filename)('@opentelemetry/api') as OtelApi;
  } catch {
    otel = null;
  }
  return otel;
}

const EMPTY_TRACE = /^0+$/;

/** The active span's ids, or nothing when there is no tracing or no span. */
export function activeTraceIds(): { traceId: string; spanId: string } | undefined {
  const span = loadOtel()?.trace.getActiveSpan();
  if (!span) return undefined;
  const { traceId, spanId } = span.spanContext();
  if (!traceId || EMPTY_TRACE.test(traceId)) return undefined;
  return { traceId, spanId };
}
