import { PostcardLogger } from './postcard-logger.js';

/** Picks fields worth keeping from a result, e.g. `(results) => ({ resultsAmount: results.length })`. */
export type MonitoringExtractor<TResult = any> = (result: TResult, args: unknown[]) => Record<string, unknown>;

/**
 * Times a method and writes one `app-monitoring` line per call: `message` and `feature` are the
 * feature name, `runningDuration` is in seconds, the extractor's fields sit at the top level.
 * A failure is logged (fields under extraData, with the error) and rethrown unchanged.
 *
 *   @AppMonitored('complex-search', (results) => ({ resultsAmount: results.length }))
 *   async search(query: SearchQuery) { ... }
 *
 * The optional `type` (second argument, a string) is written as `monitoringType`, for apps that
 * tag lines e.g. 'db' or 'external'.
 */
export function AppMonitored(feature: string, extractor?: MonitoringExtractor): MethodDecorator;
export function AppMonitored(feature: string, type: string, extractor?: MonitoringExtractor): MethodDecorator;
export function AppMonitored(
  feature: string,
  typeOrExtractor?: string | MonitoringExtractor,
  maybeExtractor?: MonitoringExtractor,
): MethodDecorator {
  const type = typeof typeOrExtractor === 'string' ? typeOrExtractor : undefined;
  const extractor = typeof typeOrExtractor === 'function' ? typeOrExtractor : maybeExtractor;

  return (_target, _key, descriptor: PropertyDescriptor) => {
    const original = descriptor.value as (...args: unknown[]) => unknown;

    descriptor.value = function monitored(this: unknown, ...args: unknown[]) {
      const started = performance.now();
      const seconds = () => (performance.now() - started) / 1000;
      const base = type ? { monitoringType: type } : {};

      const succeed = (result: unknown) => {
        PostcardLogger.current()?.logAppMonitoring(feature, seconds(), { ...base, ...safeExtract(extractor, result, args) });
        return result;
      };
      const fail = (error: unknown) => {
        PostcardLogger.current()?.logAppMonitoring(feature, seconds(), base, error);
        throw error;
      };

      let result: unknown;
      try {
        result = original.apply(this, args);
      } catch (error) {
        return fail(error);
      }
      return isPromise(result) ? result.then(succeed, fail) : succeed(result);
    };
    // Keep Nest's metadata (route, guards, pipes) on the replaced method.
    const metadata = Reflect as unknown as ReflectMetadata;
    for (const key of metadata.getOwnMetadataKeys?.(original) ?? []) {
      metadata.defineMetadata(key, metadata.getOwnMetadata(key, original), descriptor.value);
    }
    Object.defineProperty(descriptor.value, 'name', { value: original.name });
    return descriptor;
  };
}

/** reflect-metadata's API, which every Nest app loads. */
interface ReflectMetadata {
  getOwnMetadataKeys?(target: object): unknown[];
  getOwnMetadata(key: unknown, target: object): unknown;
  defineMetadata(key: unknown, value: unknown, target: object): void;
}

function safeExtract(extractor: MonitoringExtractor | undefined, result: unknown, args: unknown[]): Record<string, unknown> {
  if (!extractor) return {};
  try {
    return extractor(result, args) ?? {};
  } catch {
    return { extractorFailed: true };
  }
}

function isPromise(value: unknown): value is Promise<unknown> {
  return typeof (value as Promise<unknown> | undefined)?.then === 'function';
}
