# Postcard overview

## What Postcard is

Postcard is a monitoring web app for the Tavor team's apps: Summer (summaries), Smalltalk (chat), Redbook (mail) and Oneshot (images). In the UI, "Tavor" means all four apps together. It shows, per app or for all of them:

- the feedback users sent from inside the apps, with the context the app captured;
- errors: problem log lines from the apps' servers and problem events from their browsers, grouped by fingerprint;
- a dashboard of open feedback over time;
- the alerts pipeline of Smalltalk and Oneshot (mock data only);
- what Summer users did with AI suggestions (mock data only).

The users are the developers and product people on the team who triage feedback and errors. The tracked apps' end users never open Postcard. They only reach it through the feedback widget in their app.

Postcard grew out of Summer's `pilot-feedback-viewer`, a small viewer for the feedback collected during the Summer pilot. Postcard took that idea to all of the team's apps and added errors, Jira and the shared `postcard-common` package.

Postcard has no login. Anyone who can reach the server can read everything and change statuses, Jira fields and teams (see [Server architecture](02-server-architecture.md)).

## Where the data lives

Postcard keeps almost no data of its own:

| Data | Where it lives | How Postcard reaches it |
| --- | --- | --- |
| Feedback items, their status and fields | Jira, one issue per item | `JiraClient` (`HttpJiraClient` or `FakeJira`) |
| Error statuses | Jira, one issue per error group | `JiraClient`, through `ErrorIssues` |
| Error occurrences | Elasticsearch: the server log indices and the user-monitor events index | `LogStore` (`ElasticLogStore` or `FakeLogStore`) |
| Teams and each team's Jira project and boards | MongoDB collection `teams`, or memory | `TeamStore` (`MongoTeamStore` or `MemoryTeamStore`) |
| AI suggestion events, survey responses | Generated mock data only | `MockDatabase` |
| Alerts pipeline numbers | Generated mock data only | `server/src/alerts/alerts-mock.ts` |
| Apps, admins, the logged-in user (Admin page) | Mock data in the browser | `client/src/app/core/admin`, `client/src/app/core/auth` |

TODO(Michal): the team's decision is that Postcard has no database of its own, but the code on `main` keeps teams in MongoDB when `MONGO_URL` is set (commit 680830d, "save teams on the server"). Is Mongo meant to stay for teams, or should teams move elsewhere?

Postcard was built outside the team's internal network. The real Jira and Elasticsearch are on the internal network, so the server ships with fakes that return data in the same shapes as the real systems. Each fake switches to the real system when its address is set in the environment:

| Without this variable | Postcard uses | With it |
| --- | --- | --- |
| `JIRA_URL` | `FakeJira`, an in-memory Jira filled from `MockDatabase` at startup | `HttpJiraClient` (Jira Server / Data Center REST v2) |
| `ELASTIC_URL` | `FakeLogStore`, documents built from `MockDatabase` and a list of sample server problems | `ElasticLogStore` (Elasticsearch REST `_search`) |
| `MONGO_URL` | `MemoryTeamStore` | `MongoTeamStore` |

The fakes are the swap point when porting Postcard to the internal network. Everything after the read (parsing, grouping, status mapping) is the same code for fake and real.

## Architecture

![System context: the apps, Postcard, Jira, Elasticsearch and MongoDB](diagrams/system-context.png)

Postcard is one Node process. A NestJS server answers the API under `/api` and also serves the built Angular client for every other path. There is no separate web server.

- The client (Angular 22, standalone components, signals, `httpResource`) calls only Postcard's own `/api`.
- The server (NestJS 12 on Express) reads Jira, Elasticsearch and MongoDB and writes to Jira and MongoDB.
- `shared/src` holds the TypeScript types both sides use. It has no runtime code.
- `packages/postcard-common` is a separate npm package for the tracked apps: a Nest logger that writes the log shape Postcard reads, and an Angular feedback widget plus error and request monitoring. Postcard's server also imports its contract (types, fingerprinting and environment helpers).

More detail: [Server architecture](02-server-architecture.md), [Client architecture](03-client-architecture.md), [Shared types](04-shared-types.md), [postcard-common](05-postcard-common.md), [Logging and Elasticsearch](06-logging-and-elasticsearch.md), [Jira integration](07-jira-integration.md).

