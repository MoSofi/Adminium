// SPDX-License-Identifier: MIT
/**
 * EXPIRY NOTICES, on SQLite, Postgres and MySQL: the yearly one with its two
 * figures (what may lapse at year end, and what carries and until when), its
 * words and its mail written together, and the fresh one HR sends for held
 * days, which the close then reads.
 */
import { userPrefsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { NO_CURRENCY, settleChain } from '../src/crud/write-service.js';
import { applyReplay, openYears } from '../src/leave/apply.js';
import { withNamedLocks } from '../src/crud/capacity/locks.js';
import { createLeaveRuntime } from '../src/leave/runtime.js';
import type { LeaveDb, LeaveRuntime } from '../src/leave/types.js';
import { LEGS, said, type Reply } from './whole-server.helpers.js';
import { clearLeave, inPersonTransaction, LEAVE_NOW, leaveMailManifest, leaveTarget, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

const SEPT = Date.UTC(2026, 8, 1, 9, 0);
const JAN = Date.UTC(2027, 0, 5, 9, 0);

interface Notice {
  id: string;
  kind: string;
  generation: number;
  at_risk: number;
  carry_units: number;
  carry_until: string | null;
  sent_at: string | null;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`expiry notices [${dialect}]`, () => {
    let w: LeaveWorld;
    let runtime: LeaveRuntime;
    let now = SEPT;
    const left = dialect === 'mysql' ? '`left`' : '"left"';
    const open = async (person: number, ...amounts: number[]) => {
      await inPersonTransaction(w, dialect, person, async (ctx) => {
        await openYears(ctx, [2026]);
        await applyReplay(ctx, { mode: 'absorb' });
      }, TYPE.annual, LEAVE_NOW);
      const lots = await w.rows(`SELECT id FROM ${w.real('leave_lots')} WHERE employee_id = '${String(person)}' ORDER BY id`);
      for (const [i, lot] of lots.entries()) await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = ${String(amounts[i] ?? 0)}, ${left} = ${String(amounts[i] ?? 0)} WHERE id = ${String(lot['id'])}`);
    };
    const yearly = async (person: number, year = 2026): Promise<Notice[]> => {
      const { target, rule } = await leaveTarget(w, dialect);
      return (await runtime.periods!.yearlyNotices(target, rule, String(person), year)) as Notice[];
    };
    const stored = async (person: number) => w.rows(`SELECT id, kind, generation, at_risk, carry_units, text, language, outbox_id, sent_at FROM ${w.real('expiry_notices')} WHERE employee_id = '${String(person)}' ORDER BY generation`);
    const mailOf = async (id: unknown) => w.rows(`SELECT id, kind, status, to_address, body_override FROM ${w.real('outbox_messages')} WHERE expiry_id = ${String(id)} ORDER BY id`);
    const close = async (): Promise<{ id: string; lines: { name: string; figures: Record<string, unknown> }[] }> => {
      const reply = await w.send('hana', 'POST', `/api/v1/leave/${w.connectionId}/runs`, { kind: 'close', year: 2026 });
      expect(reply.statusCode, reply.body).toBe(201);
      const data = (JSON.parse(reply.body) as { data: { run: { id: string }; lines: { name: string; figures: Record<string, unknown> }[] } }).data;
      return { id: data.run.id, lines: data.lines };
    };
    const figuresOf = async (name: string) => (await close()).lines.find((line) => line.name === name)!.figures;
    const seen = (who: string, id: string) => w.send(who, 'POST', `/api/v1/leave/${w.connectionId}/expiry/${id}/seen`);

    beforeAll(async () => {
      w = await leaveWorld(dialect, leaveMailManifest(), undefined, undefined, [], () => now);
      for (const [id, who] of [[PERSON.ann, 'ann'], [PERSON.bob, 'bob']] as const) await w.rows(`UPDATE ${w.real('employees')} SET work_email = '${who}@foundry.test' WHERE id = ${String(id)}`);
      const box = (w.app as unknown as { outbox: { queueKindIn: NonNullable<Parameters<typeof createLeaveRuntime>[0]['queueIn']> } }).outbox;
      runtime = createLeaveRuntime({
        meta: w.meta,
        isSamplePerson: async () => false,
        queueIn: (db, input) => box.queueKindIn(db, input),
        settleOn: (db, d) => (starts) => settleChain(db as LeaveDb, d, starts, NO_CURRENCY, { cap: 'strict' }),
        now: () => now,
        handOver: ({ target, locks, run }) => withNamedLocks(target, locks, (db) => run(db, { changing: () => Promise.resolve(), removing: () => Promise.resolve() })),
      });
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      now = SEPT;
      await w.rows(`DELETE FROM ${w.real('outbox_messages')}`);
      await clearLeave(w);
      await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'england-wales'`);
      await userPrefsRepo(w.meta).set(w.ids['bob']!, { locale: 'en_US' });
    });

    describe('the yearly notice', () => {
      it('says what may lapse at year end and what carries, and goes with its mail in one write', async () => {
        await open(PERSON.bob, 7000);
        const [notice, ...more] = await yearly(PERSON.bob);
        expect(more).toEqual([]);
        expect(notice).toMatchObject({ kind: 'yearly', generation: 1, at_risk: 2000, carry_units: 5000, carry_until: '2027-03-31' });
        expect(notice!.sent_at).toMatch(/^2026-09-01/);
        const [row] = await stored(PERSON.bob);
        expect(String(row!['text'])).toContain('You have 7 days of 2026 left. Up to 5 days carry over to Wed, Mar 31, 2027');
        expect(String(row!['text'])).toContain('The other 2 days may lapse after Thu, Dec 31, 2026');
        expect(row!['language']).toBe('en-US');
        const mail = await mailOf(row!['id']);
        expect(mail).toEqual([expect.objectContaining({ kind: 'leave-expiry', status: 'queued', to_address: 'bob@foundry.test', body_override: row!['text'] })]);
        expect(String(row!['outbox_id'])).toBe(String(mail[0]!['id']));
      });

      it('writes nothing more while its figures still cover the days', async () => {
        await open(PERSON.bob, 7000);
        await yearly(PERSON.bob);
        expect(await yearly(PERSON.bob)).toEqual([]);
        await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = 6000, ${left} = 6000 WHERE employee_id = '${String(PERSON.bob)}'`);
        expect(await yearly(PERSON.bob)).toEqual([]);
        expect(await stored(PERSON.bob)).toHaveLength(1);
      });

      it('tops up when more is at risk, while that is still in good time, and never after', async () => {
        await open(PERSON.bob, 7000);
        await yearly(PERSON.bob);
        await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = 9000, ${left} = 9000 WHERE employee_id = '${String(PERSON.bob)}'`);
        expect(await yearly(PERSON.bob)).toEqual([expect.objectContaining({ generation: 2, at_risk: 4000, carry_units: 5000 })]);
        await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = 11000, ${left} = 11000 WHERE employee_id = '${String(PERSON.bob)}'`);
        // 2 October is the last day a notice is in good time for 31 December.
        now = Date.UTC(2026, 9, 3, 9, 0);
        expect(await yearly(PERSON.bob)).toEqual([]);
        expect((await stored(PERSON.bob)).map((row) => Number(row['generation']))).toEqual([1, 2]);
      });

      it('tells somebody within the carry only that the carried days may lapse', async () => {
        await open(PERSON.bob, 3000);
        expect(await yearly(PERSON.bob)).toEqual([expect.objectContaining({ at_risk: 0, carry_units: 3000 })]);
        const text = String((await stored(PERSON.bob))[0]!['text']);
        expect(text).toContain('They carry over to Wed, Mar 31, 2027. Any you haven’t taken by then may lapse.');
        expect(text).not.toContain('Dec 31');
      });

      it('on a policy that carries nothing, says everything may lapse at year end, in the person\'s language', async () => {
        await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'germany'`);
        await userPrefsRepo(w.meta).set(w.ids['bob']!, { locale: 'de_DE' });
        await open(PERSON.bob, 2000, 1000);
        expect(await yearly(PERSON.bob)).toEqual([expect.objectContaining({ at_risk: 3000, carry_units: 0, carry_until: null })]);
        const [row] = await stored(PERSON.bob);
        expect(row!['language']).toBe('de-DE');
        expect(String(row!['text'])).toContain('Sie haben noch 3 Urlaubstage für 2026. Bitte nehmen Sie sie bis');
      });

      it('counts a year nobody has opened yet from what it would open with, and opens nothing', async () => {
        expect(await yearly(PERSON.ann)).toEqual([expect.objectContaining({ at_risk: 20_000, carry_units: 5000 })]);
        expect(await w.rows(`SELECT id FROM ${w.real('leave_lots')} WHERE employee_id = '${String(PERSON.ann)}'`)).toEqual([]);
      });

      it('writes nothing for somebody with nothing left', async () => {
        await open(PERSON.bob, 0);
        expect(await yearly(PERSON.bob)).toEqual([]);
      });

      it('is what the close reads: seen in time, the days over the carry lapse', async () => {
        await open(PERSON.bob, 7000);
        const [notice] = await yearly(PERSON.bob);
        now = Date.UTC(2026, 8, 2, 9, 0);
        expect(said(await seen('bob', notice!.id))).toBe('ok');
        now = JAN;
        expect(await figuresOf('Bob')).toMatchObject({ group: 'wouldLapse', carry: 5000, lapse: 2000, held: 0, noticeId: notice!.id });
      });
    });

    describe('a fresh notice for held days', () => {
      const fresh = (who: string, lot: unknown): Promise<Reply> => w.send(who, 'POST', `/api/v1/leave/${w.connectionId}/expiry/${String(lot)}/fresh`);
      const heldLot = async () => String((await w.rows(`SELECT id FROM ${w.real('leave_lots')} WHERE employee_id = '${String(PERSON.bob)}' AND state = 'held' ORDER BY id`))[0]!['id']);
      const holdBobs = async () => {
        await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'germany'`);
        await open(PERSON.bob, 3000, 1000);
        now = JAN;
        const run = await close();
        const applied = await w.send('hana', 'POST', `/api/v1/leave/${w.connectionId}/runs/${run.id}/apply`, {});
        expect(applied.statusCode, applied.body).toBe(200);
      };

      it('covers every held day of that year, takes effect after the notice period, and the close then lapses them', async () => {
        await holdBobs();
        now = Date.UTC(2027, 0, 11, 9, 0);
        const reply = await fresh('hana', await heldLot());
        expect(reply.statusCode, reply.body).toBe(201);
        const data = (JSON.parse(reply.body) as { data: Notice & { take_by: string } }).data;
        expect(data).toMatchObject({ kind: 'fresh', generation: 1, at_risk: 4000, carry_units: 0, take_by: '2027-04-11' });
        const [row] = await stored(PERSON.bob);
        expect(String(row!['text'])).toContain('You still have 4 days of 2026. Please take them by Sun, Apr 11, 2027');
        expect(await mailOf(row!['id'])).toHaveLength(1);
        expect(said(await seen('bob', data.id))).toBe('ok');
        now = Date.UTC(2027, 3, 11, 9, 0);
        expect(await figuresOf('Bob')).toMatchObject({ stage: 'held', why: 'late', lapse: 0 });
        now = Date.UTC(2027, 3, 12, 9, 0);
        expect(await figuresOf('Bob')).toMatchObject({ stage: 'held', group: 'wouldLapse', lapse: 4000, held: 0, noticeId: data.id });
      });

      it('answers the one already sent when asked again the same day', async () => {
        await holdBobs();
        const lot = await heldLot();
        const first = (JSON.parse((await fresh('hana', lot)).body) as { data: Notice }).data;
        const again = await fresh('hana', lot);
        expect(again.statusCode, again.body).toBe(201);
        expect((JSON.parse(again.body) as { data: Notice }).data.id).toBe(first.id);
        expect(await stored(PERSON.bob)).toHaveLength(1);
        now = Date.UTC(2027, 0, 6, 9, 0);
        expect((JSON.parse((await fresh('hana', lot)).body) as { data: Notice }).data).toMatchObject({ generation: 2 });
      });

      it('is HR\'s, and only for days that are held', async () => {
        await holdBobs();
        const lot = await heldLot();
        expect(said(await fresh('bob', lot))).toBe('404 NOT_FOUND');
        expect(said(await fresh('max', lot))).toBe('404 NOT_FOUND');
        expect(said(await fresh('hana', 999_999))).toBe('404 NOT_FOUND');
        await w.rows(`UPDATE ${w.real('leave_lots')} SET state = 'open' WHERE id = ${lot}`);
        expect(said(await fresh('hana', lot))).toBe('409 LEAVE_NOT_HELD');
        expect(await stored(PERSON.bob)).toEqual([]);
      });
    });
  });
}
