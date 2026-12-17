// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A COURSE'S COMPLETION IS WORKED OUT ON THE SERVER (plan 92 LA9, D46), on
 * SQLite, Postgres and MySQL.
 *
 * A learner's progress row keeps the seconds watched; the lesson's length is
 * copied in, a formula says whether enough was watched, and a stamp keeps the
 * moment it first was. The enrolment counts the lessons reached (a total of
 * its progress rows), a formula says whether that is all of them, and a stamp
 * keeps the moment the course was complete. The progress row is what the save
 * wrote; the enrolment moved under it. Its `complete` is marked `announce`, so
 * the move is told once the save has committed — to the rules and the app's
 * emails, as a change of the enrolment that nobody made by hand.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import { validateManifest } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { heardOrigin, type RecordWriteEvent } from '../src/crud/after-record-write.js';
import { tellSettledMoves } from '../src/crud/settled-told.js';
import type { SettledMove } from '../src/crud/write-service.js';
import { installInvoicing, invoicingManifest, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

function manifest(): Record<string, unknown> {
  const doc = invoicingManifest([
    { ref: 'lessons', columns: [id, { ref: 'title', type: 'text', maxLength: 80 }, { ref: 'minutes', type: 'int', nullable: true }] },
    {
      ref: 'enrolments',
      columns: [
        id,
        { ref: 'lessons_of', type: 'int', nullable: true },
        { ref: 'lessons_done', type: 'int', nullable: true, rules: { rollup: { from: 'progress', via: 'enrolment_id', count: true, where: { column: 'reached', eq: 1 } } } },
        { ref: 'complete', type: 'int', nullable: true, rules: { formula: { if: [{ gte: [{ coalesce: ['lessons_done', 0] }, { coalesce: ['lessons_of', 1] }] }, 1, 0] }, announce: true } },
        { ref: 'completed_at', type: 'timestamptz', nullable: true, rules: { stamp: { set: 'now', on: { column: 'complete', values: [1] } } } },
      ],
    },
    {
      ref: 'progress',
      columns: [
        id,
        { ref: 'enrolment_id', type: 'fk', references: 'enrolments' },
        { ref: 'lesson_id', type: 'fk', references: 'lessons' },
        { ref: 'seconds', type: 'int', nullable: true },
        { ref: 'minutes', type: 'int', nullable: true, rules: { copy: { via: 'lesson_id', from: 'minutes' } } },
        // Nine tenths of the lesson watched: 54 seconds a minute.
        { ref: 'reached', type: 'int', rules: { formula: { if: [{ gte: [{ coalesce: ['seconds', 0] }, { mul: [{ coalesce: ['minutes', 0] }, 54] }] }, 1, 0] } } },
        { ref: 'completed_at', type: 'timestamptz', nullable: true, rules: { stamp: { set: 'now', on: { column: 'reached', values: [1] } } } },
      ],
    },
  ]);
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.15' };
  return doc;
}

describe.each(LEGS)('a course’s completion, worked out and told — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let w: Awaited<ReturnType<typeof writerFor>>;
  let moves: { moves: readonly SettledMove[]; origin: string }[] = [];
  let app: FastifyInstance;
  const heard: RecordWriteEvent[] = [];

  const enrolment = async (key: number) => (await h.rows(`select lessons_done, complete, completed_at from ${h.real('enrolments')} where id = ${String(key)}`))[0]!;

  beforeAll(async () => {
    if (!available) return;
    const parsed = validateManifest(manifest());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    h = await installInvoicing(dialect, manifest());
    w = await writerFor(h, 'Europe/London', { settled: async ({ moves: told, context }) => void moves.push({ moves: told, origin: context.origin }) });
    await h.rows(`insert into ${h.real('lessons')} (id, title, minutes) values (1, 'Hola', 10), (2, 'Adiós', 5)`);
    app = Fastify();
    // What hears a record's change on a real server: the rules and the app's emails.
    app.decorate('automations', { onRecordEvent: async (event: RecordWriteEvent) => void heard.push(event) } as never);
    app.decorate('outbox', { onRecordEvent: async () => undefined } as never);
    await app.ready();
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await app.close();
    await h.close();
  });

  it.skipIf(!available)('stamps a lesson complete once enough is watched, and the course once every lesson is', async () => {
    const enrolled = await w.create('enrolments', { lessons_of: 2 });
    const key = Number(enrolled['id']);
    expect(Number((await enrolment(key))['complete'])).toBe(0);
    moves = [];

    // A little of Hola: nothing reached, nothing moved that anyone is told of.
    const hola = await w.create('progress', { enrolment_id: key, lesson_id: 1, seconds: 60 });
    expect(Number(hola['reached'])).toBe(0);
    expect(hola['completed_at'] ?? null).toBeNull();
    expect(moves).toEqual([]);

    // Enough of Hola: the lesson is stamped, the course counts one, still not complete.
    const watched = (await w.update('progress', Number(hola['id']), { seconds: 560 })).after!;
    expect(Number(watched['reached'])).toBe(1);
    expect(watched['completed_at']).not.toBeNull();
    expect(Number((await enrolment(key))['lessons_done'])).toBe(1);
    expect(moves).toEqual([]);

    // All of Adiós at once, from the learner's door: the course turns complete, stamped, and told once.
    await w.create('progress', { enrolment_id: key, lesson_id: 2, seconds: 300 }, { origin: 'public', hops: 0, actor: { kind: 'public', id: null, label: 'A learner' }, request: null });
    const done = await enrolment(key);
    expect([Number(done['lessons_done']), Number(done['complete'])]).toEqual([2, 1]);
    expect(done['completed_at']).not.toBeNull();
    expect(moves).toHaveLength(1);
    expect(moves[0]!.origin).toBe('public');
    expect(moves[0]!.moves).toHaveLength(1);
    const move = moves[0]!.moves[0]!;
    expect(move.table.name).toBe(h.real('enrolments'));
    expect(move.changed).toEqual(['complete']);
    expect(Number(move.was['complete'])).toBe(0);
    expect(Number(move.pk['id'])).toBe(key);

    // Told as a change of the enrolment nobody made: from 0 to 1, settled, by the door the save came through.
    await tellSettledMoves(app, { manager: h.manager, connectionId: h.connectionId, moves: moves[0]!.moves, context: { origin: 'public', hops: 0, actor: null, request: null } });
    expect(heard).toHaveLength(1);
    expect(heard[0]).toMatchObject({ action: 'update', origin: 'public', cause: 'settled', entity: { pk: { id: move.pk['id'] } } });
    expect([Number(heard[0]!.before!['complete']), Number(heard[0]!.after!['complete'])]).toEqual([0, 1]);
    expect(heard[0]!.after!['completed_at']).not.toBeNull();

    // A save that moves the count but not the announced figure tells nothing: watching Hola again.
    moves = [];
    await w.update('progress', Number(hola['id']), { seconds: 600 });
    expect(moves).toEqual([]);
  });

  it.skipIf(!available)('a figure moved back within the save is not told, and a staff write is heard as the dashboard', async () => {
    const enrolled = await w.create('enrolments', { lessons_of: 1 });
    const key = Number(enrolled['id']);
    moves = [];
    const row = await w.create('progress', { enrolment_id: key, lesson_id: 2, seconds: 300 });
    expect(moves).toHaveLength(1);
    expect(moves[0]!.origin).toBe('dashboard');
    // Taken back below the mark: the course is no longer complete, and that is told too (1 → 0).
    moves = [];
    await w.update('progress', Number(row['id']), { seconds: 10 });
    expect(Number((await enrolment(key))['complete'])).toBe(0);
    expect(moves).toHaveLength(1);
    expect(Number(moves[0]!.moves[0]!.was['complete'])).toBe(1);
  });

  it('hears a door that is Adminium’s own as an automation, so the loop guard counts it', () => {
    expect(heardOrigin('dashboard')).toBe('dashboard');
    expect(heardOrigin('undo')).toBe('dashboard');
    expect(heardOrigin('import')).toBe('bulk');
    expect(heardOrigin('public')).toBe('public');
    expect(heardOrigin('membership')).toBe('automation');
    expect(heardOrigin('ledger')).toBe('automation');
  });
});
