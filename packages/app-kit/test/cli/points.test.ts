// SPDX-License-Identifier: MIT
/**
 * The points to check of a release: a place that names a word names one the
 * app has, and a point that changed since the newest release has a higher rev.
 * The released file is a real tarball, served by the stand-in network.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { processIo, type CliIo } from '../../src/cli/io.js';
import { checkPoints, forgottenRevs, missingWordPlaces, releaseBefore, type PackageJson } from '../../src/cli/points.js';
import { fakeNetwork, releaseEnv } from './fake-network.js';

type Doc = Record<string, unknown>;
const temps: string[] = [];
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

const point = (over: Doc = {}): Doc => ({
  key: 'early-start',
  rev: 1,
  ask: 'lawyer',
  where: ['words:customer:early.ask', 'email:demo-welcome', 'setting:settings.fee_on'],
  title: { 'en-US': 'Starting early' },
  does: { 'en-US': 'It asks first.' },
  why: { 'en-US': 'The law differs.' },
  choice: { 'en-US': 'We ask in one sentence.' },
  ...over,
});
const manifest = (over: Doc = {}, mail = 'Welcome to the studio.', fee: unknown = false): Doc => ({
  key: 'demo-app',
  requiredSchema: { tables: [{ ref: 'settings', columns: [{ ref: 'fee_on', type: 'bool', default: fee }] }] },
  emailTemplates: [{ key: 'demo-welcome', locales: { 'en-US': { subject: 'Welcome', blocks: [{ block: 'email.text', data: { text: mail } }] } } }],
  points: { list: [point(over)] },
});
const files = (german = 'Dürfen wir früher beginnen?', english = 'May we start early?'): Record<string, unknown> => ({
  'translations/index.json': { format: 'adminium-translations/1', english: 'en-US', languages: ['en-US', 'de-DE'] },
  'translations/customer/en-US.json': { 'early.ask': english },
  'translations/customer/de-DE.json': { 'early.ask': german },
});
const reader = (held: Record<string, unknown>): PackageJson => (path) => held[path] ?? null;
const pack = (doc: Doc, held = files()) => ({ manifest: doc, read: reader(held) });

describe('a place that names a word', () => {
  it('names one the app has', () => {
    expect(missingWordPlaces(manifest(), reader(files()))).toEqual([]);
    expect(missingWordPlaces(manifest({ where: ['words:customer:early.answer'] }), reader(files()))).toEqual(['early-start: "words:customer:early.answer", and translations/customer/en-US.json has no "early.answer"']);
    expect(missingWordPlaces(manifest({ where: ['words:staff:early.ask'] }), reader(files()))[0]).toContain('translations/staff/en-US.json has no');
    expect(missingWordPlaces(manifest(), reader({}))[0]).toContain('the app has no translations/index.json');
    expect(missingWordPlaces(manifest({ where: ['legal:terms'] }), reader({}))).toEqual([]);
    expect(missingWordPlaces({}, reader({}))).toEqual([]);
  });
});

describe('a point that changed since the newest release', () => {
  const before = pack(manifest());
  const said = (doc: Doc, held = files()) => forgottenRevs(before, pack(doc, held));

  it('has a higher rev, or is refused by name', () => {
    expect(said(manifest())).toEqual([]);
    expect(said(manifest({ choice: { 'en-US': 'We ask in two sentences.' } }))).toEqual(['early-start: choice changed, and rev is still 1; make it 2']);
    expect(said(manifest({ ask: 'tax' }))).toEqual(['early-start: ask changed, and rev is still 1; make it 2']);
    expect(said(manifest({ choice: { 'en-US': 'We ask in two sentences.' }, rev: 2 }))).toEqual([]);
    expect(forgottenRevs(pack(manifest({ rev: 3 })), pack(manifest({ rev: 2 })))).toEqual(['early-start: rev went from 3 back to 2; a rev is only ever raised']);
  });

  it('counts what it points at: the words in every language, the e-mail and the default', () => {
    expect(said(manifest(), files('Wir beginnen früher.'))).toEqual(['early-start: words:customer:early.ask (de-DE) changed, and rev is still 1; make it 2']);
    expect(said(manifest({}, 'Hello and welcome.'))).toEqual(['early-start: email:demo-welcome (en-US) changed, and rev is still 1; make it 2']);
    expect(said(manifest({}, undefined, true))).toEqual(['early-start: setting:settings.fee_on changed, and rev is still 1; make it 2']);
  });

  it('is not one over a comma, a capital, a new language, a new place or a point that is new', () => {
    expect(said(manifest({ choice: { 'en-US': 'We ask, in one sentence!' }, title: { 'en-US': 'Starting  EARLY', 'fr-FR': 'Commencer plus tôt' } }))).toEqual([]);
    const french = files();
    french['translations/index.json'] = { format: 'adminium-translations/1', english: 'en-US', languages: ['en-US', 'de-DE', 'fr-FR'] };
    french['translations/customer/fr-FR.json'] = { 'early.ask': 'Pouvons-nous commencer plus tôt ?' };
    expect(said(manifest(), french)).toEqual([]);
    expect(said(manifest({ where: ['legal:terms'] }))).toEqual([]);
    expect(said(manifest({ key: 'late-start', choice: { 'en-US': 'Something else.' } }))).toEqual([]);
  });

  it('is compared with the release published last', () => {
    const row = (version: string, publishedAt: string) => ({ version, publishedAt, integrity: 'sha512-x' });
    const ledger = { releases: [row('0.1.9', '2026-12-01T00:00:00Z'), row('0.1.10', '2026-12-03T00:00:00Z'), row('0.2.0', '2026-12-05T00:00:00Z')] };
    expect(releaseBefore(ledger, '0.2.0')?.version).toBe('0.1.10');
    expect(releaseBefore(ledger, '0.2.1')?.version).toBe('0.2.0');
    expect(releaseBefore(null, '0.1.0')).toBeNull();
    expect(releaseBefore({ releases: [row('0.1.0', '')] }, '0.1.0')).toBeNull();
  });
});

describe('the check a release runs', () => {
  /** The released package as the public host serves it, and the ledger row that names it. */
  function releasedApp(doc: Doc) {
    const dir = mkdtempSync(join(tmpdir(), 'points-'));
    temps.push(dir);
    for (const [path, value] of Object.entries({ 'manifest.json': doc, ...files() })) {
      const file = join(dir, 'package', path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(value));
    }
    execFileSync('tar', ['-czf', 'app.tgz', 'package'], { cwd: dir });
    const bytes = readFileSync(join(dir, 'app.tgz'));
    const net = fakeNetwork();
    net.bucket.set('apps/demo-app/demo-app-0.1.0.tgz', new Uint8Array(bytes));
    const integrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
    const lines: string[] = [];
    const io: CliIo = { ...processIo(), cwd: dir, env: releaseEnv(), fetch: net.fetch, out: (line) => lines.push(line) };
    const ledger = { releases: [{ version: '0.1.0', integrity, publishedAt: '2026-12-01T00:00:00Z' }] };
    const check = (now: Doc, over: { ledger?: unknown; read?: PackageJson } = {}) => checkPoints(io, { key: 'demo-app', version: '0.1.1', manifest: now, ledger, read: reader(files()), ...over });
    return { net, lines, check, integrity };
  }

  it('reads the released file from the public host and compares', async () => {
    const app = releasedApp(manifest());
    await app.check(manifest());
    expect(app.lines).toEqual(['  points:    1; every one changed since 0.1.0 has a higher rev']);
    await expect(app.check(manifest({ does: { 'en-US': 'It never asks.' } }))).rejects.toThrow('early-start: does changed, and rev is still 1; make it 2');
    await expect(app.check(manifest(), { read: reader({}) })).rejects.toThrow('name words the app does not have');
  });

  it('asks nobody for an app with no points, or with no release yet', async () => {
    const app = releasedApp(manifest());
    await app.check({ key: 'demo-app' });
    await app.check(manifest(), { ledger: null });
    expect(app.net.calls).toEqual([]);
    expect(app.lines).toEqual(['  points:    1; no earlier release to compare with']);
  });

  it('takes a release that had no points yet', async () => {
    const app = releasedApp({ key: 'demo-app' });
    await app.check(manifest());
    expect(app.lines[0]).toContain('every one changed since 0.1.0');
  });

  it('stops when the released file is not there, or not the bytes that were released', async () => {
    const app = releasedApp(manifest());
    app.net.bucket.set('apps/demo-app/demo-app-0.1.0.tgz', new Uint8Array([1, 2, 3]));
    await expect(app.check(manifest())).rejects.toThrow('does not hold the bytes RELEASES.json names');
    app.net.bucket.clear();
    await expect(app.check(manifest())).rejects.toThrow('answered 404');
  });
});
