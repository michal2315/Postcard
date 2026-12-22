---
name: postcard-connect
description: Connect a Nest and/or Angular app to Postcard through the postcard-common package - swap its logger, fix log calls, add browser error reporting and the feedback widget - then check that it builds and logs correctly. Use when asked to connect, wire up, integrate or migrate an app to Postcard or postcard-common, or to fix what postcard-audit found.
---

# Connect an app to Postcard

The goal: the app keeps behaving exactly as it does, and everything it logs goes through `postcard-common`. Existing log fields keep their names, so Kibana dashboards keep working.

The package's README (`node_modules/postcard-common/README.md` once installed) has every option. This is the order to work in.

## Before changing anything

1. **Clean tree, own branch.** If there are uncommitted changes, ask before going on. Create `postcard-common` as a branch if on the default one. Don't commit or push unless asked.
2. **Baseline.** Build and run the tests now, and note what already fails.
3. **Audit.** Do the `postcard-audit` skill if there's no recent report. Its scanner is also the final check.
4. **Versions.** Nest 10+, Angular 19+. If the app is older, stop and say so: don't upgrade frameworks as part of this.
5. **Ask once for what the code can't tell you**, all in one message:
   - Postcard's address and the user-monitor address, per environment
   - the component name, if it isn't clear (`server`, `alert`, `web`…)
   - whether user-monitor needs a login. `PostcardMonitor` sends no cookies or tokens. If it's needed, **stop the browser part and report it**: that has to be added to the package, not worked around in one app.

Put addresses in the app's existing configuration, per environment. Never invent an address, and never put a token in code.

Install with the repo's own package manager and registry: `npm install postcard-common`. In a repo with separate server and client packages, install it in each.

## Server (Nest)

**Set up the module** once, in the root module:

```ts
import { PostcardLoggerModule } from 'postcard-common/nest';

PostcardLoggerModule.forRoot({
  project: 'smalltalk',              // summer | smalltalk | oneshot | redbook
  component: 'server',               // the value the app logs today: dashboards filter on it
  environment: process.env.ENV,      // the variable the audit found, unchanged
  resolveUser: (request) => ({ displayName: request.user?.displayName, authType: 'jwt' }),
  // enabled: process.env.LOGS_ENABLED === 'true',   // only if the app has this switch today
})
```

and in `main.ts`:

```ts
const app = await NestFactory.create(AppModule, { bufferLogs: true });
app.useLogger(app.get(PostcardLogger));
```

**Replace the app's logger without touching its callers.** Make its file re-export the package's class under the old name:

```ts
export { PostcardLogger as LoggerService } from 'postcard-common/nest';
```

Imports and injected types keep working. Then:

- Remove the old class from every `providers` and `exports`. `PostcardLoggerModule` is global and provides it; a second provider fails to start. Delete the old logger module if that was all it had.
- Methods the package doesn't have: change those callers. Don't wrap the class.
- `new LoggerService()` outside the injector becomes `PostcardLogger.current()?.…`.
- Do the same for `AppMonitored`, after comparing signatures: the package takes `(feature, extractor?)` or `(feature, type, extractor?)`, where the extractor gets `(result, args)`. Adapt call sites that differ.
- Remove `winston` and `@elastic/ecs-winston-format` if nothing else uses them.

**A failed request is logged once.** The module's filter does it and answers like Nest does. It skips an error that already went through `logger.error(…, error)`, `@AppMonitored`, or that is the `cause` of the one thrown.

- The app's own catch-all filter only logs and gives the default answer: delete it.
- It gives a **custom answer** that clients rely on: keep it, pass `catchErrors: false`, and make it log once with the Error itself.
- `catch` blocks that log and rethrow: keep them, with the Error itself passed to the logger. Their line has details the filter doesn't.
- Ones that throw a *different* error: pass the original on, `new InternalServerErrorException('…', { cause: error })`.
- Interceptors that only log failures: delete them, they repeat the filter.

**Fix the log calls the audit listed.**

```ts
// before
this.logger.error(`Failed loading chatroom ${id}: ${error.message}`);
// after: text with {placeholders}, the values, the Error itself
this.logger.error('Failed loading chatroom {chatroomId}', { chatroomId: id }, error);
```

- Placeholders are single words (`{chatroomId}`), matching keys in the object. The line reads the same as before.
- An object as the message becomes a sentence, with the object as the second argument.
- Keep the level. Don't add personal details that weren't logged before, and remove any secrets you find.
- `console.*` in running code becomes a logger call. Leave scripts and command-line tools alone.

**Monitoring.** Put `@AppMonitored('feature-name', …)` on the important operations the audit found and nothing more. Keep existing feature names. The extractor may only return counts and flags, never contents.

**Background work.** Queue consumers and cron jobs: make sure a failure is logged with the Error, once. WebSocket gateways don't use HTTP filters, so check those too.

## Browser (Angular)

