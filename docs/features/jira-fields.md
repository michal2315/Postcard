# Jira fields

## What it does

A card on every feedback item and error group where the team edits the Jira issue without leaving Postcard: title, notes, kind (feedback only), type, priority, components, assignee, labels, epic and linked issues. Every change is saved to Jira straight away. The status has its own picker in the item's header.

## How the user reaches it

In the detail panel of [Feedback queue](feedback.md) and [Errors](errors.md). The card only appears for items that have a Jira issue (error groups get one from the sync).

## Client side

`JiraFields` (`client/src/app/shared/jira-fields/jira-fields.ts`, selector `pc-jira-fields`) loads `GET /api/jira/issues/:key` and shows each field as editable in place. Pickers use `pc-autocomplete`, fed by `JiraApi` (`client/src/app/core/api/jira-api.ts`):

| Field | Suggestions from |
| --- | --- |
| Type, priority, components, link types | `GET /api/jira/issues/:key/choices` (cached per issue in `JiraApi`) |
| Assignee | `GET /api/jira/issues/:key/users?q=` |
| Labels | `GET /api/jira/labels?q=` |
| Epic | `GET /api/jira/epics?q=` |
| Linked issue | `GET /api/jira/linkable-issues?q=` |

Saving sends `PATCH /api/jira/issues/:key` with only the changed fields. Links use `POST` and `DELETE /api/jira/issues/:key/links[/:linkId]`. Each call returns the full field set again, which replaces what is on screen. When Jira refuses, `SaveError` shows Jira's message.

Notes are sent with `previousNotes` (what they were when editing started). If someone else changed them in the meantime, the server answers 409 and the user is told to copy their text and refresh.

## Server side

`JiraIssuesService` (`server/src/jira/jira-issues.service.ts`):

- Only works on issues with the `postcard` label; any other key is a 404. Postcard is not a general Jira editor.
- `readUpdate` checks each field: title non-empty, one line, at most 255 characters; notes at most 20,000 characters; labels without spaces and not Postcard's own; epic and link targets must look like issue keys. An issue cannot be its own epic or linked to itself.
- Notes replace only the part of the description above "Captured by Postcard" (`replaceNotes` in `issue-description.ts`).
- Labels are sent as a difference (add and remove), so labels someone adds in Jira at the same moment are kept. Changing the kind swaps the `kind-*` label.
- Choices and assignable users come from the issue's own project (the part of the key before the dash).
- The epic is set through the Epic Link custom field, whose id `HttpJiraClient` looks up once. A Jira without Jira Software has no such field and refuses epic changes.

## Data shapes

`JiraIssueFields`, `JiraIssueUpdate`, `JiraOption`, `JiraChoices`, `JiraLinkRequest`, `JiraRelationOption`, `JiraBoardLinks` in `shared/src/jira.ts`.

## Edge cases and gotchas

- Types offered exclude Epic and sub-task types.
- "relates to" link types are offered once because they read the same both ways.
- Label suggestions hide Postcard's own labels; they cannot be removed from Postcard either.
- Title search for epics and linkable issues sends only lowercase words to JQL, so what the user types cannot change the query's meaning. A full issue key finds that issue directly.

## Main files

- `client/src/app/shared/jira-fields/*`, `client/src/app/shared/autocomplete/*`, `client/src/app/core/api/jira-api.ts`
- `server/src/jira/jira.controller.ts`, `jira-issues.service.ts`, `issue-description.ts`, `http-jira-client.ts`
