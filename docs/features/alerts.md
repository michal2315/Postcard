# Alerts (mock)

## What it does

A one-screen view of the alerts pipeline of Smalltalk and Oneshot, the two apps that have one: messages published to the RabbitMQ queue, what the alerts server matched and sent (in-app notifications and email), the dead-letter queue, the Redis rules cache, a daily end-to-end benchmark, the pipeline's errors, and one item's path through the pipeline.

All of it is generated mock data. Nothing reads RabbitMQ, the alerts server's logs, Mongo or Redis. The code comment in `server/src/alerts/alerts-mock.ts` says the numbers stand in until Postcard reads the alerts server's logs from Elasticsearch and the queue depth from RabbitMQ's management API.

## How the user reaches it

`/alerts`. The navigation shows it only when Smalltalk or Oneshot is selected (`onlyForApps` in `client/src/app/core/pages/page-catalog.ts`).

## Client side

`AlertsPage` (`client/src/app/pages/alerts/alerts-page.ts`) loads `GET /api/alerts` with the app and date query. Tiles on top: Incoming messages, Sent, Redis, In dead letter and Benchmark (expected against actual notifications per alert rule). Below: "Alerts Errors" (`problems-explorer.ts`, which can open as a full page laid out like the Errors page) and "Trace an item", which loads `GET /api/alerts/trace/:itemId` for a recent item id.

## Server side

`AlertsService` (`server/src/alerts/alerts.service.ts`) and the generators in `alerts-mock.ts`:

| Endpoint | What happens |
| --- | --- |
| `GET /api/alerts?app=smalltalk|oneshot&from&to` | Builds hourly points, stages (queue, dead letters, alerts server, notifications, email, Redis cache), totals, problems, dead letters, cache outages and benchmark runs for the picked hours. 400 for any other app or for all apps |
| `GET /api/alerts/trace/:itemId` | One recent item's steps through the pipeline. 404 if the id is not among the recent items |

The numbers come from per-app profiles (`ALERTS_PROFILES`: queue names, rates, outages) and a seeded random generator keyed on the app and the hour, so the same hour always gives the same numbers. With no start date the window is the last 7 days; it never goes back more than 60 days. Facts that only make sense for "now" (waiting now, last heartbeat) are only shown when the picked dates reach today.

## Data shapes

`AlertsOverview`, `AlertsStage`, `AlertsHourlyPoint`, `AlertsProblem`, `DeadLetter`, `CacheOutage`, `CacheState`, `AlertsTrace`, `AlertsBenchmark`, `BenchmarkRun` in `shared/src/alerts.ts`.

## Edge cases and gotchas

- Some facts are fixed text, not computed: "2 of 2 instances", "Write time, p95: 38 ms", "Email switched off: 70% of people", the cached rule counts.
- Alerts are not part of the error sync or Jira.

TODO(Michal): is there a plan of record for the real data source of this page, or should it be treated as a prototype? The code only names Elasticsearch and RabbitMQ in a comment.

## Main files

- `client/src/app/pages/alerts/alerts-page.ts`, `problems-explorer.ts`
- `server/src/alerts/alerts.service.ts`, `alerts-mock.ts`, `alerts.controller.ts`
