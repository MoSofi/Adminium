// SPDX-License-Identifier: AGPL-3.0-only
/**
 * TEXT THAT IS NO DAY OR TIME IS REFUSED, on SQLite, Postgres and MySQL.
 * Postgres and MySQL refuse "the first of December" or a 30 February for a
 * date, and SQLite kept either as one. Now the write path refuses it on all
 * three, naming the column, before anything is sent; on SQLite only the
 * spellings its own date functions read go in.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { namesNoWhen } from '../src/crud/when-text.js';
import { SOURCE_LEGS, type ServedSource, type SourceSpec } from './public-source-dialects.js';

const SPEC: SourceSpec = {
  ddl: {
    sqlite: ['CREATE TABLE visits (id INTEGER PRIMARY KEY AUTOINCREMENT, name VARCHAR(80) NOT NULL, due_on DATE, met_at TIMESTAMP, met_tz TIMESTAMPTZ, at_time TIME)'],
    postgres: ['CREATE TABLE visits (id serial PRIMARY KEY, name varchar(80) NOT NULL, due_on date, met_at timestamp, met_tz timestamptz, at_time time)'],
    mysql: ['CREATE TABLE visits (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(80) NOT NULL, due_on DATE, met_at DATETIME, met_tz TIMESTAMP NULL, at_time TIME)'],
  },
  seed: ["INSERT INTO visits (name, due_on) VALUES ('seed', '2026-11-02')"],
};

/** Refused on every engine. */
const NO_WHEN: [string, string][] = [
  ['due_on', 'the first of December'],
  ['due_on', '2026-02-30'],
  ['due_on', '2026-13-01'],
  ['due_on', '2027-02-29'],
  ['met_at', 'nope'],
  ['met_at', '2026-12-01T25:00:00'],
  ['met_at', '2026-02-30T10:00:00'],
  ['met_tz', 'soon'],
  ['met_tz', '2026-12-01T10:61:00Z'],
  ['at_time', 'noon'],
  ['at_time', '09:60'],
];
/** Kept on every engine. */
const WHEN: [string, string][] = [
  ['due_on', '2026-12-01'],
  ['due_on', '2028-02-29'],
  ['met_at', '2026-12-01 10:00:00'],
  ['met_at', '2026-12-01T10:00:00Z'],
  ['met_tz', '2026-12-01T10:00:00+01:00'],
  ['met_tz', '2026-12-01'],
  ['at_time', '09:30'],
  ['at_time', '9:30:15'],
];

interface Refusal {
  error: { code: string; details?: { fields?: Record<string, { code: string }> } };
}

describe('text that names no day or time', () => {
  it('is judged by its calendar and its clock on every engine, and by its spelling on SQLite', () => {
    for (const dialect of ['sqlite', 'postgres', 'mysql', undefined] as const) {
      expect(namesNoWhen('date', '2026-02-29', dialect), String(dialect)).toBe(true);
      expect(namesNoWhen('date', '2024-02-29', dialect), String(dialect)).toBe(false);
      expect(namesNoWhen('timestamp', '2026-12-01 24:00:00', dialect), String(dialect)).toBe(false);
      expect(namesNoWhen('timestamp', '2026-12-01 24:01', dialect), String(dialect)).toBe(true);
      expect(namesNoWhen('date', 'Dec', dialect), String(dialect)).toBe(true);
      expect(namesNoWhen('time', '24:00', dialect), String(dialect)).toBe(false);
    }
    // The words Postgres reads, and the spellings either other engine reads, are theirs to judge.
    for (const text of ['today', 'epoch', '20261201', '2026-1-5', 'Dec 1 2026', '2026-12-01 10:00 Europe/Berlin']) {
      expect(namesNoWhen('date', text, 'postgres'), text).toBe(false);
      expect(namesNoWhen('date', text, 'mysql'), text).toBe(false);
      expect(namesNoWhen('date', text, 'sqlite'), text).toBe(true);
    }
    expect(namesNoWhen('date', '20261340', 'postgres')).toBe(true);
    // MySQL's TIME holds a span; a time of day ends at 24:00 elsewhere.
    expect(namesNoWhen('time', '25:00', 'mysql')).toBe(false);
    expect(namesNoWhen('time', '25:00', 'postgres')).toBe(true);
    expect(namesNoWhen('time', '25:00', 'sqlite')).toBe(true);
    expect(namesNoWhen('time', '09:30:60', 'postgres')).toBe(false);
    expect(namesNoWhen('time', '09:30:60', 'sqlite')).toBe(true);
    expect(namesNoWhen('time', '09:30+01', 'sqlite')).toBe(true);
    expect(namesNoWhen('timestamptz', '2026-12-01T10:00:00.123+01:00', 'sqlite')).toBe(false);
    expect(namesNoWhen('timestamptz', '2026-12-01 10:00:00 Z', 'sqlite')).toBe(false);
    expect(namesNoWhen('timestamp', '2026-12-01T9:00', 'sqlite')).toBe(true);
  });
});

for (const leg of SOURCE_LEGS) {
  describe.skipIf(!leg.available)(`text that is no day or time is refused [${leg.dialect}]`, () => {
    let s: ServedSource;
    let table = '';
    const staff = (method: 'POST' | 'PATCH', url: string, payload: Record<string, unknown>) => s.app.inject({ method, url: `/api/v1/data/${s.connectionId}/${table}${url}`, headers: { cookie: s.cookie }, payload });
    const stored = async () => s.query('SELECT id, name FROM visits ORDER BY id');

    beforeAll(async () => {
      s = await leg.serve(SPEC);
      const tables = await s.app.inject({ method: 'GET', url: `/api/v1/public-endpoints?connectionId=${s.connectionId}`, headers: { cookie: s.cookie } });
      table = (tables.json() as { sources: { id: string }[] }).sources.find((x) => x.id.endsWith('visits'))?.id ?? '';
    }, 120_000);
    afterAll(async () => {
      await s?.close();
    });

    it('refuses each on a create and a change, naming the column, as Postgres and MySQL do, and stores nothing', async () => {
      const before = await stored();
      for (const [column, value] of NO_WHEN) {
        for (const reply of [await staff('POST', '', { values: { name: 'Ann', [column]: value } }), await staff('PATCH', '/1', { values: { [column]: value } })]) {
          expect(reply.statusCode, `${column} ${value}: ${reply.body}`).toBe(422);
          expect((reply.json() as Refusal).error.code).toBe('VALIDATION_FAILED');
          expect((reply.json() as Refusal).error.details?.fields, `${column} ${value}`).toEqual({ [column]: { code: 'invalid' } });
        }
      }
      expect(await stored()).toEqual(before);
    });

    it('keeps a day, a moment and a time of day each engine reads', async () => {
      for (const [column, value] of WHEN) {
        const reply = await staff('POST', '', { values: { name: 'Bo', [column]: value } });
        expect(reply.statusCode, `${column} ${value}: ${reply.body}`).toBe(201);
      }
    });

    it.runIf(leg.dialect === 'sqlite')('on SQLite, refuses a day its date functions cannot read', async () => {
      for (const value of ['2026-1-5', '20261201', 'Dec 1 2026', 'today']) {
        const reply = await staff('POST', '', { values: { name: 'Cy', due_on: value } });
        expect(reply.statusCode, `${value}: ${reply.body}`).toBe(422);
        expect((reply.json() as Refusal).error.details?.fields).toEqual({ due_on: { code: 'invalid' } });
      }
      expect((await staff('POST', '', { values: { name: 'Cy', at_time: '25:00' } })).statusCode).toBe(422);
    });
  });
}
