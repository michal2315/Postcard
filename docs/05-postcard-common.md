# postcard-common

`packages/postcard-common` is an npm package (version 0.1.0, `UNLICENSED`) for the tracked apps. It gives every app the same log shape, error grouping and feedback widget, so Postcard can read all of them the same way. It is one of the npm workspaces, and Postcard's own server imports its contract.

![What postcard-common does in a tracked app](diagrams/postcard-common.png)

## Entry points

| Import | Built as | What it has |
| --- | --- | --- |
| `postcard-common` | CommonJS and ESM | The contract: types, `POSTCARD_EVENTS`, `environmentTier`, `userMonitorEnvironment`, `errorFingerprint`, `templateFromMessage`, `fillTemplate`, `messageText`, `POSTCARD_COMMON_VERSION` |
| `postcard-common/nest` | CommonJS | The contract plus `PostcardLoggerModule`, `PostcardLogger`, `@AppMonitored`, `PostcardExceptionFilter`, `buildServerLine` |
| `postcard-common/angular` | ESM (built with `ngc`) | The contract plus `providePostcard`, `postcardInterceptor`, `PostcardFeedbackWidget`, `PostcardMonitor`, `ContextRecorder`, `PostcardErrorHandler` |

All framework dependencies are optional peer dependencies: Angular 19+, Nest 10+, RxJS 7, and `@opentelemetry/api` 1.4+.

Build: `npm run build -w packages/postcard-common` cleans `dist`, runs `tsc` for CommonJS, `ngc` for ESM and marks the formats (`scripts/mark-formats.mjs`). Tests: `npm test` at the root, which builds and runs `node --test test/` (`contract.test.cjs`, `nest.test.cjs`).

TODO(Michal): which of the tracked apps already use postcard-common, and how do they install it (internal registry, git dependency, copied tarball)? The repo does not say.

## Contract

Folder `src/contract`.

- `server-log.ts`: `ServerLogLine`, one ECS JSON line as an app server writes it, and `ServerLogDocument`, the same line as it sits in Elasticsearch under `parsed`. `LogLevel` is `info`, `warn`, `error` or `fatal` (no debug). `LogContext` is `app-workflow` or `app-monitoring`. The fields outside `postcard` are the ones the apps already write, so Kibana dashboards keep working; `postcard` holds the normalised environment, the message template and the fingerprint.
- `client-event.ts`: `UserMonitorEvent`, the body a browser sends to the user-monitor service (`POST /api/event`). The service drops any field it does not declare, so everything extra goes in `event.data`. `POSTCARD_EVENTS` names the events the package sends: `client error`, `request failed`, `rage click`, `dead click`, `feedback submitted`.
- `feedback.ts`: `FeedbackSubmission` (what the widget posts to Postcard), `FeedbackReceipt` (the answer) and `FeedbackContext`.
- `environment.ts`: `environmentTier` maps every spelling the apps use (`prd`, `prd59`, `prod`, `production`, `stg`, `staging`, `dev`, `local`...) to `prod`, `stg`, `dev`, `local` or `other`. `userMonitorEnvironment` maps to the values the user-monitor service accepts (`prd`, `prd59`, `stg`, `dev`, `local`); it rejects anything else with 400.
- `message-template.ts`: `templateFromMessage` replaces URLs, emails, UUIDs, Mongo ids, hex ids, timestamps, quoted text and numbers with placeholders, so repeats of one error look the same.
- `fingerprint.ts`: `errorFingerprint` hashes project, component, error type and message template into 16 hex characters (two FNV-1a passes). It runs the same in Node and the browser.

## Nest side

Folder `src/nest`. Set up in the app's root module and `main.ts`:

```
PostcardLoggerModule.forRoot({ project: 'smalltalk', component: 'server' })
// main.ts
const app = await NestFactory.create(AppModule, { bufferLogs: true });
app.useLogger(app.get(PostcardLogger));
```

