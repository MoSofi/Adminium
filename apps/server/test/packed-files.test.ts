// SPDX-License-Identifier: MIT
/**
 * An app side's scripts, styles and words leave packed (`apps/packed-files.ts`):
 * the same bytes once unpacked, on every address the side has, with the length
 * and the `Vary` a cache on the way needs; and nothing this server writes for
 * one person or one request is ever packed.
 */
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildServer, type AdminiumServer } from '../src/app.js';
import { createPackedFiles, encodingFor, PACKED_DIR, REST_MS, type PackedFiles } from '../src/apps/packed-files.js';
import { discoverSurfaces, type HostedSurface } from '../src/cli/surfaces-root.js';
import { makeEnv } from './helpers.js';

const SCRIPT = `${'export const greeting = "Good morning, and welcome back.";\n'.repeat(400)}`;
const STYLE = `${'.card { color: var(--ink); padding: 12px }\n'.repeat(200)}`;
const WORDS = JSON.stringify(Object.fromEntries(Array.from({ length: 200 }, (_, at) => [`word.${String(at)}`, `The word number ${String(at)}`])));
const BASE = '/apps/clients/customer';
const BROWSER = { 'accept-encoding': 'gzip, deflate, br, zstd' };

let root: string;
let side: string;
let data: string;
let surfaces: HostedSurface[];
let packed: PackedFiles;
let app: AdminiumServer | undefined;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'adminium-packed-'));
  data = join(root, 'data');
  side = join(root, 'surfaces', 'clients', 'customer');
  await mkdir(join(side, 'assets'), { recursive: true });
  await mkdir(join(root, 'surfaces', 'clients', 'staff', 'assets'), { recursive: true });
  const files: [string, string | Buffer][] = [
    ['index.html', `<!doctype html><html><head></head><body>${'<p>hello</p>'.repeat(300)}</body></html>`],
    ['surface-config.json', WORDS],
    ['assets/app.js', SCRIPT],
    ['assets/app.css', STYLE],
    ['assets/en-US.json', WORDS],
    ['assets/small.js', 'export {};'],
    // Its own format packed it already.
    ['assets/photo.webp', Buffer.alloc(4_000)],
  ];
  for (const [name, body] of files) await writeFile(join(side, name), body);
  await writeFile(join(root, 'surfaces', 'clients', 'staff', 'index.html'), '<!doctype html><html><body>staff</body></html>');
  await writeFile(join(root, 'surfaces', 'clients', 'staff', 'assets', 'staff.js'), SCRIPT);
  surfaces = discoverSurfaces(join(root, 'surfaces'));
  packed = createPackedFiles({ dataDir: data });
});
afterEach(async () => {
  await app?.close();
  app = undefined;
  await packed.close();
  await rm(root, { recursive: true, force: true });
});

const serve = async (): Promise<AdminiumServer> => (app = await buildServer({ env: makeEnv(), logger: false, surfaces, packedFiles: packed }));
const prepared = async (): Promise<AdminiumServer> => {
  await packed.prepare(surfaces.map((one) => one.root));
  return serve();
};
const kept = async (): Promise<string[]> => (await readdir(join(data, PACKED_DIR)).catch(() => [] as string[])).sort();

