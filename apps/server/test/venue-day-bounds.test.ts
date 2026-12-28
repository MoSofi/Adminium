// SPDX-License-Identifier: MIT
/**
 * A comparison by days reads both of its sides on the business's calendar, on
 * every engine: a class that ends after it starts, a day kept against a
 * moment, of the same row and through a link. West of UTC an evening is the
 * next day there, east of it a morning is the day before; and twice a year a
 * day has 23 or 25 hours. An end on the day before is refused in each zone.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

function school(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'school',
    name: 'School',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'A small school' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.3.1' },
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'classes',
          columns: [
            id,
            { ref: 'starts_at', type: 'timestamptz' },
            { ref: 'ends_at', type: 'timestamptz', rules: { notBefore: { column: 'starts_at' } } },
            // The day it stands for: the one it starts on.
            { ref: 'held_on', type: 'date', nullable: true, rules: { notBefore: { column: 'starts_at' }, notAfter: { column: 'starts_at' } } },
          ],
        },
        {
          ref: 'notes',
          columns: [
            id,
            { ref: 'class_id', type: 'fk', references: 'classes' },
            { ref: 'written_on', type: 'date', nullable: true, rules: { notBefore: { column: 'starts_at', via: 'class_id' }, notAfter: { column: 'ends_at', via: 'class_id' } } },
            { ref: 'sent_at', type: 'timestamptz', nullable: true, rules: { notBefore: { column: 'starts_at', via: 'class_id' }, notAfter: { column: 'held_on', via: 'class_id' } } },
          ],
        },
      ],
    },
    pages: [{ ref: 'overview', template: 'page-dashboard', title: { key: 't', fallback: 'Overview' }, nav: { group: 'school', icon: 'home', order: 1 } }],
    frontends: [{ side: 'staff', kind: 'spa' }],
  };
}

/** `day`: the one a class is held on, where the business is. */
const CLASSES = [
  ['America/New_York', 'an evening, 19:00 to 19:50', '2027-01-26T00:00:00.000Z', '2027-01-26T00:50:00.000Z', '2027-01-25'],
  ['America/New_York', 'an evening over midnight in UTC, 18:30 to 19:20', '2027-01-25T23:30:00.000Z', '2027-01-26T00:20:00.000Z', '2027-01-25'],
  ['America/New_York', 'the night the clock goes on, 01:30 to 03:30', '2027-03-14T06:30:00.000Z', '2027-03-14T07:30:00.000Z', '2027-03-14'],
  ['America/New_York', 'the evening after it, 20:30 to 21:20', '2027-03-15T00:30:00.000Z', '2027-03-15T01:20:00.000Z', '2027-03-14'],
  ['Europe/Berlin', 'an evening, 19:00 to 19:50', '2027-01-25T18:00:00.000Z', '2027-01-25T18:50:00.000Z', '2027-01-25'],
  ['Europe/Berlin', 'just after midnight, 00:10 to 00:50', '2027-01-24T23:10:00.000Z', '2027-01-24T23:50:00.000Z', '2027-01-25'],
  ['Europe/Berlin', 'the night the clock goes on, 01:30 to 03:20', '2027-03-28T00:30:00.000Z', '2027-03-28T01:20:00.000Z', '2027-03-28'],
  ['Pacific/Auckland', 'an evening, 19:00 to 19:50', '2027-01-25T06:00:00.000Z', '2027-01-25T06:50:00.000Z', '2027-01-25'],
  ['Pacific/Auckland', 'a morning, 07:00 to 07:50', '2027-01-24T18:00:00.000Z', '2027-01-24T18:50:00.000Z', '2027-01-25'],
  ['Pacific/Auckland', 'the night the clock goes back, 02:30 to 02:20', '2027-04-03T13:30:00.000Z', '2027-04-03T14:20:00.000Z', '2027-04-04'],
] as const;

const dayBy = (day: string, by: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
const back = (moment: string, hours: number): string => new Date(Date.parse(moment) - hours * 3_600_000).toISOString();
const refused = (...columns: string[]) => ({ details: { fields: Object.fromEntries(columns.map((column) => [column, { code: 'out-of-range' }])) } });

describe.each(LEGS)('days compared where the business is — %s', (dialect, available) => {
  let h: InvoicingHarness;
  beforeAll(async () => {
    if (available) h = await installInvoicing(dialect, school());
  }, 180_000);
  afterAll(async () => {
    if (available) await h.close();
  });

  it.runIf(available).each(CLASSES)('%s: %s', async (zone, _name, starts_at, ends_at, day) => {
    const w = await writerFor(h, zone);
    const one = await w.create('classes', { starts_at, ends_at, held_on: day });
    // Changed alone, against what is stored: as a driver hands it back.
    await expect(w.update('classes', one['id'], { ends_at })).resolves.toBeDefined();
    await expect(w.update('classes', one['id'], { held_on: day })).resolves.toBeDefined();
    // A real refusal: it ends the day before, by either door.
    await expect(w.create('classes', { starts_at, ends_at: back(ends_at, 26) })).rejects.toMatchObject(refused('starts_at', 'ends_at'));
    await expect(w.update('classes', one['id'], { ends_at: back(ends_at, 26) })).rejects.toMatchObject(refused('starts_at', 'ends_at'));
    for (const by of [-1, 1]) await expect(w.create('classes', { starts_at, ends_at, held_on: dayBy(day, by) }), String(by)).rejects.toMatchObject(refused('starts_at', 'held_on'));
    // Through a link: a day against its moments, a moment against a moment and a day.
    const note = await w.create('notes', { class_id: one['id'], written_on: day, sent_at: ends_at });
    for (const by of [-1, 1]) await expect(w.update('notes', note['id'], { written_on: dayBy(day, by) }), String(by)).rejects.toMatchObject(refused('written_on'));
    for (const hours of [-25, 25]) await expect(w.update('notes', note['id'], { sent_at: back(starts_at, hours) }), String(hours)).rejects.toMatchObject(refused('sent_at'));
  });
});
