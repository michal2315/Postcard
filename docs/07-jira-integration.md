# Jira integration

Jira is where feedback items and all statuses live. Postcard writes an issue once and then reads everything back from it: description, labels, components, status and attachments. There is no copy in Postcard.

Jira was planned for this, dropped for a while and brought back on 2026-12-21 (commit dd4f59a). The current design is Jira.

## Which Jira

Jira Server or Data Center, REST API v2, with a personal access token of a Postcard service user (`JIRA_URL`, `JIRA_TOKEN`). Without `JIRA_URL` the server uses `FakeJira`, an in-memory Jira with a simple workflow where every status can move to every other, made-up users, projects (`PC`, `TAV`, `ATL`), boards and epics. `FakeJira` forgets everything on restart and links to `https://jira.invalid`.

`JiraClient` (`server/src/jira/jira-client.ts`) is the interface both implement. `HttpJiraClient` (`server/src/jira/http-jira-client.ts`) uses these Jira endpoints:

| Purpose | Jira endpoint |
| --- | --- |
| Create issue | `POST /rest/api/2/issue` |
| Attach files | `POST /rest/api/2/issue/{key}/attachments` with `X-Atlassian-Token: no-check` |
| Search | `GET /rest/api/2/search?jql=...` in pages of 500 |
| Read issue | `GET /rest/api/2/issue/{key}` |
| Change status | `GET` then `POST /rest/api/2/issue/{key}/transitions` |
| Edit fields and labels | `PUT /rest/api/2/issue/{key}` |
| Comment | `POST /rest/api/2/issue/{key}/comment` |
| Links | `POST /rest/api/2/issueLink`, `DELETE /rest/api/2/issueLink/{id}` |
| Choices | `GET /rest/api/2/priority`, `/project/{key}`, `/issueLinkType` |
| Users | `GET /rest/api/2/user/assignable/search` |
| Labels | `GET /rest/api/1.0/labels/suggest` |
| Projects | `GET /rest/api/2/project` |
| Boards | `GET /rest/agile/1.0/board` |
| Epic Link field id | `GET /rest/api/2/field` (looked up once) |

Every call times out after 20 seconds (30 for attachment downloads). A 400 from Jira with an `errors` or `errorMessages` body becomes a `JiraRejectedError` with Jira's message, which the API returns as 409.

## Which project

Each app has an owner team (`APP_OWNER_TEAMS` in `server/src/tracked-apps/tracked-apps.catalog.ts`; all four apps belong to `tavor`). Each team has a Jira project key and optional feedback and errors boards, stored with the team (see [Admin page](features/admin.md)). `TeamsService.jiraFor(appId)` gives the settings for an app.

- When the teams store is empty, it is filled with Tavor, Atlas and Harbor (`server/src/teams/first-teams.ts`). Atlas and Harbor are made up, with no Jira project. Tavor starts with `JIRA_PROJECT_KEY` (with the fake: project `PC` and boards 41 and 42).
- Until a team has a project key, feedback for its apps is refused with 503 and the error sync opens no issues for them.
- Searches cover every project used by an owner team (`TeamsService.projectKeys()`).

## How an issue looks

Summary: `[<App>] <Kind>: <first line of the message>` for feedback, `[<App>] <Kind>: <message template>` for errors.

Component: the app's display name (`Summer`, `Smalltalk`...). If the project has no such component, `HttpJiraClient` creates the issue without one and logs a warning, so feedback is never lost for that reason. The app label still says which app it is.

Issue type: `JIRA_ERROR_ISSUE_TYPE` (default `Bug`) for error groups and for "bug" feedback, `JIRA_FEEDBACK_ISSUE_TYPE` (default `Task`) for other feedback.

Labels Postcard sets and uses to find its issues:

| Label | Meaning |
| --- | --- |
| `postcard` | Opened by Postcard. The Jira field editor only works on these |
| `postcard-feedback` / `postcard-error` | Feedback item or error group |
| `app-<appId>` | The app, used when the component is missing |
| `kind-<kind>` | Feedback kind (`bug`, `confusing`, `idea`, `other`) or error kind |
| `env-<tier>` | Feedback only: the environment tier it was sent from |
| `postcard-id-<id>` | A random UUID for feedback, the fingerprint for errors. Stops the sync opening a second issue |
| `postcard-ignored` | On an error issue in a done status: the team decided not to fix it |

Labels matching `postcard*`, `app-*`, `kind-*` and `env-*` are hidden in Postcard and cannot be set from it. Team boards can filter on `labels = postcard-feedback` or `labels = postcard-error` plus the project.

Description (`server/src/jira/issue-description.ts`), in Jira wiki markup:

```
the team's notes (free text, editable in Postcard or Jira)
----
h4. Captured by Postcard
what the app sent: the user's words, or the error template
----
*Name:* value · *Name:* value      (facts Postcard reads back)
```

Postcard only ever edits the part above the heading. It reads facts such as `Page`, `Address`, `Release`, `Sent by`, `User id` back from the description, so do not rename them. If someone deletes the heading in Jira, Postcard treats the whole description as notes and the captured facts are gone.

Error issues hold only the message template, never raw log fields, because the logs contain personal data.

## Statuses

The workflow's status names are configurable with `JIRA_STATUSES`. Defaults: `To Do`, `In Progress`, `Blocked`, `Needs Product`, `Done`.

Feedback (`feedbackStatus` and `jiraStatusFor` in `server/src/feedback/feedback-issue.ts`):

| Postcard | Jira status |
| --- | --- |
| To do (`null`) | `To Do` |
| `in-progress` | `In Progress` |
| `blocked` | `Blocked` |
| `needs-product` | `Needs Product` |
| `done` | `Done` |

A Jira status with another name is read by its category: done counts as done, "indeterminate" as in progress, anything else as to do.

Errors (`server/src/errors/error-issue.ts`):

| Postcard | Jira |
| --- | --- |
| `open` | `To Do`, or any status in the "new" category |
| `investigating` | `In Progress`, or any "indeterminate" status |
| `fixed` | `Done`, or any done status, without `postcard-ignored` |
| `ignored` | `Done` plus the `postcard-ignored` label |

Moving an issue finds the transition whose target has the wanted name. If the workflow has none, Jira's possible targets are listed in the 409 message. If the transition requires a resolution, the first allowed one is sent.

TODO(Michal): what are the real workflow's status names in the team's Jira project, and does it have Blocked and Needs Product? `JIRA_STATUSES` has to match them.

## Main files

- `server/src/jira/jira-client.ts`, `http-jira-client.ts`, `fake-jira.ts`, `fake-jira-directory.ts`, `fake-jira-seeder.ts`
- `server/src/jira/jira-config.ts`, `issue-description.ts`, `jira-issues.service.ts`, `jira.controller.ts`
- `server/src/feedback/feedback-issue.ts`, `server/src/errors/error-issue.ts`
- `server/src/teams/*`
