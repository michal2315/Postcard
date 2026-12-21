# Dashboard

## What it does

An overview of feedback for the selected app (or all of them) over the picked dates: a chart of how many feedback items were open at each hour, split by kind, the number open out of those reported in the dates, and the open items by status.

## How the user reaches it

`/dashboard`, at the bottom of the side navigation.

## Client side

`DashboardPage` (`client/src/app/pages/dashboard/dashboard-page.ts`) loads `GET /api/dashboard` with the app and date query and reloads every 30 seconds. It shows:

- "Open feedback over time": `OpenFeedbackChart` (`open-feedback-chart/open-feedback-chart.ts`), plain SVG, one line per kind, counted every hour and labelled per day. Double-clicking the chart title starts the bus ride easter egg.
- The open count and "of N reported in these dates" (`stats.openFeedback`, `stats.reported`).
- "Open by status": a `pc-bar-list` of `openByStatus`.

If the server answers with an older shape (no `openFeedbackByHour`), the page says the server is running an older version and asks for a restart.

The server also returns `stats` fields (to do, needs product, blocked, oldest open, median time to done), `openByAge`, `openByApp`, `topReporters` and `aiSuggestionOutcomes`. The page does not show them at the moment, and the `TopReporters` component (`top-reporters/top-reporters.ts`) is not used by any template.

## Server side

`GET /api/dashboard` in `DashboardController` calls `DashboardService.getSummary` (`server/src/dashboard/dashboard.service.ts`):

- Reads all feedback for the app scope from Jira (no date limit), because the chart has to count items opened before the range that were still open in it.
- The chart window is the picked dates cut at now. With no start date it begins at the first feedback. Points are hourly; past 2000 points it counts every few hours. It is built by sweeping open and close events in time order. An item closes at its `handledAt` when done.
- `stats`, `openByStatus`, `openByAge` (under a day, 1 to 3 days, 3 to 7 days, 1 to 2 weeks, over 2 weeks), `openByApp` (only for all apps) and `topReporters` (top 5) count feedback reported in the range.
- `aiSuggestionOutcomes` counts mock AI suggestion events from `MockDatabase`.

## Data shapes

`DashboardSummary`, `HourlyOpenFeedback`, `FeedbackStats`, `RankedItem` in `shared/src/dashboard.ts`.

## Edge cases and gotchas

- Day boundaries for the chart window use the server's time zone (`localMidnight`), while the list filters compare UTC dates. Around midnight the two can differ by a few hours.
- Each dashboard load reads every feedback issue of the team's projects from Jira, in pages of 500.

## Main files

- `client/src/app/pages/dashboard/*`
- `server/src/dashboard/dashboard.controller.ts`, `dashboard.service.ts`