describe('an app’s own files, packed', () => {
  it('sends a script, a style and the words to whoever takes them packed, the same once unpacked', async () => {
    const server = await prepared();
    for (const [name, body, type] of [
      ['app.js', SCRIPT, /^application\/javascript/],
      ['app.css', STYLE, /^text\/css/],
      ['en-US.json', WORDS, /^application\/json/],
    ] as const) {
      const url = `${BASE}/assets/${name}`;
      const plain = await server.inject({ url });
      expect(plain.statusCode).toBe(200);
      expect(plain.body).toBe(body);
      expect(plain.headers['content-encoding']).toBeUndefined();
      expect(plain.headers['vary']).toMatch(/accept-encoding/i);

      for (const [accepts, encoding, unpack] of [
        [BROWSER['accept-encoding'], 'br', brotliDecompressSync],
        ['gzip', 'gzip', gunzipSync],
      ] as const) {
        const sent = await server.inject({ url, headers: { 'accept-encoding': accepts } });
        expect(sent.statusCode).toBe(200);
        expect(sent.headers['content-encoding']).toBe(encoding);
        expect(sent.headers['content-type']).toMatch(type);
        expect(sent.headers['content-type']).toBe(plain.headers['content-type']);
        expect(sent.headers['vary']).toMatch(/accept-encoding/i);
        expect(Number(sent.headers['content-length'])).toBe(sent.rawPayload.length);
        expect(sent.rawPayload.length).toBeLessThan(body.length / 3);
        expect(unpack(sent.rawPayload).toString('utf8')).toBe(body);
        // Two answers, two marks: a cache never takes one for the other.
        expect(sent.headers['etag']).not.toBe(plain.headers['etag']);
        const again = await server.inject({ url, headers: { 'accept-encoding': accepts, 'if-none-match': String(sent.headers['etag']) } });
        expect(again.statusCode).toBe(304);
        const head = await server.inject({ method: 'HEAD', url, headers: { 'accept-encoding': accepts } });
        expect([head.statusCode, head.headers['content-length'], head.headers['content-encoding'], head.rawPayload.length]).toEqual([200, sent.headers['content-length'], encoding, 0]);
      }
      // Whoever says no to it gets the file itself, and so does whoever asks for a part.
      expect((await server.inject({ url, headers: { 'accept-encoding': 'br;q=0, gzip;q=0' } })).body).toBe(body);
      const part = await server.inject({ url, headers: { ...BROWSER, range: 'bytes=0-9' } });
      expect([part.statusCode, part.headers['content-encoding'], part.body]).toEqual([206, undefined, body.slice(0, 10)]);
    }
  });

  it('never packs what is written for one request, nor what gains nothing', async () => {
    const server = await prepared();
    for (const path of ['/', '/index.html', '/orders/42', '/surface-config.json', '/surface-config%2ejson', '/assets/photo.webp', '/assets/small.js', '/assets/none.js']) {
      const sent = await server.inject({ url: `${BASE}${path}`, headers: { ...BROWSER, accept: 'text/html' } });
      expect(sent.headers['content-encoding'], path).toBeUndefined();
    }
    const api = await server.inject({ url: '/api/v1/health', headers: BROWSER });
    expect(api.headers['content-encoding']).toBeUndefined();
    // Three files, each both ways, and the staff side's script, which is the same bytes as the customer's.
    expect(await kept()).toHaveLength(6);
    expect((await kept()).every((name) => /^[0-9a-f]{64}\.(?:br|gzip)$/.test(name))).toBe(true);
  });

  it('asks who it is first: a staff side’s script goes to nobody signed out', async () => {
    const server = await prepared();
    const sent = await server.inject({ url: '/apps/clients/staff/assets/staff.js', headers: BROWSER });
    expect(sent.statusCode).toBe(401);
    expect(sent.headers['content-encoding']).toBeUndefined();
  });

  it('sends a file as it is until it is packed, and packs it because it was asked for', async () => {
    const server = await serve();
    const url = `${BASE}/assets/app.js`;
    const first = await server.inject({ url, headers: BROWSER });
    expect([first.statusCode, first.headers['content-encoding'], first.body]).toEqual([200, undefined, SCRIPT]);
    expect(first.headers['vary']).toMatch(/accept-encoding/i);
    await vi.waitFor(async () => expect((await server.inject({ url, headers: BROWSER })).headers['content-encoding']).toBe('br'), { timeout: 20_000 });
  });

  it('a file built anew is never answered with the old one', async () => {
    const server = await prepared();
    const url = `${BASE}/assets/app.js`;
    const next = SCRIPT.replaceAll('morning', 'evening');
    await writeFile(join(side, 'assets', 'app.js'), next);
    await utimes(join(side, 'assets', 'app.js'), new Date(), new Date(Date.now() + 5_000));
    expect((await server.inject({ url, headers: BROWSER })).body).toBe(next);
    await vi.waitFor(async () => {
      const sent = await server.inject({ url, headers: BROWSER });
      expect(sent.headers['content-encoding']).toBe('br');
      expect(brotliDecompressSync(sent.rawPayload).toString('utf8')).toBe(next);
    }, { timeout: 20_000 });
  });

  it('nor is one of the same length that a build gave the same time', async () => {
    const server = await prepared();
    const path = join(side, 'assets', 'app.js');
    const url = `${BASE}/assets/app.js`;
    const fixed = new Date(1_000_000_000);
    await utimes(path, fixed, fixed);
    await vi.waitFor(async () => expect((await server.inject({ url, headers: BROWSER })).headers['content-encoding']).toBe('br'), { timeout: 20_000 });
    const next = SCRIPT.replaceAll('morning', 'evening');
    expect(next.length).toBe(SCRIPT.length);
    await writeFile(path, next);
    await utimes(path, fixed, fixed);
    const sent = await server.inject({ url, headers: BROWSER });
    expect(sent.headers['content-encoding'] === 'br' ? brotliDecompressSync(sent.rawPayload).toString('utf8') : sent.body).toBe(next);
  });

  it('keeps the packed files over a restart, makes a spoiled one anew, and drops those of an app that left', async () => {
    const roots = surfaces.map((one) => one.root);
    await packed.prepare(roots);
    const names = await kept();
    const at = async (name: string) => (await stat(join(data, PACKED_DIR, name))).mtimeMs;
    for (const name of names) await utimes(join(data, PACKED_DIR, name), new Date(1_000_000), new Date(1_000_000));
    const spoiled = names[0]!;
    await writeFile(join(data, PACKED_DIR, spoiled), 'not packed at all');

    const next = createPackedFiles({ dataDir: data });
    await next.prepare(roots);
    expect(await kept()).toEqual(names);
    expect(await Promise.all(names.slice(1).map(at))).toEqual(names.slice(1).map(() => 1_000_000));
    expect((await readFile(join(data, PACKED_DIR, spoiled))).toString('utf8')).not.toBe('not packed at all');

    await next.prepare([]);
    expect(await kept()).toEqual([]);
    await next.close();
  });

  it('one cleared away is no broken page: the file itself goes, and it is packed again', async () => {
    const server = await prepared();
    await rm(join(data, PACKED_DIR), { recursive: true });
    const url = `${BASE}/assets/app.js`;
    expect((await server.inject({ url, headers: BROWSER })).body).toBe(SCRIPT);
    await vi.waitFor(async () => expect((await server.inject({ url, headers: BROWSER })).headers['content-encoding']).toBe('br'), { timeout: 20_000 });
  });

  it.skipIf(process.getuid?.() === 0)('a data folder that cannot be written packs nothing, says so once, and breaks nothing', async () => {
    await mkdir(data);
    await chmod(data, 0o500);
    const warn = vi.fn();
    packed = createPackedFiles({ dataDir: data, warn });
    const server = await prepared();
    expect((await server.inject({ url: `${BASE}/assets/app.js`, headers: BROWSER })).body).toBe(SCRIPT);
    expect(warn).toHaveBeenCalledTimes(1);
    await chmod(data, 0o700);
  });
});

