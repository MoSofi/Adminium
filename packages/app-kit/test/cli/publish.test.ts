// SPDX-License-Identifier: MIT
/**
 * `adminium-app publish` on an app written for the test, in its own git repo:
 * the real git, npm pack and tar, and a stand-in for the registry, the bucket
 * and the download host. What it must never do is pack a build that is not the
 * committed code, carry a file outside the surface set, or write a ledger row
 * for bytes the public host does not serve.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { processIo, type CliIo } from '../../src/cli/io.js';
import { publish, sourceLeftOut, sourceRootsOf, strippedPackageJson, withRelease } from '../../src/cli/publish.js';
import { fakeNetwork, releaseEnv, type FakeNetwork } from './fake-network.js';

const temps: string[] = [];
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8', stdio: 'pipe' });

function write(dir: string, files: Record<string, string>): void {
  for (const [path, text] of Object.entries(files)) {
    const file = join(dir, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, text);
  }
}

const MANIFEST = { key: 'demo-app', version: '0.1.4', kind: 'app', license: 'MIT', description: { fallback: 'A demo.' }, compatibility: { minAdminiumVersion: '0.4.0-rc.5' }, sampleData: { file: 'seeds/sample.json' } };

/** A committed app with a fresh build, ready to release. */
function appRepo(packSource: unknown = { also: ['vendor'] }, manifest: Record<string, unknown> = MANIFEST): string {
  const dir = mkdtempSync(join(tmpdir(), 'publish-'));
  temps.push(dir);
  write(dir, {
    '.gitignore': 'dist-surface/\n',
    'manifest.json': JSON.stringify(manifest),
    'package.json': JSON.stringify({ name: 'demo-app', private: true, scripts: { build: 'vite build' }, adminium: { packSource } }),
    'tsconfig.json': '{}',
    'tsconfig.e2e.json': '{}',
    'vite.config.ts': 'export default {};\n',
    'src/main.ts': 'export const x = 1;\n',
    'src/main.test.ts': 'test;\n',
    'src/testing/helper.ts': 'export {};\n',
    'src/.hidden': 'x\n',
    'src/run.sh': 'echo\n',
    'src/build.json': '{}\n',
    'src/nested/package.json': JSON.stringify({ name: 'inner', bin: { x: 'y' } }),
    'src/broken/package.json': 'not json',
    'vendor/lib.js': 'export {};\n',
    'seeds/sample.json': '[]\n',
    'translations/index.json': '{}\n',
    'translations/shared/en-US.json': '{}\n',
    'translations/status/de-DE.json': '{}\n',
    'README.md': '# Demo\n',
  });
  git(dir, 'init', '-q');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'the app');
  build(dir);
  return dir;
}

/** Builds the surfaces after the last commit, as a release workflow does. */
function build(dir: string, key = 'demo-app'): void {
  write(dir, { [`dist-surface/${key}/staff/index.html`]: '<p>staff</p>', [`dist-surface/${key}/staff/app.js`]: 'x', [`dist-surface/${key}/customer/index.html`]: '<p>customer</p>' });
  const later = new Date(Date.now() + 5000);
  for (const side of ['staff', 'customer']) utimesSync(join(dir, `dist-surface/${key}/${side}/index.html`), later, later);
}

function ioFor(cwd: string, net: FakeNetwork, env: Record<string, string> = releaseEnv({ GITHUB_REPOSITORY: 'Adminiumjs/demo-app' })): CliIo & { lines: string[] } {
  const lines: string[] = [];
  return { ...processIo(), cwd, env, fetch: net.fetch, out: (line) => lines.push(line), err: (line) => lines.push(line), lines };
}

describe('a dry run', () => {
  it('packs and X-rays the surfaces, the sample, the words and the source, and uploads nothing', async () => {
    const dir = appRepo();
    const net = fakeNetwork();
    const io = ioFor(dir, net, { ADMINIUM_RELEASE_TEST_REGISTRY: releaseEnv()['ADMINIUM_RELEASE_TEST_REGISTRY'] as string, GITHUB_REPOSITORY: 'Adminiumjs/demo-app' });
    expect(await publish(['--dry-run'], io)).toBe(0);
    const out = io.lines.join('\n');
    expect(out).toContain('demo-app@0.1.4 needs Adminium 0.4.0-rc.5; the newest published is 0.4.0-rc.5');
    expect(out).toContain('@adminiumjs/app-demo-app@0.1.4');
    expect(out).toContain('  sides:     staff, customer');
    expect(out).toContain('  sample:    seeds/sample.json');
    expect(out).toContain('  words:     translations/ (2 files)');
    expect(out).toMatch(/source: {4}6 files/);
    expect(out).toContain('left out: 1 × a package.json that does not read');
    expect(out).toContain('left out: 2 × a test');
    expect(out).toContain('  object:    apps/demo-app/demo-app-0.1.4.tgz');
    expect(out).toContain('--dry-run: nothing uploaded.');
    expect(net.calls.filter((c) => !c.includes('/registry/'))).toEqual([]);
    expect(existsSync(join(dir, 'RELEASES.json'))).toBe(false);
  }, 30_000);

  it('says so when the app carries no source', async () => {
    const dir = appRepo(false, { ...MANIFEST, sampleData: undefined });
    rmSync(join(dir, 'translations'), { recursive: true });
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'no words');
    build(dir);
    git(dir, 'remote', 'add', 'origin', 'git@github.com:Adminiumjs/demo-app.git');
    const io = ioFor(dir, fakeNetwork(), { ADMINIUM_RELEASE_TEST_REGISTRY: releaseEnv()['ADMINIUM_RELEASE_TEST_REGISTRY'] as string });
    expect(await publish(['--dry-run'], io)).toBe(0);
    expect(io.lines).toContain('  source:    none (package.json adminium.packSource is off)');
    expect(io.lines.join('\n')).not.toContain('words:');
  }, 30_000);
});

