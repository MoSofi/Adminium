// SPDX-License-Identifier: MIT
/**
 * The commands as the bin runs them: the words command over an app's own
 * config, the demo server, the release checks that need no bucket, and the
 * usage, version and refusals.
 */
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { main, version } from '../../src/cli/index.js';
import { parseFlags, processIo, type CliIo } from '../../src/cli/io.js';
import { demoServer } from '../../src/cli/serve-demo.js';
import { REGISTRY, fakeNetwork } from './fake-network.js';

const temps: string[] = [];
const servers: Server[] = [];
afterAll(async () => {
  for (const server of servers) await new Promise((done) => server.close(done));
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

function tree(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'commands-'));
  temps.push(dir);
  for (const [path, text] of Object.entries(files)) {
    const file = join(dir, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, text);
  }
  return dir;
}

async function run(args: string[], io: Partial<CliIo> = {}): Promise<{ code: number; out: string[]; err: string[] }> {
  const out: string[] = [];
  const err: string[] = [];
  const code = await main(args, { out: (line) => out.push(line), err: (line) => err.push(line), ...io });
  return { code, out, err };
}

describe('the bin', () => {
  it('prints its usage, its version, and refuses a command it does not know', async () => {
    expect(await run([])).toMatchObject({ code: 1, err: [expect.stringContaining('usage: adminium-app') as unknown] });
    expect(await run(['--help'])).toMatchObject({ code: 0, out: [expect.stringContaining('serve-demo --base') as unknown] });
    const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };
    expect(version()).toBe(pkg.version);
    expect(await run(['--version'])).toEqual({ code: 0, out: [pkg.version], err: [] });
    expect(await run(['check-manifest'])).toMatchObject({ code: 1, err: [expect.stringContaining('unknown command "check-manifest"') as unknown] });
  });

  it('reads flags as `--name value` and `--name=value`, and refuses one with no value', () => {
    expect(parseFlags(['--port=4', '--base', '/a/', 'x'], { values: ['--port', '--base'] })).toEqual({ flags: { '--port': '4', '--base': '/a/' }, rest: ['x'] });
    expect(() => parseFlags(['--port'], { values: ['--port'] })).toThrow('--port needs a value');
    expect(() => parseFlags(['--port', '--base'], { values: ['--port', '--base'] })).toThrow('--port needs a value');
    expect(() => parseFlags(['--check=yes'], { booleans: ['--check'] })).toThrow('--check takes no value');
  });

  it("runs on the process's own folder and streams by default", () => {
    const io = processIo();
    expect(io.cwd).toBe(process.cwd());
    expect(io.exec('node', ['-e', 'process.stdout.write("hi")'], { cwd: io.cwd })).toBe('hi');
  });
});

describe('adminium-app words', () => {
  const CONFIG = `export default { plural: 'pipe', scan: { root: 'src' }, sides: { customer: ['src/shop/'], staff: ['src/desk/'] } };\n`;
  const FOLDER = {
    'translations/index.json': JSON.stringify({ format: 'adminium-translations/1', english: 'en-US', languages: ['en-US'], partial: [], parts: ['shared'], plural: 'pipe', locked: [], sensitive: [], accessibleNames: [] }),
    'translations/shared/en-US.json': JSON.stringify({ 'shop.title': 'Shop' }),
    'src/shop/Page.tsx': 't("shop.title");\n',
  };

  it("files the app's words from its own config, then finds them in order", async () => {
    const dir = tree({ 'scripts/words/config.mjs': CONFIG, ...FOLDER });
    expect(await run(['words', '--check'], { cwd: dir })).toMatchObject({ code: 1, err: [expect.stringContaining('translations/customer/en-US.json') as unknown] });
    expect(await run(['words'], { cwd: dir })).toEqual({ code: 0, out: ['translations/ written from itself: customer 1 English word(s).'], err: [] });
    expect(await run(['words', '--check'], { cwd: dir })).toEqual({ code: 0, out: ['translations/ is in order.'], err: [] });
  });

  it('takes another config, and refuses a missing one, one with no default, and an argument it does not know', async () => {
    const dir = tree({ 'words.config.mjs': CONFIG, 'empty.mjs': 'export const x = 1;\n', ...FOLDER });
    expect((await run(['words', '--config', 'words.config.mjs'], { cwd: dir })).code).toBe(0);
    expect((await run(['words'], { cwd: dir })).err[0]).toContain('no words config at');
    expect((await run(['words', '--config', 'empty.mjs'], { cwd: dir })).err[0]).toContain('has no default export');
    expect((await run(['words', 'now'], { cwd: dir })).err[0]).toContain('unknown argument(s): now');
  });
});

