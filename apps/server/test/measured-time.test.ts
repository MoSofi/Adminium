// SPDX-License-Identifier: AGPL-3.0-only
/**
 * TIME THE SERVER MEASURES (`publicAccess[].measured`), on SQLite, Postgres
 * and MySQL. A learner's progress on a lesson completes when they spent long
 * enough on it, and a later lesson opens behind it. The browser says how long;
 * the server keeps no more than its own clock saw pass between saves, so one
 * save of a day, a second after the row was made, completes nothing and opens
 * nothing. Staff still write any number.
 */
import { validateManifest } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { lessonsHolds, school } from '../../../packages/manifest/test/courses-fixture.js';
import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.19' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;
const DAY = 86_400;

/** A moment as every engine reads it written: UTC, no zone (what the gate compares in SQL). */
const ago = (seconds: number): string => new Date(Date.now() - seconds * 1000).toISOString().slice(0, 19).replace('T', ' ');
/** A moment Adminium reads back itself: zone-less, on the server's own clock, as the engine reads a stored moment. */
const local = (seconds: number): string => {
  const at = new Date(Date.now() - seconds * 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${String(at.getFullYear())}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}:${two(at.getMinutes())}:${two(at.getSeconds())}`;
};

function manifest(): Doc {
  const { membership: _all, ...holds } = lessonsHolds();
  const doc = school({ lessons: { holds }, progress: { writable: ['lesson_id', 'seconds', 'position'], measured: { column: 'seconds', at: 'counted_at' } } });
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.19' };
  const progress = (doc['requiredSchema'] as { tables: Doc[] }).tables.find((table) => table['ref'] === 'progress')!;
  const columns = progress['columns'] as Doc[];
  // Done once a minute was spent on it, stamped by the server; the moment the time is counted from, Adminium's.
  columns.splice(columns.findIndex((column) => column['ref'] === 'completed_at'), 1);
  // A guest writes it and a formula reads it: held to a day, as an app holds it.
  (columns.find((column) => column['ref'] === 'seconds')!)['rules'] = { validation: { min: 0, max: DAY } };
  columns.push(
    { ref: 'reached', type: 'int', nullable: true, rules: { formula: { if: [{ gte: [{ coalesce: ['seconds', 0] }, 60] }, 1, 0] } } },
    { ref: 'completed_at', type: 'timestamptz', nullable: true, rules: { stamp: { set: 'now', on: { column: 'reached', values: [1] } } } },
    { ref: 'counted_at', type: 'timestamptz', nullable: true },
    { ref: 'position', type: 'int', nullable: true },
  );
  return doc;
}

describe.each(LEGS)('time the server measures — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let mia: string;
  let id: number;

  const titles = async (): Promise<string[]> => {
    const res = await g.request('GET', '/records/lessons_verified', { session: mia });
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { data: { title: string }[] }).data.map((row) => row.title).sort();
  };
  const save = (values: Doc) => g.request('PATCH', `/records/progress_verified/${String(id)}`, { payload: { values }, session: mia });
  const row = async () => {
    const found = (await h.rows(`select seconds, completed_at, counted_at from progress where id = ${String(id)}`))[0]!;
    return { seconds: Number(found['seconds']), completed: found['completed_at'] !== null, counted: found['counted_at'] !== null };
  };

  beforeAll(async () => {
    if (!available) return;
    const parsed = validateManifest(manifest());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    h = await installInvoicing(dialect, manifest());
    await mailReady(h.meta);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com')`);
    await h.rows(`insert into courses (id, title) values (1, 'Spanish')`);
    await h.rows(`insert into lessons (id, course_id, title, opens_at, drip_days) values (1, 1, 'Hola', null, null), (2, 1, 'After Hola', null, null)`);
    await h.rows(`insert into lesson_prerequisites (id, lesson_id, needs_lesson_id) values (1, 2, 1)`);
    await h.rows(`insert into enrolments (id, person_id, course_id, class_id, state, starts_at, ends_at) values (1, 1, 1, null, 'active', '${ago(DAY)}', null)`);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    mia = await g.signIn('mia@example.com');
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  it.skipIf(!available)('counts nothing a browser says on the row it makes, and starts the clock', async () => {
    expect(await titles()).toEqual(['Hola']);
    const made = await g.request('POST', '/records/progress_verified', { payload: { values: { lesson_id: 1, seconds: DAY } }, session: mia });
    expect(made.statusCode, made.body).toBe(201);
    id = (made.json() as { data: { id: number } }).data.id;
    expect(await row()).toEqual({ seconds: 0, completed: false, counted: true });
  });

  it.skipIf(!available)('completes no lesson by one save of a day, and opens nothing behind it', async () => {
    const saved = await save({ seconds: DAY });
    expect(saved.statusCode, saved.body).toBe(200);
    const after = await row();
    expect(after.seconds).toBeLessThanOrEqual(2);
    expect(after.completed).toBe(false);
    expect(await titles()).toEqual(['Hola']);
    // The moment counted from is Adminium's: a browser never sets it back.
    expect((await save({ seconds: DAY, counted_at: '2020-01-01T00:00:00Z' })).statusCode).toBe(400);
  });

  it.skipIf(!available)('counts the time that passed between saves, and opens the next lesson once it is enough', async () => {
    // Two minutes on the lesson since the last counted save.
    await h.rows(`update progress set counted_at = '${local(120)}' where id = ${String(id)}`);
    const before = (await row()).seconds;
    expect((await save({ seconds: DAY })).statusCode).toBe(200);
    const after = await row();
    expect(after.seconds).toBeGreaterThanOrEqual(before + 119);
    expect(after.seconds).toBeLessThanOrEqual(before + 122);
    expect(after.completed).toBe(true);
    expect(await titles()).toEqual(['After Hola', 'Hola']);
  });

  it.skipIf(!available)('keeps a lower number as sent, and a save that writes no time leaves the clock alone', async () => {
    expect((await save({ seconds: 10 })).statusCode).toBe(200);
    expect((await row()).seconds).toBe(10);
    await h.rows(`update progress set counted_at = '${local(30)}' where id = ${String(id)}`);
    expect((await save({ position: 42 })).statusCode).toBe(200);
    expect((await save({ seconds: DAY })).statusCode).toBe(200);
    const counted = (await row()).seconds;
    expect(counted).toBeGreaterThanOrEqual(39);
    expect(counted).toBeLessThanOrEqual(42);
  });

  it.skipIf(!available)('lets staff write any number: a person’s act, not the browser’s', async () => {
    const w = await writerFor(h);
    await w.update('progress', id, { seconds: 5000 });
    expect((await row()).seconds).toBe(5000);
  });
});