```ts
import { postcardInterceptor, providePostcard } from 'postcard-common/angular';

providers: [
  providePostcard({
    project: 'smalltalk',
    environment: environment.name,     // the app's own spelling
    release: environment.version,
    userMonitorUrl: environment.userMonitorUrl,
    postcardUrl: environment.postcardUrl,
    getUser: () => inject(AuthService).currentUser(),   // { email, displayName, uniqueId? } or null
    captureScreenshot: () => toJpeg(document.body, {
      quality: 0.8,
      pixelRatio: 1,
      filter: (node) => node.nodeName !== 'POSTCARD-FEEDBACK-WIDGET',
    }),
    logoUrl: 'favicon.svg',            // the icon in the app's browser tab: becomes the stamp on the thank-you
  }),
  provideHttpClient(withInterceptors([postcardInterceptor, …the app's own])),
]
```

- **Interceptor order:** first in the list, so it sees the final result after the others retried or refreshed a login.
- **Older setups:** in an NgModule app, `providePostcard` goes in the root module's `providers`. With class interceptors (`HTTP_INTERCEPTORS`), replace `HttpClientModule` by `provideHttpClient(withInterceptors([postcardInterceptor]), withInterceptorsFromDi())`.
- **`getUser`** runs in an injection context and returns null before sign-in. Map the app's user to the three fields and send nothing else.
- **Screenshot:** install `html-to-image` and import `toJpeg`. It's sent with every message and the form doesn't mention it, so tell the user that in your summary. Ask before adding it to an app that shows private content (chats, mail): whoever can open the Jira issue sees the picture. Leave out `captureScreenshot` and none is sent.
- **Stamp:** `logoUrl` is always the icon shown in the app's browser tab. Copy the `href` of `<link rel="icon">` in `index.html` as it is. If there are several, take the SVG, or else the largest PNG. If there's none, browsers use `/favicon.ico`: use that if the file exists. Check that code doesn't replace the icon while the app runs (search for `rel="icon"` and `rel~="icon"`), and use the everyday one. Don't pick another logo, and don't draw or change one. If it's still Angular's default icon, or there's none, leave `logoUrl` out and say so. If it's only a small `.ico` or PNG (under about 64 px), use it and tell the user that an SVG would look sharper. If the app has a content security policy, check that `img-src` allows `data:`; if it doesn't, tell the user instead of loosening it.
- **Widget:** `<postcard-feedback-widget />` once, at the end of the root component's template, with `PostcardFeedbackWidget` in its imports. If it covers something, use `side="left"`. It's a round button with only an icon. Match the app's colour with `--postcard-accent`. The form is in Hebrew and reads right to left, whatever the page does, so `texts` isn't needed. People can point at several parts of the page, and each is listed by the words on it: a button with only an icon needs an `aria-label` or `title`, or it's just called "כפתור". Mention the ones you notice, and leave them as they are.
- **The app's own ErrorHandler:** only one can be active, and `providePostcard` sets it. If theirs does more than report (shows a message, reloads on a failed chunk), extend `PostcardErrorHandler`, call `super.handleError(error)`, and provide it **after** `providePostcard`.
- **The monitoring service:** if its `sendLog({ name, data })` matches, re-export as on the server: `export { PostcardMonitor as UserMonitoringService } from 'postcard-common/angular';`. Move anything it added to every event into the calls' `data`. Fields outside `data` are dropped by the receiver.
- **Empty `catchError`s:** leave the behaviour alone. List the ones that hide real failures.

## Check it

All of these, and report what each one showed:

1. Build and tests: nothing fails that didn't before.
2. The scanner has no `FIX` left, or you can say why each one stays.
3. **Start the server** and make a request that fails (a throwaway route, removed afterwards). There must be exactly **one** JSON line for it on stdout, with `log.level` error, the right `project`, `component` and `environment`, `error.stack_trace`, and `postcard.fingerprint`. The HTTP answer must be the same as before.
4. An ordinary existing log line still has the fields it had.
5. **Open the app** if you can: the widget opens, and a test error reaches the user-monitor address. If you can't reach it from here, say so and list the steps for the user.
6. **The thank-you:** in the browser, answer `/api/feedback` with a made-up `{ "issueKey": "TEST-1" }` and send the form. The same icon as in the browser tab must appear as a stamp on the postcard, which gets a postmark, folds into a paper plane and flies off. No stamp means the icon didn't load: open its address directly.
7. **Pointing:** point at two things. Both must be listed in the form, and be in the request's `context.pickedElements`. Pointing at a button must not press it.
8. Don't send test feedback to a real Postcard without asking: it opens a Jira issue.
9. `git diff`: only what this needed. No reformatting, no leftover test route.

## Tell the user

What changed (short, by area), what each check showed, what you couldn't check, and what they need to do: settings to fill in per environment, and places where a person should decide. If something in the package itself is missing, say so rather than patching around it in the app.
