// SPDX-License-Identifier: MIT
/**
 * A BANK DEBIT CONFIRMED AFTER ITS MEMBER WITHDREW, on every meta store: what
 * it took is given back by the rule of the withdrawal, all of it for a member
 * who did not ask to start at once, the days left for one who did, a joining
 * fee whole. Once, however often it is told. Where the service gives nothing
 * back, the payment is marked owed with its sum and the payment managers are
 * told once, by when. A pay link's is given back the same. A membership that
 * ended another way keeps what it was paid.
 */
import { membershipsRepo, notificationsRepo, paymentAttemptsRepo, refundsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { withdraw } from '../src/memberships/actions.js';
import { giveBackKey, stillOwed, withdrawnChargePaid } from '../src/memberships/give-back.js';
import { settleMembership } from '../src/memberships/settle.js';
import { startMembership } from '../src/memberships/signup.js';
import { cancelNow } from '../src/memberships/staff.js';
import { DAY_MS } from '../src/memberships/states.js';
import { REFUND_OWED } from '../src/payments/refund-moves.js';
import { META_ENGINES } from './meta-dialects.js';
import { addInterval, makeWorld, type World } from './memberships-world.helpers.js';

const T0 = Date.UTC(2027, 0, 10, 9);

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a debit confirmed after a withdrawal [${engine.name}]`, () => {
    let w: World;
    let asked: string[];
    let refuse: boolean;
    let owner: string;
    const refund = async (_id: string, amount: string) => {
      asked.push(amount);
      return !refuse;
    };
    const money = () => ({ ...w.deps(), refund });
    const open = async () => {
      w = await makeWorld(engine, { at: T0 });
      asked = [];
      refuse = false;
      const person = await usersRepo(w.meta).create({ email: `mara-${w.connectionId.toLowerCase()}@adminium.test`, name: 'Mara', status: 'active' });
      await rolesRepo(w.meta).assignToUser(person.id, (await rolesRepo(w.meta).findBySlug('super-admin'))!.id);
      owner = person.id;
    };
    afterEach(async () => {
      await w.close();
    });
    /** Joined with a bank debit still on its way. */
    const debited = async (earlyStart: boolean, joiningFee: string | null = null) => {
      const started = await startMembership(w.deps(), w.request({ legal: { version: '1', acceptedAt: T0, earlyStart }, plan: w.plan({ joiningFee }) }));
      if (!started.ok) throw new Error('no start');
      await w.backend.completeSignup((await w.get(started.membershipId)).signupRef!, 'settles-late');
      await settleMembership(w.deps(), started.membershipId);
      const held = await w.get(started.membershipId);
      expect(held.paidThrough).toBeNull();
      return held;
    };
    /** The bank confirms; the settle reads it, the record job writes it down, and what comes after a record runs. */
    const confirm = async (id: string) => {
      w.clock.now += 3 * DAY_MS;
      await settleMembership({ ...w.deps(), withdrawnCharge: (attemptId: string) => withdrawnChargePaid(money(), attemptId) }, id);
      const period = (await w.repo().periodsOf(id)).find((one) => one.attemptId !== null)!;
      await w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded' }).where('id', '=', period.attemptId!).execute();
      return period;
    };

    /** A refund somebody on the staff made of a charge. */
    const byStaff = async (attemptId: string, amount: string, committed = amount) => {
      const made = await refundsRepo(w.meta).create({ attemptId, paymentId: null, provider: 'demo', mode: 'test', paymentRef: 'pi_1', amount, currency: 'EUR', reason: 'requested_by_customer', note: null, idempotencyKey: `staff-${attemptId}-${String(w.clock.now)}`, requestedBy: owner, source: 'staff' } as never, w.clock.now);
      await w.meta.db.updateTable('adminium_payment_attempts').set({ refundCommitted: committed, takenAmount: '30.00', takenCurrency: 'EUR' }).where('id', '=', attemptId).execute();
      return made;
    };

    it('is given back beside what staff gave back for another reason, up to what the charge still holds', async () => {
      // 28.06 is owed. Given back before: a little, more than leaves enough, all but a cent, all of it.
      for (const [before, back] of [['1.00', '28.06'], ['10.00', '20.00'], ['29.99', '0.01'], ['30.00', null]] as const) {
        await open();
        const one = await debited(true);
        w.clock.now = T0 + 2 * DAY_MS;
        await withdraw(money(), w.mapping, one);
        w.clock.now += DAY_MS;
        await settleMembership(w.deps(), one.id);
        w.clock.now += 3 * DAY_MS;
        await settleMembership(w.deps(), one.id);
        const period = (await w.repo().periodsOf(one.id)).find((kept) => kept.attemptId !== null)!;
        await byStaff(period.attemptId!, before);
        asked = [];
        const attempt = (await paymentAttemptsRepo(w.meta).byId(period.attemptId!))!;
        expect(await stillOwed(w.meta, attempt, giveBackKey({ withdrawal: 'contract' }, period), '28.06', null)).toEqual({ given: false, amount: back ?? '0' });
        expect(await withdrawnChargePaid(money(), period.attemptId!)).toBe(back === null ? 'covered' : 'asked');
        expect(asked).toEqual(back === null ? [] : [back]);
        if (back !== null) await w.close();
      }
    });

    it('is not given twice once staff gave back what was marked owed', async () => {
      await open();
      refuse = true;
      const one = await debited(true);
      w.clock.now = T0 + 2 * DAY_MS;
      await withdraw(money(), w.mapping, one);
      const period = await confirm(one.id);
      expect(await withdrawnChargePaid(money(), period.attemptId!)).toBe('owed');
      refuse = false;
      asked = [];
      // A part of it, then the rest: what is left is asked, then nothing.
      w.clock.now += DAY_MS;
      await byStaff(period.attemptId!, '20.00');
      const attempt = async () => (await paymentAttemptsRepo(w.meta).byId(period.attemptId!))!;
      const since = (await w.get(one.id)).endedAt;
      expect(await stillOwed(w.meta, await attempt(), giveBackKey({ withdrawal: 'contract' }, period), '28.06', since)).toEqual({ given: false, amount: '8.06' });
      w.clock.now += DAY_MS;
      await byStaff(period.attemptId!, '8.06', '28.06');
      expect(await withdrawnChargePaid(money(), period.attemptId!)).toBe('covered');
      expect(asked).toEqual([]);
    });

    it('is given back: whole, or by the days left for who asked to start at once', async () => {
      for (const [early, back] of [[false, '30.00'], [true, '28.06']] as const) {
        await open();
        const one = await debited(early);
        w.clock.now = T0 + 2 * DAY_MS;
        expect(await withdraw(money(), w.mapping, one)).toEqual({ ok: true });
        expect(asked).toEqual([]);
        expect(await w.get(one.id)).toMatchObject({ status: 'ended', withdrawal: 'contract' });
        const period = await confirm(one.id);
        // Told again and again (a late webhook, the record, the hourly run): the same one refund, by its key.
        const outcome = await withdrawnChargePaid(money(), period.attemptId!);
        expect(outcome).toBe('asked');
        expect(new Set(asked), 'one sum, whoever asks').toEqual(new Set([back]));
        await refundsRepo(w.meta).create({ attemptId: period.attemptId!, paymentId: null, provider: 'demo', mode: 'test', paymentRef: 'pi_1', amount: back, currency: 'EUR', reason: 'requested_by_customer', note: null, idempotencyKey: `mbw:${period.id}`.padEnd(20, 'x'), requestedBy: null, source: 'member' } as never, w.clock.now);
        asked = [];
        expect(await withdrawnChargePaid(money(), period.attemptId!)).toBe('covered');
        expect(asked).toEqual([]);
        if (!early) await w.close();
      }
    });

    it('is marked owed with its sum when the service gives nothing back, and the managers are told once', async () => {
      await open();
      refuse = true;
      const one = await debited(true);
      w.clock.now = T0 + 2 * DAY_MS;
      await withdraw(money(), w.mapping, one);
      const period = await confirm(one.id);
      expect(await withdrawnChargePaid(money(), period.attemptId!)).toBe('owed');
      expect(await withdrawnChargePaid(money(), period.attemptId!)).toBe('owed');
      expect((await paymentAttemptsRepo(w.meta).byId(period.attemptId!))!.problem).toMatchObject({ code: REFUND_OWED, amount: '28.06', message: expect.stringContaining('28.06 EUR is owed to them until 2027-01-26') });
      const told = (await notificationsRepo(w.meta).listForUser(owner, { limit: 20 })).filter((note) => note.kind === 'payments.needs-look');
      expect(told).toHaveLength(1);
      expect(JSON.stringify(told[0])).not.toContain('mia@example.com');
    });

    it('is asked of the service again by the hourly run when no webhook came', async () => {
      await open();
      const one = await debited(false);
      await withdraw(money(), w.mapping, one);
      w.clock.now += 3 * DAY_MS;
      const heard: string[] = [];
      const { runMembershipsDaily } = await import('../src/memberships/daily.js');
      const run = () => runMembershipsDaily({ ...w.deps(), withdrawnCharge: async (id: string) => heard.push(id) }, w.connectionId);
      await run();
      await run();
      expect((await w.repo().periodsOf(one.id)).map((period) => period.state)).toEqual(['paid']);
      expect(heard).toHaveLength(1);
    });

    it('is given back for a pay link too, whose page closes with the withdrawal', async () => {
      await open();
      const started = await startMembership(w.deps(), w.request({ way: 'link', legal: { version: '1', acceptedAt: T0, earlyStart: false } }));
      if (!started.ok) throw new Error('no start');
      const [due] = await w.repo().periodsOf(started.membershipId);
      expect(await withdraw(money(), w.mapping, await w.get(started.membershipId))).toEqual({ ok: true });
      expect((await w.repo().periodsOf(started.membershipId)).map((period) => period.state)).toEqual(['void']);
      const attempt = await w.attempt('membership_periods', due!.periodKey!, '30.00');
      await w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded', takenAmount: '30.00', takenCurrency: 'EUR' }).where('id', '=', attempt).execute();
      expect(await withdrawnChargePaid(money(), attempt)).toBe('asked');
      expect(asked).toEqual(['30.00']);
      expect((await w.repo().periodsOf(started.membershipId))[0]).toMatchObject({ state: 'paid', attemptId: attempt });
    });

    it('gives back a renewal by its days alone, and nothing of a membership that ended another way', async () => {
      await open();
      const one = await debited(true);
      await cancelNow(money(), w.mapping, one, null);
      const period = await confirm(one.id);
      expect(await withdrawnChargePaid(money(), period.attemptId!)).toBe('not-ours');
      expect(asked).toEqual([]);
      const { owedBack } = await import('../src/memberships/give-back.js');
      const year = { kind: 'period' as const, amount: '365.00', startsAt: T0, endsAt: addInterval(T0, 'year', 1) };
      expect(owedBack({ earlyStart: false, withdrawal: 'renewal' }, year, T0 + 5 * DAY_MS, false)).toBe('360.00');
      expect(owedBack({ earlyStart: false, withdrawal: 'renewal' }, { ...year, startsAt: T0 - 365 * DAY_MS, endsAt: T0 }, T0 + 5 * DAY_MS, false)).toBeNull();
      expect(owedBack({ earlyStart: true, withdrawal: 'contract' }, { ...year, kind: 'fee' }, T0 + 5 * DAY_MS, false)).toBe('365.00');
      expect(await membershipsRepo(w.meta).withdrawnSince(w.connectionId, 0)).toEqual([]);
    });
  });
}
