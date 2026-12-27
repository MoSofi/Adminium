// SPDX-License-Identifier: MIT
/**
 * How long "What stays" says a thing is kept. A notification's clock starts
 * when it is read, and an unread one is never swept, so a plain "Kept for 90
 * days" would be untrue for it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { FoundSource, GoesItem, StaysItem } from './privacyApi.js';
import { elsewhereWords, goesWords, heldStayWords, leftColumnWords, sourceLabel, staysWords } from './privacyWords.js';

const notifications: StaysItem = { kind: 'notifications', reason: 'kept-a-while', count: 3, keptDays: 90, forever: false };

describe('how long a stay is kept', () => {
  it('says a notification is kept until it is read, then for the set days', () => {
    expect(staysWords(notifications)).toEqual({
      line: '3 notifications to staff.',
      kept: 'Kept until read, then for 90 days.',
    });
    expect(staysWords({ ...notifications, keptDays: 1 }).kept).toBe('Kept until read, then for 1 day.');
  });

  it('keeps the plain wording for a store whose clock does not wait to be read', () => {
    expect(staysWords({ kind: 'exports', reason: 'kept-a-while', count: null, keptDays: 30, forever: false }).kept).toBe('Kept for 30 days.');
  });

  it('names the law that keeps an app\'s rows', () => {
    const rows = (reason: StaysItem['reason']) => staysWords({ kind: 'app-rows', reason, count: 2, label: 'Shifts', keptDays: null, forever: false } as StaysItem).line;
    expect(rows('working-time')).toBe('2 rows in Shifts, because working-time law needs them.');
    expect(rows('tax')).toBe('2 rows in Shifts, because tax law needs them.');
  });
});

describe('what may be theirs elsewhere', () => {
  const at = (kind: 'other-address' | 'other-number', label: string, count: number): StaysItem => ({ kind, reason: 'not-proved', count, keptDays: null, forever: false, source: 'copy', label, app: 'cafe' });

  it('is one sentence for the address, and one for the number', () => {
    const all = [at('other-address', 'Cards', 1), at('other-number', 'Bookings', 2), at('other-address', 'Passes', 3), notifications];
    expect(elsewhereWords(all, 'other-address')).toBe('Under the address their letters go to: 1 in Cards — cafe, 3 in Passes — cafe. They never signed in with it, so it isn’t taken. Search for that address too.');
    expect(elsewhereWords(all, 'other-number')).toBe('With a number of theirs and no address: 2 in Bookings — cafe. It may be somebody else, so it isn’t taken. Search for that number too.');
    expect(elsewhereWords([notifications], 'other-number')).toBeNull();
  });
});

describe('several lists with a balance left', () => {
  const held = (label: string, count: number): StaysItem => ({ kind: 'held-values', reason: 'live-balance', count, keptDays: null, forever: false, label });

  it('are one sentence', () => {
    expect(heldStayWords([held('Cards', 2), notifications, held('Points', 1)])).toEqual({
      line: 'Packs, cards or credits still with a balance, so the holder can use them: 2 in Cards, 1 in Points.',
      kept: 'Their name and address go once each is used up or expires.',
    });
  });

  it('leave a single one worded as itself', () => {
    expect(heldStayWords([held('Cards', 2), notifications])).toBeNull();
    expect(staysWords(held('Cards', 2)).line).toBe('2 packs, gift cards or credits in Cards still with a balance, so the holder can use it.');
  });
});

describe('a live membership', () => {
  const live = (more: Partial<StaysItem>): StaysItem => ({ kind: 'memberships', reason: 'live-membership', count: 1, keptDays: null, forever: false, table: 'main.r1_memberships', label: 'Memberships', ...more });

  it('says when the name goes and when the address does', () => {
    expect(staysWords(live({ holds: 'address' }))).toEqual({
      line: '1 live membership in Memberships, to the end of the period paid for. It is cancelled there, and a message goes to the address on it.',
      kept: 'Their own record is emptied now. Only the address on the membership stays, until it has ended.',
    });
    expect(staysWords(live({ holds: 'payer' })).kept).toBe('Their own record is emptied now. The address on the membership belongs to whoever pays for it, and stays.');
  });

  it('promises only the address where their record is the membership', () => {
    expect(staysWords(live({})).kept).toBe('The address on it goes once the membership has ended.');
  });
});

describe('a column that stays as it is', () => {
  it('is named as people know it, and by its plain names for an older server', () => {
    const left = { connectionId: 'con_1', table: 'contacts', column: 'joined_on', rows: 1 };
    expect(leftColumnWords({ ...left, label: 'Contacts', columnLabel: 'Joined on' })).toBe('Contacts: Joined on');
    expect(leftColumnWords(left)).toBe('contacts: joined_on');
  });
});

/** A part of an answer's schema, by its path. */
interface Shape {
  properties?: Record<string, Shape>;
  items?: Shape;
  anyOf?: Shape[];
  propertyNames?: Shape;
  enum?: string[];
}

