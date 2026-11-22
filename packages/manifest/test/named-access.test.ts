// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `access: 'named'` and `readLog`: a table only a role naming it reaches, and
 * one whose every open is logged. One valid manifest, then each test breaks
 * one thing and reads the sentence that names it.
 */
import { describe, expect, it } from 'vitest';

import { WORD_FLOORS, installFloorWords, validateManifest } from '../src/index.js';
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
    license: 'AGPL-3.0-only',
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

  it('keeps the words off an add-on table', () => {
    const kit = structuredClone(KIT) as unknown as Doc;
    const said = messages({
      ...kit,
      compatibility: { minAdminiumVersion: WORD_FLOORS['table.readLog'] },
      requiredSchema: { prefixed: true, tables: [...KIT.requiredSchema.tables, { ref: 'notes', access: 'named', readLog: { subject: 'title' }, columns: [id, title] }] },
    });
    expect(said).toContain('requiredSchema.tables.1.access: "access" is not read on an add-on\'s table yet');
    expect(said).toContain('requiredSchema.tables.1.readLog: "readLog" is not read on an add-on\'s table yet');
  });
});
