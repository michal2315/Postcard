// Serves the built demo and stands in for the user-monitor service: GET /__events lists what it received.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const root = join(import.meta.dirname, 'dist', 'browser');
const events = [];
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.map': 'application/json' };

createServer(async (request, response) => {
  const path = request.url.split('?')[0];
  if (request.method === 'POST' && path === '/api/event') {
    let body = '';
    for await (const chunk of request) body += chunk;
    events.push(JSON.parse(body));
    return response.writeHead(201).end();
  }
  if (path === '/__events') return response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(events));
  if (path === '/api/ok') return response.writeHead(200, { 'content-type': 'application/json' }).end('{}');
  if (path.startsWith('/api/')) return response.writeHead(504, 'Gateway Timeout').end();
  const file = extname(path) ? join(root, path) : join(root, 'index.html');
  const content = await readFile(file).catch(() => null);
  if (!content) return response.writeHead(404).end();
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(content);
}).listen(Number(process.env.PORT ?? 4400), '127.0.0.1');
