// SPDX-License-Identifier: MIT
/**
 * A date counted in days from a moment (`addDays`) begins on the business's
 * day of that moment, on every engine: on a create, on a change, and where a
 * followed copy moves the moment. A warranty given at seven in the evening in
 * New York begins that day, not the next one.
 */
import { LEAVE_MIN } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const week = (date: string, more: Record<string, unknown> = {}) => ({ stamp: { set: { addDays: { date, days: 7 } }, on: ['create', { columns: [date] }], strict: true, ...more } });

const shop = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'fixers',
  name: 'Fixers',
  version: '0.1.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'd', fallback: 'A small repair shop' },
  categories: ['crm'],
  compatibility: { minAdminiumVersion: LEAVE_MIN },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'jobs', columns: [id, { ref: 'given_at', type: 'timestamptz' }, { ref: 'covered_until', type: 'date', nullable: true, rules: week('given_at') }] },
      {
        ref: 'parts',
        columns: [
          id,
          { ref: 'job_id', type: 'fk', references: 'jobs' },
          { ref: 'given_at', type: 'timestamptz', nullable: true, rules: { copy: { via: 'job_id', from: 'given_at', mode: 'always', follow: true } } },
          { ref: 'covered_until', type: 'date', nullable: true, rules: week('given_at', { follows: {} }) },
        ],
      },
    ],
  },
  pages: [{ ref: 'overview', template: 'page-dashboard', title: { key: 't', fallback: 'Overview' }, nav: { group: 'fixers', icon: 'home', order: 1 } }],
  frontends: [{ side: 'staff', kind: 'spa' }],
});

/** A moment, and the week after it where the business is; then another one. */
const GIVEN = [
  ['America/New_York', ['2027-01-26T00:00:00.000Z', '2027-02-01'], ['2027-01-26T06:00:00.000Z', '2027-02-02']],
  // The clock goes on in the week between.
  ['America/New_York', ['2027-03-09T04:30:00.000Z', '2027-03-15'], ['2027-03-15T03:30:00.000Z', '2027-03-21']],
  ['Europe/Berlin', ['2027-01-24T23:10:00.000Z', '2027-02-01'], ['2027-03-27T23:30:00.000Z', '2027-04-04']],
  ['Pacific/Auckland', ['2027-01-24T18:00:00.000Z', '2027-02-01'], ['2027-04-04T11:30:00.000Z', '2027-04-11']],
] as const;

describe.each(LEGS)('days counted from a moment — %s', (dialect, available) => {
  let h: InvoicingHarness;
  beforeAll(async () => {
    if (available) h = await installInvoicing(dialect, shop());
  }, 180_000);
  afterAll(async () => {
    if (available) await h.close();
  });

  it.runIf(available).each(GIVEN)('in %s', async (zone, [first, until], [then, after]) => {
    const w = await writerFor(h, zone);
    const day = async (ref: string, key: unknown) => {
      const { table, db } = w.targetOf(ref);
      const row = (await db.selectFrom(table.id).select('covered_until' as never).where('id' as never, '=', key as never).executeTakeFirstOrThrow()) as { covered_until: unknown };
      return String(row.covered_until).slice(0, 10);
    };
    const job = await w.create('jobs', { given_at: first });
    const part = await w.create('parts', { job_id: job['id'] });
    expect([await day('jobs', job['id']), await day('parts', part['id'])]).toEqual([until, until]);
    await w.update('jobs', job['id'], { given_at: then });
    expect([await day('jobs', job['id']), await day('parts', part['id'])]).toEqual([after, after]);
  });
});
