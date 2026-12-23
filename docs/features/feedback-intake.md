# Feedback intake (widget to Jira)

## What it does

A user of a tracked app clicks the Feedback button in the corner of the app, picks a kind (Something broke, Confusing, Idea, Other), writes a message, can point at a part of the page and can keep or drop a screenshot. When they press Send, Postcard opens a Jira issue for it straight away and the widget shows the issue key.

![Feedback intake sequence](../diagrams/feedback-intake.png)

## How the user reaches it

Inside a tracked app, through `<postcard-feedback-widget>` from `postcard-common/angular`. The app must call `providePostcard({...})` with `postcardUrl` set to Postcard's address. Postcard's own UI has no form for this.

## Client side (in the tracked app)

`PostcardFeedbackWidget` (`packages/postcard-common/src/angular/feedback-widget.component.ts`):

1. On open, if the app gave a `captureScreenshot` function, the widget hides itself, takes the screenshot, then opens the form, so the form is not in the picture.
2. "Point at it" lets the user click any element. The widget stores a short description of the element and its CSS path.
3. On Send, it builds a `FeedbackSubmission`: project, component (default `web`), environment as the app spells it and its tier, release, kind, message (at most 5000 characters), the user from `getUser()`, the screenshot if kept, the recorded context (`ContextRecorder.snapshot`) and the package version.
4. It posts the JSON with `fetch` to `<postcardUrl>/api/feedback`. On success it shows "Thanks! The team got it (KEY)", sends a `feedback submitted` event to the user-monitor service, and closes after 4 seconds.
5. If there is no signed-in user (`getUser()` returns null) or the request fails, it shows "Couldn't send it. Try again in a moment."

The context holds the page URL, title and route pattern, the picked element, any selected text, browser and screen facts, session length, recent console entries, recent requests (no bodies) and recent user actions. Storage values and request bodies are never sent.

## Server side

`POST /api/feedback` in `FeedbackController` calls `FeedbackIntakeService.submit` (`server/src/feedback/feedback-intake.service.ts`):

1. Checks the body (`readSubmission`): `project` must be a tracked app, `kind` one of the four, the message non-empty and at most 5000 characters, `user.displayName` and `context.route.url` present. Anything else is a 400.
2. Checks the screenshot, if any: a PNG or JPEG data URL of at most 10 MB.
3. Finds the Jira project of the app's owner team. Without one it answers 503.
4. Creates the issue with `feedbackIssue(...)` (`server/src/feedback/feedback-issue.ts`): summary, description with the message and the facts, component, issue type and labels. See [Jira integration](../07-jira-integration.md).
5. Attaches `screenshot.png` or `screenshot.jpg` and `context.json`. If attaching fails, the issue stays (it already holds the message) and the error is logged.
6. Answers 201 with `{ id, issueKey, issueUrl }`, where `id` is the issue key.

The whole body is limited to 15 MB by the JSON parser in `main.ts`. CORS is open, so the widget can post from any app's origin.

## Data shapes

- `FeedbackSubmission`, `FeedbackContext`, `FeedbackReceipt`: `packages/postcard-common/src/contract/feedback.ts`
- The Jira issue layout: [Jira integration](../07-jira-integration.md)

## Edge cases and gotchas

- There is no authentication. Anyone who can reach Postcard can open Jira issues through this endpoint, with any user name in the body.
- The reporter's user id is `user.uniqueId`, or the email when there is no unique id. It is written into the Jira description, together with the display name.
- The fake Jira only accepts the components Summer, Smalltalk, Redbook and Oneshot. A real project without the component gets the issue without a component (warning in the log).
- `project: 'summer-extension'` is refused (400): only the four apps are accepted.
- Mock feedback in the fake Jira has `screenshot.svg` attachments drawn by `server/src/mock-data/mock-screenshot.ts`. Real ones are PNG or JPEG.

## Main files

- `packages/postcard-common/src/angular/feedback-widget.component.ts`, `context-recorder.ts`, `config.ts`
- `server/src/feedback/feedback.controller.ts`, `feedback-intake.service.ts`, `feedback-issue.ts`
- `server/src/jira/http-jira-client.ts` (`createIssue`, `addAttachments`)
