// SPDX-License-Identifier: MIT
/**
 * `adminium-app serve-demo --base /demo/<repo>/app/ --port <n>`: the demo build,
 * served as the website frames it.
 *
 * `dist/` (or `--root`) at `--base`; every path under it that names no file is
 * answered with `index.html` (the app's own router reads the rest), a path with
 * an extension that is not there is a 404, and nothing else is served. No proxy,
 * no API: the demo lives in the page. The port may also come as the first
 * argument or `VISUAL_PORT`, as the visual tests start it.
 */
import { createReadStream, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

import { CliError, parseFlags, type CliIo } from './io.js';

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.txt': 'text/plain; charset=utf-8',
};

function file(path: string): string | null {
  try {
    return statSync(path).isFile() ? path : null;
  } catch {
    return null;
  }
}

/** The demo server, not yet listening. */
export function demoServer({ root, base }: { root: string; base: string }): Server {
  return createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (!url.pathname.startsWith(base)) {
      res.writeHead(404).end();
      return;
    }
    let rel: string;
    try {
      rel = normalize(decodeURIComponent(url.pathname.slice(base.length))).replace(/^(\.\.[/\\])+/, '');
    } catch {
      res.writeHead(400).end();
      return;
    }
    const target = rel === '' || rel === '.' ? null : resolve(root, rel);
    // Nothing outside the build is ever served, whatever the path says.
    if (target !== null && target !== root && !target.startsWith(`${root}${sep}`)) {
      res.writeHead(404).end();
      return;
    }
    const asked = target === null ? null : file(target);
    // A path with an extension that is not there is a missing file, not a screen.
    if (asked === null && extname(rel) !== '') {
      res.writeHead(404).end();
      return;
    }
    const path = asked ?? join(root, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    createReadStream(path).pipe(res);
  });
}

export async function serveDemo(args: readonly string[], io: CliIo): Promise<number> {
  const { flags, rest } = parseFlags(args, { values: ['--base', '--port', '--root', '--host'] });
  if (rest.length > 1) throw new CliError(`unknown argument(s): ${rest.slice(1).join(' ')}`);
  const base = flags['--base'];
  if (typeof base !== 'string' || !base.startsWith('/') || !base.endsWith('/')) {
    throw new CliError('serve-demo needs --base, the path the website frames the demo at, starting and ending with / (/demo/<repo>/app/)');
  }
  const portText = typeof flags['--port'] === 'string' ? flags['--port'] : (rest[0] ?? io.env['VISUAL_PORT']);
  const port = Number(portText);
  if (portText === undefined || !Number.isInteger(port) || port < 0 || port > 65535) {
    throw new CliError('serve-demo needs --port, a port number');
  }
  const root = resolve(io.cwd, typeof flags['--root'] === 'string' ? flags['--root'] : 'dist');
  const host = typeof flags['--host'] === 'string' ? flags['--host'] : '127.0.0.1';
  const server = demoServer({ root, base });
  await new Promise<void>((done, fail) => {
    server.once('error', fail);
    server.listen(port, host, () => {
      done();
    });
  });
  const address = server.address();
  const listening = typeof address === 'object' && address !== null ? address.port : port;
  io.out(`demo build on http://${host}:${String(listening)}${base}`);
  io.onListening?.(server);
  return 0;
}