describe('adminium-app serve-demo', () => {
  const dir = tree({ 'dist/index.html': '<p>demo</p>', 'dist/assets/app.js': 'x', 'dist/notes.bin': 'b', 'secret.txt': 'no' });

  async function started(args: string[]): Promise<{ origin: string; out: string[] }> {
    let server: Server | undefined;
    const { code, out } = await run(['serve-demo', ...args], { cwd: dir, env: {}, onListening: (s) => (server = s) });
    expect(code).toBe(0);
    if (server === undefined) throw new Error('no server');
    servers.push(server);
    const address = server.address();
    return { origin: `http://127.0.0.1:${String(typeof address === 'object' && address !== null ? address.port : 0)}`, out };
  }

  it('serves the build at the base, the page for a screen path, and nothing else', async () => {
    const { origin, out } = await started(['--base', '/demo/shop/app/', '--port', '0']);
    expect(out[0]).toMatch(/^demo build on http:\/\/127\.0\.0\.1:\d+\/demo\/shop\/app\/$/);
    const get = async (path: string): Promise<[number, string, string | null]> => {
      const res = await fetch(`${origin}${path}`);
      return [res.status, await res.text(), res.headers.get('content-type')];
    };
    expect(await get('/demo/shop/app/')).toEqual([200, '<p>demo</p>', 'text/html; charset=utf-8']);
    expect(await get('/demo/shop/app/orders/12')).toEqual([200, '<p>demo</p>', 'text/html; charset=utf-8']);
    expect(await get('/demo/shop/app/assets/app.js')).toEqual([200, 'x', 'text/javascript; charset=utf-8']);
    expect(await get('/demo/shop/app/notes.bin')).toEqual([200, 'b', 'application/octet-stream']);
    expect((await get('/demo/shop/app/assets/missing.js'))[0]).toBe(404);
    expect((await get('/elsewhere'))[0]).toBe(404);
    expect((await get('/demo/shop/app/%2e%2e/secret.txt'))[0]).toBe(404);
    expect((await get('/demo/shop/app/%E0%A4%A'))[0]).toBe(400);
  });

  it('follows no link out of the build, and answers 404 when there is no build at all', async () => {
    symlinkSync(join(dir, 'secret.txt'), join(dir, 'dist', 'linked.txt'));
    const { origin } = await started(['--base', '/l/', '--port', '0']);
    expect((await fetch(`${origin}/l/linked.txt`)).status).toBe(404);
    const empty = mkdtempSync(join(tmpdir(), 'app-kit-nobuild-'));
    const bare = demoServer({ root: join(empty, 'dist'), base: '/n/' });
    await new Promise<void>((done) => bare.listen(0, '127.0.0.1', done));
    servers.push(bare);
    const address = bare.address();
    const at = `http://127.0.0.1:${String(typeof address === 'object' && address !== null ? address.port : 0)}/n/`;
    expect((await fetch(at)).status).toBe(404);
    expect((await fetch(`${at}orders/1`)).status).toBe(404);
    rmSync(empty, { recursive: true, force: true });
  });

  it('takes the port as the first argument, and a root and host of its own', async () => {
    const { out } = await started(['0', '--base', '/b/', '--root', 'dist', '--host', '127.0.0.1']);
    expect(out[0]).toContain('/b/');
  });

  it('refuses a base that is not a framed path, a port that is not one, and a second argument', async () => {
    expect((await run(['serve-demo', '--port', '1'], { cwd: dir, env: {} })).err[0]).toContain('serve-demo needs --base');
    expect((await run(['serve-demo', '--base', 'demo/'], { cwd: dir, env: {} })).err[0]).toContain('serve-demo needs --base');
    expect((await run(['serve-demo', '--base', '/a/'], { cwd: dir, env: {} })).err[0]).toContain('serve-demo needs --port');
    expect((await run(['serve-demo', '--base', '/a/', '--port', 'x'], { cwd: dir, env: {} })).err[0]).toContain('needs --port');
    expect((await run(['serve-demo', '1', '2', '--base', '/a/'], { cwd: dir, env: {} })).err[0]).toContain('unknown argument(s): 2');
  });

  it('reads the port from VISUAL_PORT, and says when it cannot listen', async () => {
    const taken = demoServer({ root: join(dir, 'dist'), base: '/a/' });
    await new Promise<void>((done) => taken.listen(0, '127.0.0.1', done));
    servers.push(taken);
    const address = taken.address();
    const port = String(typeof address === 'object' && address !== null ? address.port : 0);
    const refused = await run(['serve-demo', '--base', '/a/'], { cwd: dir, env: { VISUAL_PORT: port } });
    expect(refused.code).toBe(1);
    expect(refused.err[0]).toContain('EADDRINUSE');
  });
});

