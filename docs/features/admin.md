# Admin page

## What it does

A page with three tabs: Apps, Teams and Admins. Most of it is a mock UI on data held in the browser. The one part with a backend is each team's Jira project and boards, which decide where feedback and error issues go.

## How the user reaches it

`/admin`, near the bottom of the side navigation.

## What is mock and what is real

| Part | Data | Backend |
| --- | --- | --- |
| "View as" user picker | `MOCK_USERS` in `client/src/app/core/auth/current-user.ts` | none |
| Apps tab (app cards: name, owner team, URL, logo, colour, extra pages; add, edit, remove) | `MOCK_APPS` in `client/src/app/core/admin/admin-mock-data.ts`, includes a made-up app "Ledger" | none; changes last until reload |
| Admins tab (usernames who may edit) | `MOCK_ADMIN_USERNAMES` | none; changes last until reload |
| Teams tab (name, AD group, Jira project, feedback board, errors board) | `GET/POST/PUT/DELETE /api/teams` | yes: MongoDB `teams` collection, or memory without `MONGO_URL` |

The Apps tab does not drive anything else in Postcard. The real list of tracked apps, their owners and URLs is in code (`server/src/tracked-apps/tracked-apps.catalog.ts`, `client/src/app/core/app-scope/app-themes.ts`, `client/src/app/core/pages/page-catalog.ts`).

The user picker only changes what the page shows in the browser: who counts as admin (and may edit), and which teams are visible (those whose AD group the mock user has). The server does not check any of it.

TODO(Michal): the handover brief describes the admin page as a mock UI with no backend, but the Teams tab saves through `/api/teams` to MongoDB (commit 680830d), and the server uses those teams to pick each app's Jira project. Should the docs treat the Teams tab and `/api/teams` as part of the product?

## Client side

`AdminPage` (`client/src/app/pages/admin/admin-page.ts`), `AppCard` (`app-card/app-card.ts`), `AdminDirectory` (`client/src/app/core/admin/admin-directory.ts`), `CurrentUserState`.

On the Teams tab, the Jira project and boards are picked with `pc-autocomplete`, fed by `GET /api/jira/projects?q=` and `GET /api/jira/projects/:key/boards?q=`. Save sends `PUT /api/teams/:id`; a new team is `POST /api/teams`. A team that owns apps (in the browser's app list) cannot be removed.

## Server side

`TeamsController` and `TeamsService` (`server/src/teams`):

- `readTeam` requires a name and an AD group; the project key must look like `ABC` (capitals, digits, underscore); boards need an id and a name.
- A new team's id is made from its name (`My Team` becomes `my-team`, then `my-team-2` and so on).
- A team that owns a tracked app in `APP_OWNER_TEAMS` cannot be deleted (409).
- Teams are cached for 30 seconds. If MongoDB stops answering, reads keep returning the last list and writes fail with 503 ("Nothing was saved").
- An empty collection is filled with Tavor, Atlas and Harbor on first connect (`first-teams.ts`).

`GET /api/jira/board-links?app=` uses the teams' boards to give the Feedback and Errors pages a link to the team's Jira board. With several teams in view and different boards, there is no link.

## Data shapes

`Team`, `TeamJiraSettings`, `JiraBoard` in `shared/src/teams.ts`. `ManagedApp` in `client/src/app/core/admin/admin-models.ts` (client only).

## Main files

- `client/src/app/pages/admin/*`, `client/src/app/core/admin/*`, `client/src/app/core/auth/current-user.ts`
- `server/src/teams/*`
