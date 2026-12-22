// Serves the built demo and stands in for Postcard and the user-monitor service: GET /__events lists what that received, GET /__feedback the feedback.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const root = join(import.meta.dirname, 'dist', 'browser');
const events = [];
const feedback = [];
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.map': 'application/json', '.svg': 'image/svg+xml' };

createServer(async (request, response) => {
  const path = request.url.split('?')[0];
  if (request.method === 'POST' && path === '/api/event') {
    let body = '';
    for await (const chunk of request) body += chunk;
    events.push(JSON.parse(body));
    return response.writeHead(201).end();
  }
  if (request.method === 'POST' && path === '/api/feedback') {
    let body = '';
    for await (const chunk of request) body += chunk;
    feedback.push(JSON.parse(body));
    return response.writeHead(201, { 'content-type': 'application/json' }).end(JSON.stringify({ issueKey: 'DEMO-1' }));
  }
  if (path === '/__feedback') return response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(feedback));
  if (path === '/__events') return response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(events));
  if (path === '/api/ok') return response.writeHead(200, { 'content-type': 'application/json' }).end('{}');
  if (path.startsWith('/api/')) return response.writeHead(504, 'Gateway Timeout').end();
  const file = extname(path) ? join(root, path) : join(root, 'index.html');
  const content = await readFile(file).catch(() => null);
  if (!content) return response.writeHead(404).end();
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(content);
}).listen(Number(process.env.PORT ?? 4400), '127.0.0.1');