describe('adminium-app r2', () => {
  const dir = tree({ 'manifest.json': JSON.stringify({ key: 'demo-app', version: '0.1.4', kind: 'app', compatibility: { minAdminiumVersion: '0.4.0-rc.5' } }) });
  const env = { ADMINIUM_RELEASE_TEST_REGISTRY: REGISTRY };

  it('names the newest Adminium, checks the floor and names the bucket path', async () => {
    const net = fakeNetwork();
    expect(await run(['r2', 'newest'], { cwd: dir, env, fetch: net.fetch })).toEqual({ code: 0, out: ['0.4.0-rc.5'], err: [] });
    expect(await run(['r2', 'floor'], { cwd: dir, env, fetch: net.fetch })).toEqual({ code: 0, out: ['demo-app@0.1.4 needs Adminium 0.4.0-rc.5; the newest published is 0.4.0-rc.5'], err: [] });
    expect(await run(['r2', 'object'], { cwd: dir, env })).toEqual({ code: 0, out: ['apps/demo-app/demo-app-0.1.4.tgz'], err: [] });
    const addOn = tree({ 'manifest.json': JSON.stringify({ key: 'invoices', version: '1.0.0', kind: 'add-on' }) });
    expect((await run(['r2', 'object'], { cwd: addOn, env })).out).toEqual(['add-ons/invoices/invoices-1.0.0.tgz']);
  });

  it('refuses a floor no published Adminium meets, a missing manifest and an unknown check', async () => {
    const net = fakeNetwork();
    net.tags = { latest: '0.3.99' };
    expect((await run(['r2', 'floor'], { cwd: dir, env, fetch: net.fetch })).err[0]).toContain('claims it needs Adminium 0.4.0-rc.5');
    expect((await run(['r2', 'floor'], { cwd: tree({}), env, fetch: net.fetch })).err[0]).toContain('no manifest.json');
    expect((await run(['r2'], { cwd: dir, env })).err[0]).toBe('adminium-app r2: r2 takes newest, floor or object');
    expect((await run(['r2', 'upload'], { cwd: dir, env })).err[0]).toContain('not "upload"');
    expect((await run(['r2', 'newest', 'now'], { cwd: dir, env })).err[0]).toContain('unknown argument(s): now');
  });

  it('runs publish through the bin, and refuses a non-error throw by its text', async () => {
    expect((await run(['publish', '--dry-run'], { cwd: tree({}), env })).err[0]).toContain('adminium-app publish: no manifest.json');
    expect((await run(['r2', 'newest'], { cwd: dir, env, fetch: () => Promise.reject('down') })).err[0]).toContain('down');
  });
});
