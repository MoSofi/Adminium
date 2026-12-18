// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): the session-code and
 * seats manifest checks leave other write paths open. `session-code.ts`
 * forbids neither a retry key (which sends the create down the tree path,
 * before the server checks the code) nor PATCH (which never checks it);
 * `seats.ts` forbids neither PATCH (a buyer moves a holder into a full or
 * closed purchase) nor PUT/DELETE. Engine-free: the manifest validator alone.
 * Fails today; passes once fixed.
 *
 * Each proof compares the entry with its session code (or seats) against the
 * same entry with it taken away: the change alone is a valid entry (asserted
 * in the controls), so any issue more is the code's (or the seats') own.
 */
import { describe, expect, it } from 'vitest';

import { validateManifest } from '../src/index.js';
import { schoolPeople } from './school-people-fixture.js';

type Doc = Record<string, unknown>;

const issues = (doc: Doc): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${String(issue.path)}: ${issue.message}`);
};
const entryOf = (doc: Doc, table: string) => (doc['publicAccess'] as Doc[]).find((one) => one['table'] === table)!;
const tableOf = (doc: Doc, ref: string) => (doc['requiredSchema'] as { tables: Doc[] }).tables.find((table) => table['ref'] === ref)!;

/** The school with the attendance entry changed; with its session code, or without. */
function attendance(change: (entry: Doc, doc: Doc) => void, code: boolean): Doc {
  const doc = schoolPeople();
  const entry = entryOf(doc, 'attendance');
  if (!code) delete entry['sessionCode'];
  change(entry, doc);
  return doc;
}
const withPatch = (entry: Doc) => {
  entry['methods'] = ['GET', 'POST', 'PATCH'];
};
const withRetryKey = (entry: Doc, doc: Doc) => {
  (tableOf(doc, 'attendance')['columns'] as Doc[]).push({ ref: 'client_key', type: 'text', maxLength: 64, nullable: true, unique: true, rules: { retryKey: true } });
  entry['writable'] = [...(entry['writable'] as string[]), 'client_key'];
  entry['clientKey'] = 'client_key';
};
const withDryRun = (entry: Doc) => {
  entry['dryRun'] = true;
};

/**
 * The school with the seat holders' entry changed; with its seats, or without.
 * The lessons' holds source that reads `seat_holders.seat_id` is taken away:
 * with it there, a general rule already keeps every public write off that
 * column (PATCH included), and an app whose holders open no lessons has none.
 */
function holders(change: (entry: Doc) => void, seats: boolean): Doc {
  const doc = schoolPeople();
  const lessons = entryOf(doc, 'lessons');
  const holds = lessons['holds'] as Doc;
  holds['rows'] = (holds['rows'] as Doc[]).filter((row) => row['table'] !== 'seat_holders');
  const entry = entryOf(doc, 'seat_holders');
  if (!seats) delete entry['seats'];
  change(entry);
  return doc;
}
const methods = (...more: string[]) => (entry: Doc) => {
  entry['methods'] = ['GET', 'POST', ...more];
};

describe('t19a a session code’s other write paths', () => {
  it('takes each change alone, on an entry with no session code (control)', () => {
    expect(issues(schoolPeople())).toEqual([]);
    expect(issues(attendance(withPatch, false))).toEqual([]);
    expect(issues(attendance(withRetryKey, false))).toEqual([]);
    expect(issues(attendance(withDryRun, false))).toEqual([]);
  });
  it('refuses a session-code entry that also takes PATCH', () => {
    expect(issues(attendance(withPatch, true)).length).toBeGreaterThan(issues(attendance(withPatch, false)).length);
  });
  it('refuses a session-code entry with a retry key', () => {
    expect(issues(attendance(withRetryKey, true)).length).toBeGreaterThan(issues(attendance(withRetryKey, false)).length);
  });
  it('refuses a session-code entry with a dry run', () => {
    expect(issues(attendance(withDryRun, true)).length).toBeGreaterThan(issues(attendance(withDryRun, false)).length);
  });
});

describe('t19a a seats entry’s other write paths', () => {
  it('takes PATCH on the holders’ entry with no seats (control)', () => {
    expect(issues(holders(() => undefined, true))).toEqual([]);
    expect(issues(holders(methods('PATCH'), false))).toEqual([]);
  });
  it('refuses a seats entry that also takes PATCH', () => {
    expect(issues(holders(methods('PATCH'), true)).length).toBeGreaterThan(issues(holders(methods('PATCH'), false)).length);
  });
  it('refuses a seats entry that also takes PUT or DELETE', () => {
    // Refused today by general rules (PUT: only a local publisher's file; DELETE: only an add-on's own link): a guard.
    expect(issues(holders(methods('PUT'), true))).not.toEqual([]);
    expect(issues(holders(methods('DELETE'), true))).not.toEqual([]);
  });
});
