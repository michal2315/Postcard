# Server architecture

The server is a NestJS 12 app in `server/src`. It has one module per feature, all imported by `AppModule` (`server/src/app.module.ts`). It runs on Express and listens on `HOST:PORT` (default `127.0.0.1:4321`).

![Server modules and what they depend on](diagrams/server-modules.png)

## Startup

`server/src/main.ts`:

- creates the app with Nest's body parser off, then adds a JSON parser with a 15 MB limit, because feedback arrives with a screenshot;
- sets the global prefix `api`, so every controller route is under `/api`;
- calls `app.enableCors()` with no options, which allows any origin. The feedback widget posts from the tracked apps' own sites;
- listens and logs `Running on http://localhost:<port> (mock data, no login)`. The message says "mock data" even when Jira and Elasticsearch are configured.

`ServeStaticModule` serves `client/dist/browser` for every path outside `/api`, so client-side routes such as `/errors` load `index.html`.

The server logs with Nest's default `Logger` (coloured text on stdout). It does not use `postcard-common`'s logger for itself.

## Modules

| Module | Folder | Provides | Global |
| --- | --- | --- | --- |
| `MockDataModule` | `mock-data` | `MockDatabase` | yes |
| `LogsModule` | `logs` | `LogStore` (`ElasticLogStore` or `FakeLogStore`) | yes |
| `JiraModule` | `jira` | `JiraClient` (`HttpJiraClient` or `FakeJira`), `JiraIssuesService`, `JiraController` | yes |
| `TeamsModule` | `teams` | `TeamStore` (`MongoTeamStore` or `MemoryTeamStore`), `TeamsService`, `TeamsController` | yes |
| `TrackedAppsModule` | `tracked-apps` | `TrackedAppsController` | no |
| `DashboardModule` | `dashboard` | `DashboardService`, `DashboardController` | no |
| `FeedbackModule` | `feedback` | `FeedbackService`, `FeedbackIntakeService`, `FeedbackController` | no |
| `ErrorsModule` | `errors` | `ErrorsService`, `ErrorIssues`, `ErrorJiraSync`, `ErrorsController` | no |
| `TelemetryModule` | `telemetry` | `TelemetryController` | no |
| `AlertsModule` | `alerts` | `AlertsService`, `AlertsController` | no |

`LogStore`, `JiraClient` and `TeamStore` are abstract classes used as injection tokens. Each module's `useFactory` picks the real or the fake implementation from the environment at startup. To add another backend, write a class that extends the abstract one and change the factory.

## Endpoints

All paths are under `/api`. "List filter" means the query `?app=<appId>&from=yyyy-mm-dd&to=yyyy-mm-dd` read by `ListFilterQuery` (`server/src/common/list-filter.ts`): a missing `app` means all apps, `from` is inclusive and `to` is exclusive, and bad values give `400`.

