// SPDX-License-Identifier: MIT
/**
 * A MEMBER MOVED TO THE PLAN'S NEW PRICE AT A PAYMENT SERVICE, on every meta
 * store. The service is handed the new price as long before the renewal as it
 * says it needs, never so early that a renewal before the promised day takes
 * it. What is kept is what is charged: the old price stands until a period at
 * the new one is paid, and where a debit was made at the old price already,
 * the day moves on to the first one that is not.
 */
import { membershipsRepo, type Membership } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { seedBuiltinEmailTemplates } from '../src/email/builtins.js';
import { configureEmailRuntime, MEMBERSHIP_PRICE_NOTICE_TEMPLATE_KEY, MEMBERSHIP_RENEWAL_REMINDER_TEMPLATE_KEY, resetEmailRuntime } from '../src/email/send.js';
import { changePlan, servicePrice } from '../src/memberships/actions.js';
import { acceptPrice, openOffer } from '../src/memberships/price-consent.js';
import { settleMembership } from '../src/memberships/settle.js';
import { startMembership } from '../src/memberships/signup.js';
import { movePrice } from '../src/memberships/staff.js';
import { DAY_MS } from '../src/memberships/states.js';
import { TEST_SECRET } from './helpers.js';
import { bankDebits, type BankDebits } from './memberships-debits.helpers.js';
import { makeWorld, addInterval, type World, type WorldOptions } from './memberships-world.helpers.js';
import { META_ENGINES } from './meta-dialects.js';
import { mailOf, mailReady } from './person-fixture.js';

