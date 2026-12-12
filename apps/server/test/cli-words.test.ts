// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium words check` and `adminium words pull`: a package's translations/
 * folder checked on disk as a server reads it, and a server's changed words
 * written into it.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runCli } from '../src/cli/run.js';
import { manifestWordKey } from '../src/translations/folder.js';
import { fakeDeps, fakeIo } from './cli-helpers.js';

let dir: string;
const LONG = 'A label that runs on for longer than any key the store may hold, so it is filed by its start and a hash of all of it.';

function write(path: string, value: unknown): void {
  const file = join(dir, ...path.split('/'));
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, typeof value === 'string' ? value : `${JSON.stringify(value, null, 2)}\n`);
}
const read = (path: string): unknown => JSON.parse(readFileSync(join(dir, ...path.split('/')), 'utf8'));

function aPackage(): void {
  write('manifest.json', { kind: 'add-on', key: 'forms', version: '1.0.0' });
  write('translations/index.json', { format: 'adminium-translations/1', english: 'en-US', languages: ['en-US', 'de-DE'], parts: ['staff', 'manifest'], plural: 'pipe' });
  write('translations/staff/en-US.json', { 'answers.count': '{count} answer|{count} answers', 'answers.title': 'Answers' });
  write('translations/staff/de-DE.json', { 'answers.count': '{count} Antwort|{count} Antworten', 'answers.title': 'Antworten' });
  write('translations/manifest/en-US.json', { Forms: 'Forms', [LONG]: LONG });
  write('translations/manifest/de-DE.json', { Forms: 'Formulare', [LONG]: 'Lang' });
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'adminium-words-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('adminium words check', () => {
  it('passes a folder that is right, from the package or from translations/ itself', async () => {
    aPackage();
    write('translations/status/de-DE.json', { reviewed: [] });
    for (const argv of [['words', 'check'], ['words', 'check', 'translations']]) {
      const io = fakeIo({ interactive: false });
      await expect(runCli(argv, { io, deps: fakeDeps({ cwd: dir }) })).resolves.toBe(0);
      expect(io.stdout()).toContain('✓ 4 English word(s) in staff, manifest; 2 language(s); 0 warning(s).');
    }
  });

  it('names each wrong word and exits 2', async () => {
    aPackage();
    write('translations/staff/de-DE.json', { 'answers.count': '{count} Antworten', 'answers.title': 'Antworten', 'answers.Title': 'x' });
    write('translations/staff/fr-FR.json', {});
    const io = fakeIo({ interactive: false });
    await expect(runCli(['words', 'check'], { io, deps: fakeDeps({ cwd: dir }) })).resolves.toBe(2);
    expect(io.stdout()).toContain('✗ translations/staff/de-DE.json "answers.count": de-DE writes 2 plural forms (one|other), and this has 1.');
    expect(io.stdout()).toContain('✗ translations/staff/de-DE.json "answers.Title": This key is not in the English.');
    expect(io.stdout()).toContain('! translations/staff/fr-FR.json: index.json names no part and language this file is for, so nothing reads it.');
    expect(io.stdout()).toContain('2 error(s), 1 warning(s).');

    const json = fakeIo({ interactive: false });
    await expect(runCli(['words', 'check', '--json'], { io: json, deps: fakeDeps({ cwd: dir }) })).resolves.toBe(2);
    expect(JSON.parse(json.stdout())).toMatchObject({ ok: false, languages: ['en-US', 'de-DE'] });
  });

  it('says so when there is no folder', async () => {
    const io = fakeIo({ interactive: false });
    await expect(runCli(['words', 'check'], { io, deps: fakeDeps({ cwd: dir }) })).resolves.toBe(1);
    expect(io.stderr()).toContain('has no translations/index.json');
  });
});