## Tech stack

| Part | Stack |
| --- | --- |
| Runtime | Node 24 or newer (`.nvmrc` says 24, `engines` says `>=24`) |
| Server | NestJS 12, Express, `@nestjs/serve-static`, the `mongodb` driver 7, built with plain `tsc` |
| Client | Angular 22 (`@angular/build:application`), RxJS 7, no UI library; charts are hand-written SVG |
| Shared types | Plain TypeScript, mapped as `@postcard/shared` through `paths` in both tsconfigs |
| postcard-common | TypeScript, built to CommonJS (contract and Nest) and ESM (contract and Angular) with `tsc` and `ngc` |
| Language | TypeScript 6 |
| Workspaces | npm workspaces: `packages/postcard-common`, `server`, `client` |

There are no outside SaaS services (no Sentry, Datadog and so on). The internal network rules them out, so the apps log to stdout and Postcard reads the logs from the team's own Elasticsearch.

## Repository layout

![Repository layout](diagrams/repo-layout.png)

| Path | What is in it |
| --- | --- |
| `client/src/app/core` | App-wide state: selected app and theme, date range, auto-refresh, page catalog, mock user, admin directory, Jira API calls |
| `client/src/app/layout` | Top bar, app switcher, date range picker, side navigation |
| `client/src/app/pages` | One folder per page: dashboard, feedback, errors, alerts, ai-suggestions, survey, admin, not-found |
| `client/src/app/shared` | Small reusable components: icons, labels, pickers, charts, Jira fields card, loaders |
| `client/src/app/easter-eggs` | The flying logo game and the bus ride on the chart |
| `client/public` | App logos and the vintage postcard pictures used by loaders and empty states |
| `server/src/<feature>` | One NestJS module per feature: dashboard, feedback, errors, alerts, telemetry, jira, logs, teams, tracked-apps |
| `server/src/mock-data` | `MockDatabase` and the generators behind it |
| `server/src/common/list-filter.ts` | The `?app=&from=&to=` filter every list endpoint uses |
| `shared/src` | Types shared by client and server |
| `packages/postcard-common` | The package the tracked apps install, with a demo app and tests |
| `*.html`, `*.svg` at the root | Design previews (logos, postcards, loader animations). Not part of the build. |

## Install, run, build, test

You need Node 24 or newer.

```
npm install
npm start          # builds postcard-common, the client and the server, then serves on http://localhost:4321
npm run dev        # same, then rebuilds and restarts on file changes (client watch, server watch, node --watch)
npm test           # builds postcard-common and runs its tests (node --test)
```

`npm run build` builds the three workspaces in order: `packages/postcard-common`, `client`, `server`. The server's compiled entry point is `server/dist/server/src/main.js`. It serves the client from `client/dist/browser`.

Only `postcard-common` has tests (`packages/postcard-common/test/*.test.cjs`). The client and server have none.

The `postcard-common` demo app (`packages/postcard-common/demo`) is a small Angular app with the widget wired in. `demo/serve-demo.mjs` serves the built demo on port 4400 and stands in for the user-monitor service: it accepts `POST /api/event` and lists what it got at `GET /__events`.

TODO(Michal): how is the demo built? There is an `angular.json` in `demo/` but no script for it in `package.json`.

## Configuration