- `PostcardLogger` writes one JSON line per call to stdout in the `ServerLogLine` shape. It has the same methods as the apps' current `LoggerService` (`log`, `warn`, `error`, `verbose`, `logAppMonitoring`). Messages may hold `{name}` placeholders filled from `extraData`; the filled text goes in `message` and the raw text is the template. Nest's own startup info lines are dropped unless `frameworkLogs` is set.
- The environment comes from the first of `ENVIRONMENT`, `ENV`, `APP_ENV`, `DEPLOY_ENV`, `NODE_ENV` that is set, unless passed in. The release comes from `RELEASE` or `APP_VERSION`.
- The user comes from the request (`request.user.displayName` or `request.user.name` by default), through `RequestContextMiddleware` and `RequestUserInterceptor`.
- The trace and span ids come from the active OpenTelemetry span, when `@opentelemetry/api` is installed and a span is active.
- `@AppMonitored('feature', extractor?)` times a method and writes one `app-monitoring` line: `runningDuration` in seconds, plus the extractor's fields. A failure becomes an `error` line and the error is rethrown.
- `PostcardExceptionFilter` logs every exception that reaches Nest exactly once: 5xx as `error` with the stack, 4xx as `warn`. It answers the client exactly as Nest would.
- `installCrashLogging` logs uncaught exceptions and unhandled rejections as `fatal`. It only watches; Node still crashes as before.
- A failure to write a log line goes to stderr once and never throws.

## Angular side

Folder `src/angular`. Set up in the app's `app.config.ts`:

```
providePostcard({ project, environment, release, userMonitorUrl, postcardUrl, getUser, captureScreenshot? }),
provideHttpClient(withInterceptors([postcardInterceptor])),
```

and `<postcard-feedback-widget />` once in the root component.

- `providePostcard` replaces Angular's `ErrorHandler` with `PostcardErrorHandler` and starts `ContextRecorder` and `ClickSignals` at app start.
- `PostcardErrorHandler` keeps Angular's console logging and also sends a `client error` event with the stack (cut to 8000 characters) and the recent breadcrumbs.
- `postcardInterceptor` records every `HttpClient` request without bodies, and sends `request failed` for status 0, 408, 413, 429 and 5xx. It leaves 401, 403 and 404 alone.
- `ClickSignals` sends `rage click` (3 or more clicks within a second, within 30 px, on one element) and `dead click` (a click on a button or link with no DOM change, request or navigation for a second).
- `PostcardMonitor` sends everything to the user-monitor service. The same problem goes at most once every 10 seconds. `sendLog({ name, data })` matches the apps' existing `UserMonitoringService` call.
- `ContextRecorder` keeps the recent console entries, requests, user actions and navigation for breadcrumbs and for feedback context.
- `PostcardFeedbackWidget` (`<postcard-feedback-widget>`) is the button and form. See [Feedback intake](features/feedback-intake.md).
- Settings are in `PostcardConfig` (`src/angular/config.ts`). `capture` turns each automatic signal off; `texts` replaces the widget's words.

`captureScreenshot` is optional. The config comment says "the connect skill wires html-to-image here". TODO(Michal): what is "the connect skill"? It is not in this repo.

## Demo

`packages/postcard-common/demo` is a small Angular app that uses the widget. `demo/serve-demo.mjs` serves `demo/dist/browser` on port 4400 (or `PORT`), accepts `POST /api/event` as a fake user-monitor service and lists received events at `GET /__events`. It answers `GET /api/ok` with 200 and every other `/api/*` with 504, to trigger failed-request events.

## Main files

- `packages/postcard-common/package.json` (exports map)
- `packages/postcard-common/src/contract/*.ts`
- `packages/postcard-common/src/nest/postcard-logger.ts`, `server-line.ts`, `postcard-logger.module.ts`
- `packages/postcard-common/src/angular/provide-postcard.ts`, `postcard-monitor.ts`, `feedback-widget.component.ts`
- `packages/postcard-common/test/*.test.cjs`