const T0 = Date.UTC(2027, 0, 5, 9);
const month = (count: number) => addInterval(T0, 'month', count);

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a moved price at a payment service [${engine.name}]`, () => {
    let w: World;
    let bank: BankDebits;
    const open = async (options: Partial<WorldOptions> = {}) => {
      w = await makeWorld(engine, { at: T0, ...options });
    };
    /** A member paying by a bank debit that is made nine days ahead. */
    const debited = async (says: Record<string, unknown>, interval: 'month' | 'week' = 'month', rolled?: (day: number) => number, fresh = false) => {
      const clock = { of: () => T0 };
      bank = bankDebits({ clock: () => clock.of(), from: T0, ahead: 9, interval, says, ...(rolled === undefined ? {} : { rolled }) });
      await open({ provider: bank.provider, fresh });
      clock.of = () => w.clock.now;
      w.planRow({ period: interval });
      const started = await startMembership(w.deps(), w.request({ plan: w.plan({ interval }) }));
      if (!started.ok) throw new Error(JSON.stringify(started));
      w.clock.now = T0 + 2 * DAY_MS + 60_000;
      await settleMembership(w.deps(), started.membershipId);
      expect(await w.get(started.membershipId)).toMatchObject({ status: 'active', priceAmount: '30.00', needsLook: false });
      return started.membershipId;
    };
    /** Every six hours, unless told otherwise: the service's word read, and the hourly run. */
    const until = async (id: string, to: number, look: (one: Membership) => void = () => undefined, step = DAY_MS / 4) => {
      while (w.clock.now < to) {
        w.clock.now = Math.min(to, w.clock.now + step);
        await settleMembership(w.deps(), id);
        await w.run();
        look(await w.get(id));
      }
    };
    const moveTo = async (id: string, price: string) => {
      w.planRow({ price });
      return movePrice(w.deps(), w.mapping, await w.get(id), w.plan({ amount: price, interval: String(w.rows.get(w.mapping.plans.table)![0]!['period']) as 'month' | 'week' }), { settings: w.settings() });
    };
    const amounts = () => bank.made().map((one) => one.amount);
    afterEach(async () => {
      bank = undefined as never;
      await w.close();
    });

    it('reaches a debit made ahead when the service says how early it makes it', async () => {
      const id = await debited({ priceChangeLeadDays: 14 });
      expect(await moveTo(id, '35.00')).toEqual({ ok: true });
      const promised = (await w.get(id)).priceMoveFrom!;
      expect(promised).toBe(month(2));
      await until(id, month(2) + 3 * DAY_MS, (one) => {
        // What is kept is what the last paid debit took, and the promised day stands until the new price is paid.
        const paid = bank.made().filter((debit) => w.clock.now >= debit.start + 2 * DAY_MS).at(-1)!;
        expect([one.priceAmount, one.needsLook]).toEqual([paid.amount, false]);
        expect(one.priceMoveFrom).toBe(paid.amount === '35.00' ? null : promised);
      });
      expect(amounts()).toEqual(['30.00', '30.00', '35.00']);
      expect(bank.made().find((one) => one.amount === '35.00')!.start).toBe(promised);
      expect(bank.handed.map((one) => one.amount)).toEqual(['35.00']);
      expect((await w.repo().periodsOf(id)).filter((one) => one.state === 'paid').map((one) => one.amount).sort()).toEqual(['30.00', '30.00', '35.00']);
    });

    it('keeps the old price while the old price is charged, where the new one came too late', async () => {
      // Says nothing of its lead: handed over three days ahead, six days after the debit was made.
      const id = await debited({});
      expect(await moveTo(id, '35.00')).toEqual({ ok: true });
      await until(id, month(2) + 5 * DAY_MS);
      expect(amounts()).toEqual(['30.00', '30.00', '30.00']);
      // The third was taken at the old price: that is the member's price still, nothing is flagged, and the day has moved on.
      expect(await w.get(id)).toMatchObject({ priceAmount: '30.00', needsLook: false, priceMoveFrom: month(3) });
      await until(id, month(3) + 3 * DAY_MS);
      expect(amounts()).toEqual(['30.00', '30.00', '30.00', '35.00']);
      expect(await w.get(id)).toMatchObject({ priceAmount: '35.00', needsLook: false, priceMoveFrom: null });
    });

    it('never charges a renewal before the promised day, however short the period', async () => {
      const id = await debited({ priceChangeLeadDays: 14 }, 'week');
      expect(await moveTo(id, '35.00')).toEqual({ ok: true });
      const promised = (await w.get(id)).priceMoveFrom!;
      expect(promised - w.clock.now).toBeGreaterThanOrEqual(30 * DAY_MS);
      await until(id, promised + 3 * DAY_MS);
      for (const one of bank.made()) expect(one.amount, new Date(one.start).toISOString()).toBe(one.start < promised ? '30.00' : '35.00');
      expect(await w.get(id)).toMatchObject({ priceAmount: '35.00', needsLook: false, priceMoveFrom: null });
    });

    it('follows a debit taken on the next working day, and still never one before the promised day', async () => {
      const late = (nominal: number, days: number) => (day: number) => (day === nominal ? day + days * DAY_MS : day);
      // The promised day falls on a holiday: taken three days later, at the new price.
      const id = await debited({ priceChangeLeadDays: 14 }, 'month', late(month(2), 3));
      expect(await moveTo(id, '35.00')).toEqual({ ok: true });
      await until(id, month(2) + 6 * DAY_MS);
      expect(amounts()).toEqual(['30.00', '30.00', '35.00']);
      expect(await w.get(id)).toMatchObject({ priceAmount: '35.00', needsLook: false, priceMoveFrom: null });
      // Counted from a debit taken late, the promised day is later than the next one: that one keeps the old price, and the day moves on.
      const other = await debited({ priceChangeLeadDays: 14 }, 'month', late(month(1), 3));
      await until(other, T0 + 10 * DAY_MS);
      expect(await moveTo(other, '35.00')).toEqual({ ok: true });
      expect((await w.get(other)).priceMoveFrom).toBe(month(2) + 3 * DAY_MS);
      await until(other, month(2) + DAY_MS);
      expect(await w.get(other)).toMatchObject({ priceAmount: '30.00', needsLook: false, priceMoveFrom: month(3) });
      await until(other, month(3) + 3 * DAY_MS);
      expect(amounts()).toEqual(['30.00', '30.00', '30.00', '35.00']);
      expect(await w.get(other)).toMatchObject({ priceAmount: '35.00', needsLook: false, priceMoveFrom: null });
    });

    it('tells a cheaper price for the first debit it can still reach', async () => {
      const id = await debited({ priceChangeLeadDays: 14 });
      // Four days before the renewal: its debit has been made.
      await until(id, month(1) - 4 * DAY_MS);
      expect(await moveTo(id, '25.00')).toEqual({ ok: true });
      expect((await w.get(id)).priceMoveFrom).toBe(month(2));
      await until(id, month(2) + 3 * DAY_MS);
      expect(amounts()).toEqual(['30.00', '30.00', '25.00']);
      expect(await w.get(id)).toMatchObject({ priceAmount: '25.00', needsLook: false, priceMoveFrom: null });
    });

    it('is handed over once, a later price in the plan never without a move, and one moved back is taken back', async () => {
      const id = await debited({ priceChangeLeadDays: 14 });
      expect(await moveTo(id, '35.00')).toEqual({ ok: true });
      await until(id, month(2) - 12 * DAY_MS);
      expect(bank.handed.map((one) => one.amount)).toEqual(['35.00']);
      // Handed over and not charged yet: this price is on its way already.
      expect(await moveTo(id, '35.00')).toMatchObject({ ok: false, code: 'SAME_PLAN' });
      w.planRow({ price: '38.00' });
      await until(id, month(2) - 11 * DAY_MS);
      expect(bank.handed.map((one) => one.amount)).toEqual(['35.00']);
      expect(await moveTo(id, '30.00')).toEqual({ ok: true });
      await until(id, month(2) + 3 * DAY_MS);
      expect(bank.handed.map((one) => one.amount)).toEqual(['35.00', '30.00']);
      expect(amounts()).toEqual(['30.00', '30.00', '30.00']);
      expect(await w.get(id)).toMatchObject({ priceAmount: '30.00', needsLook: false, priceMoveFrom: null });
    });

    it('tells the member the price that was handed over, whatever the plan costs by then', async () => {
      const id = await debited({ priceChangeLeadDays: 20 }, 'month', undefined, true);
      configureEmailRuntime({ secret: TEST_SECRET });
      await seedBuiltinEmailTemplates(w.meta);
      await mailReady(w.meta);
      await w.set({ usNotices: 'on', ukRules: 'on', renewDaysBefore: 5 });
      expect(await moveTo(id, '35.00')).toEqual({ ok: true });
      await until(id, month(2) - 16 * DAY_MS);
      expect(bank.handed.map((one) => one.amount)).toEqual(['35.00']);
      w.planRow({ price: '38.00' });
      await until(id, month(2) - 10 * DAY_MS);
      const notices = (await mailOf(w.meta)).filter((one) => one.template === MEMBERSHIP_PRICE_NOTICE_TEMPLATE_KEY);
      expect(notices).toHaveLength(1);
      expect(notices[0]!.text).toContain('€35.00');
      expect(notices[0]!.text).not.toContain('€38.00');
      // The reminder before the renewal that ends six months says the same.
      w.planRow({ price: '35.00' });
      await until(id, month(4) + 10 * DAY_MS, () => undefined, 3 * DAY_MS);
      expect(await moveTo(id, '40.00')).toEqual({ ok: true });
      expect((await w.get(id)).priceMoveFrom).toBe(month(6));
      await until(id, month(6) - 12 * DAY_MS, () => undefined, 2 * DAY_MS);
      w.planRow({ price: '48.00' });
      await until(id, month(6) - 3 * DAY_MS);
      const reminders = (await mailOf(w.meta)).filter((one) => one.template === MEMBERSHIP_RENEWAL_REMINDER_TEMPLATE_KEY);
      expect(reminders.at(-1)!.text).toContain('€40.00');
      expect(reminders.at(-1)!.text).toContain('Your last payment was €35.00');
      expect(reminders.at(-1)!.text).not.toContain('€48.00');
      resetEmailRuntime();
    });

    it('is dropped when the plan costs the old price again before its day', async () => {
      const id = await debited({ priceChangeLeadDays: 14 });
      expect(await moveTo(id, '35.00')).toEqual({ ok: true });
      w.planRow({ price: '30.00' });
      await until(id, month(2) - 13 * DAY_MS, () => undefined, DAY_MS);
      expect(bank.handed).toEqual([]);
      expect(await w.get(id)).toMatchObject({ priceAmount: '30.00', needsLook: false, priceMoveFrom: null });
    });

    it('takes no other price of the service for the move: a person looks', async () => {
      const id = await debited({ priceChangeLeadDays: 14 });
      expect(await moveTo(id, '35.00')).toEqual({ ok: true });
      // Another plan's price, put on the subscription by somebody else.
      const one = await w.get(id);
      const gold = (await servicePrice(w.deps(), one, w.mapping, w.plan({ key: '8', name: 'Gold', amount: '45.00' })))!;
      const found = await w.deps().subscriptionFor('demo', 'test');
      if (!found.ok) throw new Error('away');
      await found.provider.changePrice(one.subscriptionRef!, { priceRef: gold.priceRef, quantity: 1, when: 'renewal', returnUrl: '', idempotencyKey: 'by-hand' });
      await settleMembership(w.deps(), id);
      expect(await w.get(id)).toMatchObject({ priceAmount: '30.00', needsLook: true, needsLookReason: 'price', priceMoveFrom: month(2) });
    });

    it('says the day an accepted price is really charged from', async () => {
      const id = await debited({ priceChangeLeadDays: 14 });
      await w.set({ priceConsent: 'on' });
      expect(await moveTo(id, '35.00')).toEqual({ ok: true, offered: true });
      await until(id, month(1) + 3 * DAY_MS);
      expect((await openOffer(w.meta, await w.get(id)))!.movesFrom).toBe(month(2));
      // Four days before the day offered: that debit has been made.
      await until(id, month(2) - 4 * DAY_MS);
      expect(await acceptPrice(w.deps(), w.mapping, await w.get(id))).toEqual({ ok: true });
      expect((await w.get(id)).priceMoveFrom).toBe(month(3));
      await until(id, month(3) + 3 * DAY_MS);
      expect(amounts()).toEqual(['30.00', '30.00', '30.00', '35.00']);
    });

    it('leaves a change of plan booked meanwhile as it is, and that change ends the move', async () => {
      const id = await debited({ priceChangeLeadDays: 14 });
      expect(await moveTo(id, '35.00')).toEqual({ ok: true });
      const gold = w.plan({ key: '8', name: 'Gold', amount: '45.00' });
      const change = async (to: typeof gold) => changePlan(w.deps(), w.mapping, await w.get(id), { plan: to, current: w.plan({ amount: '35.00' }), settings: w.settings(), when: 'renewal', returnUrl: '' });
      await until(id, month(1) + 3 * DAY_MS);
      expect(await change(gold)).toMatchObject({ ok: true });
      // Taken back: the member's own price again, not the plan's new one before its day.
      expect(await change(w.plan({ amount: '35.00' }))).toMatchObject({ ok: true });
      expect(bank.handed.map((one) => one.amount)).toEqual(['45.00', '30.00']);
      expect(await w.get(id)).toMatchObject({ nextPlanKey: null, priceAmount: '30.00', needsLook: false, priceMoveFrom: month(2) });
      expect(await change(gold)).toMatchObject({ ok: true });
      await until(id, month(2) + 3 * DAY_MS);
      expect(bank.handed.map((one) => one.amount)).toEqual(['45.00', '30.00', '45.00']);
      expect(amounts()).toEqual(['30.00', '30.00', '45.00']);
      expect(await w.get(id)).toMatchObject({ planKey: '8', nextPlanKey: null, priceAmount: '45.00', needsLook: false, priceMoveFrom: null });
    });

    it('is handed to a card service in the last three days, and kept once charged', async () => {
      await open();
      const one = await w.joined();
      w.clock.now = T0 + 2 * DAY_MS;
      expect(await moveTo(one.id, '35.00')).toEqual({ ok: true });
      expect((await w.get(one.id)).priceMoveFrom).toBe(month(2));
      const held = async () => (await membershipsRepo(w.meta).price((await w.get(one.id)).priceId!))!.amount;
      await until(one.id, month(2) - 3 * DAY_MS - 60_000);
      expect(await held()).toBe('30.00');
      await until(one.id, month(2) - 2 * DAY_MS);
      expect(await held()).toBe('35.00');
      expect(await w.get(one.id)).toMatchObject({ priceAmount: '30.00', needsLook: false, priceMoveFrom: month(2) });
      await until(one.id, month(2) + 60_000);
      expect(await w.get(one.id)).toMatchObject({ priceAmount: '35.00', needsLook: false, priceMoveFrom: null });
      const paid = (await w.repo().periodsOf(one.id)).filter((period) => period.state === 'paid').sort((a, b) => a.startsAt - b.startsAt);
      expect(paid.map((period) => period.amount)).toEqual(['30.00', '30.00', '35.00']);
    });

    it('stays at the old price at a service whose member has not approved the new one', async () => {
      await open({ style: 'wallet' });
      const one = await w.joined();
      w.clock.now = T0 + 2 * DAY_MS;
      expect(await moveTo(one.id, '35.00')).toEqual({ ok: true });
      await until(one.id, month(2) + DAY_MS);
      const paid = async () => (await w.repo().periodsOf(one.id)).filter((period) => period.state === 'paid').sort((a, b) => a.startsAt - b.startsAt).map((period) => period.amount);
      expect(await paid()).toEqual(['30.00', '30.00', '30.00']);
      expect(await w.get(one.id)).toMatchObject({ status: 'active', priceAmount: '30.00', needsLook: false, priceMoveFrom: month(3) });
    });
  });
}