All configuration is environment variables read by the server. Copy `server/.env.example` to `server/.env`; the start scripts load it with `node --env-file-if-exists=.env`. Every variable is optional. Never commit `.env`: it is in `.gitignore`.

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT` | `4321` | Port to listen on |
| `HOST` | `127.0.0.1` | Address to bind to. Inside a container this has to be `0.0.0.0` |
| `MONGO_URL` | unset | MongoDB address for teams. Unset means teams live in memory and reset on restart. Can hold a password, so the server never logs it |
| `MONGO_DATABASE` | `postcard` | Database name for the `teams` collection |
| `JIRA_URL` | unset | Jira Server / Data Center base URL. Unset means `FakeJira` |
| `JIRA_TOKEN` | unset | Personal access token of Postcard's Jira service user (secret) |
| `JIRA_PROJECT_KEY` | unset (`PC` in the fake) | The project the Tavor team starts with when the teams collection is empty |
| `JIRA_FEEDBACK_ISSUE_TYPE` | `Task` | Issue type for feedback that is not a bug |
| `JIRA_ERROR_ISSUE_TYPE` | `Bug` | Issue type for error groups and for "bug" feedback |
| `JIRA_STATUSES` | built-in names | JSON that renames workflow statuses, e.g. `{"inProgress":"In Development"}`. Keys: `toDo`, `inProgress`, `blocked`, `needsProduct`, `done` |
| `JIRA_ERROR_SYNC_MINUTES` | `5` | How often the error sync runs |
| `ELASTIC_URL` | unset | Elasticsearch base URL. Unset means `FakeLogStore` |
| `ELASTIC_API_KEY` | unset | Elasticsearch API key (secret) |
| `ELASTIC_SERVER_LOGS_INDEX` | `logs-openshift.otel-*` | Index pattern for the apps' server logs |
| `ELASTIC_EVENTS_INDEX` | unset | The user-monitor events index. Unset means no browser events are read |
| `ELASTIC_MAX_DOCUMENTS` | `5000` | Most documents read per index per request |
| `POSTCARD_PUBLIC_URL` | unset | Postcard's own address, for "Open in Postcard" links in Jira descriptions |

Some settings live in code:

- `server/src/server-config.ts`: the `/api` prefix, the 15 MB JSON body limit (feedback carries a screenshot) and the client build folder.
- `server/src/tracked-apps/tracked-apps.catalog.ts`: the tracked apps, their URLs (`APP_URLS`, placeholders such as `https://summer.tavor.local`) and the team that owns each app (`APP_OWNER_TEAMS`, all `tavor`).
- `client/src/app/core/app-scope/app-themes.ts`: each app's colours and logo.
- `client/src/app/core/pages/page-catalog.ts`: which pages each app has.

TODO(Michal): `APP_URLS` are placeholders. What are the real app addresses?

## Deployment

The repo has no Dockerfile, no OpenShift or Kubernetes manifests and no CI configuration. What the code expects of a deployment:

- one Node 24 process running `npm start` (or `npm run build` once, then `npm run start -w server`);
- `HOST=0.0.0.0` so the process listens outside localhost;
- the variables above, with `JIRA_TOKEN`, `ELASTIC_API_KEY` and `MONGO_URL` from the deployment's secrets;
- network access from the server to Jira, Elasticsearch and MongoDB, and from the tracked apps' browsers to Postcard's `/api/feedback`.

TODO(Michal): how and where is Postcard deployed (OpenShift project, route, image build)? Nothing in the repo says.

## How data flows

![Data flow](diagrams/data-flow.png)

1. A user of a tracked app sends feedback from the `postcard-common` widget. The browser posts it to Postcard's `POST /api/feedback`. Postcard opens a Jira issue straight away, with the screenshot and the captured context as attachments. See [Feedback intake](features/feedback-intake.md).
2. The tracked apps' servers write JSON log lines to stdout. The OpenShift collector ships them to Elasticsearch indices `logs-openshift.otel-<project>-<env>`, with the app's JSON under `parsed.*`. See [Logging and Elasticsearch](06-logging-and-elasticsearch.md).
3. The apps' browsers send user events to the user-monitor service, which writes them to a shared events index. With `postcard-common` installed, these include problem events (client errors, failed requests, rage and dead clicks).
4. When someone opens the Errors page, Postcard reads problem lines and events from Elasticsearch, turns them into occurrences and groups them by fingerprint. Each group's status comes from its Jira issue. See [Errors](features/errors.md).
5. Every 5 minutes the error sync opens a Jira issue for each new production error group and reopens fixed ones that happened again. See [Error sync to Jira](features/error-jira-sync.md).
6. When someone opens the Feedback page, Postcard searches Jira for its feedback issues and reads them back, including the attachments. Status changes and field edits go straight to Jira. See [Feedback queue](features/feedback.md) and [Jira fields](features/jira-fields.md).
7. The client reloads the open page's data every 30 seconds.

## Login

There is none. The server logs "no login" at startup, and `TeamsController` says anyone who reaches the server can change teams. The client has a mock "View as" user picker on the Admin page; see [Admin page](features/admin.md).
