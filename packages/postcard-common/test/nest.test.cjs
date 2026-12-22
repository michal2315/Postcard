require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Controller, Get, Module, NotFoundException, Injectable, UseGuards } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const nest = require('../dist/cjs/nest/index.js');

const lines = [];
const write = (line) => lines.push(JSON.parse(line));

test('a workflow line has the Tavor shape', () => {
  const line = nest.buildServerLine(
    { project: 'summer', component: 'server', environment: 'prd59' },
    { level: 'warn', logContext: 'app-workflow', message: 'Summary cited unknown ids for chatroom {chatroomId}', extraData: { chatroomId: 'c9' }, now: new Date('2026-12-21T10:00:00Z') },
  );
  assert.equal(line['@timestamp'], '2026-12-21T10:00:00.000Z');
  assert.equal(line['log.level'], 'warn');
  assert.equal(line['ecs.version'], '8.10.0');
  assert.equal(line.message, 'Summary cited unknown ids for chatroom c9');
  assert.equal(line.logContext, 'app-workflow');
  assert.deepEqual(line.extraData, { chatroomId: 'c9' });
  assert.deepEqual(line.user, {});
  assert.equal(line.postcard.environment, 'prod');
  assert.equal(line.postcard.messageTemplate, 'Summary cited unknown ids for chatroom {chatroomId}');
  assert.match(line.postcard.fingerprint, /^[0-9a-f]{16}$/);
});

function logger(extra = {}) {
  return new nest.PostcardLogger({ project: 'smalltalk', component: 'server', environment: 'dev', write, ...extra });
}

test('errors keep their stack and cause; Nest-style (message, stack, context) works', () => {
  lines.length = 0;
  const log = logger();
  const error = new TypeError('Cannot read x', { cause: new Error('socket hang up') });
  log.error('Search failed', { query: 'q' }, error);
  log.error('Nest style', 'Error: boom\n    at Foo (a.js:1:1)', 'ExceptionsHandler');
  log.log('Mapped routes', 'RoutesResolver');
  log.log('Started', { port: 1 });

  assert.equal(lines.length, 3, 'framework info chatter is dropped');
  assert.equal(lines[0].error.type, 'TypeError');
  assert.match(lines[0].error.stack_trace, /Caused by: Error: socket hang up/);
  assert.deepEqual(lines[0].extraData, { query: 'q' });
  assert.match(lines[1].error.stack_trace, /at Foo/);
  assert.equal(lines[1].extraData.context, 'ExceptionsHandler');
  assert.equal(lines[2]['log.level'], 'info');
  assert.equal(lines[2].postcard.fingerprint, undefined, 'info lines are not error groups');
});

test('disabled loggers write nothing (oneshot-alerts LOGS_ENABLED)', () => {
  lines.length = 0;
  logger({ enabled: false }).error('x');
  assert.equal(lines.length, 0);
});

test('@AppMonitored writes seconds, extractor fields on top, failures under extraData', async () => {
  lines.length = 0;
  logger();
  class Search {
    async run(n) { await new Promise((r) => setTimeout(r, 30)); if (n < 0) throw new Error('bad'); return new Array(n).fill(0); }
  }
  const descriptor = Object.getOwnPropertyDescriptor(Search.prototype, 'run');
  nest.AppMonitored('complex-search', (result) => ({ resultsAmount: result.length }))(Search.prototype, 'run', descriptor);
  Object.defineProperty(Search.prototype, 'run', descriptor);
  const search = new Search();
  assert.equal((await search.run(4)).length, 4);
  await assert.rejects(search.run(-1), /bad/);

  const [ok, failed] = lines;
  assert.equal(ok.logContext, 'app-monitoring');
  assert.equal(ok.message, 'complex-search');
  assert.equal(ok.feature, 'complex-search');
  assert.equal(ok.resultsAmount, 4);
  assert.ok(ok.runningDuration > 0.02 && ok.runningDuration < 1, `seconds, got ${ok.runningDuration}`);
  assert.equal(failed['log.level'], 'error');
  assert.equal(failed.extraData.feature, 'complex-search');
  assert.equal(failed.extraData.success, false);
  assert.equal(failed.error.message, 'bad');
});

