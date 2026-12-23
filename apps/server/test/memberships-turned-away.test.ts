// SPDX-License-Identifier: MIT
/**
 * A PAYMENT BY SOMEBODY PUT OUT SINCE, on every meta store: the service's page
 * was open, or a pay link was, while the team refused them; or the first charge
 * was to come on a later day, or after a trial. The membership opens nothing,
 * is stopped at the service, and what it took goes back by itself, once. Where
 * the service refuses the refund, it stands as owed. The payment managers are
 * told. A member still let in, and one who has paid before, are left alone.
 */
import { notificationsRepo, paymentAttemptsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { runMembershipsDaily } from '../src/memberships/daily.js';
import { withdrawnChargePaid } from '../src/memberships/give-back.js';
import { linkPeriodPaid } from '../src/memberships/link.js';
import { settleMembership } from '../src/memberships/settle.js';
import { startMembership } from '../src/memberships/signup.js';
import { DAY_MS, isCurrent } from '../src/memberships/states.js';
import { tellTurnedAway } from '../src/memberships/turned-away.js';
import { REFUND_OWED } from '../src/payments/refund-moves.js';
import { META_ENGINES } from './meta-dialects.js';
import { makeWorld, type World, type WorldOptions } from './memberships-world.helpers.js';

/** Whom the app lets in: the world's own tables hold no applications (`start-requires.test.ts` reads real ones). */
const door = vi.hoisted(() => ({ open: true }));
vi.mock('../src/memberships/admitted.js', async (original) => ({
  ...(await original<typeof import('../src/memberships/admitted.js')>()),
  admitted: async (_deps: unknown, entry: { startRequires?: unknown }) => entry.startRequires === undefined || door.open,
}));

const T0 = Date.UTC(2027, 0, 10, 9);
const STARTS = Date.UTC(2027, 0, 25, 1);
const HOUR = 3_600_000;
const ASKS = { startRequires: { table: 'admissions', by: 'person_id', where: [{ column: 'state', in: ['active'] }] } };
const LATER = { startsAt: 'starts_at', status: { column: 'status', values: { pending: 'pending', scheduled: 'scheduled', trialing: 'trial', active: 'active', pastDue: 'past_due', lapsed: 'lapsed', paused: 'paused', cancelling: 'ending', ended: 'ended' } } };

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`paid by somebody put out [${engine.name}]`, () => {
    let w: World;
    let asked: { id: string; amount: string; key: string }[];
    let refuse: boolean;
    let owner: string;
    const refund = async (id: string, amount: string, key: string) => {
      asked.push({ id, amount, key });
      return !refuse;
    };
    const money = () => ({ ...w.deps(), refund });
    const deps = () => ({ ...w.deps(), withdrawnCharge: (id: string) => withdrawnChargePaid(money(), id) });
    const settle = (id: string) => settleMembership(deps(), id);
    const run = () => runMembershipsDaily({ ...deps(), giveBack: refund }, w.connectionId);
    const open = async (over: Partial<WorldOptions> = {}) => {
      door.open = true;
      asked = [];
      refuse = false;
      w = await makeWorld(engine, { at: T0, over: ASKS, ...over });
      const person = await usersRepo(w.meta).create({ email: `mara-${w.connectionId.toLowerCase()}@adminium.test`, name: 'Mara', status: 'active' });
      await rolesRepo(w.meta).assignToUser(person.id, (await rolesRepo(w.meta).findBySlug('super-admin'))!.id);
      owner = person.id;
    };
    afterEach(async () => {
      await w.close();
    });
    const started = async (over: Parameters<World['request']>[0] = {}) => {
      const made = await startMembership(w.deps(), w.request(over));
      if (!made.ok) throw new Error(JSON.stringify(made));
      return w.get(made.membershipId);
    };
    const told = async () => (await notificationsRepo(w.meta).listForUser(owner, { limit: 20 })).filter((note) => note.kind === 'payments.needs-look').map((note) => JSON.stringify(note));
    const atService = async (ref: string) => {
      const lookup = await w.deps().subscriptionFor('demo', 'test');
      if (!lookup.ok) throw new Error('no service');
      return lookup.provider.status(ref);
    };
    const recorded = async (id: string) => {
      const period = (await w.repo().periodsOf(id)).find((one) => one.attemptId !== null)!;
      await w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded', takenAmount: period.amount, takenCurrency: 'EUR' }).where('id', '=', period.attemptId!).execute();
      return period;
    };

    it('opens nothing for a service’s page left open, and gives all of it back once', async () => {
      await open();
      const one = await started({ legal: { version: '1', acceptedAt: T0, earlyStart: true }, plan: w.plan({ joiningFee: '20.00' }) });
      door.open = false;
      await w.backend.completeSignup(one.signupRef!, 'succeeds');
      // Paid, and refused for good two days later: still all of it, not the days left.
      w.clock.now += 2 * DAY_MS;
      await settle(one.id);
      const gone = await w.get(one.id);
      expect(gone).toMatchObject({ status: 'ended', withdrawal: 'refused', paidThrough: null });
      expect(isCurrent(gone, w.clock.now)).toBe(false);
      expect(w.memberRow(gone)['status']).toBe('ended');
      expect(w.written.filter((write) => write.values['status'] === 'active')).toEqual([]);
      expect(await atService(gone.subscriptionRef!)).toMatchObject({ status: 'ended' });
      expect(asked.map((ask) => ask.amount).sort()).toEqual(['50.00']);
      expect(asked.every((ask) => ask.key.startsWith('mbf:'))).toBe(true);
      const notes = await told();
      expect(notes).toHaveLength(1);
      // A test membership took no money, and its words say so.
      expect(notes[0]).toContain('No money was paid');
      expect(notes[0]).not.toContain('mia@example.com');
      // Told again: the same refunds, by their keys, and nobody told twice. Let in later, it stays ended.
      const keys = new Set(asked.map((ask) => ask.key));
      door.open = true;
      await settle(one.id);
      await run();
      expect(new Set(asked.map((ask) => ask.key))).toEqual(keys);
      expect(await told()).toHaveLength(1);
      expect((await w.get(one.id)).status).toBe('ended');
    });

    it('stands as owed where the service refuses the refund', async () => {
      await open();
      refuse = true;
      const one = await started();
      door.open = false;
      await w.backend.completeSignup(one.signupRef!, 'succeeds');
      await settle(one.id);
      const period = await recorded(one.id);
      expect(await withdrawnChargePaid(money(), period.attemptId!)).toBe('owed');
      expect(await withdrawnChargePaid(money(), period.attemptId!)).toBe('owed');
      expect((await paymentAttemptsRepo(w.meta).byId(period.attemptId!))!.problem).toMatchObject({ code: REFUND_OWED, amount: '30.00', message: expect.stringContaining('no longer let in') });
      expect(await told()).toHaveLength(2);
    });

    it('says of a live one whether its money goes back, or none was taken', async () => {
      await open();
      const turned = { id: `mbm_${w.connectionId}`, connectionId: w.connectionId, appKey: 'studio', mode: 'live' as const };
      await tellTurnedAway(money() as never, turned, true);
      await tellTurnedAway(money() as never, { ...turned, id: `${turned.id}b` }, false);
      expect((await told()).filter((note) => note.includes('what they paid goes back by itself'))).toHaveLength(1);
      expect((await told()).filter((note) => note.includes('Nothing was charged'))).toHaveLength(1);
    });

    it('gives a bank debit back when it is confirmed, days after', async () => {
      await open();
      const one = await started();
      door.open = false;
      await w.backend.completeSignup(one.signupRef!, 'settles-late');
      await settle(one.id);
      expect(await w.get(one.id)).toMatchObject({ status: 'ended', withdrawal: 'refused' });
      expect(asked).toEqual([]);
      expect(await told()).toHaveLength(1);
      // No webhook: the hourly run asks the service again.
      w.clock.now += 3 * DAY_MS;
      await run();
      // Asked under one key, however often: one refund.
      expect(new Set(asked.map((ask) => `${ask.key} ${ask.amount}`)).size).toBe(1);
      expect(asked[0]!.amount).toBe('30.00');
    });

    it('is tried again while the service is away, and opens nothing meanwhile', async () => {
      await open();
      const one = await started();
      door.open = false;
      await w.backend.completeSignup(one.signupRef!, 'succeeds');
      w.away.on = true;
      await expect(settle(one.id)).rejects.toThrow();
      expect(isCurrent(await w.get(one.id), w.clock.now)).toBe(false);
      w.away.on = false;
      await settle(one.id);
      expect(await w.get(one.id)).toMatchObject({ status: 'ended', withdrawal: 'refused' });
      expect(asked).toHaveLength(1);
    });

    it('stops one that starts on a later day before it is charged', async () => {
      await open({ member: LATER });
      const one = await w.joined();
      expect(one).toMatchObject({ status: 'scheduled', startsAt: STARTS });
      door.open = false;
      // More than a day before: a person put out by mistake may still be let in again.
      w.clock.now = STARTS - 2 * DAY_MS;
      await run();
      expect((await w.get(one.id)).status).toBe('scheduled');
      w.clock.now = STARTS - 20 * HOUR;
      await run();
      expect(await w.get(one.id)).toMatchObject({ status: 'ended', withdrawal: 'refused' });
      expect(await atService(one.subscriptionRef!)).toMatchObject({ status: 'ended' });
      expect((await told()).join()).toContain('No money was paid');
      w.clock.now = STARTS + DAY_MS;
      await settle(one.id);
      expect(await w.repo().periodsOf(one.id)).toEqual([]);
      expect(asked).toEqual([]);
    });

    it('gives back a first charge on a later day that came before anybody looked', async () => {
      await open({ member: LATER });
      const one = await w.joined();
      w.clock.now = STARTS + HOUR;
      door.open = false;
      await settle(one.id);
      expect(await w.get(one.id)).toMatchObject({ status: 'ended', withdrawal: 'refused', paidThrough: null });
      expect(asked.map((ask) => ask.amount)).toEqual(['30.00']);
    });

    it('stops a trial with a card the day before its first charge', async () => {
      await open();
      await w.set({ trialsOn: true, trialsNeedCard: true });
      const one = await w.joined({ plan: w.plan({ trialDays: 14 }) });
      expect(one.status).toBe('trialing');
      door.open = false;
      w.clock.now = one.trialEndsAt! - 3 * DAY_MS;
      await run();
      expect((await w.get(one.id)).status).toBe('trialing');
      w.clock.now = one.trialEndsAt! - 3 * HOUR;
      await run();
      expect(await w.get(one.id)).toMatchObject({ status: 'ended', withdrawal: 'refused' });
      expect(asked).toEqual([]);
    });

    it('gives a pay link’s first payment back, and closes its page', async () => {
      await open();
      const one = await started({ way: 'link' });
      const due = (await w.repo().periodsOf(one.id)).filter((period) => period.state === 'due');
      expect(due).toHaveLength(1);
      door.open = false;
      const attempt = await w.attempt(w.mapping.periods.table, due[0]!.periodKey!, due[0]!.amount);
      await w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded', takenAmount: due[0]!.amount, takenCurrency: 'EUR' }).where('id', '=', attempt).execute();
      expect(await linkPeriodPaid(deps(), attempt)).toBe('moved');
      expect(await withdrawnChargePaid(money(), attempt)).toBe('asked');
      expect(asked).toEqual([{ id: attempt, amount: due[0]!.amount, key: expect.stringMatching(/^mbf:/) }]);
      const gone = await w.get(one.id);
      expect(gone).toMatchObject({ status: 'ended', withdrawal: 'refused', paidThrough: null });
      expect((await w.repo().periodsOf(one.id)).map((period) => period.state)).toEqual(['paid']);
      expect(await told()).toHaveLength(1);
    });

    it('leaves alone who is let in, who has paid before, and an app that asks for nothing', async () => {
      await open();
      const one = await w.joined();
      expect(one.status).toBe('active');
      door.open = false;
      await settle(one.id);
      await run();
      expect((await w.get(one.id)).status).toBe('active');
      // Its renewal too: what a member put out may open is the app's own rule.
      w.clock.now = one.paidThrough! + HOUR;
      await settle(one.id);
      expect((await w.get(one.id)).status).toBe('active');
      await w.close();
      await open({ over: {} });
      door.open = false;
      expect((await w.joined()).status).toBe('active');
      expect(asked).toEqual([]);
      expect(await told()).toEqual([]);
    });
  });
}