describe('a release', () => {
  it('uploads, reads the file back, and writes the ledger row from the public host', async () => {
    const dir = appRepo(true);
    write(dir, { 'RELEASES.json': JSON.stringify({ schemaVersion: 1, releases: [{ name: 'x', version: '0.1.10' }, { name: 'x', version: '0.1.4' }] }) });
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'ledger');
    const net = fakeNetwork();
    const io = ioFor(dir, net);
    expect(await publish([], io, { waitMs: 10, pollMs: 1 })).toBe(0);
    expect(io.lines[0]).toBe('TEST ENDPOINTS: bucket http://127.0.0.1:9/s3, read-back http://127.0.0.1:9/public');
    expect(io.lines.join('\n')).not.toContain('test-secret-value');
    const ledger = JSON.parse(readFileSync(join(dir, 'RELEASES.json'), 'utf8')) as { releases: { version: string; publishedAt: string; integrity: string }[] };
    expect(ledger.releases.map((r) => r.version)).toEqual(['0.1.4', '0.1.10']);
    expect(ledger.releases[0]).toMatchObject({ publishedAt: '2026-12-14T10:00:00.000Z' });
    expect(net.bucket.has('apps/demo-app/demo-app-0.1.4.tgz')).toBe(true);
  }, 30_000);

  it('dates the row now when the host gives no Last-Modified', async () => {
    const dir = appRepo(false);
    const net = fakeNetwork();
    net.lastModified = null;
    const io = ioFor(dir, net);
    expect(await publish([], io, { waitMs: 10, pollMs: 1 })).toBe(0);
    const ledger = JSON.parse(readFileSync(join(dir, 'RELEASES.json'), 'utf8')) as { schemaVersion: number; releases: { publishedAt: string }[] };
    expect(ledger.schemaVersion).toBe(1);
    expect(Date.parse(ledger.releases[0]?.publishedAt ?? '')).not.toBeNaN();
  }, 30_000);

  it('needs the bucket credentials before it reads anything', async () => {
    const dir = appRepo(false);
    const net = fakeNetwork();
    await expect(publish([], ioFor(dir, net, {}))).rejects.toThrow('the downloads bucket needs R2_ACCOUNT_ID');
    expect(net.calls).toEqual([]);
  });
});

