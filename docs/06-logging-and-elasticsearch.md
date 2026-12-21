# Logging and Elasticsearch

Postcard reads error occurrences from the team's own Elasticsearch. It does not store logs. This page describes the log shapes Postcard's queries rely on and how the server reads them.

![How logs reach Elasticsearch and Postcard](diagrams/logging-pipeline.png)

## Where the apps' logs come from

Server logs. The tracked apps' NestJS servers log with winston and `ecsFormat` to stdout. The OpenShift collector picks up stdout and ships each line to an index named `logs-openshift.otel-<project>-<env>` (sometimes with a cluster suffix). The collector wraps the line: the app's own JSON sits under `parsed.*`, the raw line under `body.text`, and pod and version under `resource.attributes`. So Postcard queries `parsed.message`, `parsed.log.level`, `parsed.project`, `parsed.extraData.*` and so on.

Browser events. The apps' Angular clients send user events (clicks, searches and so on) to the user-monitor service, which writes them to one events index shared by all apps (the `toha-monitor` Kibana space). The event body is under `parsed.*` too, with extra details in `parsed.event.data.*`.

Facts about the logs that Postcard's code depends on:

- `logContext` is `app-workflow` (what happened) or `app-monitoring` (how a monitored operation performed). On monitoring lines `runningDuration` is in seconds.
- Most error lines have no stack. Messages have ids baked in ("Failed loading chatroom 6650f1c2..."), so Postcard groups errors by a normalised message (the template), not by the raw text.
- The apps' current logs carry no trace id. Traces live in a separate `traces-openshift.otel-<project>*` index, which Postcard does not read.
- The apps' clients write no logs and have no error handler, so a browser exception in an app that has not adopted `postcard-common` never reaches Elasticsearch. Today the clients only send user events.
- Each app spells `environment` its own way (`prd`, `prd59`, `production`, `prod`...). Filter per app, and compare the normalised tier (`environmentTier` in `postcard-common`), not the raw value.
- The logs contain personal data on purpose: search phrases, usernames. Never copy raw log content into Jira tickets. Postcard's error issues hold only the message template (see [Jira integration](07-jira-integration.md)).

`postcard-common` (see [postcard-common](05-postcard-common.md)) is the package that changes this for apps that adopt it: its Nest logger adds a `postcard` block (normalised environment, message template, fingerprint) and the trace id, and its Angular side sends client errors, failed requests and click problems as user-monitor events. The Nest logger writes the ECS JSON line itself; it does not use winston. Lines written the old way keep working: Postcard works out their template and fingerprint the same way.

## How Postcard reads them

`LogStore` (`server/src/logs/log-store.ts`) has one method, `findProblems(window)`, where the window is a date range and a list of projects. Two implementations:

`ElasticLogStore` (`server/src/logs/elastic-log-store.ts`) posts two searches in parallel to `<ELASTIC_URL>/<index>/_search?ignore_unavailable=true`, with header `Authorization: ApiKey <ELASTIC_API_KEY>`:

| Search | Index | Filter |
| --- | --- | --- |
| Server problems | `ELASTIC_SERVER_LOGS_INDEX` (default `logs-openshift.otel-*`) | `@timestamp` in the window, `parsed.log.level` in `warn`, `error`, `fatal`, `parsed.project` in the wanted apps plus `summer-extension` |
| Browser problems | `ELASTIC_EVENTS_INDEX` (skipped when unset) | `@timestamp` in the window, `parsed.event.name` in `client error`, `request failed`, `rage click`, `dead click`, `parsed.project` in the wanted apps plus `summer-extension` |

Each search returns at most `ELASTIC_MAX_DOCUMENTS` (default 5000), newest first, with `track_total_hits: false`. When a search returns that many, Postcard logs a warning that counts are lower bounds. It does not page further. Requests time out after 20 seconds.

`FakeLogStore` (`server/src/logs/fake-log-store.ts`) holds documents in the same shapes, built from the mock data, and filters them in memory.

## From documents to occurrences

`occurrencesFromLogs` (`server/src/logs/occurrences-from-logs.ts`) turns hits into `ErrorOccurrenceRecord`s and skips anything it does not recognise.

Server lines (`fromServerLine`):

- kind `server`;
- the message is `parsed.message`; for a failed `app-monitoring` line it becomes `<feature> failed: <error message>`; when the message is the error itself, the error type is put in front (`TypeError: ...`);
- the fingerprint is `parsed.postcard.fingerprint` when present, otherwise `errorFingerprint` of project, component, the template of the message and the error type;
- the route pattern is `parsed.extraData.route` when present, otherwise `(<component>)`;
- the user is `parsed.user.displayName`, or "No signed-in user" (these do not count as affected users);
- the release is `resource.attributes['service.version']`;
- the source is guessed from words in the message (`mongo`, `redis`, `postgres`/`pg`/`sequelize`, `elastic`), otherwise `backend`.

Browser events (`fromClientEvent`):

- `client error` becomes kind `error`, `request failed` becomes `http`, `rage click` and `dead click` keep their names;
- the Summer extension logs as project `summer-extension` and runs inside the other apps. Its events are counted under the host app (`event.data.hostProject`) and their messages get a `Summer extension:` prefix;
- the fingerprint is `event.data.postcard.fingerprint` when present, otherwise computed the same way.

`ErrorsService` then groups occurrences by fingerprint. See [Errors](features/errors.md).

## Main files

- `server/src/logs/elastic-config.ts`, `elastic-log-store.ts`, `fake-log-store.ts`, `occurrences-from-logs.ts`, `log-documents.ts`
- `packages/postcard-common/src/contract/server-log.ts`, `client-event.ts`, `environment.ts`, `message-template.ts`, `fingerprint.ts`