describe('a disk that takes nothing', () => {
  it('is asked once, then left alone for a while, and used again after it', async () => {
    // A file stands where the folder belongs: nothing can be written, whoever runs this.
    await mkdir(data);
    await writeFile(join(data, PACKED_DIR), 'in the way');
    const warn = vi.fn();
    let at = 1_000_000;
    const own = createPackedFiles({ dataDir: data, warn, now: () => at });
    packed = own;
    const server = await prepared();
    const url = `${BASE}/assets/app.js`;
    const plain = async () => {
      const sent = await server.inject({ url, headers: BROWSER });
      expect([sent.statusCode, sent.headers['content-encoding'], sent.body]).toEqual([200, undefined, SCRIPT]);
    };
    await plain();
    // The disk has room again. Nothing is tried until the rest is over…
    await rm(join(data, PACKED_DIR));
    for (let ask = 0; ask < 5; ask += 1) await plain();
    await new Promise((done) => setTimeout(done, 300));
    expect(await kept()).toEqual([]);
    at += REST_MS;
    // …and then the first who asks has it packed.
    await vi.waitFor(async () => expect((await server.inject({ url, headers: BROWSER })).headers['content-encoding']).toBe('br'), { timeout: 20_000 });
    expect(warn).toHaveBeenCalledTimes(1);
    expect((await kept()).some((name) => name.startsWith('.'))).toBe(false);
  });
});

describe('what a reader takes', () => {
  const both = { br: 'x', gzip: 'x' };
  it.each([
    ['gzip, deflate, br', both, 'br'],
    ['GZIP', both, 'gzip'],
    ['br;q=0.5, gzip;q=0.9', both, 'gzip'],
    ['br;q=0, gzip', both, 'gzip'],
    ['br, gzip', { gzip: 'x' }, 'gzip'],
    ['br;q=nonsense', both, null],
    ['identity', both, null],
    ['*', both, null],
    ['', both, null],
    [undefined, both, null],
  ] as const)('%s', (accepts, there, expected) => expect(encodingFor(accepts, there)).toBe(expected));
});
