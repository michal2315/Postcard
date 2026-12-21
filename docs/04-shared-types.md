# Shared types

`shared/src` is the data contract between Postcard's client and server. It holds only types, no runtime values, so both sides use `import type` and nothing needs building. Both tsconfigs map `@postcard/shared` to `shared/src/index.ts`.

Change a type here and both sides see it at compile time. The server compiles `shared/src` into its own `dist` (its `rootDir` is the repo root, which is why the entry point is `server/dist/server/src/main.js`).

| File | Main types | Used by |
| --- | --- | --- |
| `tracked-apps.ts` | `TrackedAppId` (`summer`, `smalltalk`, `redbook`, `oneshot`), `AppScope` (an app or `all`), `TrackedApp`, `Reporter` | everything |
| `date-range.ts` | `DateRange` (`from` inclusive, `to` exclusive, yyyy-mm-dd, either may be null) | list endpoints |
| `feedback.ts` | `FeedbackKind`, `TriageStatus` (`null` means "To do"), `Triage`, `FeedbackSummary`, `FeedbackDetail`, `TriageUpdate`, `JiraIssueLink` | [Feedback queue](features/feedback.md) |
| `captured-context.ts` | `CapturedContext` and its parts: route, picked element, browser, page load, console, network requests, user actions, storage | feedback detail |
| `errors.ts` | `ErrorKind`, `ErrorSource`, `ErrorStatus`, `ErrorTriage`, `ErrorOccurrence`, `ErrorGroup`, `ErrorGroupDetail`, `TraceSpan`, `ErrorTrace`, `RelatedFeedback`, `ErrorTriageUpdate` | [Errors](features/errors.md) |
| `dashboard.ts` | `DashboardSummary`, `HourlyOpenFeedback`, `FeedbackStats`, `RankedItem` | [Dashboard](features/dashboard.md) |
| `alerts.ts` | `AlertsOverview`, `AlertsStage`, `AlertsHourlyPoint`, `AlertsProblem`, `DeadLetter`, `CacheOutage`, `AlertsTrace`, `AlertsBenchmark` and more | [Alerts](features/alerts.md) |
| `telemetry.ts` | `AiSuggestionEvent`, `SurveyResponse`, `SurveyAnswer` | [AI suggestions and survey](features/ai-suggestions-and-survey.md) |
| `jira.ts` | `JiraOption`, `JiraIssueFields`, `JiraIssueUpdate`, `JiraLinkRequest`, `JiraChoices`, `JiraBoardLinks` | [Jira fields](features/jira-fields.md) |
| `teams.ts` | `Team`, `TeamJiraSettings`, `JiraBoard` | [Admin page](features/admin.md) |
| `pages.ts` | `PageId`, `AlwaysVisiblePageId`, `OptionalPageId`, `AdminPageId` | client navigation |

## Points worth knowing

- A feedback item's `id` is its Jira issue key (for example `PC-12`). There is no other id.
- An error group's id is its `fingerprint`, a 16-character hex hash (see [Logging and Elasticsearch](06-logging-and-elasticsearch.md)).
- `ErrorGroup.jira` is null until the error sync has opened an issue for the group.
- `CapturedContext` is the full shape the mock data fills. Feedback from the real widget carries less (no storage, no request bodies, no page load timing); the server fills the missing parts with empty values in `asCapturedContext` (`server/src/feedback/feedback-issue.ts`).
- `Team.adGroup` is stored and shown, but nothing checks it on the server.

## A second contract: postcard-common

The shapes the tracked apps send (log lines, user-monitor events, feedback submissions) are not in `shared/src`. They live in `packages/postcard-common/src/contract`, because the apps install that package. The server imports them from `postcard-common`. See [postcard-common](05-postcard-common.md).

Some names exist in both, with the same meaning: `FeedbackKind`, and the feedback context fields, which follow `CapturedContext`'s names.
