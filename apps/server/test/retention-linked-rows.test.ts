// SPDX-License-Identifier: MIT
/**
 * A class that deletes, when other rows name the ones that are due, through a
 * real install on every engine. App tables' links have no delete action, so
 * the database refuses a row while anything points at it:
 *  - a link nobody promised to keep lets go of the row (a mail in the app's own
 *    message table, another record), and nobody is mailed or told because of it;
 *  - rows of the same class go before the row they hang on, whatever order the
 *    app lists them in, and one that is not due yet keeps it;
 *  - a row another record really needs stays, alone: every other one goes, and
 *    the one that stays is counted. Nobody is told while the other goes in its
 *    own class's time, and once when it never would.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { filesRepo, holdsRepo, sweepRunsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { RETENTION_GC_SCHEDULE_NAME } from '../src/compose.js';
import { STAYS_NOTICE } from '../src/retention/stays.js';
import { forgetStarts, weekIsOver } from './record-classes.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, nullable = true) => ({ ref, type: 'text', maxLength: 120, nullable });
const date = (ref: string) => ({ ref, type: 'date', nullable: true });
const at = (ref: string) => ({ ref, type: 'timestamptz', nullable: true });
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, nullable });

const cls = (key: string, tables: string[], from: string[] = ['on_day']) => ({
  key,
  label: { 'en-US': key[0]!.toUpperCase() + key.slice(1) },
  tables,
  person: Object.fromEntries(tables.map((table) => [table, 'person_id'])),
  keep: { n: 1, unit: 'years', from },
  then: 'delete',
});

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'linkapp',
  name: 'Studio',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Studio.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['recordClasses.while'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'people', keyField: 'name', columns: [id, text('name', false), text('email')] },
      // Named by a mail and by a note, whose links may be empty.
      { ref: 'waiting', columns: [id, fk('person_id', 'people'), date('on_day'), { ref: 'scan', type: 'text', maxLength: 191, nullable: true, rules: { file: { accept: ['pdf'], maxBytes: 1_048_576 } } }] },
      { ref: 'remarks', columns: [id, fk('waiting_id', 'waiting', true), text('body')] },
      // Listed before the rows that hang on it; a post may answer a post.
      { ref: 'posts', columns: [id, fk('person_id', 'people'), fk('parent_id', 'posts', true), date('on_day')] },
      { ref: 'reports', columns: [id, fk('person_id', 'people'), fk('post_id', 'posts'), date('on_day')] },
      // Each hangs on another of its own table, the first on itself.
      { ref: 'chain', columns: [id, fk('person_id', 'people'), fk('after_id', 'chain'), date('on_day')] },
      // Held by its lines, which no class names.
      { ref: 'orders', columns: [id, fk('person_id', 'people'), date('on_day')] },
      { ref: 'order_lines', label: { 'en-US': 'Order line' }, labelPlural: { 'en-US': 'Order lines' }, columns: [id, fk('order_id', 'orders'), text('title')] },
      // Counted from its visit's day: without the link it would never be due.
      { ref: 'visits', columns: [id, fk('person_id', 'people'), date('on_day')] },
      { ref: 'visit_notes', columns: [id, fk('person_id', 'people'), fk('visit_id', 'visits', true), text('body')] },
      // A decision and what was said against it, each kept its own time; a reply to that is only emptied, never deleted.
      { ref: 'decisions', columns: [id, fk('person_id', 'people'), date('on_day')] },
      { ref: 'objections', label: { 'en-US': 'Objection' }, labelPlural: { 'en-US': 'Objections' }, columns: [id, fk('person_id', 'people'), fk('decision_id', 'decisions'), date('on_day')] },
      { ref: 'objection_marks', columns: [id, fk('person_id', 'people'), fk('objection_id', 'objections'), date('on_day')] },
      // Kept while a pass holds their person; one that names nobody never falls due.
      { ref: 'passes', columns: [id, fk('person_id', 'people'), { ref: 'state', type: 'enum', enum: ['active', 'ended'], default: 'active' }, at('ended_at')] },
      { ref: 'flags', columns: [id, fk('person_id', 'people', true), fk('mark_id', 'objection_marks'), date('on_day')] },
      { ref: 'replies', columns: [id, fk('person_id', 'people'), fk('decision_id', 'decisions'), date('on_day'), text('body')] },
      // The first counts from its last message, and the message can't be without its thread.
      { ref: 'threads', columns: [id, fk('person_id', 'people'), { ref: 'last_id', type: 'fk', references: 'thread_messages', nullable: true }] },
      { ref: 'thread_messages', columns: [id, fk('person_id', 'people'), fk('thread_id', 'threads'), date('on_day')] },
      {
        ref: 'outbox',
        columns: [id, { ref: 'kind', type: 'enum', enum: ['free'] }, { ref: 'status', type: 'enum', enum: ['queued', 'held', 'sent', 'failed', 'skipped'], default: 'queued' }, text('to_address'), at('due_at'), at('sent_at'), text('error'), text('skip_reason'), fk('waiting_id', 'waiting', true), fk('person_id', 'people', true)],
      },
    ],
  },
  outbox: {
    table: 'outbox',
    columns: { kind: 'kind', status: 'status', to: 'to_address', due: 'due_at', sentAt: 'sent_at', error: 'error', skipReason: 'skip_reason' },
    links: { waiting: 'waiting_id' },
    recipient: { via: 'person_id', table: 'people', email: 'email', name: 'name' },
    kinds: { free: 'linkapp-free' },
    classes: { free: 'service' },
  },
  emailTemplates: [{ key: 'linkapp-free', name: 'A free place', locales: { 'en-US': { subject: 'A free place', blocks: [{ block: 'email.text', data: { text: 'Hello.' } }] } } }],
  recordClasses: [cls('waiting', ['waiting']), cls('talk', ['posts', 'reports']), cls('chain', ['chain']), cls('orders', ['orders']), cls('visits', ['visits']), cls('visit-notes', ['visit_notes'], ['visit_id', 'on_day']),
    cls('decisions', ['decisions']), cls('objections', ['objections', 'objection_marks']),
    { ...cls('flags', ['flags']), keep: { n: 1, unit: 'years', from: ['on_day'], while: [{ table: 'passes', person: 'person_id', open: { column: 'state', in: ['active'] }, ended: 'ended_at' }] } },
    { ...cls('replies', ['replies']), then: 'empty', empties: ['body'] },
    cls('threads', ['threads'], ['last_id', 'on_day']), cls('thread-messages', ['thread_messages'])],
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'page:@link-people:view'] }],
  pages: [{ ref: 'link-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

const OLD = '2020-01-01';
const NEW = '2999-01-01';

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`rows of a record class other rows name [${dialect}]`, () => {
    let s: WholeServer;
    let ada: number;
    const quoted = (ref: string) => {
      const [schema, bare] = [s.t(ref).split('.')[0]!, s.t(ref).split('.').pop()!];
      return dialect === 'postgres' ? `"${schema}"."${bare}"` : bare;
    };
    const all = (ref: string) => s.rows(`SELECT * FROM ${quoted(ref)} ORDER BY id`);
    const ids = async (ref: string) => (await all(ref)).map((row) => Number(row['id']));
    const add = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      const res = await s.make('owner', ref, values);
      expect(said(res), res.body).toBe('ok');
      return Number((res.json() as { data: { id: unknown } }).data.id);
    };
    const mail = async (status: string, waiting: number): Promise<void> => {
      await s.rows(`INSERT INTO ${quoted('outbox')} (kind, status, to_address, waiting_id, person_id) VALUES ('free', '${status}', 'ada@link.test', ${String(waiting)}, ${String(ada)})`);
    };
    /** One night. Each is a class's first, so a few old rows go at once (`retention-late-rows` has what waits). */
    const night = async (first = true) => {
      if (first) await forgetStarts(s.meta);
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      return (await sweepRunsRepo(s.meta).latest())!;
    };
    const name = (key: string) => `${s.connectionId}/linkapp/${key}`;
    /** What Record keeping says of a class's rows that had to stay. */
    const shown = async (key: string): Promise<unknown> => (await figures(key)).stays;
    /** And of those that only wait for a record of another class. */
    const together = async (key: string): Promise<unknown> => (await figures(key)).together;
    const figures = async (key: string): Promise<{ stays: unknown; together: unknown }> => {
      const res = await s.get('owner', '/api/v1/privacy/records/classes');
      expect(said(res), res.body).toBe('ok');
      const { apps } = (res.json() as { data: { apps: { app: string; classes: { key: string; stays: unknown; together: unknown }[] }[] } }).data;
      return apps.find((one) => one.app === 'linkapp')!.classes.find((one) => one.key === key)!;
    };
    const told = async (of = 'Orders'): Promise<unknown[]> =>
      (await s.meta.db.selectFrom('adminium_notifications').select(['title', 'body']).where('kind', '=', STAYS_NOTICE).orderBy('id').execute()).filter((row) => row.title.startsWith(`${of}:`)).map((row) => [row.title, row.body]);

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), {});
      ada = await add('people', { name: 'Ada', email: 'ada@link.test' });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('deletes a row a mail or another record names by a link that may be empty', async () => {
      const mailed = await add('waiting', { person_id: ada, on_day: OLD });
      const plain = await add('waiting', { person_id: ada, on_day: OLD });
      const young = await add('waiting', { person_id: ada, on_day: NEW });
      await mail('sent', mailed);
      await mail('queued', mailed);
      await mail('sent', young);
      await add('remarks', { waiting_id: mailed, body: 'Asked twice' });
      const run = await night();
      expect(run.classes[name('waiting')]).toEqual({ action: 'delete', count: 2, failed: false });
      expect(await ids('waiting')).toEqual([young]);
      expect([mailed, plain]).not.toContain(young);
      const mails = await all('outbox');
      expect(mails.map((row) => [row['status'], row['waiting_id'] === null ? null : Number(row['waiting_id'])])).toEqual([
        ['sent', null],
        // Nobody is written to about a row that is gone.
        ['skipped', null],
        ['sent', young],
      ]);
      // Nor is the emptied link anybody's change: the record that lost it has only the line of its making.
      const history = await s.meta.db.selectFrom('adminium_audit_log').select('action').where('entityTable', 'like', '%remarks').execute();
      expect(history.map((row) => row.action)).toEqual(['record.create']);
      expect((await all('remarks')).map((row) => [row['waiting_id'], row['body']])).toEqual([[null, 'Asked twice']]);
    });

    it('puts a row\'s files in the bin as it goes, and leaves those of a row that stays', async () => {
      const file = async (row: number, filename: string, attached: boolean): Promise<string> =>
        (await filesRepo(s.meta).create({ filename, mime: 'application/pdf', sizeBytes: 10, sha256: 'x', kind: 'upload', ...(attached ? { entity: { connectionId: s.connectionId, table: s.t('waiting'), pk: { id: row }, label: String(row) } } : {}) })).id;
      const binned = async (one: string): Promise<boolean> => ((await filesRepo(s.meta).findById(one))?.deletedAt ?? null) !== null;
      const [old, young] = [await add('waiting', { person_id: ada, on_day: OLD }), await add('waiting', { person_id: ada, on_day: NEW })];
      const [scan, beside, kept] = [await file(old, 'scan.pdf', false), await file(old, 'beside.pdf', true), await file(young, 'kept.pdf', true)];
      await s.rows(`UPDATE ${quoted('waiting')} SET scan = '${scan}' WHERE id = ${String(old)}`);
      await night();
      expect(await ids('waiting')).not.toContain(old);
      expect([await binned(scan), await binned(beside), await binned(kept)]).toEqual([true, true, false]);
    });

    it('deletes the rows that hang on a row of the same class first, whatever the app lists first', async () => {
      const asked = await add('posts', { person_id: ada, on_day: OLD });
      const answer = await add('posts', { person_id: ada, parent_id: asked, on_day: OLD });
      const late = await add('posts', { person_id: ada, parent_id: asked, on_day: NEW });
      await add('reports', { person_id: ada, post_id: answer, on_day: OLD });
      const run = await night();
      expect(run.classes[name('talk')]).toEqual({ action: 'delete', count: 2, failed: false });
      expect(await ids('reports')).toEqual([]);
      // The question waits for its younger answer, which stays an answer.
      expect((await all('posts')).map((row) => [Number(row['id']), row['parent_id'] === null ? null : Number(row['parent_id'])])).toEqual([[asked, null], [late, asked]]);
      expect([await shown('talk'), await together('talk'), await told('Talk')]).toEqual([null, { rows: 1, by: ['posts'] }, []]);
      await s.rows(`UPDATE ${quoted('posts')} SET on_day = '${OLD}' WHERE id = ${String(late)}`);
      expect((await night()).classes[name('talk')]?.count).toBe(2);
      expect(await ids('posts')).toEqual([]);
      expect(await together('talk')).toBeNull();
    });

    it('takes rows of one table that hang on one another in one night, the last first', async () => {
      await s.rows(`INSERT INTO ${quoted('chain')} (id, person_id, after_id, on_day) VALUES (1, ${String(ada)}, 1, '${OLD}'), (2, ${String(ada)}, 1, '${OLD}'), (3, ${String(ada)}, 2, '${OLD}')`);
      const { classes } = await night();
      // MySQL never deletes a row that names itself: a refusal nothing says ahead, so the row stays, is counted, and names no other record.
      const left = dialect === 'mysql' ? [1] : [];
      expect(classes[name('chain')]).toEqual({ action: 'delete', count: 3 - left.length, failed: false });
      expect(await ids('chain')).toEqual(left);
      expect(await shown('chain')).toEqual(left.length === 0 ? null : { rows: 1, by: [] });
    });

    it('leaves only the row another record needs, says so on Record keeping, and tells it once', async () => {
      const first = await add('orders', { person_id: ada, on_day: OLD });
      const line = await add('order_lines', { order_id: first, title: 'Mat' });
      for (let n = 0; n < 5; n += 1) await add('orders', { person_id: ada, on_day: OLD });
      const run = await night();
      expect(await ids('orders')).toEqual([first]);
      expect(await ids('order_lines')).toEqual([line]);
      // Nothing failed: what could go went, and is counted.
      expect(run.state).toBe('ran');
      expect(run.classes[name('orders')]).toEqual({ action: 'delete', count: 5, failed: false });
      expect(await shown('orders')).toEqual({ rows: 1, by: ['Order lines'] });
      expect(await shown('waiting')).toBeNull();
      expect(await told()).toEqual([['Orders: 1 row could not be deleted', expect.stringContaining('other records still need them (Order lines)')]]);
      const audited = await s.meta.db.selectFrom('adminium_audit_log').select('changes').where('action', '=', 'privacy.records.swept').execute();
      expect(audited.map((row) => JSON.stringify(row.changes)).filter((line) => line.includes('orders'))).toHaveLength(1);

      // The next night has one more, which Record keeping shows; nobody is told again.
      const second = await add('orders', { person_id: ada, on_day: OLD });
      await add('order_lines', { order_id: second, title: 'Mat' });
      await night();
      expect(await shown('orders')).toEqual({ rows: 2, by: ['Order lines'] });
      expect(await told()).toHaveLength(1);
      // The record that needed it is gone: so is the row, and what was said.
      await s.rows(`DELETE FROM ${quoted('order_lines')}`);
      expect((await night()).classes[name('orders')]?.count).toBe(2);
      expect(await ids('orders')).toEqual([]);
      expect(await shown('orders')).toBeNull();
    });

    it('waits for a row of its own class that is not due yet, and tells nobody of it', async () => {
      const post = await add('posts', { person_id: ada, on_day: OLD });
      const report = await add('reports', { person_id: ada, post_id: post, on_day: NEW });
      expect((await night()).classes[name('talk')]).toEqual({ action: 'delete', count: 0, failed: false });
      expect(await ids('posts')).toContain(post);
      expect([await shown('talk'), await together('talk')]).toEqual([null, { rows: 1, by: ['reports'] }]);
      // One with no day at all never goes, so the row it hangs on would stay for ever unseen.
      await s.rows(`UPDATE ${quoted('reports')} SET on_day = NULL WHERE id = ${String(report)}`);
      await night();
      expect(await shown('talk')).toEqual({ rows: 1, by: ['reports'] });
      await s.rows(`UPDATE ${quoted('reports')} SET on_day = '${OLD}' WHERE id = ${String(report)}`);
      expect((await night()).classes[name('talk')]?.count).toBe(2);
      expect(await shown('talk')).toBeNull();
    });

    it('never empties a link a class counts its period along', async () => {
      const visit = await add('visits', { person_id: ada, on_day: OLD });
      const note = await add('visit_notes', { person_id: ada, visit_id: visit, body: 'Knee' });
      // The visit's class comes first; its note is due through it, and both go: the note first, in its own class, then the visit.
      const run = await night();
      expect(run.classes[name('visits')]?.count).toBe(0);
      expect(run.classes[name('visit-notes')]?.count).toBe(1);
      expect(await together('visits')).toEqual({ rows: 1, by: ['visit_notes'] });
      expect(await ids('visit_notes')).not.toContain(note);
      expect((await night()).classes[name('visits')]?.count).toBe(1);
      expect(await ids('visits')).toEqual([]);
      expect([await together('visits'), await shown('visits'), await told('Visits')]).toEqual([null, null, []]);
    });

    it('shows a row that waits for another class\'s row, tells nobody, and lets it go after that one', async () => {
      const [held, free] = [await add('decisions', { person_id: ada, on_day: OLD }), await add('decisions', { person_id: ada, on_day: OLD })];
      const objection = await add('objections', { person_id: ada, decision_id: held, on_day: NEW });
      expect((await night()).classes[name('decisions')]).toEqual({ action: 'delete', count: 1, failed: false });
      expect(await ids('decisions')).toEqual([held]);
      expect(await ids('decisions')).not.toContain(free);
      expect(await together('decisions')).toEqual({ rows: 1, by: ['Objections'] });
      expect([await shown('decisions'), await told('Decisions')]).toEqual([null, []]);

      // Without a day it never goes: now the decision would stay for ever, and that is told, though it waited before.
      await s.rows(`UPDATE ${quoted('objections')} SET on_day = NULL WHERE id = ${String(objection)}`);
      await night();
      expect([await shown('decisions'), await together('decisions')]).toEqual([{ rows: 1, by: ['Objections'] }, null]);
      expect(await told('Decisions')).toHaveLength(1);
      await night();
      expect(await told('Decisions')).toHaveLength(1);

      // With a day again it only waits; and what waits for a row of its own class that waits is counted with it.
      await s.rows(`UPDATE ${quoted('objections')} SET on_day = '${OLD}' WHERE id = ${String(objection)}`);
      const mark = await add('objection_marks', { person_id: ada, objection_id: objection, on_day: NEW });
      await night();
      expect(await ids('objections')).toEqual([objection]);
      expect([await shown('decisions'), await together('decisions')]).toEqual([null, { rows: 1, by: ['Objections'] }]);
      expect([await shown('objections'), await together('objections')]).toEqual([null, { rows: 1, by: ['objection_marks'] }]);
      await s.rows(`UPDATE ${quoted('objection_marks')} SET on_day = '${OLD}' WHERE id = ${String(mark)}`);
      await night();
      await night();
      expect([await ids('objections'), await ids('decisions')]).toEqual([[], []]);
      expect([await shown('decisions'), await together('decisions')]).toEqual([null, null]);
      expect(await told('Decisions')).toHaveLength(1);
    });

    it('counts what hangs on a row that waits, or that stays, with it', async () => {
      const decision = await add('decisions', { person_id: ada, on_day: OLD });
      const objection = await add('objections', { person_id: ada, decision_id: decision, on_day: OLD });
      const mark = await add('objection_marks', { person_id: ada, objection_id: objection, on_day: OLD });
      const flag = await add('flags', { person_id: ada, mark_id: mark, on_day: OLD });
      await night();
      expect([await shown('objections'), await together('objections')]).toEqual([null, { rows: 2, by: ['flags', 'objection_marks'] }]);
      expect(await together('decisions')).toEqual({ rows: 1, by: ['Objections'] });
      // Nobody's flag never falls due, so both would stay for ever. The decision still goes with the objection, which is told.
      await s.rows(`UPDATE ${quoted('flags')} SET person_id = NULL WHERE id = ${String(flag)}`);
      await night();
      expect([await shown('objections'), await together('objections')]).toEqual([{ rows: 2, by: ['flags', 'objection_marks'] }, null]);
      expect([await told('Objections'), await told('Decisions')].map((all) => all.length)).toEqual([1, 1]);
      for (const ref of ['flags', 'objection_marks', 'objections', 'decisions']) await s.rows(`DELETE FROM ${quoted(ref)}`);
    });

    it('keeps silent about a row a hold on another class\'s row keeps', async () => {
      const cy = await add('people', { name: 'Cy', email: 'cy@link.test' });
      const decision = await add('decisions', { person_id: ada, on_day: OLD });
      await add('objections', { person_id: cy, decision_id: decision, on_day: OLD });
      const hold = await holdsRepo(s.meta).place({ connectionId: s.connectionId, appKey: 'linkapp', personTable: s.t('people'), personKey: String(cy), reason: 'A claim', placedBy: 'usr_owner' });
      await night();
      expect(await ids('decisions')).toEqual([decision]);
      expect([await shown('decisions'), await together('decisions')]).toEqual([null, null]);
      await holdsRepo(s.meta).lift(hold.id, 'usr_owner');
      await night();
      await night();
      expect(await ids('decisions')).toEqual([]);
    });

    it('tells of a row a record needs that its class only empties', async () => {
      const [both, waits] = [await add('decisions', { person_id: ada, on_day: OLD }), await add('decisions', { person_id: ada, on_day: OLD })];
      await add('replies', { person_id: ada, decision_id: both, on_day: OLD, body: 'No' });
      for (const one of [both, waits]) await add('objections', { person_id: ada, decision_id: one, on_day: NEW });
      const before = (await told('Decisions')).length;
      await night();
      expect(await ids('decisions')).toEqual([both, waits]);
      // One of them would stay for ever, whatever else it waits for: it is counted once.
      expect([await shown('decisions'), await together('decisions')]).toEqual([{ rows: 1, by: ['replies'] }, { rows: 1, by: ['Objections'] }]);
      expect((await told('Decisions')).slice(before)).toEqual([['Decisions: 1 row could not be deleted', expect.stringContaining('(replies)')]]);
      for (const ref of ['replies', 'objections', 'decisions']) await s.rows(`DELETE FROM ${quoted(ref)}`);
    });

    it('tells of two rows that each wait for the other, though both have a time', async () => {
      const thread = await add('threads', { person_id: ada });
      const message = await add('thread_messages', { person_id: ada, thread_id: thread, on_day: OLD });
      const earlier = await add('thread_messages', { person_id: ada, thread_id: thread, on_day: OLD });
      await s.rows(`UPDATE ${quoted('threads')} SET last_id = ${String(message)} WHERE id = ${String(thread)}`);
      await night();
      expect(await ids('thread_messages')).toEqual([message]);
      expect(await ids('thread_messages')).not.toContain(earlier);
      expect(await ids('threads')).toEqual([thread]);
      expect([await shown('threads'), await shown('thread-messages')]).toEqual([{ rows: 1, by: ['thread_messages'] }, { rows: 1, by: ['threads'] }]);
      expect([await together('threads'), await together('thread-messages')]).toEqual([null, null]);
      expect(await told('Threads')).toHaveLength(1);
    });

    it('keeps a row a held person\'s row names, without a word, until the hold is lifted', async () => {
      const bo = await add('people', { name: 'Bo', email: 'bo@link.test' });
      const asked = await add('posts', { person_id: ada, on_day: OLD });
      const answer = await add('posts', { person_id: bo, parent_id: asked, on_day: OLD });
      const hold = await holdsRepo(s.meta).place({ connectionId: s.connectionId, appKey: 'linkapp', personTable: s.t('people'), personKey: String(bo), reason: 'A claim', placedBy: 'usr_owner' });
      expect((await night()).classes[name('talk')]).toEqual({ action: 'delete', count: 0, failed: false });
      expect((await all('posts')).filter((row) => Number(row['id']) === answer).map((row) => Number(row['parent_id']))).toEqual([asked]);
      expect(await shown('talk')).toBeNull();
      await holdsRepo(s.meta).lift(hold.id, 'usr_owner');
      expect((await night()).classes[name('talk')]?.count).toBe(2);
    });

    it.skipIf(dialect !== 'sqlite')('goes on past a row that fails, and still says what went', async () => {
      const kept = await add('orders', { person_id: ada, on_day: OLD });
      for (let n = 0; n < 3; n += 1) await add('orders', { person_id: ada, on_day: OLD });
      await s.rows(`CREATE TRIGGER stuck BEFORE DELETE ON ${quoted('orders')} WHEN old.id = ${String(kept)} BEGIN SELECT RAISE(ABORT, 'not this one'); END`);
      const lines = () => s.meta.db.selectFrom('adminium_audit_log').select('changes').where('action', '=', 'privacy.records.swept').execute();
      const before = (await lines()).length;
      const run = await night();
      expect(run.state).toBe('partial');
      expect(run.classes[name('orders')]).toEqual({ action: 'delete', count: 3, failed: true });
      expect(await ids('orders')).toEqual([kept]);
      expect(await lines()).toHaveLength(before + 1);
      await s.rows('DROP TRIGGER stuck');
      expect((await night()).classes[name('orders')]).toEqual({ action: 'delete', count: 1, failed: false });
    });

    it('takes years of rows in one night, more than a page of them, past the ones that stay', async () => {
      const bare = quoted('orders');
      const rows = Array.from({ length: 1_250 }, () => `(${String(ada)}, '${OLD}')`).join(', ');
      await s.rows(`INSERT INTO ${bare} (person_id, on_day) VALUES ${rows}`);
      const every = await ids('orders');
      const stay = [every[0]!, every[600]!, every[1_249]!];
      for (const one of stay) await s.rows(`INSERT INTO ${quoted('order_lines')} (order_id, title) VALUES (${String(one)}, 'Mat')`);
      // Years of rows at once: counted, and gone a week later.
      expect((await night()).classes[name('orders')]).toEqual({ action: 'delete', count: 0, failed: false });
      expect(await ids('orders')).toHaveLength(1_250);
      await weekIsOver(s.meta);
      expect((await night(false)).classes[name('orders')]).toEqual({ action: 'delete', count: 1_247, failed: false });
      expect(await ids('orders')).toEqual(stay);
      expect(await shown('orders')).toEqual({ rows: 3, by: ['Order lines'] });
    });
  });
}