test('in a real Nest app: user from the request, each failure logged once, Nest answers as usual', async () => {
  lines.length = 0;

  class FakeAuth { canActivate(ctx) { ctx.switchToHttp().getRequest().user = { displayName: 'Dana Levi' }; return true; } }
  class Things {
    one() { nest.PostcardLogger.current().log('Reading thing'); throw new Error('Mongo timed out'); }
    missing() { throw new NotFoundException('No thing 42'); }
  }
  Controller('things')(Things);
  UseGuards(FakeAuth)(Things);
  Get(':id')(Things.prototype, 'one', Object.getOwnPropertyDescriptor(Things.prototype, 'one'));
  Get('missing/:id')(Things.prototype, 'missing', Object.getOwnPropertyDescriptor(Things.prototype, 'missing'));
  // Route order: the more specific one first.
  class AppModule {}
  Module({ imports: [nest.PostcardLoggerModule.forRoot({ project: 'oneshot', component: 'server', environment: 'production', write })], controllers: [Things] })(AppModule);

  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(nest.PostcardLogger));
  await app.listen(0);
  const base = await app.getUrl();
  try {
    const failed = await fetch(`${base}/things/7`);
    assert.equal(failed.status, 500);
    assert.deepEqual(await failed.json(), { statusCode: 500, message: 'Internal server error' });
    const missing = await fetch(`${base}/things/missing/42`);
    assert.equal(missing.status, 404);
  } finally {
    await app.close();
  }

  const reading = lines.find((l) => l.message === 'Reading thing');
  assert.deepEqual(reading.user, { displayName: 'Dana Levi' });
  const errors = lines.filter((l) => l['log.level'] === 'error');
  assert.equal(errors.length, 1, JSON.stringify(errors.map((l) => l.message)));
  assert.equal(errors[0].message, 'Mongo timed out');
  assert.equal(errors[0].extraData.route, '/things/:id');
  assert.match(errors[0].error.stack_trace, /Mongo timed out\n\s+at /);
  assert.equal(errors[0].postcard.environment, 'prod');
  const warn = lines.find((l) => l['log.level'] === 'warn');
  assert.equal(warn.extraData.status, 404);
});

test('lines inside an OpenTelemetry span carry its trace and span ids', () => {
  const api = require('@opentelemetry/api');
  const { AsyncLocalStorageContextManager } = require('@opentelemetry/context-async-hooks');
  api.context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  lines.length = 0;
  const log = logger();
  const spanContext = { traceId: '4bf92f3577b34da6a3ce929d0e0e4736', spanId: '00f067aa0ba902b7', traceFlags: 1 };
  api.context.with(api.trace.setSpanContext(api.context.active(), spanContext), () => log.error('inside a span'));
  log.error('outside');
  assert.deepEqual(lines[0].trace, { id: spanContext.traceId });
  assert.deepEqual(lines[0].span, { id: spanContext.spanId });
  assert.equal(lines[1].trace, undefined);
});

test('a failing message handler is logged once and answered with a stream, as Nest does', async () => {
  lines.length = 0;
  logger();
  const { lastValueFrom } = require('rxjs');
  const host = { getType: () => 'rpc' };
  const filter = new nest.PostcardExceptionFilter();
  const error = Object.freeze(new Error('queue message broke'));
  await assert.rejects(lastValueFrom(filter.catch(error, host)), (answer) => answer.message === 'Internal server error');
  await assert.rejects(lastValueFrom(filter.catch({ getError: () => 'not allowed' }, host)), (answer) => answer === 'not allowed');
  assert.equal(lines.length, 2);
  assert.match(lines[0].error.stack_trace, /queue message broke/);
});

test('an error the app logged and threw on is not logged again', () => {
  lines.length = 0;
  const log = logger();
  const filter = new nest.PostcardExceptionFilter();
  const host = { getType: () => 'rpc' };
  const error = new Error('boom');
  log.error('Failed loading chatroom {chatroomId}', { chatroomId: 'c1' }, error);
  filter.catch(error, host);
  filter.catch(new Error('wrapped', { cause: error }), host);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].message, 'Failed loading chatroom c1');

  const warned = new Error('retrying');
  log.warn('Trying again', warned);
  filter.catch(warned, host);
  assert.equal(lines.length, 3, 'a warning does not hide the failure that follows');
});
