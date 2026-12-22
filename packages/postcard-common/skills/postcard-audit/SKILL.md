---
name: postcard-audit
description: Check how an app (Summer, Smalltalk, Redbook, Oneshot or another Nest/Angular app) logs and reports to Postcard, and write a short report of what's missing. Read-only. Use when asked to audit, check or review an app's logs, monitoring or Postcard setup, and before running postcard-connect.
---

# Postcard audit

Find out what this app sends to Elasticsearch today and what Postcard would be missing. **Change nothing**: no edits, no installs, no commits. If the user wants the problems fixed, that's the `postcard-connect` skill.

## 1. Run the scanner

From the app's repo, with the path of this skill's folder:

```
node <this skill's folder>/scripts/scan.mjs .
```

It only reads files. Each line is `OK`, `FIX` (known to lose or spoil data) or `LOOK` (needs judgement). Add `--json` for every detail.

## 2. Judge every FIX and LOOK

The scanner matches text, so it can be wrong in both directions. Open the files it names. For each one decide: real problem, fine, or can't tell from the code. Never report a finding you haven't looked at.

What to work out for each check:

| Check | What to find out |
|---|---|
| `own-logger` | Which class writes the lines, its method signatures, and whether anything calls a method `PostcardLogger` doesn't have (`log`, `verbose`, `debug`, `warn`, `error`, `fatal`, `logAppMonitoring`). Is it request-scoped? Is it created with `new` anywhere? |
| `environment` | The variable that really holds the environment, and every value it has in deployment files (Helm, OpenShift, `.env*`, CI). |
| `error-object` | Skip calls that log something other than a caught error. |
| `logged-once`, `log-and-rethrow` | Follow one failing request through filters, interceptors and `catch` blocks that log and rethrow. Count the lines it writes. |
| `monitoring` | Which operations matter and aren't timed: searches, LLM calls, uploads, exports, calls to other services, queue consumers. A plain CRUD route isn't worth listing. |
| `logs-switch` | Whether it's on in each environment. |
| `error-handler`, `monitoring-service` | What they do beyond sending to user-monitor. How does it authenticate: cookies, a token header, nothing? `PostcardMonitor` sends with a plain `fetch` and no credentials. |
| `other-requests` | Whether a failure there is reported some other way. |

Also check these, which the scanner can't:

- **The user on each line.** Where does the app keep the signed-in user (`request.user`? which field is the display name)? API-key callers?
- **Background work.** Cron jobs, RabbitMQ consumers and WebSocket gateways don't pass through HTTP filters. Do their failures get logged?
- **Personal details.** Passwords, tokens or message contents in log calls. Search phrases and usernames are logged on purpose; secrets never are.
- **The browser tab's icon.** The `href` of `<link rel="icon">` in `index.html`, or `/favicon.ico` when there's none. It becomes the app's stamp on the thank-you after sending feedback. Note if it's missing, still Angular's default, or only a small `.ico` or PNG.
- **The package's version**, if the app already has `postcard-common`. Below 0.2.0 its feedback is refused by the current Postcard: list that under "Losing data now".
- **Alert servers** (`*-alerts`) are servers too: they need the same setup, with their own `component`.

## 3. Report

Write the report in your reply, not to a file, unless asked. Keep it to one screen:

```
# <App>: Postcard audit

**In short:** <one or two sentences: what works, what is being lost>

## Losing data now
- <what is lost> — <file:line>. <what fixes it>

## Worth improving
- …

## Fine
<one line>

## Needs an answer from the team
- <only what the code can't tell>

## For connecting
Server: project, component, environment variable and its values, where the user is, own logger class
Client: standalone or NgModule, where providers are, root component, tab icon, monitoring service and its url, how it authenticates
```

- Put the most damaging first: errors that never reach Elasticsearch, then lost stacks, then double logging, then grouping.
- Give counts and two or three examples, not every place.
- Quote at most the log call itself. Never copy secrets, tokens or real user data into the report.
- Say plainly what you couldn't check.
