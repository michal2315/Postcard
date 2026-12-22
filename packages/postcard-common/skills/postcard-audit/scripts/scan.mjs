#!/usr/bin/env node
// Checks how an app reports to Postcard. Reads files only: never writes, never runs the app, no network.
//
//   node scan.mjs [repo folder] [--json]
//
// Each finding is OK, FIX (known to lose or spoil data) or LOOK (needs a person or Claude to judge).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const args = process.argv.slice(2);
const root = resolve(args.find((arg) => !arg.startsWith('--')) ?? '.');
const SKIPPED = new Set(['node_modules', 'dist', 'build', 'out', 'coverage', '.git', '.angular', '.nx', '.next', 'tmp']);
const TEST_FILE = /\.(spec|test|e2e-spec|stories)\.[cm]?tsx?$|(^|\/)(__tests__|__mocks__|e2e|test)\//;
const MAX_PLACES = 15;

const findings = [];
const packages = [];

function walk(folder, owner) {
  if (existsSync(join(folder, 'package.json'))) {
    owner = { folder, manifest: readJson(join(folder, 'package.json')), files: [] };
    packages.push(owner);
  }
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory() && !SKIPPED.has(entry.name)) walk(join(folder, entry.name), owner);
    else if (entry.isFile() && owner && /\.([cm]?ts|html)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      const path = join(folder, entry.name);
      const name = relative(root, path).replaceAll('\\', '/');
      if (!TEST_FILE.test(name) && statSync(path).size < 1_000_000) owner.files.push({ name, text: withoutComments(readFileSync(path, 'utf8'), entry.name) });
    }
  }
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return {};
  }
}

/** Blanks comments but keeps line numbers. Urls ("https://") and strings are left alone. */
function withoutComments(text, name) {
  if (name.endsWith('.html')) return text.replace(/<!--[\s\S]*?-->/g, blank);
  return text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (match, string) => string ?? blank(match));
}
const blank = (match) => match.replace(/[^\n]/g, ' ');

