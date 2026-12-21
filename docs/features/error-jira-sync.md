# Error sync to Jira

## What it does

A background job that gives every production error group its own Jira issue, once, and reopens issues for groups marked fixed that happened again. Users never call it. It is how error statuses get a place to live in Jira.

![Error sync flow](../diagrams/error-sync.png)

## When it runs

`ErrorJiraSync` (`server/src/errors/error-jira-sync.ts`) runs on server start (`onApplicationBootstrap`) and then every `JIRA_ERROR_SYNC_MINUTES` (default 5). If a run is still going, the next one is skipped. A failed run (Jira or Elasticsearch down) is logged and the next one tries again. The timer is `unref`'d, so it never keeps the process alive.

With `FakeJira`, the first run fills the fake first: the mock feedback, then an issue for every error group in the whole mock history, then the mock statuses.

## What one run does

`ErrorsService.syncToJira` (`server/src/errors/errors.service.ts`):

1. Reads occurrences for all apps for the last 14 days (`from` = today minus 13 days).
2. Keeps only occurrences that are not from `dev`, `stg` or `local`. An environment spelling Postcard does not know counts as production, so nothing real is missed.
3. For each group with production occurrences:
   - no issue with label `postcard-id-<fingerprint>` yet: opens one in the owner team's project (`errorIssue` in `error-issue.ts`). Skipped when the team has no project;
   - an issue in a done status without `postcard-ignored` (fixed), and occurrences newer than its last status change: moves it back to `To Do` and adds the comment "Happened again: N times since it was marked fixed, last on <date>. Reopened by Postcard."
4. Logs how many issues it opened and reopened.

Ignored issues are never reopened.

## Server side

- `ErrorIssues` (`server/src/errors/error-issues.ts`): one Jira search for all Postcard error issues (`postcard` and `postcard-error` labels), mapped by fingerprint and cached 30 seconds. If Jira ever holds two issues for one fingerprint, the oldest wins.
- `errorIssue`, `errorTriageOf`, `errorStatusTarget` (`server/src/errors/error-issue.ts`): the issue layout and the status mapping. See [Jira integration](../07-jira-integration.md).

## Edge cases and gotchas

- Groups last seen more than 14 days ago are not synced. If someone changes the status of such a group on the page, `updateTriage` opens its issue on demand.
- The issue's description records the counts when it was opened ("Seen: N times, M users (when the issue was opened)"). They are not updated later. The live numbers are in Postcard.
- Only the message template goes into Jira, never raw log text, because logs contain personal data.
- Running the sync twice is safe: the `postcard-id-*` label finds the existing issue.
- With several Postcard instances running, each runs its own sync. Two could open an issue for the same new group at the same moment.

## Main files

- `server/src/errors/error-jira-sync.ts`, `errors.service.ts` (`syncToJira`), `error-issues.ts`, `error-issue.ts`
- `server/src/jira/fake-jira-seeder.ts`
