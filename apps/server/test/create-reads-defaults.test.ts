// SPDX-License-Identifier: MIT
/**
 * A NEW ROW'S FORMULAS READ THE DATABASE'S DEFAULTS, on SQLite, Postgres and
 * MySQL: a booking saved without its state is worked out in the state it is
 * kept in, and "not excused" is a no, never nothing — by the form, by a dry
 * run, and for the rows an app's sample brings. And an enum's words are kept
 * whatever its values are called.
 */
import { overridesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const MANIFEST = {
  kind: 'app', manifestVersion: 1, key: 'desk', name: 'Desk', version: '1.0.0', publisher: { id: 'adminium', name: 'Adminium' }, license: 'MIT', description: { key: 'd', fallback: 'Bookings.' }, categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.4.0' },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'classes', columns: [id, { ref: 'name', type: 'text', maxLength: 40 }, { ref: 'kind', type: 'enum', enum: ['class', 'children', 'table'], default: 'class', rules: { enumLabels: { labels: { class: { 'en-US': 'Class' }, children: { 'en-US': 'Children\'s class' }, table: { 'en-US': 'At a table' } } } } }, { ref: 'taken', type: 'int', default: 0, rules: { rollup: { from: 'bookings', via: 'class_id', sum: 'takes' } } }] },
      {
        ref: 'bookings',
        columns: [
          id, { ref: 'class_id', type: 'fk', references: 'classes' }, { ref: 'state', type: 'enum', enum: ['booked', 'missed'], default: 'booked' }, { ref: 'excused', type: 'bool', default: false }, { ref: 'seats', type: 'int', default: 2 },
          { ref: 'takes', type: 'int', default: 0, rules: { formula: { if: [{ and: [{ eq: ['state', 'booked'] }, { eq: ['excused', false] }] }, 'seats', 0] } } },
        ],
      },
    ],
  },
  pages: [{ ref: 'desk-bookings', template: 'page-crud', title: { key: 'p', fallback: 'Bookings' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'bookings' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  sampleData: { file: 'seeds/sample.json' },
};
const SAMPLE = {
  format: 'adminium.sample/1',
  app: 'desk',
  tables: [
    { ref: 'classes', rows: [{ '@label': 'c', name: 'Kids', kind: 'children' }] },
    { ref: 'bookings', rows: [{ class_id: { '@ref': 'c' } }, { class_id: { '@ref': 'c' }, excused: true }, { class_id: { '@ref': 'c' }, seats: 5 }] },
  ],
};

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a new row's formulas [${dialect}]`, () => {
    let s: WholeServer;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    beforeAll(async () => {
      s = await wholeServer(dialect, MANIFEST, { files: { 'seeds/sample.json': JSON.stringify(SAMPLE) } });
    }, 240_000);
    afterAll(async () => {
      await s?.close();
    });

    it('read what the database fills in, in a save and in a dry run of one', async () => {
      const made = JSON.parse((await s.make('owner', 'classes', { name: 'Yoga' })).body) as { data: { id: number } };
      const booked = await s.make('owner', 'bookings', { class_id: made.data.id });
      expect(booked.statusCode, booked.body).toBe(201);
      expect((JSON.parse(booked.body) as { data: Record<string, unknown> }).data).toMatchObject({ takes: 2 });
      const tried = await s.send('owner', 'POST', `/api/v1/data/${s.connectionId}/${s.t('bookings')}/dry-run`, { values: { class_id: made.data.id, seats: 3 } });
      expect((JSON.parse(tried.body) as { data: Record<string, unknown> }).data).toMatchObject({ takes: 3 });
      // What is sent is what is read, an empty value too.
      expect((JSON.parse((await s.make('owner', 'bookings', { class_id: made.data.id, state: 'missed' })).body) as { data: Record<string, unknown> }).data).toMatchObject({ takes: 0 });
    });

    it('read them for an app\'s sample, and its enum keeps its words', async () => {
      const started = await s.send('owner', 'POST', '/api/v1/apps/desk/sample-data', {});
      expect(started.statusCode, started.body).toBeLessThan(300);
      await s.jobs();
      const kids = (await s.rows(`SELECT id, taken FROM ${real('classes')} WHERE name = 'Kids'`))[0]!;
      expect((await s.rows(`SELECT takes FROM ${real('bookings')} WHERE class_id = ${String(kids['id'])} ORDER BY id`)).map((row) => Number(row['takes']))).toEqual([2, 0, 5]);
      expect(Number(kids['taken'])).toBe(7);
      const words = (await overridesRepo(s.meta).listForConnection(s.connectionId, { status: 'active' })).find((one) => one.op === 'column.enumLabels' && one.columnName === 'kind');
      expect(Object.keys((words!.value as { labels: Record<string, unknown> }).labels).sort()).toEqual(['children', 'class', 'table']);
    });
  });
}
