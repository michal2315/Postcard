# Postcard

One place to see feedback, errors and usage from Summer, Smalltalk, Redbook and Oneshot
(or all of them at once: **Tavor**).

## Run it

Needs Node 24 or newer.

```
npm install
npm start          # builds everything, then serves it on http://localhost:4321
npm run dev        # same, but rebuilds and restarts when files change
```

Set `PORT` to use another port.

Without settings, Postcard runs on made-up data. To connect it, copy `server/.env.example` to `server/.env`:
Mongo (teams and apps), Jira (feedback, error statuses) and Elasticsearch (error events) each switch from fake to real when
their address is set.

## How it's laid out

| Folder | What's in it |
| --- | --- |
| `shared/src` | TypeScript types used by both sides (types only, no code) |
| `server/src` | NestJS API under `/api`, one folder per feature, plus it serves the built client |
| `server/src/mock-data` | The made-up data. `MockDatabase` is the only thing the features read from |
| `client/src/app/core` | App-wide state: selected app + theme, date range, auto-refresh, visible pages |
| `client/src/app/layout` | Top bar, app switcher, side navigation, page settings dialog |
| `client/src/app/pages` | One folder per page |
| `client/src/app/shared` | Small reusable pieces: icons, labels, badges, pickers |

## Jira

- Each feedback item and each error group is one Jira issue. Error issues are only opened for production.
- The component is the app. The team that owns the app decides the project (Admin → Teams).
- The description has the team's notes on top and what Postcard captured below. Postcard only edits the notes.
- Board filters: `labels = postcard-feedback` and `labels = postcard-error`, plus the project.

## Common changes

- **Connect a real database:** replace `MockDatabase` (`server/src/mock-data/mock-database.ts`)
  with a service that reads from the database. The services in each feature folder only use it
  through plain arrays, so swap those reads for queries.
- **Add an app:** add it to `TrackedAppId` (`shared/src/tracked-apps.ts`), `TRACKED_APPS`
  (server), `APP_THEMES` (client), and drop its logo in `client/public/logos`.
  Registering an app on the Admin page saves it, but doesn't track it yet.
- **Add a postcard for app logos:** add its id to `SceneId` (`shared/src/managed-apps.ts`), draw it in `SCENES`
  (`client/src/app/core/logos/postcard-scenes.ts`) and allow it in `managed-apps.service.ts` (server).
- **Add a page:** add its id to `OptionalPageId` (`shared/src/pages.ts`) and `OPTIONAL_PAGE_IDS`
  (server), a `PAGE_CATALOG` entry and a route (client), then build the page component.

## Not done yet

- No real login: the app menu follows the AD groups in the ADFS token (`tokenKey` in localStorage), but the server
  doesn't check it, so anyone who can reach the server can read everything and change teams and apps.
- Triage notes and page settings live in memory, so they reset when the server restarts.