| Method and path | Controller | What it does | Returns |
| --- | --- | --- | --- |
| `GET /tracked-apps` | `TrackedAppsController` | The four apps | `TrackedApp[]` |
| `GET /dashboard` (list filter) | `DashboardController` | Dashboard numbers | `DashboardSummary` |
| `POST /feedback` | `FeedbackController` | Takes feedback from the widget, opens a Jira issue | `FeedbackReceipt` (201) |
| `GET /feedback` (list filter) | `FeedbackController` | Feedback list from Jira | `FeedbackSummary[]` |
| `GET /feedback/:feedbackId` | `FeedbackController` | One item with its captured context. `feedbackId` is the Jira key | `FeedbackDetail` |
| `GET /feedback/:feedbackId/screenshot` | `FeedbackController` | The screenshot attachment | image bytes |
| `POST /feedback/:feedbackId/triage` | `FeedbackController` | Moves the Jira issue to another status | `Triage` |
| `GET /errors` (list filter) | `ErrorsController` | Error groups | `ErrorGroup[]` |
| `GET /errors/:fingerprint` (list filter) | `ErrorsController` | One group in detail | `ErrorGroupDetail` |
| `POST /errors/:fingerprint/triage` | `ErrorsController` | Moves the group's Jira issue, opening it first if needed | `ErrorTriage` |
| `GET /alerts` (list filter, `app` must be `smalltalk` or `oneshot`) | `AlertsController` | Alerts pipeline overview (mock) | `AlertsOverview` |
| `GET /alerts/trace/:itemId` (list filter) | `AlertsController` | One item's path through the pipeline (mock) | `AlertsTrace` |
| `GET /ai-suggestions` (list filter) | `TelemetryController` | AI suggestion events (mock) | `AiSuggestionEvent[]` |
| `GET /survey-responses` (list filter) | `TelemetryController` | Survey responses (mock) | `SurveyResponse[]` |
| `GET /jira/issues/:issueKey` | `JiraController` | Editable fields of a Postcard issue | `JiraIssueFields` |
| `PATCH /jira/issues/:issueKey` | `JiraController` | Changes fields | `JiraIssueFields` |
| `POST /jira/issues/:issueKey/links` | `JiraController` | Adds an issue link | `JiraIssueFields` |
| `DELETE /jira/issues/:issueKey/links/:linkId` | `JiraController` | Removes an issue link | `JiraIssueFields` |
| `GET /jira/issues/:issueKey/choices` | `JiraController` | Priorities, types, components and link types of the issue's project | `JiraChoices` |
| `GET /jira/issues/:issueKey/users?q=` | `JiraController` | Assignable users | `JiraOption[]` |
| `GET /jira/labels?q=` | `JiraController` | Label suggestions (Postcard's own labels removed) | `JiraOption[]` |
| `GET /jira/epics?q=` | `JiraController` | Open epics | `JiraOption[]` |
| `GET /jira/linkable-issues?q=` | `JiraController` | Issues to link to | `JiraOption[]` |
| `GET /jira/projects?q=` | `JiraController` | Projects (Admin page) | `JiraOption[]` |
| `GET /jira/projects/:projectKey/boards?q=` | `JiraController` | Boards of a project (Admin page) | `JiraOption[]` |
| `GET /jira/board-links?app=` | `JiraController` | URLs of the team's feedback and errors boards | `JiraBoardLinks` |
| `GET /teams` | `TeamsController` | Teams | `Team[]` |
| `POST /teams` | `TeamsController` | Adds a team; the id is made from the name | `Team` |
| `PUT /teams/:teamId` | `TeamsController` | Replaces a team | `Team` |
| `DELETE /teams/:teamId` | `TeamsController` | Removes a team that owns no apps | 204 |

There is no authentication or authorisation on any endpoint. Request bodies are typed `unknown` in most controllers and checked by hand in the services (for example `readSubmission` in `feedback-intake.service.ts` and `readUpdate` in `jira-issues.service.ts`). There is no `ValidationPipe` or class-validator.

## Errors returned to the client

The services throw Nest's HTTP exceptions:

- `400 BadRequestException` for bad input;
- `404 NotFoundException` for unknown ids, and for Jira issues that are not Postcard's (no `postcard` label);
- `409 ConflictException` when Jira refuses a change. `JiraRejectedError` carries Jira's own message and the services pass it on, so the client can show it;
- `503 ServiceUnavailableException` when the teams store does not answer, or when no Jira project is set for an app's team.

## Caches and timers

- `TeamsService` keeps the teams for 30 seconds. If the store stops answering it keeps serving the last list it had.
- `ErrorIssues` keeps the map from fingerprint to Jira issue for 30 seconds. Every write clears it.
- `ErrorJiraSync` runs once at startup and then every `JIRA_ERROR_SYNC_MINUTES` (default 5). See [Error sync to Jira](features/error-jira-sync.md).
- `HttpJiraClient` looks up the Epic Link custom field id once and keeps it.

Nothing else is cached. Each page load reads Jira and Elasticsearch again.

## Mock data

`MockDatabase` (`server/src/mock-data/mock-database.ts`) generates its data once at startup with a fixed seed (`generateMockData(2026, new Date())`), so the data is the same shape every run but moves with the current date. It holds:

- 60 days of feedback with captured context (only used to fill `FakeJira`);
- 30 days of browser error occurrences and some starting error statuses (only used to fill `FakeLogStore` and `FakeJira`);
- AI suggestion events and survey responses (served as they are by `TelemetryController` and used by the dashboard).

`FakeLogStore` also generates server log lines from a fixed list of sample problems (`SERVER_PROBLEMS` in `fake-log-store.ts`), some in the `postcard-common` shape and some in the older shape, with each app's own spelling of the production environment (`prd`, `prd59`, `production`, `prod`).

When `FakeJira` is in use, `ErrorJiraSync.onApplicationBootstrap` fills it: first the mock feedback as issues with attachments and statuses (`seedFeedback`), then one issue per error group across all the mock history, then the mock error statuses (`seedErrorStatuses`). With a real Jira none of this runs.

The README's "Connect a real database: replace `MockDatabase`" note is out of date for feedback and errors, which no longer read `MockDatabase` directly. It still applies to AI suggestions, survey responses and the dashboard's AI suggestion outcomes.

## Main files

- `server/src/main.ts`, `server/src/app.module.ts`, `server/src/server-config.ts`
- `server/src/common/list-filter.ts`
- `server/src/*/*.module.ts` for how each implementation is chosen
- `server/src/tracked-apps/tracked-apps.catalog.ts`
