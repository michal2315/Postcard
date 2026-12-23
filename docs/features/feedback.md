# Feedback queue

## What it does

Lists the feedback users sent from the tracked apps, newest first, for the selected app and dates. The team reads each item with the context the app captured, changes its status and edits its Jira fields. Everything is read from and written to Jira.

## How the user reaches it

`/feedback`, the first item in the side navigation and the default page (`/` redirects here). `/feedback?open=<KEY>` opens a given item; the error detail uses this for related feedback.

## Client side

`FeedbackPage` (`client/src/app/pages/feedback/feedback-page.ts`):

- Loads `GET /api/feedback` with the app and date query through `httpResource`, and reloads every 30 seconds.
- Two views: a list with a detail panel, or a board with one column per status (`FeedbackBoard`). Dragging a card to another column changes its status.
- Search across message, reporter name, department, page and picked element. Filters: kind, status, and "hide done" (`feedback-filters.ts`). Search and filters run in the browser on the loaded list.
- In the list, the top item opens when nothing is selected. Arrow keys move through the list and D toggles done on the selected item.
- A board link opens the team's Jira feedback board (`pc-board-link`, from `GET /api/jira/board-links`), when the team has one.

`FeedbackDetail` (`feedback-detail/feedback-detail.ts`) loads `GET /api/feedback/:id` and shows the message, the reporter, the page, the screenshot (`GET /api/feedback/:id/screenshot`), a status picker, the Jira fields card ([Jira fields](jira-fields.md)) and the context tabs (`context-tabs`): Console, Network, Actions, Storage, Failed requests and Raw context.

Status changes go through `FeedbackApi.updateTriage` (`POST /api/feedback/:id/triage`). If Jira refuses the move, the page shows Jira's reason at the bottom.

Status labels in the UI: To do, Blocked, Needs product, In progress, Done. Kind labels: Bug, Unclear, Idea, Other (`client/src/app/shared/labels.ts`).

## Server side

`FeedbackService` (`server/src/feedback/feedback.service.ts`):

| Endpoint | What happens |
| --- | --- |
| `GET /api/feedback` | Searches Jira for issues labelled `postcard` and `postcard-feedback` in the owner teams' projects, created in the date range. Each issue is read back with `readFeedbackIssue`; issues that are not about a tracked app are skipped, then the app filter is applied |
| `GET /api/feedback/:key` | Reads the issue, downloads `context.json`, and turns it into a `CapturedContext` (`asCapturedContext` fills the parts the widget does not send with empty values). 404 if the issue has no `context.json` |
| `GET /api/feedback/:key/screenshot` | Streams the first attachment whose name starts with `screenshot.` |
| `POST /api/feedback/:key/triage` | Moves the issue to the Jira status for the new Postcard status, then reads it back |

Which app an item belongs to comes from the issue's components first (the first component that is an app's name), then from the `app-*` label. Changing the component in Jira moves the item to another app in Postcard.

## Data shapes

`FeedbackSummary`, `FeedbackDetail`, `Triage`, `TriageStatus`, `TriageUpdate` in `shared/src/feedback.ts`; `CapturedContext` in `shared/src/captured-context.ts`. See [Shared types](../04-shared-types.md).

## Edge cases and gotchas

- Postcard reads the message, page, reporter and failed-request count from the issue description's captured part. If someone edits or deletes that part in Jira, Postcard shows what is left (or the summary as the message).
- `problemCount` is the number of failed requests written in the description when the issue was opened.
- The date filter is on the issue's creation date in Jira's time zone.
- `handledAt` for done items is the resolution date, or the status change date.
- Feedback from the real widget has no storage, request bodies or page load timings, so those tabs are empty for real items.
- The detail endpoint needs `context.json`. An issue that lost its attachment shows in the list but its detail fails with 404.

## Main files

- `client/src/app/pages/feedback/*`
- `client/src/app/shared/jira-fields/*`, `client/src/app/shared/board-link/board-link.ts`
- `server/src/feedback/feedback.controller.ts`, `feedback.service.ts`, `feedback-issue.ts`
