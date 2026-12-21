# Client architecture

The client is an Angular 22 app in `client/src`. It uses standalone components, signals, the new control flow (`@if`, `@for`) and `httpResource` for reads. There is no NgModule, no state library and no UI component library. Charts are plain SVG drawn by components in the repo.

## Bootstrapping

- `client/src/main.ts` bootstraps `App` (`client/src/app/app.ts`) with `appConfig`.
- `client/src/app/app.config.ts` provides the router (with component input binding and view transitions) and `HttpClient` with `withFetch()`. There are no HTTP interceptors.
- All API calls use relative URLs (`/api/...`), so the client must be served by Postcard's own server, or by a dev setup that proxies `/api` to it.

## Routes

Defined in `client/src/app/app.routes.ts`. Every page is lazy-loaded and its route carries a `pageId` in its data.

| Path | Page component | Notes |
| --- | --- | --- |
| `/` | redirect to `/feedback` | |
| `/feedback` | `FeedbackPage` | [Feedback queue](features/feedback.md) |
| `/errors` | `ErrorsPage` | [Errors](features/errors.md) |
| `/alerts` | `AlertsPage` | Smalltalk and Oneshot only. [Alerts](features/alerts.md) |
| `/ai-suggestions` | `AiSuggestionsPage` | Summer only. [AI suggestions and survey](features/ai-suggestions-and-survey.md) |
| `/survey` | `SurveyPage` | Shown for no app at the moment |
| `/admin` | `AdminPage` | [Admin page](features/admin.md) |
| `/dashboard` | `DashboardPage` | [Dashboard](features/dashboard.md) |
| `**` | `NotFoundPage` | |

## The shell

`App` renders the top bar, the side navigation and the router outlet.

- `layout/top-bar`: the app switcher, the date range picker and the refresh button.
- `layout/app-switcher`: "Postcards from [app]". Picks the app scope.
- `layout/date-range-picker`: presets (Today, Last 7, 30, 90 days, All time) and custom dates.
- `layout/nav-rail`: icon navigation. Shows only the pages the selected app has (`PageVisibilityState`), with Admin and Dashboard at the bottom.

## App-wide state

All in `client/src/app/core`, as root-provided services holding signals.

| Service | File | What it holds |
| --- | --- | --- |
| `AppScopeState` | `core/app-scope/app-scope-state.ts` | The selected app or `all`. Kept in the URL as `?app=summer`, so links and refreshes keep it. Also sets the theme colours, favicon and page title |
| `DateRangeState` | `core/date-range/date-range-state.ts` | The picked dates, both ends inclusive in the UI. `rangeForServer` adds a day to `to` because the server's `to` is exclusive. Starts at the last 7 days. Not kept in the URL |
| `RefreshTicker` | `core/refresh/refresh-ticker.ts` | Ticks every 30 seconds and on the refresh button. `reloadOnRefresh(resource)` reloads a resource on each tick, keeping old data on screen meanwhile |
| `PageVisibilityState` | `core/pages/page-visibility-state.ts` | Pages for the selected app, from `PAGE_CATALOG` |
| `CurrentPageState` | `core/pages/current-page-state.ts` | The open page, from the route data |
| `CurrentUserState` | `core/auth/current-user.ts` | A mock logged-in user. See [Admin page](features/admin.md) |
| `AdminDirectory` | `core/admin/admin-directory.ts` | Teams (from the server), apps and admins (mock, in the browser) |
| `JiraApi` | `core/api/jira-api.ts` | Calls that edit Jira fields and the autocomplete searches |

`injectListQuery()` (`core/api/list-query.ts`) builds the `app`, `from` and `to` query for list endpoints from `AppScopeState` and `DateRangeState`. Pages use it inside `httpResource`, so a list reloads whenever the app or the dates change.

## Reads and writes

Reads use `httpResource` in the components. Writes go through small services that wrap `HttpClient` with `firstValueFrom`: `FeedbackApi` (`pages/feedback/feedback-api.ts`), `ErrorsApi` (`pages/errors/errors-api.ts`), `JiraApi` and `AdminDirectory`. When Jira refuses a change, `SaveError` (`shared/save-error`) shows Jira's reason at the bottom of the page.

## Page catalog and themes

- `core/pages/page-catalog.ts` lists every page in navigation order and which apps have it (`onlyForApps`). Alerts: Smalltalk and Oneshot. AI suggestions: Summer. Survey: an empty list, so it is hidden for every app. Pages without `onlyForApps` are shown for every app and for Tavor.
- `core/app-scope/app-themes.ts` holds each scope's gradient, accent colour, logo (`client/public/logos/*.svg`) and display name.

## Shared components

`client/src/app/shared` holds the reusable pieces: `pc-icon` (hand-drawn SVG paths in `icon-paths.ts`), `pc-filter-menu`, `pc-menu-picker` (status picker), `pc-autocomplete` (Jira searches), `pc-jira-fields` (see [Jira fields](features/jira-fields.md)), `pc-jira-link`, `pc-board-link`, `pc-kind-badge`, `pc-app-tag`, `pc-bar-list`, `pc-sparkline`, `pc-time-chart`, `pc-postcard-loader` and `pc-random-postcard` (vintage postcard pictures from `client/public/postcards` for loading, empty and 404 states). `labels.ts` has the words and colours for every kind, status and source.

## Animations and easter eggs

- `core/transitions/page-transitions.ts` runs view transitions: pages slide up or down by their position in the navigation, and a new app's colours spread out from the app button. Skipped when the user prefers reduced motion.
- `easter-eggs/flying-logo`: click the header logo five times and it folds into a paper airplane and loops across the screen. Press Space while it flies to play a game of flying between postboxes.
- `easter-eggs/bus-ride`: a London bus that drives along a chart line.

## Build

`npm run build -w client` runs `ng build` (production configuration, output hashing) into `client/dist/browser`. Budgets: 1 MB warning and 2 MB error for the initial bundle, 8 kB warning and 16 kB error per component stylesheet. `npm run watch -w client` builds in development mode on changes.

There is no `ng serve` script and no proxy config. Run the client through the server (`npm run dev`).
