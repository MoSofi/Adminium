// SPDX-License-Identifier: MIT
/**
 * A kept record is kept whole, on every engine: which links the nightly
 * deletion empties, and which it never does. A payment the law keeps says what
 * it was for as long as it is there, an answer stays an answer, and whatever is
 * a held person's is left as it is, in any table, from the moment the hold is
 * placed. Then what goes with a row: its files, also when the server stopped in
 * between, and a true line in the audit log.
 */
import { filesRepo, holdsRepo, NO_HELD_KEYS, recordPeriodsRepo, sweepRunsRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { RETENTION_GC_SCHEDULE_NAME } from '../src/compose.js';
import { runIntrospection } from '../src/connections/introspect.js';
import { withNamedLocks } from '../src/crud/capacity/locks.js';
import { holdsLock } from '../src/retention/hold-now.js';
import { sweepRecordClasses, type ClassSweepDeps } from '../src/retention/record-classes.js';
import { TEST_SECRET } from './helpers.js';
import { forgetStarts, weekIsOver } from './record-classes.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, nullable = true) => ({ ref, type: 'text', maxLength: 120, nullable });
const date = (ref: string) => ({ ref, type: 'date', nullable: true });
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, nullable });
const scan = { ref: 'scan', type: 'text', maxLength: 191, nullable: true, rules: { file: { accept: ['pdf'], maxBytes: 1_048_576 } } };
const cls = (key: string, tables: string[], more: Record<string, unknown> = {}) => ({
  key,
  label: { 'en-US': key },
  tables,
  person: Object.fromEntries(tables.map((table) => [table, 'person_id'])),
  keep: { n: 10, unit: 'years', from: ['on_day'] },
  then: 'delete',
  ...more,
});

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'keptapp',
  name: 'Studio',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Studio.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.4.9' },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'people', keyField: 'name', columns: [id, text('name', false), text('email')] },
      { ref: 'orders', keep: { law: 'tax' }, columns: [id, fk('person_id', 'people'), date('on_day'), text('state')] },
      // Kept by law, in no class; it may be a payment of something else, so its link may be empty.
      { ref: 'payments', keep: { law: 'tax' }, labelPlural: { 'en-US': 'Payments' }, label: { 'en-US': 'Payment' }, columns: [id, fk('order_id', 'orders', true), { ref: 'amount', type: 'money' }, date('paid_on')] },
      // What an order opens. Its formula says "open" of a row with no order.
      {
        ref: 'access',
        columns: [
          id,
          fk('person_id', 'people'),
          fk('order_id', 'orders', true),
          text('note'),
          { ...text('order_state'), rules: { copy: { via: 'order_id', from: 'state', mode: 'always', follow: true } } },
          { ref: 'open', type: 'int', rules: { formula: { if: [{ or: [{ isNull: 'order_id' }, { eq: ['order_state', 'paid'] }] }, 1, 0] } } },
        ],
      },
      { ref: 'posts', columns: [id, fk('person_id', 'people'), fk('parent_id', 'posts', true), date('on_day'), text('body')] },
      // Kept twice as long as the order it names, and half as long.
      { ref: 'claims', columns: [id, fk('person_id', 'people'), fk('order_id', 'orders', true), date('on_day')] },
      { ref: 'mails', columns: [id, fk('person_id', 'people'), fk('order_id', 'orders', true), date('on_day')] },
      // The app's own mail log, kept longer than the paper it writes about.
      {
        ref: 'outbox',
        columns: [id, { ref: 'kind', type: 'enum', enum: ['paper'] }, { ref: 'status', type: 'enum', enum: ['queued', 'held', 'sent', 'failed', 'skipped'], default: 'queued' }, text('to_address'), { ref: 'due_at', type: 'timestamptz', nullable: true }, { ref: 'sent_at', type: 'timestamptz', nullable: true }, text('error'), text('skip_reason'), fk('paper_id', 'papers', true), fk('person_id', 'people', true), date('on_day')],
      },
      // How many questions a topic has, and what an order the law keeps came to.
      { ref: 'topics', columns: [id, text('name'), fk('person_id', 'people', true), { ref: 'asked', type: 'int', default: 0, rules: { rollup: { from: 'questions', via: 'topic_id', count: true } } }] },
      { ref: 'questions', columns: [id, fk('person_id', 'people'), fk('topic_id', 'topics', true), fk('bill_id', 'bills', true), date('on_day')] },
      { ref: 'bills', keep: { law: 'tax' }, columns: [id, text('name'), { ref: 'answered', type: 'int', default: 0, rules: { rollup: { from: 'questions', via: 'bill_id', count: true } } }] },
      { ref: 'papers', columns: [id, fk('person_id', 'people'), date('on_day'), scan] },
      { ref: 'letters', columns: [id, fk('person_id', 'people'), date('on_day'), text('body'), scan] },
      // Two rows of a class that name each other, by links that may be empty.
      { ref: 'threads', columns: [id, fk('person_id', 'people'), { ref: 'last_id', type: 'fk', references: 'notes', nullable: true }, date('on_day')] },
      { ref: 'notes', columns: [id, fk('person_id', 'people'), fk('thread_id', 'threads', true), date('on_day')] },
      // Its class says the law keeps it, for as long as an order.
      { ref: 'receipts', columns: [id, fk('person_id', 'people'), fk('order_id', 'orders', true), date('on_day')] },
    ],
  },
  outbox: {
    table: 'outbox',
    columns: { kind: 'kind', status: 'status', to: 'to_address', due: 'due_at', sentAt: 'sent_at', error: 'error', skipReason: 'skip_reason' },
    links: { paper: 'paper_id' },
    recipient: { via: 'person_id', table: 'people', email: 'email', name: 'name' },
    kinds: { paper: 'keptapp-paper' },
    classes: { paper: 'service' },
  },
  emailTemplates: [{ key: 'keptapp-paper', name: 'A paper', locales: { 'en-US': { subject: 'A paper', blocks: [{ block: 'email.text', data: { text: 'Hello.' } }] } } }],
  recordClasses: [
    cls('outbox', ['outbox'], { keep: { n: 20, unit: 'years', from: ['on_day'] } }),
    cls('questions', ['questions']),
    cls('orders', ['orders']),
    cls('posts', ['posts']),
    cls('claims', ['claims'], { keep: { n: 20, unit: 'years', from: ['on_day'] } }),
    cls('mails', ['mails'], { keep: { n: 5, unit: 'years', from: ['on_day'] } }),
    cls('papers', ['papers']),
    cls('letters', ['letters'], { then: 'empty', empties: ['body', 'scan'] }),
    cls('threads', ['threads', 'notes']),
    cls('receipts', ['receipts'], { law: 'tax' }),
  ],
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'page:@kept-people:view'] }],
  pages: [{ ref: 'kept-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

const OLD = '2010-01-01';
const NEW = '2999-01-01';
const DAY_MS = 86_400_000;
const ago = (days: number): string => new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10);

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a kept record is kept whole [${dialect}]`, () => {
    let s: WholeServer;
    let ada: number;
    let bo: number;
    const quoted = (ref: string): string => {
      const [schema, bare] = [s.t(ref).split('.')[0]!, s.t(ref).split('.').pop()!];
      return dialect === 'postgres' ? `"${schema}"."${bare}"` : bare;
    };
    const one = async (ref: string, key: number) => (await s.rows(`SELECT * FROM ${quoted(ref)} WHERE id = ${String(key)}`))[0];
    const link = async (ref: string, key: number, column: string): Promise<number | null | undefined> => {
      const row = await one(ref, key);
      return row === undefined ? undefined : row[column] === null ? null : Number(row[column]);
    };
    const add = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      const res = await s.make('owner', ref, values);
      expect(said(res), res.body).toBe('ok');
      return Number((res.json() as { data: { id: unknown } }).data.id);
    };
    /** The night old rows go: they were said, and their week is over. */
    const night = async () => {
      await forgetStarts(s.meta);
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      await weekIsOver(s.meta);
      await s.scheduler.trigger(RETENTION_GC_SCHEDULE_NAME);
      return (await sweepRunsRepo(s.meta).latest())!;
    };
    const direct = (more: Partial<ClassSweepDeps> = {}, at = Date.now()) => sweepRecordClasses({ meta: s.meta, crypto: addOnCredentialCryptoFromSecret(TEST_SECRET), manager: s.manager, ...more }, at, NO_HELD_KEYS);
    const holding = (person: number) => holdsRepo(s.meta).place({ connectionId: s.connectionId, appKey: 'keptapp', personTable: s.t('people'), personKey: String(person), reason: 'A claim', placedBy: 'usr_owner' });
    const file = async (table: string, row: number): Promise<string> =>
      (await filesRepo(s.meta).create({ filename: 'a.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'x', kind: 'upload', entity: { connectionId: s.connectionId, table: s.t(table), pk: { id: row }, label: String(row) } })).id;
    const binned = async (file: string): Promise<boolean> => ((await filesRepo(s.meta).findById(file))?.deletedAt ?? null) !== null;
    interface Swept {
      class: string;
      rows: number;
      tables?: Record<string, number>;
      emptiedLinks?: Record<string, number>;
    }
    const swept = async (): Promise<Swept[]> =>
      (await s.meta.db.selectFrom('adminium_audit_log').select('changes').where('action', '=', 'privacy.records.swept').orderBy('id').execute()).map((row) => ((typeof row.changes === 'string' ? JSON.parse(row.changes) : row.changes) as { after: Swept }).after);
    const shown = async (key: string) => {
      const res = await s.get('owner', '/api/v1/privacy/records/classes');
      const { apps } = (res.json() as { data: { apps: { app: string; classes: { key: string; keep: unknown; stays: unknown; together: unknown; filesLeft: number; lawKept: boolean }[] }[] } }).data;
      return apps.find((app) => app.app === 'keptapp')!.classes.find((entry) => entry.key === key)!;
    };
    const bare = (ref: string): string => s.t(ref).split('.').pop()!;
    const clear = async (...refs: string[]): Promise<void> => {
      for (const ref of refs) await s.rows(`DELETE FROM ${quoted(ref)}`);
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), {});
      ada = await add('people', { name: 'Ada' });
      bo = await add('people', { name: 'Bo' });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('leaves a payment the law keeps the sale it was for, and says what the sale waits for', async () => {
      const [paid, free] = [await add('orders', { person_id: ada, on_day: OLD, state: 'paid' }), await add('orders', { person_id: ada, on_day: OLD, state: 'paid' })];
      const payment = await add('payments', { order_id: paid, amount: 50, paid_on: ago(30) });
      await night();
      expect(await link('payments', payment, 'order_id')).toBe(paid);
      expect([await one('orders', paid), await one('orders', free)]).toEqual([expect.anything(), undefined]);
      expect((await shown('orders')).stays).toEqual({ rows: 1, by: ['Payments'] });
      await clear('payments', 'orders');
    });

    it('leaves the link of a row that is kept longer, and empties that of one kept for less', async () => {
      const [claimed, mailed] = [await add('orders', { person_id: ada, on_day: OLD }), await add('orders', { person_id: ada, on_day: OLD })];
      const claim = await add('claims', { person_id: ada, order_id: claimed, on_day: OLD });
      const mail = await add('mails', { person_id: ada, order_id: mailed, on_day: ago(3) });
      await night();
      expect([await link('claims', claim, 'order_id'), await link('mails', mail, 'order_id')]).toEqual([claimed, null]);
      expect([await one('orders', claimed), await one('orders', mailed)]).toEqual([expect.anything(), undefined]);
      // The claim goes in its own time, and the order after it.
      expect([(await shown('orders')).stays, (await shown('orders')).together]).toEqual([null, { rows: 1, by: ['claims'] }]);
      await clear('claims', 'mails', 'orders');
      // As long, and by law: that link is kept too.
      const sold = await add('orders', { person_id: ada, on_day: OLD });
      const receipt = await add('receipts', { person_id: ada, order_id: sold, on_day: ago(3) });
      await night();
      expect(await link('receipts', receipt, 'order_id')).toBe(sold);
      expect((await shown('orders')).together).toEqual({ rows: 1, by: ['receipts'] });
      await clear('receipts', 'orders');
    });

    it('lets no mail in the app\'s own log keep a row, however long the log is kept, unless somebody on hold is written to', async () => {
      const [paper, held] = [await add('papers', { person_id: ada, on_day: OLD }), await add('papers', { person_id: ada, on_day: OLD })];
      for (const [about, to] of [[paper, ada], [held, bo]]) await s.rows(`INSERT INTO ${quoted('outbox')} (kind, status, to_address, paper_id, person_id, on_day) VALUES ('paper', 'sent', 'ada@kept.test', ${String(about)}, ${String(to)}, '${ago(3)}')`);
      const hold = await holding(bo);
      await night();
      await holdsRepo(s.meta).lift(hold.id, 'usr_owner');
      expect([await one('papers', paper), await one('papers', held)]).toEqual([undefined, expect.anything()]);
      expect((await s.rows(`SELECT paper_id, to_address FROM ${quoted('outbox')} ORDER BY id`)).map((row) => [row['paper_id'] === null ? null : Number(row['paper_id']), row['to_address']])).toEqual([[null, 'ada@kept.test'], [held, 'ada@kept.test']]);
      await clear('outbox', 'papers');
    });

    it('adds up a total again as its rows go, but not one in a record the law keeps, or in a row of somebody on hold', async () => {
      const [topic, theirs, bill] = [await add('topics', { name: 'T' }), await add('topics', { name: 'T', person_id: bo }), await add('bills', { name: 'B' })];
      for (const about of [topic, topic, theirs]) await add('questions', { person_id: ada, topic_id: about, bill_id: bill, on_day: OLD });
      await add('questions', { person_id: ada, topic_id: topic, on_day: NEW });
      expect([await link('topics', topic, 'asked'), await link('topics', theirs, 'asked'), await link('bills', bill, 'answered')]).toEqual([3, 1, 3]);
      const hold = await holding(bo);
      await night();
      await holdsRepo(s.meta).lift(hold.id, 'usr_owner');
      expect((await s.rows(`SELECT id FROM ${quoted('questions')}`)).length).toBe(1);
      expect([await link('topics', topic, 'asked'), await link('topics', theirs, 'asked'), await link('bills', bill, 'answered')]).toEqual([1, 1, 3]);
      await clear('questions', 'topics', 'bills');
    });

    it('leaves what a refunded order opened shut', async () => {
      const order = await add('orders', { person_id: ada, on_day: OLD, state: 'refunded' });
      const access = await add('access', { person_id: ada, order_id: order });
      expect(await link('access', access, 'open')).toBe(0);
      await night();
      expect(said(await s.change('owner', 'access', access, { note: 'x' }))).toBe('ok');
      expect(await link('access', access, 'open')).toBe(0);
      await clear('access', 'orders');
    });

    it('never makes a question of an answer that is not due', async () => {
      const asked = await add('posts', { person_id: ada, on_day: OLD, body: 'Q' });
      const answer = await add('posts', { person_id: bo, parent_id: asked, on_day: ago(20), body: 'A' });
      await night();
      expect(await link('posts', answer, 'parent_id')).toBe(asked);
      expect((await shown('posts')).together).toEqual({ rows: 1, by: ['posts'] });
      await s.rows(`UPDATE ${quoted('posts')} SET parent_id = NULL`);
      await clear('posts');
    });

    it('takes rows of a class that name each other together, once all of them are due and on no hold', async () => {
      const thread = await add('threads', { person_id: ada, on_day: OLD });
      const [first, last] = [await add('notes', { person_id: ada, thread_id: thread, on_day: OLD }), await add('notes', { person_id: bo, thread_id: thread, on_day: NEW })];
      const names = (note: number) => s.rows(`UPDATE ${quoted('threads')} SET last_id = ${String(note)} WHERE id = ${String(thread)}`);
      await names(last);
      await night();
      // One of them is not due: the first note goes, and the two others stay as they are.
      expect([await one('notes', first), await link('notes', last, 'thread_id'), await link('threads', thread, 'last_id')]).toEqual([undefined, thread, last]);
      await s.rows(`UPDATE ${quoted('notes')} SET on_day = '${OLD}'`);
      const hold = await holding(bo);
      await night();
      expect([await link('notes', last, 'thread_id'), await link('threads', thread, 'last_id')]).toEqual([thread, last]);
      await holdsRepo(s.meta).lift(hold.id, 'usr_owner');
      expect((await night()).classes[`${s.connectionId}/keptapp/threads`]).toEqual({ action: 'delete', count: 2, failed: false });
      expect([await one('notes', last), await one('threads', thread)]).toEqual([undefined, undefined]);
      // And one that names itself.
      const post = await add('posts', { person_id: ada, on_day: OLD });
      await s.rows(`UPDATE ${quoted('posts')} SET parent_id = id WHERE id = ${String(post)}`);
      await night();
      expect(await one('posts', post)).toBeUndefined();
    });

    it('changes no row of a person on hold, in a table no class names either', async () => {
      const order = await add('orders', { person_id: ada, on_day: OLD, state: 'paid' });
      const access = await add('access', { person_id: bo, order_id: order });
      const hold = await holding(bo);
      await night();
      expect(await link('access', access, 'order_id')).toBe(order);
      // A hold keeps it, and needs no word.
      expect([(await shown('orders')).stays, (await shown('orders')).together]).toEqual([null, null]);
      await holdsRepo(s.meta).lift(hold.id, 'usr_owner');
      await night();
      expect([await link('access', access, 'order_id'), await one('orders', order)]).toEqual([null, undefined]);
      await clear('access');
    });

    it('keeps to a hold that is placed while the night runs', async () => {
      const cy = await add('people', { name: 'Cy' });
      const order = await add('orders', { person_id: cy, on_day: OLD, state: 'paid' });
      let hold: { id: string } | undefined;
      await forgetStarts(s.meta);
      await direct();
      await weekIsOver(s.meta);
      // Asked as the class starts, long after the night read who is on hold.
      await direct({
        releases: async () => {
          hold ??= await holding(cy);
          return [];
        },
      });
      await holdsRepo(s.meta).lift(hold!.id, 'usr_owner');
      expect(await one('orders', order)).toBeDefined();
      await clear('orders');
    });

    it('places a hold only once the rows being deleted at that moment are gone', async () => {
      const { db, dialect: engine } = await s.manager.data(s.connectionId);
      const done: string[] = [];
      let placing: Promise<unknown> | undefined;
      await withNamedLocks({ db: db as never, dialect: engine }, [holdsLock(s.connectionId)], async () => {
        // A person who is there is read first, so on SQLite, where one connection does it all, that waits as well.
        placing = s.send('owner', 'POST', '/api/v1/privacy/records/holds', { person: { connectionId: s.connectionId, table: s.t('people'), key: String(bo) }, reason: 'A claim' }).then((res) => done.push(`placed ${String(res.statusCode)}`));
        await new Promise((resolve) => setTimeout(resolve, 400));
        done.push('portion over');
      });
      await placing;
      expect(done).toEqual(['portion over', 'placed 201']);
      for (const hold of await holdsRepo(s.meta).active()) await holdsRepo(s.meta).lift(hold.id, 'usr_owner');
    });

    it('takes no row while a hold is being placed', async () => {
      const cy = await add('people', { name: 'Cy' });
      const order = await add('orders', { person_id: cy, on_day: OLD, state: 'paid' });
      const { db, dialect: engine } = await s.manager.data(s.connectionId);
      await forgetStarts(s.meta);
      await direct();
      await weekIsOver(s.meta);
      let sweeping: Promise<unknown> | undefined;
      let hold: { id: string } | undefined;
      await withNamedLocks({ db: db as never, dialect: engine }, [holdsLock(s.connectionId)], async () => {
        sweeping = direct();
        // Long enough for a pass that did not wait to have read the holds and taken the row.
        await new Promise((resolve) => setTimeout(resolve, 1_000));
        hold = await holding(cy);
      });
      await sweeping;
      await holdsRepo(s.meta).lift(hold!.id, 'usr_owner');
      expect(await one('orders', order)).toBeDefined();
      await clear('orders');
    });

    it('says in the audit log which tables lost how many links', async () => {
      const order = await add('orders', { person_id: ada, on_day: OLD, state: 'paid' });
      for (let n = 0; n < 3; n += 1) await add('access', { person_id: ada, order_id: order });
      const before = (await swept()).length;
      await night();
      expect((await swept()).slice(before)).toEqual([{ app: 'keptapp', class: 'orders', then: 'delete', rows: 1, tables: { [bare('orders')]: 1 }, emptiedLinks: { [bare('access')]: 3 } }]);
      await clear('access');
    });

    it('counts what the database deleted, not what two servers asked for at once', async () => {
      await s.rows(`INSERT INTO ${quoted('orders')} (person_id, on_day) VALUES ${Array.from({ length: 2_000 }, () => `(${String(ada)}, '${OLD}')`).join(', ')}`);
      await forgetStarts(s.meta);
      await direct();
      await weekIsOver(s.meta);
      const before = (await swept()).length;
      const both = await Promise.all([direct(), direct()]);
      expect(both.map((run) => run[`${s.connectionId}/keptapp/orders`]?.count ?? 0).reduce((sum, count) => sum + count, 0)).toBe(2_000);
      expect((await swept()).slice(before).reduce((sum, line) => sum + (line.class === 'orders' ? line.rows : 0), 0)).toBe(2_000);
    });

    it('puts the files of a row in the bin the next night when it stopped after the row went', async () => {
      const paper = await add('papers', { person_id: ada, on_day: OLD });
      const [beside, elsewhere] = [await file('papers', paper), await file('papers', await add('papers', { person_id: ada, on_day: NEW }))];
      // As a server that goes down between the two databases: the row is gone, and the bin was never reached.
      await sql`create trigger stopped before update of deleted_at on adminium_files begin select raise(abort, 'stopped'); end`.execute(s.meta.db);
      await night();
      expect([await one('papers', paper), await binned(beside)]).toEqual([undefined, false]);
      await sql`drop trigger stopped`.execute(s.meta.db);
      // And one written down whose row did not go after all.
      await filesRepo(s.meta).setLeaving([elsewhere], 'row');
      await night();
      expect([await binned(beside), await binned(elsewhere)]).toEqual([true, false]);
      expect(await filesRepo(s.meta).listLeaving(null)).toEqual([]);
      await filesRepo(s.meta).markDeleted(elsewhere);
      await clear('papers');
    });

    it('counts the files of rows an earlier version deleted, and leaves them', async () => {
      const left = await file('papers', 987_654);
      await night();
      expect(await binned(left)).toBe(false);
      expect((await shown('papers')).filesLeft).toBe(1);
      expect((await shown('orders')).filesLeft).toBe(0);
      await filesRepo(s.meta).markDeleted(left);
      await night();
      expect((await shown('papers')).filesLeft).toBe(0);
    });

    it('puts the file in the bin whose column a class empties, and leaves the row\'s others', async () => {
      const letter = await add('letters', { person_id: ada, on_day: OLD, body: 'Dear' });
      const [named, beside] = [await file('letters', letter), await file('letters', letter)];
      await s.rows(`UPDATE ${quoted('letters')} SET scan = '${named}' WHERE id = ${String(letter)}`);
      await night();
      expect((await one('letters', letter))!['scan']).toBeNull();
      expect([await binned(named), await binned(beside)]).toEqual([true, false]);
    });

    it('leaves a row with no day, or one that is still to come', async () => {
      const [none, future] = [await add('papers', { person_id: ada }), await add('papers', { person_id: ada, on_day: NEW })];
      await night();
      expect([await one('papers', none), await one('papers', future)]).toEqual([expect.anything(), expect.anything()]);
      await clear('papers');
    });

    it('takes no shorter period than the law\'s, from the page or from before', async () => {
      const put = (key: string, keep: unknown) => s.send('owner', 'PUT', `/api/v1/privacy/records/classes/keptapp/${key}`, { keep, reason: 'Checked' });
      expect((await put('receipts', { n: 9, unit: 'years' })).statusCode).toBe(422);
      expect((await put('receipts', { n: 11, unit: 'years' })).statusCode).toBe(200);
      // One set before the page refused it.
      const receipt = await add('receipts', { person_id: ada, on_day: ago(400) });
      await recordPeriodsRepo(s.meta).set({ connectionId: s.connectionId, appKey: 'keptapp', classKey: 'receipts', n: 1, unit: 'days', reason: 'old', changedBy: 'usr_owner', changedAt: Date.now() });
      await night();
      expect(await one('receipts', receipt)).toBeDefined();
      expect([(await shown('receipts')).keep, (await shown('receipts')).lawKept]).toEqual([{ n: 10, unit: 'years' }, false]);
      // The law keeps the orders' table, and the class does not say for how long: the page warns.
      expect((await shown('orders')).lawKept).toBe(true);
      expect((await shown('posts')).lawKept).toBe(false);
    });

    it('empties the link of a table the owner made themselves, as any other that is kept for nobody', async () => {
      const order = await add('orders', { person_id: ada, on_day: OLD, state: 'paid' });
      await s.rows(`CREATE TABLE my_book (id INTEGER PRIMARY KEY, order_id INTEGER NULL, note VARCHAR(50), CONSTRAINT my_book_order FOREIGN KEY (order_id) REFERENCES ${quoted('orders')}(id))`);
      await s.rows(`INSERT INTO my_book VALUES (1, ${String(order)}, 'mine')`);
      await runIntrospection({ manager: s.manager, meta: s.meta, connectionId: s.connectionId });
      await night();
      expect((await s.rows('SELECT order_id, note FROM my_book'))[0]).toEqual({ order_id: null, note: 'mine' });
      expect(await one('orders', order)).toBeUndefined();
    });
  });
}