describe('every kind the server can send', () => {
  // What the server says it answers (`openapi.json`, checked against the server itself by its own gate).
  const api = JSON.parse(readFileSync(join(process.cwd(), '../server/openapi.json'), 'utf8')) as {
    paths: Record<string, { post: { responses: Record<string, { content: Record<string, { schema: Shape }> }> } }>;
  };
  const at = (path: string, ...steps: string[]): string[] => {
    let shape: Shape | undefined = api.paths[`/api/v1/privacy/${path}`]?.post.responses['200']?.content['application/json']?.schema.properties?.['data'];
    for (const step of steps) {
      const of: Shape | undefined = shape?.anyOf?.find((one) => one.properties !== undefined || one.items !== undefined) ?? shape;
      shape = step === '[]' ? of?.items : step === 'key()' ? of?.propertyNames : of?.properties?.[step];
    }
    const kinds = shape?.enum ?? [];
    expect(kinds.length, `${path}: ${steps.join('.')}`).toBeGreaterThan(3);
    return kinds;
  };
  const stay = (more: object): StaysItem => ({ kind: 'app-rows', reason: 'tax', count: 2, keptDays: null, forever: false, label: 'Shifts', ...more }) as StaysItem;
  const goes = (kind: string, more: object = {}): GoesItem => ({ kind, count: 2, label: 'Shifts', ...more }) as GoesItem;
  const source = (kind: string): FoundSource => ({ kind, label: null, app: null }) as FoundSource;
  // A key with no words, and what a newer server might send, read as the plain line.
  const plain = { goes: '2 other entries', stays: '2 other entries.', source: 'Other entries', law: '2 rows in Shifts, because the law needs them.' };

  it('has words among what goes, in a customer’s preview and a staff person’s', () => {
    for (const path of ['erase/preview', 'staff/erase/preview']) {
      for (const kind of at(path, 'goes', '[]', 'kind').filter((one) => one !== 'desk')) expect(goesWords(goes(kind)), kind).not.toBe(plain.goes);
      for (const label of at(path, 'desk', 'items', 'key()')) expect(goesWords(goes('desk', { label })), label).not.toBe(plain.goes);
    }
  });

  it('has words among what stays, in the previews and in the answer', () => {
    for (const [path, list] of [['erase/preview', 'stays'], ['staff/erase/preview', 'stays'], ['erase', 'kept']] as const) {
      for (const kind of at(path, list, '[]', 'kind')) expect(staysWords(stay({ kind, source: 'copy' })).line, kind).not.toMatch(/^$|^2 other entries\.$/u);
      for (const kind of at(path, list, '[]', 'source')) expect(sourceLabel(source(kind)), kind).not.toBe(plain.source);
      // The laws an app may name: the other reasons go with a kind of their own.
      const own = ['issued-document', 'payment-records', 'carrier-records', 'kept-a-while', 'objection', 'live-balance', 'live-membership', 'not-proved'];
      for (const reason of at(path, list, '[]', 'reason').filter((one) => !own.includes(one))) expect(staysWords(stay({ reason })).line, reason).not.toBe(plain.law);
    }
  });

  it('has words among what was found', () => {
    for (const kind of at('find', 'people', '[]', 'holds', '[]', 'kind')) expect(sourceLabel(source(kind)), kind).not.toBe(plain.source);
  });

  it('is a plain line where a newer server sends one this page does not know', () => {
    expect(goesWords(goes('of-tomorrow'))).toBe(plain.goes);
    expect(goesWords(goes('desk', { label: 'ofTomorrow' }))).toBe(plain.goes);
    expect(goesWords(goes('desk', { label: undefined }))).toBe(plain.goes);
    expect(staysWords(stay({ kind: 'of-tomorrow' })).line).toBe(plain.stays);
    expect(staysWords(stay({ kind: 'of-tomorrow', count: null })).line).toBe('Other entries.');
    expect(staysWords(stay({ reason: 'of-tomorrow' })).line).toBe(plain.law);
    expect(sourceLabel(source('of-tomorrow'))).toBe(plain.source);
  });
});
