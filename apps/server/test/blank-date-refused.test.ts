// SPDX-License-Identifier: AGPL-3.0-only
/**
 * BLANK TEXT IS NO DATE, on SQLite, Postgres and MySQL. Postgres and MySQL
 * refuse `""` for a day or a time; SQLite kept it, so a required date held
 * nothing on one engine and was refused on the other two. Now the write path
 * refuses it on all three, naming the column, before anything is sent.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { SOURCE_LEGS, type ServedSource, type SourceSpec } from './public-source-dialects.js';

const SPEC: SourceSpec = {
  ddl: {
    sqlite: ['CREATE TABLE visits (id INTEGER PRIMARY KEY AUTOINCREMENT, name VARCHAR(80) NOT NULL, due_on DATE NOT NULL, met_at TIMESTAMP)'],
    postgres: ['CREATE TABLE visits (id serial PRIMARY KEY, name varchar(80) NOT NULL, due_on date NOT NULL, met_at timestamp)'],
    mysql: ['CREATE TABLE visits (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(80) NOT NULL, due_on DATE NOT NULL, met_at DATETIME)'],
  },
  seed: ["INSERT INTO visits (name, due_on) VALUES ('seed', '2026-11-02')"],
};

interface Refusal {
  error: { code: string; details?: { fields?: Record<string, { code: string }> } };
}

let served: ServedSource | null = null;
afterEach(async () => {
  await served?.close();
  served = null;
});

for (const leg of SOURCE_LEGS) {
  describe.skipIf(!leg.available)(`a blank date is refused [${leg.dialect}]`, () => {
    it('refuses "" for a day or a time on a create and a change, naming the column, and stores nothing', async () => {
      served = await leg.serve(SPEC);
      const s = served;
      const tables = await s.app.inject({ method: 'GET', url: `/api/v1/public-endpoints?connectionId=${s.connectionId}`, headers: { cookie: s.cookie } });
      const table = (tables.json() as { sources: { id: string }[] }).sources.find((x) => x.id.endsWith('visits'))?.id ?? '';
      const staff = (method: 'POST' | 'PATCH', url: string, payload: Record<string, unknown>) => s.app.inject({ method, url: `/api/v1/data/${s.connectionId}/${table}${url}`, headers: { cookie: s.cookie }, payload });
      const fieldsOf = (reply: { json: () => unknown }) => (reply.json() as Refusal).error.details?.fields;
      const stored = async () => s.query('SELECT id, name FROM visits ORDER BY id');
      const before = await stored();

      const created = await staff('POST', '', { values: { name: 'Ann', due_on: '' } });
      expect(created.statusCode, created.body).toBe(422);
      expect((created.json() as Refusal).error.code).toBe('VALIDATION_FAILED');
      expect(fieldsOf(created)).toEqual({ due_on: { code: 'invalid' } });
      const spaces = await staff('POST', '', { values: { name: 'Ann', due_on: '2026-11-03', met_at: '   ' } });
      expect(spaces.statusCode, spaces.body).toBe(422);
      expect(fieldsOf(spaces)).toEqual({ met_at: { code: 'invalid' } });
      const changed = await staff('PATCH', '/1', { values: { due_on: '' } });
      expect(changed.statusCode, changed.body).toBe(422);
      expect(fieldsOf(changed)).toEqual({ due_on: { code: 'invalid' } });
      expect(await stored()).toEqual(before);

      // A day, and an empty time as no time at all, still go in.
      const good = await staff('POST', '', { values: { name: 'Bo', due_on: '2026-11-04', met_at: null } });
      expect(good.statusCode, good.body).toBe(201);
    });
  });
}
