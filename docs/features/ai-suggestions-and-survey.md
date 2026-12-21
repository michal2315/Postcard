# AI suggestions and survey (mock)

Two read-only pages built on the mock telemetry in `MockDatabase`. Neither has a real data source.

## AI suggestions

What it does: shows what Summer users did with AI-written suggestions for their summaries: accepted, edited or rejected, with counts, the share kept (accepted plus edited), and a list of events with the suggested and final text and a link to the summary.

How to reach it: `/ai-suggestions`, shown in the navigation only when Summer is selected.

Client: `AiSuggestionsPage` (`client/src/app/pages/ai-suggestions/ai-suggestions-page.ts`) loads `GET /api/ai-suggestions` with the app and date query and filters by action in the browser.

Server: `TelemetryController.listAiSuggestionEvents` (`server/src/telemetry/telemetry.controller.ts`) filters `MockDatabase.aiSuggestionEvents` by app and dates, newest first.

Data: `AiSuggestionEvent`, `AiSuggestionAction` in `shared/src/telemetry.ts`.

TODO(Michal): where should the real AI suggestion events come from (a user-monitor event name in the events index?), and does Summer send them today?

## Survey

What it does: survey answers counted per question.

How to reach it: `/survey`. The page catalog gives it `onlyForApps: []`, so no app shows it in the navigation at the moment. The route still works if typed.

Client: `SurveyPage` (`client/src/app/pages/survey/survey-page.ts`) loads `GET /api/survey-responses`.

Server: `TelemetryController.listSurveyResponses` filters `MockDatabase.surveyResponses`.

Data: `SurveyResponse`, `SurveyAnswer` in `shared/src/telemetry.ts`.

## Main files

- `client/src/app/pages/ai-suggestions/*`, `client/src/app/pages/survey/survey-page.ts`
- `server/src/telemetry/*`
- `server/src/mock-data/mock-data-generator.ts`, `sample-content.ts`