describe('adminium words pull', () => {
  const reply = (locale: string, entries: Record<string, Record<string, string>>, scope = 'addon:forms') =>
    new Response(JSON.stringify({ formatVersion: 2, scope, package: { kind: 'add-on', key: 'forms', version: '1.0.0' }, locale, exportedKeys: 0, entries }), { status: 200, headers: { 'content-type': 'application/json' } });

  it("writes a server's changed words into the language's files, and keeps the others", async () => {
    aPackage();
    const fetchMock = vi.fn(async () => reply('de_DE', { staff: { 'answers.title': 'Einsendungen' }, manifest: { [manifestWordKey(LONG)]: 'Sehr lang' } }));
    const deps = fakeDeps({ cwd: dir, env: { ADMINIUM_API_KEY: 'adm_sk_test' } });
    deps.fetch = fetchMock as unknown as typeof fetch;
    const io = fakeIo({ interactive: false });
    await expect(runCli(['words', 'pull', 'de-DE', '--from', 'https://desk.example/'], { io, deps })).resolves.toBe(0);
    expect(fetchMock).toHaveBeenCalledWith('https://desk.example/api/v1/i18n/export/de_DE?scope=addon%3Aforms', { headers: { authorization: 'Bearer adm_sk_test', accept: 'application/json' } });
    expect(read('translations/staff/de-DE.json')).toEqual({ 'answers.count': '{count} Antwort|{count} Antworten', 'answers.title': 'Einsendungen' });
    expect(read('translations/manifest/de-DE.json')).toEqual({ Forms: 'Formulare', [LONG]: 'Sehr lang' });
    expect(io.stdout()).toContain('Wrote 1 word(s) into translations/staff/de-DE.json.');
  });

  it('adds a language the folder did not have, as partial', async () => {
    aPackage();
    const deps = fakeDeps({ cwd: dir, env: { ADMINIUM_API_KEY: 'adm_sk_test' } });
    deps.fetch = (async () => reply('pl_PL', { staff: { 'answers.count': '{count} odpowiedź|{count} odpowiedzi|{count} odpowiedzi|{count} odpowiedzi', gone: 'x' } })) as unknown as typeof fetch;
    const io = fakeIo({ interactive: false });
    await expect(runCli(['words', 'pull', 'pl_PL', '--from', 'https://desk.example'], { io, deps })).resolves.toBe(0);
    expect(read('translations/index.json')).toMatchObject({ languages: ['en-US', 'de-DE', 'pl-PL'], partial: ['pl-PL'] });
    expect(read('translations/manifest/pl-PL.json')).toEqual({});
    expect(io.stderr()).toContain('Skipped "gone" in staff: the English has no such word any more.');

    const check = fakeIo({ interactive: false });
    await expect(runCli(['words', 'check'], { io: check, deps: fakeDeps({ cwd: dir }) })).resolves.toBe(0);
  });

  it('refuses without a key, a server, or a package to name', async () => {
    aPackage();
    const noKey = fakeIo({ interactive: false });
    await expect(runCli(['words', 'pull', 'de-DE', '--from', 'https://a.example'], { io: noKey, deps: fakeDeps({ cwd: dir }) })).resolves.toBe(1);
    expect(noKey.stderr()).toContain('needs an API key');
    const noFrom = fakeIo({ interactive: false });
    await expect(runCli(['words', 'pull', 'de-DE'], { io: noFrom, deps: fakeDeps({ cwd: dir }) })).resolves.not.toBe(0);
    rmSync(join(dir, 'manifest.json'));
    const noScope = fakeIo({ interactive: false });
    await expect(runCli(['words', 'pull', 'de-DE', '--from', 'https://a.example'], { io: noScope, deps: fakeDeps({ cwd: dir, env: { ADMINIUM_API_KEY: 'k' } }) })).resolves.toBe(1);
    expect(noScope.stderr()).toContain('Whose words?');
    for (const [status, message] of [
      [401, 'did not accept ADMINIUM_API_KEY'],
      [403, 'may not read the words'],
      [500, 'answered 500'],
    ] as const) {
      const deps = fakeDeps({ cwd: dir, env: { ADMINIUM_API_KEY: 'k' } });
      deps.fetch = (async () => new Response('{}', { status })) as unknown as typeof fetch;
      const io = fakeIo({ interactive: false });
      await expect(runCli(['words', 'pull', 'de-DE', '--from', 'https://a.example', '--scope', 'addon:forms'], { io, deps })).resolves.toBe(1);
      expect(io.stderr()).toContain(message);
    }
  });
});
