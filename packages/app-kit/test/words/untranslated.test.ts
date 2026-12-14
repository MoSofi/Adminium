// SPDX-License-Identifier: MIT
/**
 * The deferred-translation ledger, checked through the command a person and a
 * workflow run. A scanner that returned nothing for every input would pass the
 * drift check forever while the debt grew unseen, so it is also pointed at a
 * fixture it must find something in, and at one it must refuse.
 */
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { main } from '../../src/cli/index.js';
import { maskNonCode, scanUntranslated, untranslatedLedger } from '../../src/words/index.js';

const temps: string[] = [];
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

/** An app whose `src/i18n` holds these files. */
function appWith(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'untranslated-'));
  temps.push(dir);
  for (const [path, text] of Object.entries(files)) {
    const file = join(dir, 'src/i18n', path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, text);
  }
  return dir;
}

async function run(cwd: string, ...args: string[]): Promise<{ code: number; out: string; err: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const code = await main(['untranslated', ...args], { cwd, out: (line) => out.push(line), err: (line) => err.push(line) });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

const STRINGS = ['export const screens = {', '  "en-US": {', '    "book.title": "Book a visit",', '    "book.slot": en("Choose a time"),', "    'book.when': en(\"When\"),", '    later: en("Later"),', '  },', '};'].join('\n');

describe('the deferred-translation ledger', () => {
  it('writes the ledger, is then current, and says when it is out of date', async () => {
    const dir = appWith({ 'strings.ts': STRINGS, 'untranslated.ts': 'export const en = (s) => s; // en("x")\n', 'strings.test.ts': 'x = { "a.b": en("y") };\n', 'notes.md': 'en("z")' });
    const first = await run(dir);
    expect(first).toEqual({ code: 0, out: 'wrote src/i18n/untranslated.json', err: '' });
    expect(JSON.parse(readFileSync(join(dir, 'src/i18n/untranslated.json'), 'utf8'))).toEqual({ count: 3, keys: ['book.slot', 'book.when', 'later'] });
    expect(await run(dir, '--check')).toEqual({ code: 0, out: '', err: '' });
    expect((await run(dir)).out).toBe('');
    writeFileSync(join(dir, 'src/i18n/more.ts'), 'export const x = { "more.one": en("One") };\n');
    const stale = await run(dir, '--check');
    expect(stale.code).toBe(1);
    expect(stale.err).toContain('src/i18n/untranslated.json is out of date. Run `npm exec --no -- adminium-app untranslated`');
  });

  it('says a missing ledger is missing', async () => {
    const dir = appWith({ 'strings.ts': STRINGS });
    const missing = await run(dir, '--check');
    expect(missing.code).toBe(1);
    expect(missing.err).toContain('got:\n(missing)');
  });

  it('prints, and scans another root into another file', async () => {
    const dir = appWith({ 'deep/strings.ts': STRINGS });
    const printed = await run(dir, '--print', '--root', 'src/i18n/deep');
    expect(JSON.parse(printed.out)).toEqual({ count: 3, keys: ['book.slot', 'book.when', 'later'] });
    expect((await run(dir, '--out', 'ledger.json')).out).toBe('wrote ledger.json');
  });

  it('does not mistake a word ending in en( for a marker', async () => {
    const dir = appWith({ 'cs.ts': 'export const cs = { "form.notified": "ohlášen(a)" };' });
    expect(JSON.parse((await run(dir, '--print')).out)).toEqual({ count: 0, keys: [] });
  });

  it('reads code only: not comments, not the inside of strings', async () => {
    const dir = appWith({
      'notes.ts': ['/**', ' * A key you cannot translate yet is authored `en("…")` here.', ' */', '// also en("in a line comment")', 'export const notes = {', '  "a.real": en("Deferred"),', "  \"b.talks\": 'about en(\"x\") inside a string',", '  "c.escaped": "a \\" quote", `t` : 1,', '};'].join('\n'),
    });
    expect(JSON.parse((await run(dir, '--print')).out)).toEqual({ count: 1, keys: ['a.real'] });
  });

  it('refuses a marker that is not the value of a key', async () => {
    const dir = appWith({ 'loose.ts': 'export const loose = [en("Place order")];' });
    const refused = await run(dir, '--print');
    expect(refused.code).toBe(1);
    expect(refused.err).toMatch(/must be the value of a key/);
    expect(() => untranslatedLedger(join(dir, 'src/i18n'))).toThrow('loose.ts: 1 marker(s), 0 attributable to a key');
  });

  it('refuses an argument it does not know', async () => {
    const dir = appWith({ 'strings.ts': STRINGS });
    expect((await run(dir, '--fix')).err).toContain('unknown argument --fix');
    expect((await run(dir, 'extra')).err).toContain('unknown argument(s): extra');
  });

  it('keeps every offset when it masks', () => {
    const text = 'a /* b */ "c\\"d" // e\n`f`';
    expect(maskNonCode(text)).toHaveLength(text.length);
    expect(maskNonCode('/* open')).toBe('         '.slice(0, 9));
    expect(scanUntranslated(appWith({ 'a.ts': '{ "k": en("v") }' }) + '/src/i18n')).toEqual({ keys: ['k'], unattributed: [] });
  });
});
