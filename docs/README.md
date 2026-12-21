# Postcard developer handover

Postcard is the Tavor team's monitoring app. It collects feedback that users send from inside Summer, Smalltalk, Redbook and Oneshot, groups the errors those apps log, and lets the team triage both, with Jira as the record for feedback and all statuses and Elasticsearch as the source of error occurrences. It is an Angular client and a NestJS server in one Node process, plus `postcard-common`, a package the tracked apps install to log in the shape Postcard reads and to show the feedback widget. It runs on mock data until it is pointed at the internal Jira and Elasticsearch.

These pages describe the code on `main` as of 2026-12-21. Paths are relative to the repo root.

## Pages

General:

- [Overview](01-overview.md): what it does, architecture, stack, layout, install and run, configuration, deployment, data flow
- [Server architecture](02-server-architecture.md): modules, every endpoint, errors, caches, mock data
- [Client architecture](03-client-architecture.md): routes, shell, state, components
- [Shared types](04-shared-types.md)
- [postcard-common](05-postcard-common.md): the package for the tracked apps
- [Logging and Elasticsearch](06-logging-and-elasticsearch.md)
- [Jira integration](07-jira-integration.md)

Features:

- [Feedback intake (widget to Jira)](features/feedback-intake.md)
- [Feedback queue](features/feedback.md)
- [Errors](features/errors.md)
- [Error sync to Jira](features/error-jira-sync.md)
- [Jira fields](features/jira-fields.md)
- [Dashboard](features/dashboard.md)
- [Alerts (mock)](features/alerts.md)
- [AI suggestions and survey (mock)](features/ai-suggestions-and-survey.md)
- [Admin page](features/admin.md)

Decisions:

- [Design decisions](decisions.md)

Diagrams are in `diagrams/` as Mermaid source (`.mmd`), SVG and PNG. The pages embed the PNGs. To redraw one, edit the `.mmd` file and render it with `npx -y @mermaid-js/mermaid-cli -i x.mmd -o x.png -b white -s 2`.

The whole set is also available as one document: [Postcard Handover.docx](Postcard%20Handover.docx) and [Postcard Handover.pdf](Postcard%20Handover.pdf).

## Importing into Confluence

The pages are plain Markdown with relative links. Import the `.md` files and upload the PNGs from `diagrams/` as attachments; images are referenced as `diagrams/<name>.png`.

## Open questions for Michal

- TODO(Michal): the team's decision is that Postcard has no database of its own, but the code on `main` keeps teams in MongoDB when `MONGO_URL` is set (commit 680830d). Is Mongo meant to stay for teams, or should teams move elsewhere? ([Overview](01-overview.md), [Decisions](decisions.md))
- TODO(Michal): the handover brief describes the Admin page as a mock UI with no backend, but its Teams tab saves through `/api/teams` and the server uses those teams to pick each app's Jira project. Should the docs treat the Teams tab and `/api/teams` as part of the product? ([Admin page](features/admin.md))
- TODO(Michal): how and where is Postcard deployed (OpenShift project, route, image build)? The repo has no Dockerfile, manifests or CI. ([Overview](01-overview.md))
- TODO(Michal): `APP_URLS` in `tracked-apps.catalog.ts` are placeholders. What are the real app addresses? ([Overview](01-overview.md))
- TODO(Michal): how is the postcard-common demo built? There is an `angular.json` in `demo/` but no script for it. ([Overview](01-overview.md))
- TODO(Michal): which of the tracked apps already use postcard-common, and how do they install it? ([postcard-common](05-postcard-common.md), [Decisions](decisions.md))
- TODO(Michal): what is "the connect skill" that the `captureScreenshot` comment mentions? ([postcard-common](05-postcard-common.md))
- TODO(Michal): what are the real Jira workflow's status names, and does it have Blocked and Needs Product? `JIRA_STATUSES` has to match them. ([Jira integration](07-jira-integration.md))
- TODO(Michal): where should real AI suggestion events come from, and does Summer send them today? ([AI suggestions and survey](features/ai-suggestions-and-survey.md))
- TODO(Michal): is there a plan of record for the Alerts page's real data source, or is it a prototype? ([Alerts](features/alerts.md))
