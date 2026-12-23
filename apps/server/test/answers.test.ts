// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON'S ROW ANSWERS THE ROW THAT POSTED IT (`tells` and `hears`).
 *
 * A workshop's part and a shop's order line are held in the test ledger. What
 * becomes of the hold is on the ledger's own row, moved by the ledger, by a
 * person on its page, or by time running out; the app's row hears it. Through
 * the whole server, on each database.
 */
import { rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { columnFactsFor } from '../src/routes/pages/column-facts.js';
import { fixit, kit } from './fixtures/answers.js';
import { ledgerKitFiles } from './fixtures/ledger-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ledgerApp, type LedgerApp } from './ledger-app.helpers.js';

// The words are read from the version that brings them, whatever this checkout calls itself.
vi.mock('../src/version.js', async (original) => ({ ...(await original<object>()), APP_VERSION: (await import('@adminium/manifest')).ANSWERS_FLOOR }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- manifests and replies are read loosely here
type Doc = Record<string, any>;
const day = (value: unknown): string | null => (value === null ? null : value instanceof Date ? new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 10) : String(value).slice(0, 10));

describe.each(LEGS)('an add-on answers the row that posted — %s', (dialect, available) => {
  describe.each(['add-on', 'app'] as const)('the %s installed first', (first) => {
    let w: LedgerApp;
    let account: number;
    const part = async (id: number) => {
      const [row] = await w.rows(`select part_state, part_got, part_due, missing, stage from {fixit_parts} where id = ${String(id)}`);
      return [row!['part_state'], row!['part_got'] === null ? null : Number(row!['part_got']), day(row!['part_due']), row!['missing'] === null ? null : Number(row!['missing'])];
    };
    const holdOf = async (id: number, table = 'fixit_parts') => {
      const rows = await w.rows(`select h.id from {ledger_kit_holds} h join {ledger_kit_postings} p on p.id = h.receipt_id where ${table === 'fixit_parts' ? `p.source_row = '${String(id)}' and p.posting = 'part'` : `p.source_line = '${String(id)}' and p.posting = 'line'`} order by h.id desc`);
      return Number(rows[0]!['id']);
    };
    const asked = async (values: Doc = {}) => {
      const id = await w.made(w.make('boss', 'fixit_parts', { account, qty: '2', stage: 'asked', ...values }));
      await w.jobs();
      return id;
    };
    const ok = async (reply: ReturnType<LedgerApp['send']>) => {
      const res = await reply;
      expect(res.statusCode, res.body).toBeLessThan(300);
      return res;
    };
    const waiting = async () => (await w.h.meta.db.selectFrom('adminium_jobs').select('id').where('kind', '=', 'answers.write' as never).where('status', '=', 'pending' as never).execute()).length;

    beforeAll(async () => {
      if (!available) return;
      w = await ledgerApp(dialect, fixit(), { kit: kit(), first, attach: true, people: { ben: ['fixit-bench'], dana: ['fixit-desk'] } });
      account = await w.made(w.make('boss', 'ledger_kit_accounts', { name: 'Motor', opening: '100000', max_holds: 1000 }));
    }, 240_000);
    afterAll(async () => {
      await w?.close();
    });

    it.skipIf(!available)('hears its ledger: held, then taken, and its own rules run on what it heard', async () => {
      const id = await asked();
      expect(await part(id)).toEqual(['held', 2, null, 1]);
      await ok(w.change('boss', 'fixit_parts', id, { stage: 'used' }));
      await w.jobs();
      expect(await part(id)).toEqual(['taken', 2, null, 0]);
      expect((await w.rows(`select text from {fixit_news} order by id`)).map((row) => row['text'])).toEqual([`${String(id)} is held`, `${String(id)} is taken`]);
    }, 120_000);

    it.skipIf(!available)('hears a person on the add-on’s page, and nothing that is not told', async () => {
      const id = await asked();
      const hold = await holdOf(id);
      await ok(w.change('boss', 'ledger_kit_holds', hold, { remark: 'top shelf' }));
      expect(await waiting()).toBe(0);
      await ok(w.change('boss', 'ledger_kit_holds', hold, { due: '2027-03-05', amount: '1.5' }));
      await w.jobs();
      expect(await part(id)).toEqual(['held', 1.5, '2027-03-05', 1]);
      await ok(w.change('boss', 'ledger_kit_holds', hold, { due: null }));
      await w.jobs();
      expect(await part(id)).toEqual(['held', 1.5, null, 1]);
    }, 120_000);

    it.skipIf(!available)('hears a hold run out: the minute’s job gives it back, and the part says so', async () => {
      const id = await asked({ hold_until: new Date(Date.now() + 1_500).toISOString() });
      expect((await part(id))[0]).toBe('held');
      await new Promise((done) => setTimeout(done, 3_000));
      // The job itself: its schedule starts it some seconds into the minute.
      await w.served.composed.jobs.enqueue({ kind: 'app.timed-moves', payload: { connectionId: w.h.connectionId } });
      await w.jobs();
      expect((await w.rows(`select state from {ledger_kit_holds} where id = ${String(await holdOf(id))}`))[0]!['state']).toBe('released');
      expect((await part(id))[0]).toBe('released');
    }, 120_000);

    it.skipIf(!available)('a line posted by its order hears for itself', async () => {
      const order = await w.made(w.make('boss', 'fixit_orders', { state: 'new' }));
      const lines = [await w.made(w.make('boss', 'fixit_lines', { order_id: order, account, qty: '1' })), await w.made(w.make('boss', 'fixit_lines', { order_id: order, account, qty: '3' }))];
      await ok(w.change('boss', 'fixit_orders', order, { state: 'ready' }));
      await w.jobs();
      const heard = async () => (await w.rows(`select got_state from {fixit_lines} where order_id = ${String(order)} order by id`)).map((row) => row['got_state']);
      expect(await heard()).toEqual(['held', 'held']);
      await ok(w.change('boss', 'ledger_kit_holds', await holdOf(lines[1]!, 'fixit_lines'), { state: 'released' }));
      await w.jobs();
      expect(await heard()).toEqual(['held', 'released']);
    }, 120_000);

    it.skipIf(!available)('asked again, it hears the row of the newest round, not the old one', async () => {
      const id = await asked();
      const old = await holdOf(id);
      await ok(w.change('boss', 'fixit_parts', id, { stage: 'dropped' }));
      await w.jobs();
      expect((await part(id))[0]).toBe('released');
      await ok(w.change('boss', 'fixit_parts', id, { stage: 'asked', qty: '4' }));
      await w.jobs();
      expect(await part(id)).toEqual(['held', 4, null, 1]);
      await ok(w.change('boss', 'ledger_kit_holds', old, { amount: '9' }));
      await w.jobs();
      expect(await part(id)).toEqual(['held', 4, null, 1]);
    }, 120_000);

    it.skipIf(!available)('a finished job is closed to its people, and its part is still told', async () => {
      const job = await w.made(w.make('boss', 'fixit_jobs', { state: 'open' }));
      const id = await asked({ job_id: job });
      await ok(w.change('boss', 'fixit_jobs', job, { state: 'closed' }));
      expect((await w.change('boss', 'fixit_parts', id, { name: 'late' })).statusCode).toBeGreaterThanOrEqual(400);
      await ok(w.change('boss', 'ledger_kit_holds', await holdOf(id), { state: 'taken' }));
      await w.jobs();
      expect((await part(id))[0]).toBe('taken');
    }, 120_000);

    it.skipIf(!available)('a form shows what it hears and asks for none of it', async () => {
      const facts = await columnFactsFor(w.h.meta, w.h.connectionId, w.t('fixit_parts'));
      expect(facts!.columns.filter((column) => !column.writable).map((column) => column.spec['name'])).toEqual(['part_state', 'part_got', 'part_due', 'part_receipt']);
      const holds = await columnFactsFor(w.h.meta, w.h.connectionId, w.t('ledger_kit_holds'));
      expect(holds!.columns.find((column) => column.spec['name'] === 'receipt_id')!.writable).toBe(false);
    });

    it.skipIf(!available)('nobody else writes what it hears: not at a create, not at a change, whoever asks', async () => {
      const typed = { part_state: 'taken', part_got: '77', part_due: '2030-01-01', part_receipt: 1 };
      for (const who of ['boss', 'dana']) {
        const id = await w.made(w.make(who, 'fixit_parts', { account, qty: '1', ...typed }));
        expect(await part(id)).toEqual([null, null, null, 0]);
        await ok(w.change(who, 'fixit_parts', id, { name: 'mine', ...typed }));
        expect(await part(id)).toEqual([null, null, null, 0]);
      }
      await w.jobs();
    }, 120_000);

    it.skipIf(!available)('a role that may not see the column moves the part and is shown nothing of the answer; one with no access to the add-on hears it', async () => {
      const id = await w.made(w.make('boss', 'fixit_parts', { account, qty: '2' }));
      const reply = await ok(w.change('ben', 'fixit_parts', id, { stage: 'asked' }));
      await w.jobs();
      expect(await part(id)).toEqual(['held', 2, null, 1]);
      const at = `/api/v1/data/${w.h.connectionId}/${w.t('fixit_parts')}/${String(id)}`;
      const seen = await ok(w.send('ben', 'GET', at));
      for (const body of [reply.body, seen.body]) expect(body).not.toMatch(/part_state|part_got|"held"/);
      expect((await ok(w.send('dana', 'GET', at))).body).toMatch(/"part_state":"held"/);
      expect((await w.send('dana', 'GET', `/api/v1/data/${w.h.connectionId}/${w.t('ledger_kit_holds')}`)).statusCode).toBe(403);
    }, 120_000);

    it.skipIf(!available)('a row deleted meanwhile: the app’s is left alone, and with the add-on’s gone what was heard last stands', async () => {
      const id = await asked();
      await ok(w.remove('boss', 'ledger_kit_holds', await holdOf(id)));
      await w.jobs();
      expect(await part(id)).toEqual(['held', 2, null, 1]);
      const gone = await asked();
      await ok(w.change('boss', 'ledger_kit_holds', await holdOf(gone), { due: '2027-01-01' }));
      await w.rows(`delete from {fixit_parts} where id = ${String(gone)}`);
      expect(await waiting()).toBe(1);
      await w.jobs();
      expect(await w.h.meta.db.selectFrom('adminium_jobs').select('id').where('kind', '=', 'answers.write' as never).where('status', 'in', ['failed', 'dead'] as never).execute()).toEqual([]);
    }, 120_000);

    it.skipIf(!available)('twenty changes at once, with the jobs running meanwhile: every row ends as its hold does', async () => {
      const ids: number[] = [];
      for (let n = 0; n < 4; n += 1) ids.push(await w.made(w.make('boss', 'fixit_parts', { account, qty: '1', stage: 'asked' })));
      await w.jobs();
      const holds = await Promise.all(ids.map((id) => holdOf(id)));
      const changes = Array.from({ length: 20 }, (_all, n) => w.change('boss', 'ledger_kit_holds', holds[n % 4]!, { amount: String(n + 2) }));
      let busy = true;
      const worker = (async () => {
        while (busy) {
          await w.served.composed.jobs.worker.runOnce();
          await new Promise((done) => setTimeout(done, 5));
        }
      })();
      const replies = await Promise.all(changes);
      busy = false;
      await worker;
      expect(replies.map((reply) => reply.statusCode)).toEqual(Array.from({ length: 20 }, () => 200));
      await w.jobs();
      const now = async (statement: string, name: string) => (await w.rows(statement)).map((row) => Number(row[name]));
      expect(await now(`select part_got from {fixit_parts} where id in (${ids.join(',')}) order by id`, 'part_got')).toEqual(await now(`select amount from {ledger_kit_holds} where id in (${holds.join(',')}) order by id`, 'amount'));
    }, 180_000);

    it.skipIf(!available)('a restart in the middle of the queue loses nothing', async () => {
      const id = await asked();
      await ok(w.change('boss', 'ledger_kit_holds', await holdOf(id), { state: 'released' }));
      expect(await waiting()).toBe(1);
      expect((await part(id))[0]).toBe('held');
      await w.restart();
      await w.jobs();
      expect((await part(id))[0]).toBe('released');
    }, 180_000);

    it.skipIf(!available)('a row that refuses the answer: tried again, then the owner is told once and the add-on’s row stands', async () => {
      const id = await asked();
      const hold = await holdOf(id);
      await ok(w.change('boss', 'ledger_kit_holds', hold, { amount: '501' }));
      await w.jobs();
      expect(await part(id)).toEqual(['held', 2, null, 1]);
      expect(Number((await w.rows(`select amount from {ledger_kit_holds} where id = ${String(hold)}`))[0]!['amount'])).toBe(501);
      const notices = await w.h.meta.db.selectFrom('adminium_notifications').select(['userId', 'title', 'body']).where('kind', '=', 'answers.refused').execute();
      const owners = await rolesRepo(w.h.meta).usersInRole((await rolesRepo(w.h.meta).findBySlug('super-admin'))!.id);
      expect(notices.map((notice) => notice.userId).sort()).toEqual([...owners].sort());
      expect(notices[0]!.title).toBe('A record could not be updated from Ledger kit');
      expect(notices[0]!.body).toMatch(new RegExp(`record ${String(id)}: .* Ledger kit itself is up to date`));
      const audited = await w.h.meta.db.selectFrom('adminium_audit_log').select('changes').where('action', '=', 'ledger.refused').execute();
      expect(JSON.stringify(audited)).toContain('answer-refused');
      // Refused again the same day: on the audit log, and no second notice.
      await ok(w.change('boss', 'ledger_kit_holds', hold, { amount: '502' }));
      await w.jobs();
      expect(await w.h.meta.db.selectFrom('adminium_notifications').select('id').where('kind', '=', 'answers.refused').execute()).toHaveLength(notices.length);
      await ok(w.change('boss', 'ledger_kit_holds', hold, { amount: '5' }));
      await w.jobs();
      expect((await part(id))[1]).toBe(5);
    }, 120_000);

    it.skipIf(!available)('a chain of answers stops', async () => {
      const id = await asked();
      const hold = await holdOf(id);
      const heard = (value: unknown) => (w.app as unknown as { answers: { onRecordEvent: (event: unknown) => Promise<void> } }).answers.onRecordEvent(value);
      const [row] = await w.rows(`select * from {ledger_kit_holds} where id = ${String(hold)}`);
      const event = { connectionId: w.h.connectionId, table: { id: w.t('ledger_kit_holds'), columns: new Map([['receipt_id', {}]]) }, action: 'update', before: { ...row, amount: 1 }, after: row, origin: 'automation' };
      await heard({ ...event, hops: 3 });
      expect(await waiting()).toBe(0);
      await heard({ ...event, hops: 2 });
      expect(await waiting()).toBe(1);
      await w.jobs();
    }, 120_000);

    it.skipIf(!available)('the add-on leaves: what was heard stays; it comes back: what changed meanwhile is heard', async () => {
      const id = await asked();
      const hold = await holdOf(id);
      await ok(w.send('boss', 'DELETE', '/api/v1/add-ons/ledger-kit'));
      await ok(w.change('boss', 'fixit_parts', id, { name: 'still here' }));
      await w.rows(`update {ledger_kit_holds} set state = 'released' where id = ${String(hold)}`);
      await w.served.composed.jobs.scheduler.trigger('answers-check');
      await w.jobs();
      expect(await part(id)).toEqual(['held', 2, null, 1]);
      // Its package went with it, and is fetched again.
      await w.h.stageAddOn(kit(), { bundled: true, files: ledgerKitFiles(kit()) });
      await ok(w.send('boss', 'POST', '/api/v1/add-ons', { key: 'ledger-kit', version: '1.0.0', attachTo: ['fixit'] }));
      await w.served.composed.jobs.scheduler.trigger('answers-check');
      await w.jobs();
      expect((await part(id))[0]).toBe('released');
    }, 240_000);
  });
});

describe('an add-on that does not tell yet', () => {
  it('posts as ever, answers nothing, and fills the rows once its update tells', async () => {
    const w = await ledgerApp('sqlite', fixit(), { kit: kit(null), attach: true });
    try {
      const account = await w.made(w.make('boss', 'ledger_kit_accounts', { name: 'Motor', opening: '10' }));
      const id = await w.made(w.make('boss', 'fixit_parts', { account, qty: '2', stage: 'asked' }));
      const state = async () => (await w.rows(`select part_state from {fixit_parts} where id = ${String(id)}`))[0]!['part_state'];
      await w.served.composed.jobs.scheduler.trigger('answers-check');
      await w.jobs();
      expect(await w.rows('select state from {ledger_kit_holds}')).toEqual([{ state: 'held' }]);
      expect(await state()).toBeNull();
      await w.h.stageAddOn(kit(undefined, '1.1.0'), { bundled: true, files: ledgerKitFiles(kit(undefined, '1.1.0')) });
      const updated = await w.send('boss', 'POST', '/api/v1/add-ons/ledger-kit/update', {});
      expect(updated.statusCode, updated.body).toBe(200);
      await w.served.composed.jobs.scheduler.trigger('answers-check');
      await w.jobs();
      expect(await state()).toBe('held');
    } finally {
      await w.close();
    }
  }, 240_000);
});
