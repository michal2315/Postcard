# Design decisions

Each decision below says where it was found. Decisions marked (inferred) are read from the code and were not found written down anywhere. Every decision has `Status: to review`.

## 1. No database of Postcard's own

Context: Postcard shows feedback and errors that already live in other systems.

Decision: Postcard keeps no copy. Error occurrences are read from Elasticsearch on every request; feedback items and all statuses (feedback and errors) live in Jira. Source: conversations with Michal; comments in `server/src/feedback/feedback-issue.ts` ("The issue is the record") and `server/src/errors/error-issue.ts`.

Alternatives: a Postcard database for feedback and triage (the first version had triage in memory, see the README's "Not done yet" section).

Consequences: nothing to migrate or back up; every page load hits Jira and Elasticsearch; Postcard is only as available as they are; Jira search speed limits the Feedback page and dashboard.

In the code: `JiraClient`, `LogStore`, `FeedbackService`, `ErrorsService`.

Mismatch: teams are stored in MongoDB when `MONGO_URL` is set (`server/src/teams/team-store.ts`, commit 680830d). TODO(Michal): keep Mongo for teams, or move teams elsewhere?

Status: to review

## 2. Jira is the record for feedback and statuses

Context: the team already tracks work in Jira. Jira was planned, then dropped, then brought back on 2026-12-21 (commit dd4f59a, "Jira integration for feedback and error statuses").

Decision: each feedback item and each error group is one Jira issue. Postcard writes it once and reads everything back from it. Status changes in Postcard move the Jira issue through the workflow.

Alternatives: Postcard's own triage store (dropped).

Consequences: the team can work in Jira or Postcard and see the same state; Postcard's status set depends on the Jira workflow's status names (`JIRA_STATUSES`); renaming or deleting the captured part of a description in Jira breaks what Postcard can read back.

In the code: `server/src/jira/*`, `server/src/feedback/feedback-issue.ts`, `server/src/errors/error-issue.ts`.

Status: to review

## 3. Build against mocks with the real shapes

Context: Postcard was built outside the team's internal network. The real Jira and Elasticsearch are only reachable inside it.

Decision: every external system has an abstract client and a fake that returns data in the same shape as the real one: `FakeJira`, `FakeLogStore` (Elasticsearch documents with the collector's `parsed.*` envelope), `MemoryTeamStore`, all filled from `MockDatabase`. The real implementation switches on when its address is set. Source: conversations with Michal; comments in `fake-jira.ts` ("until Postcard runs on the internal network") and `fake-log-store.ts`.

Consequences: the fakes are the swap point when porting; everything after the read is the production path; mock behaviour can hide differences in the real systems (for example Jira workflow transitions or Elasticsearch field mappings), which can only be checked on the internal network.

In the code: `server/src/jira/jira.module.ts`, `server/src/logs/logs.module.ts`, `server/src/teams/teams.module.ts`, `server/src/mock-data/*`.

Status: to review

## 4. Feedback goes straight from the widget to a Jira issue

Context: feedback has to reach the team with enough context to act on it.

Decision: the in-app widget posts to Postcard's `POST /api/feedback`, which creates the Jira issue at once and attaches the screenshot and `context.json`. There is no queue in between. If attaching fails, the issue is kept. If the project lacks the app's component, the issue is created without it. Source: conversations with Michal; `feedback-intake.service.ts`, `http-jira-client.ts`.

Alternatives: sending feedback through the user-monitor service like other events (the widget only sends a `feedback submitted` marker there).

Consequences: when Jira is down, the user sees "Couldn't send it" and the feedback is lost unless they retry; the widget needs Postcard's URL in every app's config.

Status: to review

## 5. CORS open on Postcard's server

Context: the widget posts from each tracked app's own origin.

Decision: `app.enableCors()` with no options, so any origin may call any endpoint. Michal's choice. Source: conversations with Michal; comment in `server/src/main.ts` ("No CORS restrictions: the feedback widget posts from the apps' own sites, on the internal network").

Alternatives: an allowlist of the four apps' origins.

Consequences: together with having no login, any page on the internal network can call every endpoint, including status changes, Jira edits and team changes.

Status: to review

## 6. No outside SaaS; own logging

Context: the internal network rules out services such as Sentry or Datadog.

Decision: the apps log to stdout, the OpenShift collector ships the lines to the team's Elasticsearch, and Postcard reads them. `postcard-common` gives every app the same log shape. Source: conversations with Michal; `packages/postcard-common/src/contract/server-log.ts`.

Consequences: Postcard has to do the grouping, counting and trace display that such services would do; the error detail is laid out "like an issue in Sentry" (`error-detail.ts`) but built in-house.

Status: to review

## 7. Group errors by a normalised message (fingerprint)

Context: error lines usually have no stack and their messages have ids baked in, so the raw text differs every time.

Decision: an error group is identified by a 16-character hash of project, component, error type and the message template (ids, numbers, emails, URLs, quoted text replaced by placeholders). `postcard-common` writes the template and fingerprint on new lines; for older lines Postcard computes them the same way. Source: `postcard-common/src/contract/message-template.ts`, `fingerprint.ts`, `server/src/logs/occurrences-from-logs.ts`.

Consequences: a change in a message's wording starts a new group (and a new Jira issue); the fingerprint is also the Jira `postcard-id-*` label, so it must stay stable across versions of `templateFromMessage`.

Status: to review

## 8. Never copy raw log content into Jira

Context: the logs contain personal data on purpose (search phrases, usernames).

Decision: error issues hold only the message template and counts, never raw log fields. Source: conversations with Michal; comment in `server/src/errors/error-issue.ts`.

Consequences: Jira tickets say what kind of error it is, not whose request failed; details stay in Postcard. Feedback issues do contain the reporter's name and user id and the user's own message, because the user sent them.

Status: to review

## 9. Only production errors open Jira issues

Decision: the sync ignores occurrences from `dev`, `stg` and `local`. An environment spelling Postcard does not recognise counts as production, "so nothing real is missed". Source: `isFromProduction` in `server/src/errors/errors.service.ts`; README ("Error issues are only opened for production").

Consequences: test-environment errors still show on the Errors page; a new spelling for a test environment would open Jira issues until it is added to `environmentTier`.

Status: to review

## 10. Compare environments by tier, filter per app

Context: each app spells `environment` differently (`prd`, `prd59`, `production`, `prod`...) and reads it from a different variable.

Decision: compare normalised tiers (`prod`, `stg`, `dev`, `local`, `other`) and always filter by app. Source: conversations with Michal; `postcard-common/src/contract/environment.ts`.

Status: to review

## 11. Fixed errors that happen again are reopened automatically

Decision: when a group marked fixed has occurrences after its status change, the list shows it as open and the sync moves the Jira issue back to To Do with a comment. "Ignored" is a done status plus the `postcard-ignored` label and is never reopened. Source: `errors.service.ts` (`syncToJira`, `toErrorGroup`), `error-issue.ts`.

Consequences: Postcard writes to Jira on its own every 5 minutes; a workflow that forbids Done to To Do makes the reopen fail (logged, retried next run).

Status: to review

## 12. The Jira description is split between the team and Postcard

Decision: the description has the team's notes on top, then "h4. Captured by Postcard" with what the app sent and a line of facts. Postcard edits only the notes and reads the facts back. Source: `server/src/jira/issue-description.ts`; README.

Consequences: people can edit freely above the heading; editing below it changes what Postcard shows; the facts' names are part of the format.

Status: to review

## 13. The app is the Jira component, the team decides the project

Decision: an issue's component is the app's name; which app an issue belongs to follows the component, so moving the component moves the item. The team that owns the app picks the Jira project and boards. Source: README ("The component is the app. The team that owns the app decides the project"); `feedback-issue.ts` (`appOf`); `teams.service.ts` (`jiraFor`).

Consequences: owner teams are hard-coded in `APP_OWNER_TEAMS` (all `tavor`); the project per team is stored with the team.

Status: to review

## 14. One package for every app's reporting (postcard-common)

Decision: one npm package holds the log shape, a Nest logger that writes it, and the Angular widget and monitoring, "one place to change how every app reports to Postcard" (its `package.json` description). The log fields keep the names the apps already use, so existing Kibana dashboards keep working; new fields go under `postcard`. Browser events go through the user-monitor service, "the only way a browser reaches Elasticsearch", with every extra field inside `event.data` because the service drops undeclared fields. Source: `packages/postcard-common/*`.

Consequences: until an app adopts the package, its browser errors never reach Elasticsearch and its lines have no trace id or template.

TODO(Michal): which apps use postcard-common today?

Status: to review

## 15. One process serves the API and the client

Decision: the NestJS server serves the built Angular app with `ServeStaticModule` for every path outside `/api`. (inferred: no comment says why)

Consequences: one deployment, no CORS between Postcard's own client and server, relative `/api` URLs in the client; no `ng serve` dev server.

Status: to review

## 16. Shared types only, no shared runtime code

Decision: `shared/src` holds only types, imported with `import type` through a `paths` mapping, "so both sides can import type from this file without any build step or runtime path mapping". Source: `shared/src/index.ts`.

Status: to review

## 17. Hand-written request checks instead of class-validator

Decision: controllers take `unknown` bodies and the services check them by hand (`readSubmission`, `readUpdate`, `readTeam`). (inferred)

Consequences: no DTO classes or decorators; each check lives next to the code that uses the value.

Status: to review

## 18. No chart or UI library

Decision: charts are plain SVG components ("Plain SVG, no chart library" in `open-feedback-chart.ts`), and icons are hand-drawn paths (`icon-paths.ts`). The client depends only on Angular and RxJS.

Status: to review

## 19. Mock pages kept in the product

Decision: the Alerts page, the AI suggestions page, the survey page and the error trace waterfall run on generated data. The code names their intended sources in comments: the alerts server's logs in Elasticsearch and RabbitMQ's management API for alerts (`alerts-mock.ts`), the APM indices in Elasticsearch for traces (`error-trace.ts`). The survey page is hidden for every app (`onlyForApps: []`).

Consequences: these pages show believable numbers that are not real. Users may not realise that.

Status: to review

## 20. No login

Decision: Postcard runs with no login. The server says so at startup and `TeamsController` notes that anyone who reaches it can change teams. The Admin page has a mock "View as" picker that only changes what the browser shows. Source: README ("Not done yet: No login"); `main.ts`; `current-user.ts`.

Consequences: every endpoint is open to anyone on the network who can reach Postcard.

Status: to review

## 21. Short caches, live reads

Decision: teams and the fingerprint-to-issue map are cached for 30 seconds; nothing else is cached. The client reloads the open page every 30 seconds. Error reads take at most 5000 documents per index, without paging. (inferred from `teams.service.ts`, `error-issues.ts`, `refresh-ticker.ts`, `elastic-config.ts`)

Consequences: busy apps or long date ranges give lower-bound counts (a warning is logged).

Status: to review

## 22. The Summer extension's errors count under the host app

Decision: the Summer browser extension logs as project `summer-extension` and runs inside all the apps. Its events are counted under the app it ran in (`hostProject`) and labelled "Summer extension:". Source: `occurrences-from-logs.ts`, `elastic-log-store.ts`.

Status: to review

## 23. Postcard grew out of Summer's pilot-feedback-viewer

Context: Summer's repo has `pilot-feedback-viewer`, a viewer for the Summer pilot's feedback.

Decision: build a separate app and repo for feedback and errors across all the team's apps, instead of growing the viewer inside Summer. Source: conversations with Michal.

Status: to review
