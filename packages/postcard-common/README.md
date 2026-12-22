# postcard-common

Everything an app needs to report to Postcard: one logger for its servers, error reporting and a feedback widget for its browser side, and the shared definition of what a log line looks like.

| Import | For |
|---|---|
| `postcard-common/nest` | Nest servers: `PostcardLoggerModule`, `PostcardLogger`, `@AppMonitored` |
| `postcard-common/angular` | Angular apps: `providePostcard`, `postcardInterceptor`, `PostcardFeedbackWidget`, `PostcardMonitor` |
| `postcard-common` | The types of log lines and events, and the helpers behind them. No dependencies |

Needs Nest 10+ or Angular 19+.

## The skills

`skills/` has two Claude Code skills:

- **postcard-audit** checks an app and reports what's missing. Changes nothing.
- **postcard-connect** wires an app to this package and checks the result.

Copy both folders to `.claude/skills/` in the app's repo (or `~/.claude/skills/` to have them everywhere), then ask Claude to "audit this app for Postcard".

## Server

```ts
// app.module.ts
PostcardLoggerModule.forRoot({ project: 'smalltalk', component: 'server', environment: process.env.ENV })

// main.ts
const app = await NestFactory.create(AppModule, { bufferLogs: true });
app.useLogger(app.get(PostcardLogger));
```

| Option | Default |
|---|---|
| `project`, `component` | required |
| `environment` | the first one set of `ENVIRONMENT`, `ENV`, `APP_ENV`, `DEPLOY_ENV`, `NODE_ENV` |
| `resolveUser(request)` | `request.user`'s `displayName`, `name` or `username`, as `jwt` |
| `catchErrors` | `true`: log every failed request once, unless the app already logged that error. 5xx are errors with a stack, 4xx are warnings |
| `logCrashes` | `true`: log a crash as `fatal` before the process exits |
| `enabled` | `true` |
| `frameworkLogs` | `false`: leaves out Nest's startup lines |

```ts
logger.error('Failed loading chatroom {chatroomId}', { chatroomId }, error);
```

Text with `{placeholders}`, then the values, then the Error itself. People read the filled-in text; Postcard groups on the text with the placeholders. Extra arguments can be in any order.

```ts
@AppMonitored('complex-search', (results) => ({ resultsAmount: results.length }))
```

Writes one line per call with the time it took in seconds. Failures are logged with their error and thrown on unchanged.

Lines get `trace.id` when `@opentelemetry/api` is installed and a span is active.

## Browser

```ts
providers: [
  providePostcard({ project, environment, release, userMonitorUrl, postcardUrl, getUser, captureScreenshot }),
  provideHttpClient(withInterceptors([postcardInterceptor])),
]
```

```html
<postcard-feedback-widget />
```

People pick what it's about (a bug, an idea or something else), write a message, and can point at the parts of the page they mean. Each part is listed by name in the form, and can be taken off again. `side="left"` moves the widget to the other bottom corner. It's made for computer screens. The message box grows with the text in Chrome and Edge 123 or newer; in older ones it scrolls.

- **`getUser`** returns `{ email, displayName, uniqueId? }`, or null before sign-in. It can use `inject()`. Without a user nothing is sent.
- **`captureScreenshot`** returns a PNG or JPEG data URL, for example with `html-to-image`. It's taken when someone opens the form and always sent. The form doesn't mention it, so make sure the app's team knows. Leave it out for apps that show things Postcard's readers shouldn't see.
- **`logoUrl`** is the icon in the app's browser tab: the `href` of `<link rel="icon">` in `index.html`. After sending, it becomes a postage stamp on a little postcard, which gets a postmark with today's date, folds into a paper plane and flies off. A see-through SVG or PNG works best: the stamp is cut around its outline, and a white box behind the logo makes a plain rectangle. The logo has to be on the app's own address (or allow other sites to read it), and a content security policy has to allow `data:` in `img-src`. If anything goes wrong there's just the thanks.
- **`capture`** turns off `errors`, `failedRequests`, `rageClicks` or `deadClicks`.
- **`texts`** changes the widget's words, which are in Hebrew. `texts.elementKinds` is what it calls the parts people point at (`button: 'כפתור'`).
- **Colours:** `--postcard-accent`, `--postcard-accent-text`, `--postcard-surface`, `--postcard-text`, `--postcard-muted`, `--postcard-border`, `--postcard-radius`, `--postcard-z-index`.

`PostcardMonitor.sendLog({ name, data })` sends an event of your own.

`LogoStamps.createStamp(logoUrl)` makes the stamp on its own, as an image url with its size, to use anywhere in an app.

**What leaves the browser:** errors with their stack, failed requests' method, address without the query, and status, the last 20 clicks and requests before an error. Feedback adds the parts of the page the person pointed at (their words, cut to 40 characters, and where they are in the page), any text they had selected, a screenshot of the page (when `captureScreenshot` is set) and the last console lines, which can contain whatever the app writes there. Request and response contents are never collected.

## Working on it

```
npm run build      # both formats, into dist/
npm test           # builds first
```

`demo/` is a small Angular app for trying the browser side: build this package, then run `ng build` and `node serve-demo.mjs` in there.

## Changes

**0.2.0**
- People can point at several things. `context.pickedElements` is a list and replaces `pickedElement`, and Postcard refuses feedback without it. **Update Postcard and the apps' package together.**
- The "confusing" type is gone. What's left is `bug`, `idea` and `other`.
- New form: in Hebrew, with a small postcard for each type. The screenshot is always sent when the app can take one.
- New `logoUrl`: the app's tab icon becomes a stamp on the thank-you. `LogoStamps` makes stamps for anything else.

## Publishing

Raise the version in `package.json` **and** `src/contract/version.ts` (every line carries it), then:

```
npm test
npm publish --registry https://<artifactory>/artifactory/api/npm/<npm-repository>/
```

Log in to the registry first with `npm login --registry …`. The apps need the same registry in their `.npmrc`.