describe('what it refuses', () => {
  it('a flag it does not know', async () => {
    const io = ioFor(mkdtempSync(join(tmpdir(), 'publish-')), fakeNetwork());
    await expect(publish(['--tag', 'next'], io)).rejects.toThrow('unknown argument --tag');
    await expect(publish(['now'], io)).rejects.toThrow('the only flag is --dry-run');
    await expect(publish([], io)).rejects.toThrow('no manifest.json');
  });

  it('a manifest that is not an app, or has no key and version', async () => {
    const dir = appRepo(false, { ...MANIFEST, kind: 'add-on' });
    await expect(publish(['--dry-run'], ioFor(dir, fakeNetwork()))).rejects.toThrow('declares kind "add-on"');
    write(dir, { 'manifest.json': JSON.stringify({ kind: 'app' }) });
    await expect(publish(['--dry-run'], ioFor(dir, fakeNetwork()))).rejects.toThrow('has no key/version');
    write(dir, { 'manifest.json': JSON.stringify({ ...MANIFEST, compatibility: { minAdminiumVersion: '0.5.0' } }) });
    await expect(publish(['--dry-run'], ioFor(dir, fakeNetwork()))).rejects.toThrow('claims it needs Adminium 0.5.0');
  });

  it('no build, an uncommitted change, and a build older than the last commit', async () => {
    const dir = appRepo(false);
    write(dir, { 'src/main.ts': 'export const x = 2;\n' });
    await expect(publish(['--dry-run'], ioFor(dir, fakeNetwork()))).rejects.toThrow('uncommitted changes can reach the bundle');
    git(dir, 'commit', '-q', '-am', 'change');
    const old = new Date(Date.now() - 7_200_000);
    for (const side of ['staff', 'customer']) utimesSync(join(dir, `dist-surface/demo-app/${side}/index.html`), old, old);
    await expect(publish(['--dry-run'], ioFor(dir, fakeNetwork()))).rejects.toThrow('the build is STALE');
    rmSync(join(dir, 'dist-surface'), { recursive: true });
    await expect(publish(['--dry-run'], ioFor(dir, fakeNetwork()))).rejects.toThrow('no built surface under');
  });

  it('sample data the manifest names and the app lacks, and an origin that is not GitHub', async () => {
    const dir = appRepo(false);
    rmSync(join(dir, 'seeds'), { recursive: true });
    git(dir, 'commit', '-q', '-am', 'no seeds');
    build(dir);
    await expect(publish(['--dry-run'], ioFor(dir, fakeNetwork()))).rejects.toThrow('names sample data at seeds/sample.json');
    git(dir, 'remote', 'add', 'origin', 'https://gitlab.example/x/y.git');
    await expect(publish(['--dry-run'], ioFor(dir, fakeNetwork(), { ADMINIUM_RELEASE_TEST_REGISTRY: releaseEnv()['ADMINIUM_RELEASE_TEST_REGISTRY'] as string }))).rejects.toThrow('origin is not a GitHub repository');
    write(dir, { 'manifest.json': JSON.stringify({ ...MANIFEST, sampleData: { file: 3 } }) });
    git(dir, 'commit', '-q', '-am', 'odd sample');
    build(dir);
    await expect(publish(['--dry-run'], ioFor(dir, fakeNetwork()))).rejects.toThrow('sampleData.file is not a path');
  });

  it('a source opt-in that carries no manifest', async () => {
    const dir = appRepo({ also: [] });
    git(dir, 'rm', '-q', '--cached', 'manifest.json');
    write(dir, { '.gitignore': 'dist-surface/\nmanifest.json\n' });
    git(dir, 'commit', '-q', '-am', 'untrack');
    build(dir);
    await expect(publish(['--dry-run'], ioFor(dir, fakeNetwork()))).rejects.toThrow('the source carries no manifest');
  });
});

describe("the source's rules", () => {
  it('leaves out what the engine leaves out, and tests and built output', () => {
    expect(sourceLeftOut('src/.cache/x.ts')).toBe('a hidden folder or installed packages');
    expect(sourceLeftOut('node_modules/x/index.js')).toBe('a hidden folder or installed packages');
    expect(sourceLeftOut('seeds/a.json')).toBe('sample data (carried at the root)');
    expect(sourceLeftOut('src/.env')).toBe('a hidden file');
    expect(sourceLeftOut('build.json')).toBe('a build step');
    expect(sourceLeftOut('vite.config.ts')).toBe('a tool’s config');
    expect(sourceLeftOut('esbuild.mjs')).toBe('a tool’s config');
    expect(sourceLeftOut('src/go.SH')).toBe('a shell script');
    expect(sourceLeftOut('dist-visual/a.js')).toBe('built output');
    expect(sourceLeftOut('src/e2e/a.ts')).toBe('a test');
    expect(sourceLeftOut('src/a.spec.tsx')).toBe('a test');
    expect(sourceLeftOut('tsconfig.vitest.json')).toBe('a test config');
    expect(sourceLeftOut('src/main.ts')).toBeNull();
  });

  it('strips what runs from a package.json, and reads only an object', () => {
    expect(JSON.parse(strippedPackageJson(JSON.stringify({ name: 'a', scripts: {}, bin: {}, husky: {} })) as string)).toEqual({ name: 'a' });
    expect(strippedPackageJson('[1]')).toBeNull();
    expect(strippedPackageJson('null')).toBeNull();
  });

  it('takes true, false, nothing or plain repo-root paths, and refuses anything else', () => {
    expect(sourceRootsOf(undefined)).toEqual([]);
    expect(sourceRootsOf(false)).toEqual([]);
    expect(sourceRootsOf(true)).toContain('src');
    expect(sourceRootsOf({ also: ['vendor/'] })).toContain('vendor');
    expect(sourceRootsOf({})).toContain('manifest');
    expect(() => sourceRootsOf('yes')).toThrow('must be true, false, or { "also": [paths] }');
    expect(() => sourceRootsOf([])).toThrow('must be true, false');
    expect(() => sourceRootsOf({ also: ['../up'] })).toThrow('plain repo-root paths');
    expect(() => sourceRootsOf({ also: 'vendor' })).toThrow('plain repo-root paths');
  });

  it('files a release in the ledger by number, replacing a row of the same version', () => {
    const row = { name: 'n', version: '0.1.9', integrity: 'sha512-x', publishedAt: 't' };
    expect(withRelease(null, row)).toEqual({ schemaVersion: 1, releases: [row] });
    expect(withRelease({ schemaVersion: 1, releases: [{ version: '0.1.10' }, { version: '0.1.9' }] }, row).releases).toEqual([row, { version: '0.1.10' }]);
  });
});