function find(files, pattern, isWanted = () => true) {
  const places = [];
  for (const file of files) {
    for (const match of file.text.matchAll(new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`))) {
      if (!isWanted(match, file)) continue;
      places.push({ file: file.name, line: file.text.slice(0, match.index).split('\n').length, text: match[0].replace(/\s+/g, ' ').slice(0, 110) });
    }
  }
  return places;
}

/** Every call to a method, with its whole argument list, so calls over several lines are read properly. */
function calls(files, pattern) {
  const found = [];
  for (const file of files) {
    for (const match of file.text.matchAll(pattern)) {
      const start = match.index + match[0].length;
      const end = closingParen(file.text, start);
      const inside = file.text.slice(start, end);
      found.push({ file: file.name, line: file.text.slice(0, match.index).split('\n').length, args: inside, text: `${match[0]}${inside})`.replace(/\s+/g, ' ').slice(0, 110) });
    }
  }
  return found;
}

function closingParen(text, start) {
  let depth = 1;
  let quote = null;
  for (let index = start; index < text.length; index++) {
    const character = text[index];
    if (character === '\\') index++;
    else if (quote) quote = character === quote ? null : quote;
    else if (character === '"' || character === "'" || character === '`') quote = character;
    else if (character === '(') depth++;
    else if (character === ')' && --depth === 0) return index;
  }
  return text.length;
}

function versionOf(manifest, name) {
  return manifest.dependencies?.[name] ?? manifest.devDependencies?.[name] ?? manifest.peerDependencies?.[name] ?? null;
}

/** Monorepos often keep versions in the root package.json only. */
function inherited(owner, name) {
  let folder = owner.folder;
  for (;;) {
    const version = versionOf(readJson(join(folder, 'package.json')), name);
    if (version) return version;
    if (folder === root || dirname(folder) === folder) return null;
    folder = dirname(folder);
  }
}

function report(where, status, check, detail, places = []) {
  findings.push({ where, status, check, detail, count: places.length, places: places.slice(0, MAX_PLACES).map(({ file, line, text }) => ({ file, line, text })) });
}

const major = (version) => Number(/\d+/.exec(version ?? '')?.[0] ?? NaN);

function auditServer(owner, files, where) {
  const nest = inherited(owner, '@nestjs/core');
  report(where, major(nest) >= 10 ? 'OK' : 'FIX', 'nest-version', `Nest ${nest}. postcard-common needs 10 or newer.`);

  const installed = inherited(owner, 'postcard-common');
  const module = find(files, /PostcardLoggerModule\s*\.\s*forRoot\(/);
  report(where, installed ? 'OK' : 'FIX', 'package', installed ? `postcard-common ${installed} is installed` : 'postcard-common is not installed');
  report(where, module.length === 1 ? 'OK' : 'FIX', 'logger-module', module.length === 1 ? 'PostcardLoggerModule is set up' : module.length ? 'PostcardLoggerModule.forRoot is called more than once' : 'PostcardLoggerModule is not set up', module);
  if (module.length) {
    const used = find(files, /useLogger\(\s*\w+\.get\(\s*\w+/);
    report(where, used.length ? 'OK' : 'FIX', 'nest-logs', used.length ? "Nest's own logs go through a logger from the injector: check it's PostcardLogger" : "main.ts doesn't call app.useLogger(app.get(PostcardLogger)), so Nest's own errors aren't in the Tavor shape", used);
  }

  const oldLoggers = find(files, /\b(?:winston\s*\.\s*)?createLogger\s*\(|\becsFormat\s*\(|class\s+\w*Logger\w*[^{]*\{/, (match) => !/PostcardLogger/.test(match[0]));
  report(where, oldLoggers.length ? (module.length ? 'FIX' : 'LOOK') : 'OK', 'own-logger', oldLoggers.length ? 'The app has its own logger. After connecting, only PostcardLogger should write lines' : 'No other logger found', oldLoggers);

  const environments = find(files, /process\.env(?:\.|\[['"])(?:ENVIRONMENT|ENV|APP_ENV|DEPLOY_ENV|NODE_ENV)\b/);
  report(where, 'LOOK', 'environment', environments.length ? 'Check which of these gives the real environment name, and pass that to forRoot' : 'No environment variable found: find out how the app knows its environment', environments);

  const problems = calls(files, /\b\w*[lL]og(?:ger)?\w*\s*\??\.\s*(?:error|warn|fatal)\s*\(/g).filter((call) => !/^\s*$/.test(call.args));
  const messageOnly = problems.filter((call) => /\b(e|err|error|ex|exception|reason|cause)\??\.(message|toString\(\))/.test(call.args) && !/(?:,|\(|^)\s*(e|err|error|ex|exception|reason|cause)(?:\s+as\s+\w+)?\s*(?:,|$)/.test(call.args));
  report(where, messageOnly.length ? 'FIX' : 'OK', 'error-object', messageOnly.length ? 'These log an error\'s message but not the Error itself, so the stack is lost' : 'Logged errors include the Error itself', messageOnly);
  const interpolated = problems.filter((call) => /^\s*`[^`]*\$\{/.test(call.args));
  report(where, interpolated.length ? 'FIX' : 'OK', 'message-template', interpolated.length ? 'These put values into the message. With {placeholders} and an object, repeats group exactly' : 'No warnings or errors with values built into the message', interpolated);
  const objects = problems.filter((call) => /^\s*\{/.test(call.args));
  if (objects.length) report(where, 'FIX', 'object-message', 'These pass an object as the message. The message should be text and the object the second argument', objects);

  const filters = find(files, /@Catch\s*\([^)]*\)/).filter((place) => files.find((file) => file.name === place.file)?.text.match(/\.\s*(error|warn)\s*\(/));
  const interceptors = find(files, /catchError\s*\(|\btap\s*\(\s*\{[^}]*error/).filter((place) => files.find((file) => file.name === place.file)?.text.match(/NestInterceptor[\s\S]*\.\s*(error|warn)\s*\(|\.\s*(error|warn)\s*\([\s\S]*NestInterceptor/));
  const loggingPlaces = [...filters, ...interceptors];
  const total = loggingPlaces.length + (module.length && !find(files, /catchErrors\s*:\s*false/).length ? 1 : 0);
  report(where, total > 1 ? 'FIX' : loggingPlaces.length ? 'LOOK' : 'OK', 'logged-once', total > 1 ? 'More than one place logs a failed request (PostcardLoggerModule counts as one), so it is probably logged twice' : loggingPlaces.length ? 'One place logs failed requests. When connecting, keep either it or PostcardLoggerModule\'s filter' : 'Nothing of the app\'s own logs failed requests', loggingPlaces);

  // Balanced braces, one level of nesting: enough for a catch block that logs and rethrows.
  const rethrown = find(files, /catch\s*\([^)]*\)\s*\{(?:[^{}]|\{[^{}]*\})*\}/).filter((place) => {
    const block = files.find((file) => file.name === place.file).text.split('\n').slice(place.line - 1).join('\n').match(/catch\s*\([^)]*\)\s*\{(?:[^{}]|\{[^{}]*\})*\}/)[0];
    return /[lL]og(?:ger)?\w*\s*\??\.\s*(?:error|warn)\s*\(/.test(block) && /\bthrow\b/.test(block);
  });
  if (rethrown.length) report(where, 'LOOK', 'log-and-rethrow', 'These log an error and throw it on. It is logged twice unless the Error itself is passed to PostcardLogger', rethrown);

  const monitored = find(files, /@AppMonitored\s*\(/);
  const unmonitored = files.filter((file) => /@Controller\s*\(/.test(file.text) && !/@AppMonitored\s*\(/.test(file.text)).map((file) => ({ file: file.name, line: file.text.slice(0, file.text.search(/@Controller\s*\(/)).split('\n').length, text: '@Controller without @AppMonitored' }));
  report(where, !monitored.length ? 'FIX' : unmonitored.length ? 'LOOK' : 'OK', 'monitoring', monitored.length ? `${monitored.length} @AppMonitored operations.${unmonitored.length ? ' These controllers have none: fine if the services they call do' : ''}` : 'Nothing is timed with @AppMonitored', monitored.length ? unmonitored : []);

  const switches = find(files, /LOGS_ENABLED/);
  if (switches.length) report(where, 'LOOK', 'logs-switch', 'Logs can be switched off with LOGS_ENABLED: make sure it is on in every environment, and pass it as `enabled`', switches);
  const raw = find(files, /\bconsole\s*\.\s*(log|error|warn|info|debug)\s*\(/);
  report(where, raw.length ? 'LOOK' : 'OK', 'console', raw.length ? 'These write plain text, which reaches Elasticsearch without any fields' : 'No console calls', raw);
  const swallowed = find(files, /catch\s*(?:\([^)]*\))?\s*\{\s*\}|\.catch\(\s*\(\s*\w*\s*\)\s*=>\s*(?:\{\s*\}|null|undefined)\s*\)/);
  report(where, swallowed.length ? 'LOOK' : 'OK', 'swallowed', swallowed.length ? 'These hide errors completely' : 'No empty catch blocks', swallowed);
  const tracing = Object.keys({ ...owner.manifest.dependencies, ...readJson(join(root, 'package.json')).dependencies }).filter((name) => name.startsWith('@opentelemetry/'));
  report(where, tracing.length ? 'OK' : 'LOOK', 'tracing', tracing.length ? `OpenTelemetry is installed (${tracing.length} packages), so lines get trace ids` : 'No OpenTelemetry packages in package.json: lines will have no trace id, unless tracing is injected when the app is deployed');
}

function auditClient(owner, files, where) {
  const angular = inherited(owner, '@angular/core');
  report(where, major(angular) >= 19 ? 'OK' : 'FIX', 'angular-version', `Angular ${angular}. postcard-common needs 19 or newer.`);
  const installed = inherited(owner, 'postcard-common');
  report(where, installed ? 'OK' : 'FIX', 'package', installed ? `postcard-common ${installed} is installed` : 'postcard-common is not installed');

  const provided = find(files, /providePostcard\s*\(/);
  report(where, provided.length === 1 ? 'OK' : 'FIX', 'setup', provided.length ? 'providePostcard is called' : 'providePostcard is not called: browser errors never reach Elasticsearch', provided);
  const interceptor = find(files, /withInterceptors\s*\(\s*\[[^\]]*postcardInterceptor/);
  report(where, interceptor.length ? 'OK' : 'FIX', 'interceptor', interceptor.length ? 'postcardInterceptor is registered' : 'postcardInterceptor is not registered: failed requests are not reported', interceptor);
  const widget = find(files, /<postcard-feedback-widget\b/);
  report(where, widget.length === 1 ? 'OK' : 'FIX', 'widget', widget.length > 1 ? 'The feedback widget is on the page more than once' : widget.length ? 'The feedback widget is there' : 'No feedback widget', widget);

  const handlers = find(files, /extends\s+ErrorHandler|provide\s*:\s*ErrorHandler/);
  report(where, handlers.length ? 'LOOK' : 'OK', 'error-handler', handlers.length ? 'The app has its own ErrorHandler. Only one can be active: see the connect skill' : 'No ErrorHandler of its own', handlers);
  const services = find(files, /class\s+\w*(?:Monitor|Monitoring)\w*[^{]*\{/);
  if (services.length) report(where, 'LOOK', 'monitoring-service', 'The service that sends events today. PostcardMonitor replaces it and has the same sendLog', services);
  const sent = calls(files, /\.\s*sendLog\s*\(/g);
  report(where, 'LOOK', 'events', sent.length ? `${sent.length} sendLog calls: they keep working` : 'No sendLog calls: nothing records what people do in the app', sent);
  const dropped = find(files, /\bother\s*:/, (_match, file) => /sendLog|UserMonitoring|api\/event/.test(file.text));
  if (dropped.length) report(where, 'FIX', 'dropped-fields', 'The user-monitor service silently drops `other`. Put these inside `data`', dropped);
  const loose = find(files, /\bfetch\s*\(|new\s+(?:XMLHttpRequest|WebSocket|EventSource)\b|\bio\s*\(/);
  report(where, loose.length ? 'LOOK' : 'OK', 'other-requests', loose.length ? "These don't go through HttpClient, so the interceptor doesn't see them fail" : 'Every request goes through HttpClient', loose);
  const swallowed = find(files, /catchError\s*\(\s*\(\s*\w*\s*\)\s*=>\s*(?:of|EMPTY|NEVER)\b|catch\s*(?:\([^)]*\))?\s*\{\s*\}/);
  report(where, swallowed.length ? 'LOOK' : 'OK', 'swallowed', swallowed.length ? 'These hide errors from the ErrorHandler' : 'No hidden errors found', swallowed);
}

walk(root, null);
for (const owner of packages) {
  const isServerFile = (file) => /@nestjs\//.test(file.text);
  const isClientFile = (file) => file.name.endsWith('.html') || /@angular\//.test(file.text);
  const [hasServer, hasClient] = [owner.files.some(isServerFile), owner.files.some(isClientFile)];
  const name = relative(root, owner.folder).replaceAll('\\', '/') || owner.manifest.name || '.';
  // One package.json for both sides: helper files that import neither are checked with the server.
  if (hasServer) auditServer(owner, hasClient ? owner.files.filter((file) => !isClientFile(file)) : owner.files, `${name} (server)`);
  if (hasClient) auditClient(owner, hasServer ? owner.files.filter((file) => !isServerFile(file)) : owner.files, `${name} (client)`);
}

if (args.includes('--json')) {
  console.log(JSON.stringify(findings, null, 2));
} else if (!findings.length) {
  console.log(`No Nest or Angular code found under ${root}`);
} else {
  let where = null;
  for (const finding of [...findings].sort((a, b) => a.where.localeCompare(b.where))) {
    if (finding.where !== where) console.log(`\n== ${(where = finding.where)} ==`);
    console.log(`${finding.status.padEnd(4)} ${finding.check}: ${finding.detail}${finding.count > 1 && finding.status !== 'OK' ? ` (${finding.count})` : ''}`);
    if (finding.status !== 'OK') {
      for (const place of finding.places) console.log(`       ${place.file}:${place.line}  ${place.text}`);
      if (finding.count > MAX_PLACES) console.log(`       … and ${finding.count - MAX_PLACES} more`);
    }
  }
}
