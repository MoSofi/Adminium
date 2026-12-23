// SPDX-License-Identifier: MIT
/** `perPerson`: where a limit on one signed-in person's creates makes sense, and what the check says where it does not. */
import { describe, expect, it } from 'vitest';

import { installFloorWords, validateManifest, WORD_FLOORS } from '../src/index.js';
import { app as studio } from './memberships-fixture.js';

type Doc = Record<string, unknown>;

function withPosts(entry: Doc): Doc {
  const doc = studio();
  (doc['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.12';
  (doc['requiredSchema'] as { tables: Doc[] }).tables.push({
    ref: 'posts',
    columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'person_id', type: 'fk', references: 'customers', nullable: true }, { ref: 'title', type: 'text', maxLength: 40, nullable: true }],
  });
  doc['frontends'] = [{ side: 'staff', kind: 'spa', entry: 'index.html' }, { side: 'customer', kind: 'spa', entry: 'index.html' }];
  doc['publicAccess'] = [
    { table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
    { table: 'posts', methods: ['GET', 'POST'], select: ['id', 'title'], writable: ['title'], level: 'verified', claimedBy: { table: 'customers', column: 'person_id' }, ...entry },
  ];
  return doc;
}
const said = (entry: Doc): string => {
  const out = validateManifest(withPosts(entry));
  return out.ok ? '' : out.issues.map((one) => one.message).join('\n');
};
const warned = (entry: Doc): string[] => validateManifest(withPosts(entry)).warnings.map((one) => one.message).filter((one) => one.includes('anonymous'));

describe('perPerson', () => {
  it('stands on a create that needs a sign-in, and asks for the Adminium that reads it', () => {
    expect(said({ perPerson: { hour: 20, day: 100 } })).toBe('');
    expect(said({ perPerson: { day: 5 } })).toBe('');
    expect(installFloorWords(withPosts({ perPerson: { hour: 2 } })).some((one) => one.word === 'publicAccess.perPerson')).toBe(true);
    expect(WORD_FLOORS['publicAccess.perPerson']).toBe('0.4.12');
  });

  it('is refused where it would count nothing, or be passed by', () => {
    expect(said({ perPerson: {} })).toContain('how many an hour, how many a day, or both');
    expect(said({ perPerson: { hour: 10, day: 5 } })).toContain('10 an hour is never reached with 5 a day');
    expect(said({ perPerson: { hour: 2 }, methods: ['GET'], writable: undefined })).toContain('perPerson limits a create (POST)');
    expect(said({ perPerson: { hour: 2 }, methods: ['GET', 'POST', 'BATCH'] })).toContain('leave BATCH out');
    expect(said({ perPerson: { hour: 2 }, claimedBy: undefined, level: undefined, methods: ['POST'], humanCheck: true })).toContain('nobody signs in to use this entry');
  });
});

describe('anonymous where every caller is signed in', () => {
  it('is warned of, never refused', () => {
    expect(warned({ anonymous: { perIpHour: 5 } })).toEqual([expect.stringContaining('limit what one person makes with perPerson')]);
    expect(said({ anonymous: { perIpHour: 5 } })).toBe('');
  });

  it('is not where a stranger may come, nor for plain text, which holds for everybody', () => {
    expect(warned({ anonymous: { plainText: ['title'] } })).toEqual([]);
    expect(warned({ methods: ['POST'], anonymous: { perIpHour: 5 }, humanCheck: true, claimedBy: { table: 'customers', column: 'person_id', optional: true } })).toEqual([]);
  });
});

describe('a table one person makes so many rows of, made by a stranger too', () => {
  const by = (entry: Doc): string[] => {
    const doc = withPosts({ perPerson: { hour: 20 } });
    (doc['publicAccess'] as Doc[]).push({ table: 'posts', name: 'drop', methods: ['POST'], select: ['id'], writable: ['title'], ...entry });
    return validateManifest(doc).warnings.map((one) => one.message).filter((one) => one.includes('somebody who is not signed in'));
  };
  it('is warned of where the stranger has no limit, and not where they have one or must sign in', () => {
    expect(by({ humanCheck: true })).toEqual([expect.stringContaining('perPerson limits what a signed-in person makes of "posts"')]);
    expect(by({ level: 'verified', humanCheck: true, claimedBy: { table: 'customers', column: 'person_id', optional: true } })).toHaveLength(1);
    expect(by({ humanCheck: true, anonymous: { perIpHour: 5 } })).toEqual([]);
    expect(by({ level: 'verified', claimedBy: { table: 'customers', column: 'person_id' } })).toEqual([]);
  });
});
