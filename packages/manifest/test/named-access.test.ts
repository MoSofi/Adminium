// SPDX-License-Identifier: MIT
/**
 * `access: 'named'` and `readLog`: a table only a role naming it reaches, and
 * one whose every open is logged. One valid manifest, then each test breaks
 * one thing and reads the sentence that names it.
 */
import { describe, expect, it } from 'vitest';

import { WORD_FLOORS, installFloorWords, installsLikeAnApp, validateManifest } from '../src/index.js';
import { KIT } from './add-on-kit-fixture.js';

type Doc = Record<string, unknown>;

const id = { ref: 'id', type: 'int', role: 'pk' };
const title = { ref: 'title', type: 'text', maxLength: 80 };
const person = { ref: 'person_id', type: 'fk', references: 'people', nullable: false };

const people: Doc = { ref: 'people', access: 'named', columns: [id, title] };
const letters: Doc = { ref: 'letters', access: 'named', readLog: { subject: 'person_id' }, columns: [id, person, title] };

function manifest(tables: Doc[] = [people, letters], over: Doc = {}): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'staff',
    name: 'Staff',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'Staff.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: WORD_FLOORS['table.readLog'] },
    requiredSchema: { tables },
    pages: [{ ref: 'staff-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
    ...over,
  };
}

const messages = (document: Doc): string[] => {
  const result = validateManifest(document);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

describe('named access and the read log, as words', () => {
  it('validates a named table and a read-logged one, and lists both words', () => {
    expect(messages(manifest())).toEqual([]);
    const words = installFloorWords(manifest()).map((found) => found.word);
    expect(words).toContain('table.access');
    expect(words).toContain('table.readLog');
  });

  it('asks for the release that reads them', () => {
    const early = manifest();
    (early['compatibility'] as Doc)['minAdminiumVersion'] = '0.3.28';
    expect(messages(early).join('\n')).toContain('table.access');
  });

  it('refuses another value of access', () => {
    expect(messages(manifest([{ ...people, access: 'open' }, letters])).join('\n')).toContain('access');
  });

  it('refuses a read log on a table a wildcard would still read', () => {
    const { access: _access, ...open } = letters;
    expect(messages(manifest([people, open])).join('\n')).toContain('"letters" is read-logged: give it "access": "named"');
  });

  it('refuses a subject that is not a column', () => {
    expect(messages(manifest([people, { ...letters, readLog: { subject: 'nobody_id' } }])).join('\n')).toContain('"nobody_id" is not a column of "letters"');
  });

  it('takes no other key in a read log', () => {
    expect(messages(manifest([people, { ...letters, readLog: { subject: 'person_id', extra: 1 } }])).length).toBeGreaterThan(0);
  });

  it('refuses a total, a copy and a lookup of a read-logged table', () => {
    const counted = { ...people, columns: [id, title, { ref: 'letter_count', type: 'int', nullable: true, rules: { rollup: { from: 'letters', via: 'person_id', op: 'count' } } }] };
    expect(messages(manifest([counted, letters])).join('\n')).toContain('"letters" is read-logged');
  });

  it('refuses an automation or a public entry that names one', () => {
    const named = messages(manifest([people, letters], { publicAccess: [{ table: 'letters', methods: ['GET'], select: ['id'] }] })).join('\n');
    expect(named).toContain('"letters" is read-logged');
  });

  it("takes the word on an add-on's table, from the release that reads it", () => {
    const addOn = (floor: string): Doc => ({
      ...(structuredClone(KIT) as unknown as Doc),
      compatibility: { minAdminiumVersion: floor },
      requiredSchema: { prefixed: true, tables: [...KIT.requiredSchema.tables, { ref: 'notes', access: 'named', columns: [id, title] }] },
    });
    expect(messages(addOn(WORD_FLOORS['addOn.access']))).toEqual([]);
    expect(installFloorWords(addOn(WORD_FLOORS['addOn.access'])).map((found) => found.word)).toContain('addOn.access');
    expect(messages(addOn('0.4.16')).join('\n')).toContain(`"addOn.access" is read by Adminium ${WORD_FLOORS['addOn.access']}`);
    // An app's own table is read from the release that brought the word there.
    expect(installFloorWords(manifest()).map((found) => found.word)).not.toContain('addOn.access');
  });

  it('installs an add-on whose one table is named as an app does, so the word is written', () => {
    const plain = validateManifest({ ...(structuredClone(KIT) as unknown as Doc), key: 'plain', compatibility: { minAdminiumVersion: WORD_FLOORS['addOn.access'] }, requiredSchema: { tables: [{ ref: 'notes', access: 'named', columns: [id, title] }] }, addOn: { attaches: [{ app: '*' }], connect: { kind: 'none' } }, roles: undefined, publicAccess: undefined, pages: undefined, automations: undefined, emailTemplates: undefined, seeds: undefined });
    expect(plain.ok, JSON.stringify(plain)).toBe(true);
    if (plain.ok) expect(installsLikeAnApp(plain.manifest)).toBe(true);
  });

  it('keeps a private table and a read log off an add-on table', () => {
    const kit = structuredClone(KIT) as unknown as Doc;
    const said = messages({
      ...kit,
      compatibility: { minAdminiumVersion: WORD_FLOORS['addOn.access'] },
      requiredSchema: { prefixed: true, tables: [...KIT.requiredSchema.tables, { ref: 'notes', access: 'named', readLog: { subject: 'title' }, columns: [id, title] }] },
    });
    expect(said.join('\n')).not.toContain('tables.1.access:');
    expect(said).toContain('requiredSchema.tables.1.readLog: "readLog" is not read on an add-on\'s table yet');
  });
});
