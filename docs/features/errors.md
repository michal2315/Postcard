# Errors

## What it does

Shows the problems the apps caught on their own, without a user writing anything, grouped so that each problem is one row. Five kinds:

| Kind | Label | Where it comes from |
| --- | --- | --- |
| `server` | Server error | A warn, error or fatal line from an app's server log |
| `error` | Error | An uncaught JavaScript error in an app's browser (`client error` event) |
| `http` | Failed request | An app's API call with no response, 408, 413, 429 or 5xx (`request failed` event) |
| `rage-click` | Rage click | 3 or more fast clicks on one spot |
| `dead-click` | Dead click | A click on a button or link after which nothing happened for a second |

The last four only exist for apps that use `postcard-common`'s Angular side and send to the events index. See [Logging and Elasticsearch](../06-logging-and-elasticsearch.md).

Each group has a status (open, investigating, fixed, ignored) kept in its Jira issue.

## How the user reaches it

`/errors`, second in the side navigation.

## Client side

`ErrorsPage` (`client/src/app/pages/errors/errors-page.ts`):

- Loads `GET /api/errors` with the app and date query, and reloads every 30 seconds.
- A list with a detail panel, or a board with one column per status (`ErrorBoard`). Dragging a card changes its status; clicking it opens the detail in a drawer.
- Search on the message and main page. Filters: kind, "what broke" (source) and status. Fixed and ignored errors are hidden by default ("hide resolved"), unless the status filter asks for them.
- Sort: most recent (default), most times, most people, rising (busier in the last 3 days than in the 11 before).
- Each row shows a title split from the message (`error-title.ts`: the error type or HTTP status first), the main page, the last time seen, counts and a 14-day sparkline.

`ErrorDetail` (`error-detail/error-detail.ts`) loads `GET /api/errors/:fingerprint` with the same query and shows: the title and status picker, the Jira fields card ([Jira fields](jira-fields.md)), events per day (`occurrence-chart.ts`, with a dashed line on the day it was marked fixed), the latest event with release, trace id, trace waterfall (`trace-waterfall.ts`) and stack trace, the pages it happened on, feedback sent from the same page around the same time (links to `/feedback?open=<KEY>`), and recent events.

Status changes go through `ErrorsApi.updateTriage` (`POST /api/errors/:fingerprint/triage`).

## Server side

`ErrorsService` (`server/src/errors/errors.service.ts`):

| Endpoint | What happens |
| --- | --- |
| `GET /api/errors` | Reads problem logs from `LogStore` for the picked dates and the last 14 days, turns them into occurrences, groups by fingerprint and joins each group with its Jira issue (from `ErrorIssues`, cached 30 s). Newest last-seen first |
| `GET /api/errors/:fingerprint` | The same read, then per-day counts across the picked dates, pages by count, first and last release, the 20 newest occurrences, up to 5 related feedback items, and a trace for the newest occurrence. 404 when the group has no occurrences in the picked dates |
| `POST /api/errors/:fingerprint/triage` | Moves the group's Jira issue. If the group has no issue yet, Postcard opens one first (409 when the team has no Jira project; 503 if Jira's search has not caught up with the new issue yet) |

Related feedback: feedback for the same app sent from one of the group's page patterns, within 24 hours of any occurrence, nearest first. It is read from Jira through `FeedbackService.listWithPages`.

A group's source is the source the log named, or worked out: `frontend` for client errors, clicks and 4xx; `backend` for 5xx; `network` for no response; for server lines a store named in the message (`mongo`, `redis`, `postgres`, `elastic`) or `backend`.

If a group is marked fixed in Jira but has happened again since, the list shows it as open. The sync also reopens the Jira issue. See [Error sync to Jira](error-jira-sync.md).

![Errors page request flow](../diagrams/errors-flow.png)

## The trace is mock data

`latestTrace` always comes from `buildMockTrace` (`server/src/errors/error-trace.ts`), even with a real Elasticsearch. It makes up a believable span waterfall from the occurrence (the same occurrence always gives the same trace). The comment in the code says it stands in until Postcard reads the real spans from the APM indices in Elasticsearch by trace id. Server lines without a trace id get no trace.

## Data shapes

`ErrorKind`, `ErrorSource`, `ErrorStatus`, `ErrorTriage`, `ErrorOccurrence`, `ErrorGroup`, `ErrorGroupDetail`, `ErrorTrace`, `TraceSpan`, `RelatedFeedback`, `ErrorTriageUpdate` in `shared/src/errors.ts`.

## Edge cases and gotchas

- Every request reads Elasticsearch again: up to `ELASTIC_MAX_DOCUMENTS` (5000) server lines and 5000 events, newest first. Past that, older occurrences are missing and counts are lower bounds. With "All time" picked, the read has no start date.
- Errors from every environment show on the page; only production ones open Jira issues. The environment comes from the log's normalised tier.
- Fingerprints from `postcard-common` lines and from older lines of the same error are computed the same way, but a message whose wording changes (beyond ids and numbers) becomes a new group.
- The fingerprint in the URL must match `^[\w-]{1,64}$`.
- The code comment on `ErrorsPage` mentions a "Back again" label. Commit 3b423e1 removed the "New" and "Back again" labels; a group that came back after being fixed now shows as open.

## Main files

- `client/src/app/pages/errors/*`
- `server/src/errors/errors.controller.ts`, `errors.service.ts`, `error-issues.ts`, `error-issue.ts`, `error-trace.ts`
- `server/src/logs/occurrences-from-logs.ts`
