// SPDX-License-Identifier: MIT
/**
 * PAY-LINK MEMBERS, against every meta store. The app's tables are an
 * in-memory stand-in, as in the settle's tests.
 *
 * A renewal is written due a week before the end (or as the admin set it), at
 * the member's kept price, once; a booked plan is billed at its price, and a
 * plan of a fixed number of periods writes none past the last. A recorded
 * payment of the period moves paid-through one period on from the old end
 * and makes the member active; a payment of another table moves nothing. An
 * upgrade at once makes its difference due: the time left of the new price
 * less the old, rounded down; a second replaces the first; a cancel voids it.
 * No-card trials end early only with three days' notice, and can be taken
 * back until then.
 */
import { addInterval } from '@adminium/add-on-contracts';
import { membershipEntrySchema } from '@adminium/manifest';
import { connectionsRepo, jobsRepo, membershipsRepo, notificationsRepo, paymentAttemptsRepo, paymentSettingsRepo, rolesRepo, usersRepo, type Membership, type MembershipSettings, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import type { Row } from '../src/crud/mask.js';
import { cancelAtEnd, changePlan, undoCancel } from '../src/memberships/actions.js';
import { cancelDeclared } from '../src/memberships/cancel-form.js';
import { runMembershipsDaily } from '../src/memberships/daily.js';
import { differenceOf, linkPeriodPaid, renewLink } from '../src/memberships/link.js';
import type { MembershipPlan } from '../src/memberships/plans.js';
import { DAY_MS } from '../src/memberships/states.js';
import { askEndEvery, END_EVERY_LEASE_MS, EndEveryBusy, endEveryJob, endEveryNow, endEveryState, registerEndEveryJob, runEndEvery } from '../src/memberships/end-every.js';
import { exportMemberships, forgetMemberships, liveMemberRowsOf, liveMembershipsOf, sweepForgottenMemberships } from '../src/memberships/privacy.js';
import { again } from '../src/privacy/again.js';
import { rehearse, rehearseStepsOf } from '../src/memberships/rehearse.js';
import { cancelNow, deskPaid, endTrialEarly, movePrice, pauseMembership, priceMovesAt, resumeMembership, runningPeriod, unusedPart } from '../src/memberships/staff.js';
import { endTrialsEarly, undoEndTrialsEarly } from '../src/memberships/trials.js';
import { staffActionsOf } from '../src/routes/payments/memberships.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

// The periods keep the plan each pays for.
const mapping = membershipEntrySchema.parse(entry({ periods: { ...(entry()['periods'] as Record<string, unknown>), plan: 'plan_id' } }));
const T0 = Date.UTC(2026, 11, 1, 9);

function planRow(id: string, price: string, maxPeriods: number | null = null): Row {
  const plans = mapping.plans;
  return {
    id: Number(id),
    [plans.name]: `Plan ${id}`,
    [plans.amount]: price,
    [plans.period]: 'month',
    [plans.periodCount]: 1,
    [plans.active]: true,
    ...(plans.maxPeriods == null ? {} : { [plans.maxPeriods]: maxPeriods }),
  };
}

const plan = (key: string, amount: string): MembershipPlan => ({ key, name: `Plan ${key}`, amount, currency: 'EUR', interval: 'month', intervalCount: 1, trialDays: 0, active: true, maxQuantity: 1, joiningFee: null, maxPeriods: null, minimumPeriods: null });

describe('an upgrade difference', () => {
  it('is the time left of the new price less the old, rounded down, within nothing and the new price', () => {
    expect(differenceOf({ oldAmount: '30.00', newAmount: '45.00', quantity: 1, left: 15 * DAY_MS, span: 30 * DAY_MS })).toBe('7.50');
    expect(differenceOf({ oldAmount: '30.00', newAmount: '40.00', quantity: 1, left: 10 * DAY_MS, span: 30 * DAY_MS })).toBe('3.33');
    expect(differenceOf({ oldAmount: '30.00', newAmount: '45.00', quantity: 2, left: 30 * DAY_MS, span: 30 * DAY_MS })).toBe('30.00');
    expect(differenceOf({ oldAmount: '45.00', newAmount: '30.00', quantity: 1, left: 15 * DAY_MS, span: 30 * DAY_MS })).toBe('0.00');
    expect(differenceOf({ oldAmount: '0.00', newAmount: '45.00', quantity: 1, left: 60 * DAY_MS, span: 30 * DAY_MS })).toBe('45.00');
    expect(differenceOf({ oldAmount: '1000', newAmount: '1500', quantity: 1, left: 1, span: 30 * DAY_MS })).toBe('0');
  });
});

/** The app's tables, in memory: rows by table, made and changed as the write service would. */
function appTables() {
  const rows = new Map<string, Row[]>([
    ['memberships', []],
    ['membership_periods', []],
    ['membership_plans', [planRow('7', '30.00'), planRow('8', '45.00'), planRow('9', '20.00', 2)]],
  ]);
  let next = 100;
  const columns = [...new Set(['id', 'staff_note', ...Object.values(mapping.member).flatMap((one) => (typeof one === 'string' ? [one] : [])), mapping.member.status.column, 'legal_version', 'terms_accepted_at', 'early_start', ...Object.values(mapping.periods).flatMap((one) => (typeof one === 'string' ? [one] : [])), mapping.periods.state.column])];
  const tableOf = (name: string) => ({ id: name, name, table: {}, schema: 'main', primaryKey: ['id'], columns: new Map(columns.map((column) => [column, { name: column, logicalType: column === 'id' ? 'integer' : 'text' }])) });
  const sources = {
    table: async (connectionId: string, name: string) => (rows.has(name) ? ({ table: tableOf(name), target: { connectionId, timezone: 'UTC', table: tableOf(name) } } as never) : null),
    connectionCurrency: async () => null,
    readRow: async (_connectionId: string, name: string, key: string) => rows.get(name)?.find((row) => String(row['id']) === key) ?? null,
  };
  const writes = {
    create: async (input: { target: { table: { name: string } }; values: Row; context: { origin: string } }) => {
      expect(input.context.origin).toBe('membership');
      const row = { id: next++, ...input.values };
      rows.get(input.target.table.name)!.push(row);
      return row;
    },
    update: async (input: { target: { table: { name: string } }; pk: Row; values: Row; context: { origin: string } }) => {
      expect(input.context.origin).toBe('membership');
      const row = rows.get(input.target.table.name)!.find((one) => one['id'] === input.pk['id'])!;
      Object.assign(row, input.values);
      return { row } as never;
    },
  };
  return { rows, sources, writes };
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`pay-link members [${engine.name}]`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let clock = T0;
    let app: ReturnType<typeof appTables>;
    let connectionId: string;
    let settings: MembershipSettings;
    const deps = () => ({ meta, sources: app.sources as never, writes: app.writes as never, subscriptionFor: async () => ({ ok: false as const, code: 'NOT_INSTALLED' as const, message: 'no' }), enqueue: async () => undefined, now: () => clock });
    const repo = () => membershipsRepo(meta);
    const name = () => ({ connectionId, appKey: 'studio', membersTable: 'memberships' });
    const periodRows = () => app.rows.get('membership_periods')!;

    /** A pay-link member paid through a month from T0, on plan 7 at a kept 25.00. */
    const member = async (over: Partial<Membership> = {}): Promise<Membership> => {
      const started = await repo().start({ ...name(), customerKey: '1', way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '25.00', currency: 'EUR', quantity: 1, status: 'active' });
      if (!started.ok) throw new Error('slot');
      app.rows.get('memberships')!.push({ id: 1, status: 'active' });
      const first = await repo().addPeriod({ membershipId: started.membership.id, kind: 'period', attemptId: null, providerRef: null, periodKey: null, amount: '25.00', currency: 'EUR', startsAt: T0, endsAt: addInterval(T0, 'month', 1), state: 'paid' }, clock);
      expect(first.state).toBe('paid');
      return (await repo().move(started.membership.id, started.membership.version, { memberKey: '1', paidThrough: addInterval(T0, 'month', 1), ...over }, clock))!;
    };
    let paid = 0;
    let last = '';
    /** An upgrade at once, its difference due. */
    const upgradeLater = async (one: Membership) => changePlan(deps(), mapping, (await repo().get(one.id))!, { plan: plan('8', '45.00'), current: plan('7', '30.00'), settings, when: 'now', returnUrl: '' });
    const pay = async (periodKey: string, tableName = 'membership_periods') => {
      const made = await paymentAttemptsRepo(meta).create({ provider: 'demo', mode: 'live', accountId: null, payable: { kind: 'profile', connectionId, tableName, rowKey: periodKey }, payableLabel: 'Period', amount: '25.00', currency: 'EUR', linkId: null, nonce: `n${String((paid += 1))}`.padEnd(22, 'x'), createdBy: null });
      last = made!.id;
      return linkPeriodPaid(deps(), made!.id);
    };

    beforeEach(async () => {
      handle = await engine.make();
      meta = handle.meta;
      clock = T0;
      app = appTables();
      connectionId = (await connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Studio', engine: 'sqlite', introspectDsn: 'sqlite::memory:' })).id;
      settings = await repo().installSettings(name(), mapping, ['link'], clock);
      settings = (await repo().changeSettings(settings.id, settings.version, { enabled: true, failedRule: 'grace', graceDays: 3, ways: ['link', 'trial'], upgradesAtOnce: true, trialsOn: true }, null, clock))!;
    }, 60_000);
    afterEach(async () => {
      await handle.destroy();
    });

    it('writes the renewal due a week ahead at the kept price, once, and moves paid-through on its payment', async () => {
      const one = await member();
      const through = one.paidThrough!;
      clock = through - 8 * DAY_MS;
      expect(await renewLink(deps(), mapping, one, null, clock)).toBe('waiting');
      clock = through - 7 * DAY_MS + 60_000;
      expect(await runMembershipsDaily(deps(), connectionId)).toMatchObject({ renewed: 1, failed: 0 });
      expect(await runMembershipsDaily(deps(), connectionId)).toMatchObject({ renewed: 0 });
      const renewal = (await repo().periodsOf(one.id)).find((period) => period.startsAt === through)!;
      expect(renewal).toMatchObject({ kind: 'period', state: 'due', amount: '25.00', endsAt: addInterval(through, 'month', 1) });
      expect(periodRows().find((row) => String(row['id']) === renewal.periodKey)).toMatchObject({ state: 'due', amount: '25.00' });
      // Paid late, after the end: paid-through moves one period from the old end, and the member is active again.
      clock = through + 2 * DAY_MS;
      expect(await runMembershipsDaily(deps(), connectionId)).toMatchObject({ pastDue: 1 });
      expect(await pay(renewal.periodKey!, 'other_table')).toBe('not-ours');
      expect(await pay(renewal.periodKey!)).toBe('moved');
      expect(await repo().get(one.id)).toMatchObject({ status: 'active', paidThrough: addInterval(through, 'month', 1), rule: null, graceEndsAt: null });
      expect(app.rows.get('memberships')![0]).toMatchObject({ status: 'active' });
      // The same payment told again moves nothing.
      expect(await linkPeriodPaid(deps(), last)).toBe('not-due');
    });

    it('bills a booked plan at its price, and writes nothing past a fixed number of periods', async () => {
      const one = await member({ nextPlanKey: '8' });
      clock = one.paidThrough! - 3 * DAY_MS;
      expect(await renewLink(deps(), mapping, one, null, clock)).toBe('written');
      const renewal = (await repo().periodsOf(one.id)).find((period) => period.state === 'due')!;
      expect(renewal.amount).toBe('45.00');
      // Written as the booked plan's before the member's own plan moves.
      expect(app.rows.get('membership_periods')!.find((row) => String(row['id']) === renewal.periodKey)).toMatchObject({ plan_id: '8' });
      expect(await pay(renewal.periodKey!)).toBe('moved');
      expect(await repo().get(one.id)).toMatchObject({ planKey: '8', priceAmount: '45.00', nextPlanKey: null });

      const fixed = await repo().start({ ...name(), customerKey: '2', way: 'link', provider: null, mode: 'live', planKey: '9', priceAmount: '20.00', currency: 'EUR', quantity: 1, status: 'active' });
      if (!fixed.ok) throw new Error('slot');
      for (const month of [0, 1]) periodRows().push({ id: 900 + month, plan_id: '9' });
      for (const month of [0, 1]) await repo().addPeriod({ membershipId: fixed.membership.id, kind: 'period', attemptId: null, providerRef: null, periodKey: String(900 + month), amount: '20.00', currency: 'EUR', startsAt: addInterval(T0, 'month', month), endsAt: addInterval(T0, 'month', month + 1), state: 'paid' }, clock);
      const twice = (await repo().move(fixed.membership.id, fixed.membership.version, { paidThrough: addInterval(T0, 'month', 2) }, clock))!;
      expect(await renewLink(deps(), mapping, twice, null, twice.paidThrough! - DAY_MS)).toBe('last');
      expect(await repo().get(twice.id)).toMatchObject({ status: 'cancelling', cancelAtPeriodEnd: true });
    });

    it('makes an upgrade at once its difference due, one at a time, voided by a cancel', async () => {
      const one = await member();
      clock = T0 + 15 * DAY_MS;
      const span = addInterval(T0, 'month', 1) - T0;
      const up = await changePlan(deps(), mapping, one, { plan: plan('8', '45.00'), current: plan('7', '30.00'), settings, when: 'now', returnUrl: '' });
      expect(up).toMatchObject({ ok: true, pay: { periodsTable: 'membership_periods' } });
      const [difference] = (await repo().periodsOf(one.id)).filter((period) => period.kind === 'difference');
      expect(difference).toMatchObject({ state: 'due', amount: differenceOf({ oldAmount: '25.00', newAmount: '45.00', quantity: 1, left: span - 15 * DAY_MS, span }) });
      // A second upgrade replaces the first.
      const again = await changePlan(deps(), mapping, (await repo().get(one.id))!, { plan: plan('8', '45.00'), current: plan('7', '30.00'), settings, when: 'now', returnUrl: '' });
      expect(again.ok).toBe(true);
      const differences = (await repo().periodsOf(one.id)).filter((period) => period.kind === 'difference');
      expect(differences.map((period) => period.state)).toEqual(['void', 'due']);
      expect(await cancelAtEnd(deps(), mapping, (await repo().get(one.id))!, null)).toEqual({ ok: true });
      expect((await repo().periodsOf(one.id)).filter((period) => period.kind === 'difference').map((period) => period.state)).toEqual(['void', 'void']);
    });

    it('puts the new plan in force when its difference is paid', async () => {
      const one = await member();
      clock = T0 + 10 * DAY_MS;
      const up = await changePlan(deps(), mapping, one, { plan: plan('8', '45.00'), current: plan('7', '30.00'), settings, when: 'now', returnUrl: '' });
      if (!up.ok || up.pay === undefined) throw new Error(JSON.stringify(up));
      expect(app.rows.get('membership_periods')!.find((row) => String(row['id']) === up.pay!.periodKey)).toMatchObject({ kind: 'difference', plan_id: '8' });
      expect(await pay(up.pay.periodKey)).toBe('moved');
      expect(await repo().get(one.id)).toMatchObject({ planKey: '8', priceAmount: '45.00', nextPlanKey: null, paidThrough: one.paidThrough });
    });

    it('pauses from paid-through, writes no renewal, and resumes with a fresh period due', async () => {
      const one = await member();
      const through = one.paidThrough!;
      expect(await pauseMembership(deps(), mapping, one)).toEqual({ ok: true });
      const booked = (await repo().get(one.id))!;
      expect(booked).toMatchObject({ status: 'active', pauseFrom: through, renewsOn: null });
      expect(staffActionsOf(booked, { manage: false, desk: true })).toEqual(expect.arrayContaining(['resume', 'cancel', 'desk-payment']));
      expect(staffActionsOf(booked, { manage: false, desk: true })).not.toContain('cancel-now');
      clock = through - 3 * DAY_MS;
      expect(await renewLink(deps(), mapping, booked, null, clock)).toBe('waiting');
      clock = through + 60_000;
      expect(await runMembershipsDaily(deps(), connectionId)).toMatchObject({ paused: 1, pastDue: 0 });
      const paused = (await repo().get(one.id))!;
      expect(paused.status).toBe('paused');
      clock = through + 20 * DAY_MS;
      expect(await runMembershipsDaily(deps(), connectionId)).toMatchObject({ ended: 0, pastDue: 0 });
      const back = await resumeMembership(deps(), mapping, paused, plan('7', '30.00'));
      if (!back.ok || back.pay === undefined) throw new Error(JSON.stringify(back));
      expect(await repo().get(one.id)).toMatchObject({ status: 'past_due', pauseFrom: null, paidThrough: clock });
      expect(await pay(back.pay.periodKey)).toBe('moved');
      expect(await repo().get(one.id)).toMatchObject({ status: 'active', paidThrough: addInterval(clock, 'month', 1) });
    });

    it('takes a booked pause back before it starts', async () => {
      const one = await member();
      await pauseMembership(deps(), mapping, one);
      expect(await resumeMembership(deps(), mapping, (await repo().get(one.id))!, null)).toEqual({ ok: true });
      expect(await repo().get(one.id)).toMatchObject({ status: 'active', pauseFrom: null, renewsOn: one.paidThrough });
    });

    it('moves a dearer price to the first renewal at least 30 days away, and bills it there', async () => {
      const one = await member({ renewsOn: addInterval(T0, 'month', 1) });
      clock = T0 + 10 * DAY_MS;
      expect(await movePrice(deps(), mapping, one, plan('7', '30.00'))).toEqual({ ok: true });
      const moved = (await repo().get(one.id))!;
      // The renewal 21 days away is too soon: the one after it.
      expect(moved.priceMoveFrom).toBe(addInterval(T0, 'month', 2));
      expect(priceMovesAt(one, plan('7', '30.00'), clock)).toBe(addInterval(T0, 'month', 2));
      clock = moved.paidThrough! - DAY_MS;
      expect(await renewLink(deps(), mapping, moved, null, clock)).toBe('written');
      const first = (await repo().periodsOf(one.id)).find((period) => period.state === 'due')!;
      expect(first.amount).toBe('25.00');
      expect(await pay(first.periodKey!)).toBe('moved');
      const later = (await repo().get(one.id))!;
      clock = later.paidThrough! - DAY_MS;
      expect(await renewLink(deps(), mapping, later, null, clock)).toBe('written');
      expect((await repo().periodsOf(one.id)).find((period) => period.state === 'due')!.amount).toBe('30.00');
      expect(await repo().get(one.id)).toMatchObject({ priceAmount: '30.00', priceMoveFrom: null });
      expect(await movePrice(deps(), mapping, (await repo().get(one.id))!, plan('7', '30.00'))).toMatchObject({ ok: false, code: 'SAME_PLAN' });
    });

    it('ends it now, voids what is due, and refunds the unused part it was asked to', async () => {
      const one = await member();
      const running = (await repo().periodsOf(one.id))[0]!;
      const attempt = (await paymentAttemptsRepo(meta).create({ provider: 'demo', mode: 'live', accountId: null, payable: { kind: 'profile', connectionId, tableName: 'membership_periods', rowKey: 'p1' }, payableLabel: 'Period', amount: '25.00', currency: 'EUR', linkId: null, nonce: 'c'.repeat(22), createdBy: null }))!;
      await repo().movePeriod(running.id, ['paid'], { attemptId: attempt.id }, clock);
      clock = T0 + 10 * DAY_MS;
      await upgradeLater(one);
      const asked: [string, string][] = [];
      const refund = async (attemptId: string, amount: string) => {
        asked.push([attemptId, amount]);
        return true;
      };
      const period = (await runningPeriod({ meta }, (await repo().get(one.id))!, clock))!;
      const unused = unusedPart(period, clock);
      expect(Number(unused)).toBeGreaterThan(16);
      expect(Number(unused)).toBeLessThan(17);
      expect(await cancelNow({ ...deps(), refund }, mapping, (await repo().get(one.id))!, '30.00')).toMatchObject({ ok: false });
      expect(await cancelNow({ ...deps(), refund }, mapping, (await repo().get(one.id))!, unused)).toEqual({ ok: true, refunded: true, amount: unused });
      expect(asked).toEqual([[attempt.id, unused]]);
      expect(await repo().get(one.id)).toMatchObject({ status: 'ended', paidThrough: clock });
      expect((await repo().periodsOf(one.id)).filter((period) => period.kind === 'difference').map((period) => period.state)).toEqual(['void']);
    });

    it('marks a period paid at the desk with no online payment', async () => {
      const one = await member();
      clock = one.paidThrough! - DAY_MS;
      await renewLink(deps(), mapping, one, null, clock);
      const due = (await repo().periodsOf(one.id)).find((period) => period.state === 'due')!;
      expect(await deskPaid(deps(), mapping, (await repo().get(one.id))!, due.id)).toEqual({ ok: true });
      expect((await repo().periodsOf(one.id)).find((period) => period.id === due.id)).toMatchObject({ state: 'paid', attemptId: null });
      expect(periodRows().find((row) => String(row['id']) === due.periodKey)).toMatchObject({ state: 'paid' });
      expect(await deskPaid(deps(), mapping, (await repo().get(one.id))!, due.id)).toMatchObject({ ok: false });
    });

    it('ends every membership at its period end, and takes it back', async () => {
      const one = await member();
      expect(await runEndEvery(deps(), name(), false, 'usr_1')).toEqual({ done: 1, away: 0 });
      expect(await repo().get(one.id)).toMatchObject({ status: 'cancelling', cancelAtPeriodEnd: true });
      expect(await endEveryState({ meta }, name())).toMatchObject({ ended: [one.id], undone: false });
      expect(await runEndEvery(deps(), name(), true, 'usr_1')).toEqual({ done: 1, away: 0 });
      expect(await repo().get(one.id)).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
    });

    describe('"End every membership", stopped halfway', () => {
      /** Members of their own, each with a renewal written ahead. */
      const three = async (): Promise<Membership[]> => {
        const all: Membership[] = [];
        for (const key of ['11', '12', '13']) {
          const started = await repo().start({ ...name(), customerKey: key, way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '25.00', currency: 'EUR', quantity: 1, status: 'active' });
          if (!started.ok) throw new Error('slot');
          app.rows.get('memberships')!.push({ id: Number(key), status: 'active' });
          const one = (await repo().move(started.membership.id, started.membership.version, { memberKey: key, paidThrough: addInterval(T0, 'month', 1) }, clock))!;
          await repo().addPeriod({ membershipId: one.id, kind: 'period', attemptId: null, providerRef: null, periodKey: null, amount: '25.00', currency: 'EUR', startsAt: T0, endsAt: one.paidThrough!, state: 'paid' }, clock);
          expect(await renewLink(deps(), mapping, one, null, one.paidThrough! - DAY_MS)).toBe('written');
          all.push((await repo().get(one.id))!);
        }
        return all;
      };
      const due = (all: readonly Membership[]) => Promise.all(all.map(async (one) => {
        const keys = (await repo().periodsOf(one.id)).map((period) => period.periodKey);
        return periodRows().filter((row) => keys.includes(String(row['id'])) && row[mapping.periods.state.column] === mapping.periods.state.due).length;
      }));
      const sorted = (all: readonly Membership[]) => all.map((one) => one.id).sort();
      /** Each of the app's own writes asks this first. */
      const before = (hook: (table: string, pk: unknown) => Promise<void>) => {
        const { update } = app.writes;
        app.writes.update = async (input) => {
          await hook(input.target.table.name, input.pk['id']);
          return update(input);
        };
        return () => void (app.writes.update = update);
      };

      it('a member the run could not finish keeps nobody waiting, is finished by the next run, and an undo finds everybody', async () => {
        const all = await three();
        const theirs = (await repo().periodsOf(all[1]!.id)).find((period) => period.state === 'due')!;
        const askedAt = clock;
        const restore = before(async (table, pk) => {
          if (table === 'membership_periods' && String(pk) === theirs.periodKey) throw new Error('refused');
        });
        await expect(runEndEvery(deps(), name(), false, 'usr_1', null, askedAt)).rejects.toThrow('refused');
        restore();
        for (const one of all) expect(await repo().get(one.id)).toMatchObject({ status: 'cancelling' });
        expect(await due(all)).toEqual([0, 1, 0]);
        expect((await endEveryState({ meta }, name()))!.ended.sort()).toEqual(sorted(all));
        await runEndEvery(deps(), name(), false, 'usr_1', null, askedAt);
        expect(await due(all)).toEqual([0, 0, 0]);
        expect(app.rows.get('memberships')!.map((row) => row['status'])).toEqual(['ending', 'ending', 'ending']);
        clock += 60_000;
        expect(await runEndEvery(deps(), name(), true, 'usr_1', null, clock)).toEqual({ done: 3, away: 0 });
        for (const one of all) expect(await repo().get(one.id)).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
      });

      it('everybody it begins on is on its list before anybody is cancelled', async () => {
        const all = await three();
        let first: string[] | null = null;
        const restore = before(async () => {
          first ??= (await endEveryState({ meta }, name()))?.ended ?? [];
        });
        await runEndEvery(deps(), name(), false, 'usr_1', null, clock);
        restore();
        expect(first).not.toBeNull();
        expect([...first!].sort()).toEqual(sorted(all));
      });

      it('one that cancelled by themselves before is not on the list, and no undo touches them', async () => {
        const all = await three();
        expect(await cancelAtEnd(deps(), mapping, all[0]!, null)).toEqual({ ok: true });
        await runEndEvery(deps(), name(), false, 'usr_1', null, clock);
        expect((await endEveryState({ meta }, name()))!.ended.sort()).toEqual(sorted(all.slice(1)));
        clock += 60_000;
        expect(await runEndEvery(deps(), name(), true, 'usr_1', null, clock)).toEqual({ done: 2, away: 0 });
        expect(await repo().get(all[0]!.id)).toMatchObject({ status: 'cancelling' });
      });

      it('an undo that fails for one takes the others back, and the next one takes it back too', async () => {
        const all = await three();
        await runEndEvery(deps(), name(), false, 'usr_1', null, clock);
        clock += 60_000;
        const restore = before(async (table, pk) => {
          if (table === 'memberships' && pk === 11) throw new Error('refused');
        });
        await expect(runEndEvery(deps(), name(), true, 'usr_1', null, clock)).rejects.toThrow('refused');
        restore();
        await runEndEvery(deps(), name(), true, 'usr_1', null, clock);
        for (const one of all) expect(await repo().get(one.id)).toMatchObject({ status: 'active' });
        expect(app.rows.get('memberships')!.map((row) => row['status'])).toEqual(['active', 'active', 'active']);
      });
    });

    describe('"End every membership", one run at a time', () => {
      const many = async (count: number): Promise<Membership[]> => {
        const all: Membership[] = [];
        for (let key = 11; key < 11 + count; key += 1) {
          const started = await repo().start({ ...name(), customerKey: String(key), way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '25.00', currency: 'EUR', quantity: 1, status: 'active' });
          if (!started.ok) throw new Error('slot');
          app.rows.get('memberships')!.push({ id: key, status: 'active' });
          all.push((await repo().move(started.membership.id, started.membership.version, { memberKey: String(key), paidThrough: addInterval(T0, 'month', 1) }, clock))!);
        }
        return all;
      };
      const stands = async (all: readonly Membership[]) => Promise.all(all.map(async (one) => (await repo().get(one.id))!.status));
      const state = async () => (await endEveryState({ meta }, name()))!;
      /** At the nth of the app's own saves of a member row. */
      const atSave = (nth: number, hook: () => Promise<void>) => {
        const { update } = app.writes;
        let n = 0;
        app.writes.update = async (input) => {
          if (input.target.table.name === 'memberships' && (n += 1) === nth) await hook();
          return update(input);
        };
      };
      const owner = async (): Promise<string> => {
        const person = await usersRepo(meta).create({ email: 'mara@adminium.test', name: 'Mara', status: 'active' });
        await rolesRepo(meta).assignToUser(person.id, ((await rolesRepo(meta).findBySlug('super-admin')) ?? (await rolesRepo(meta).create({ slug: 'super-admin', name: 'Super admin' }))).id);
        return person.id;
      };
      const told = async (person: string) => (await notificationsRepo(meta).listForUser(person, { limit: 50 })).map((one) => `${String(one.title)}: ${String(one.body)}`);
      const declared = async (one: Membership) => cancelDeclared(deps(), mapping, (await repo().get(one.id))!, { plan: null, earliest: one.paidThrough, wished: null, by: 'form', receivedAt: clock });

      it('a second one waits for its next try, and an undo then finds everybody', async () => {
        const all = await many(6);
        let second: unknown = null;
        atSave(2, async () => {
          second = await runEndEvery(deps(), name(), false, 'usr_2', null, clock + 60_000).catch((error: unknown) => error);
        });
        await runEndEvery(deps(), name(), false, 'usr_1', null, clock);
        expect(second).toBeInstanceOf(EndEveryBusy);
        expect((await state()).ended).toHaveLength(6);
        clock += 60_000;
        expect(await runEndEvery(deps(), name(), false, 'usr_2', null, clock)).toEqual({ done: 0, away: 0 });
        expect((await state()).ended).toHaveLength(6);
        clock += 60_000;
        await runEndEvery(deps(), name(), true, 'usr_1', null, clock);
        expect(await stands(all)).toEqual(all.map(() => 'active'));
      });

      it('two begun at the same moment: one does it, and nobody is lost', async () => {
        const all = await many(8);
        const both = await Promise.allSettled([runEndEvery(deps(), name(), false, 'usr_1', null, clock), runEndEvery(deps(), name(), false, 'usr_2', null, clock + 1)]);
        for (const one of both) if (one.status === 'rejected') expect(one.reason).toBeInstanceOf(EndEveryBusy);
        expect(both.some((one) => one.status === 'fulfilled')).toBe(true);
        expect((await state()).ended).toHaveLength(8);
        clock += 60_000;
        await runEndEvery(deps(), name(), true, 'usr_1', null, clock);
        expect(await stands(all)).toEqual(all.map(() => 'active'));
      });

      it('a server that stopped keeps nobody out for long', async () => {
        const all = await many(2);
        const lease = `membership-end-every-run:${connectionId}:studio:memberships`;
        expect(await paymentSettingsRepo(meta).takeLease(lease, clock, clock + END_EVERY_LEASE_MS)).toBe(true);
        await expect(runEndEvery(deps(), name(), false, 'usr_1', null, clock)).rejects.toBeInstanceOf(EndEveryBusy);
        expect(await stands(all)).toEqual(['active', 'active']);
        const asked = clock;
        clock += END_EVERY_LEASE_MS;
        expect(await runEndEvery(deps(), name(), false, 'usr_1', null, asked)).toEqual({ done: 2, away: 0 });
        // Let go of as it ends.
        expect(await paymentSettingsRepo(meta).takeLease(lease, clock, clock + 1)).toBe(true);
      });

      it('one that lost its place stops, and writes nothing over the other\'s list', async () => {
        const all = await many(3);
        const lease = `membership-end-every-run:${connectionId}:studio:memberships`;
        const T = clock;
        atSave(2, async () => {
          // It took longer over one member than it is held for, and another server went on.
          clock += END_EVERY_LEASE_MS + 1;
          expect(await paymentSettingsRepo(meta).takeLease(lease, clock, clock + END_EVERY_LEASE_MS)).toBe(true);
        });
        await expect(runEndEvery(deps(), name(), false, 'usr_1', null, T)).rejects.toBeInstanceOf(EndEveryBusy);
        expect((await stands(all)).filter((one) => one === 'active')).toHaveLength(1);
        expect(await state()).toMatchObject({ done: false });
        expect((await state()).ended).toHaveLength(3);
      });

      it('an undo stops the run, waits for the member it is at, and takes back the whole list', async () => {
        const all = await many(6);
        const person = await owner();
        const asked = clock;
        let undo: Promise<unknown> = Promise.resolve();
        atSave(2, async () => {
          undo = runEndEvery(deps(), name(), true, 'usr_1', null, asked + 60_000);
          // The undo is asked for, and the member at hand is finished first.
          await vi.waitFor(async () => expect(await endEveryNow({ meta }, name())).toMatchObject({ undone: false, undoing: true }));
        });
        expect(await runEndEvery(deps(), name(), false, 'usr_1', null, asked)).toEqual({ done: 2, away: 0 });
        expect(await undo).toEqual({ done: 2, away: 0 });
        expect(await stands(all)).toEqual(all.map(() => 'active'));
        expect(await endEveryNow({ meta }, name())).toMatchObject({ undone: true, undoing: false, running: false, back: 6, left: { own: 0, atOnce: 0, over: 0 } });
        // The run's own late try touches nobody.
        expect(await runEndEvery(deps(), name(), false, 'usr_1', null, asked)).toEqual({ done: 0, away: 0 });
        expect(await stands(all)).toEqual(all.map(() => 'active'));
        expect(await told(person)).toEqual([expect.stringMatching(/^Memberships renew again: .*taken back\. Memberships that renew as before: 6\.$/)]);
      });

      it('an ask of an app with long names fits the queue, each ask once', async () => {
        const jobs = jobsRepo(meta);
        const long = { connectionId: `conn_${'0'.repeat(26)}`, appKey: 'learning-platform', membersTable: `public.${'learning_platform_memberships'.padEnd(63, 's')}` };
        await askEndEvery({ meta }, long, { undo: false, at: clock, undoUntil: clock + 4 * DAY_MS });
        const end = await jobs.enqueue(endEveryJob(long, false, 'usr_1', clock, clock + 4 * DAY_MS));
        expect((await jobs.enqueue(endEveryJob(long, false, 'usr_1', clock, clock + 4 * DAY_MS))).id).toBe(end.id);
        const others = [endEveryJob(long, true, 'usr_1', clock), endEveryJob(long, false, 'usr_1', clock + 1), endEveryJob({ ...long, membersTable: `${long.membersTable.slice(0, -1)}x` }, false, 'usr_1', clock)];
        const ids = await Promise.all(others.map(async (job) => (await jobs.enqueue(job)).id));
        expect(new Set([end.id, ...ids]).size).toBe(4);
        for (const job of others) expect(job.dedupeKey.length).toBeLessThanOrEqual(120);
      });

      it('an undo asked before the run began: nobody is cancelled, and staff read that nothing runs', async () => {
        const all = await many(2);
        await askEndEvery({ meta }, name(), { undo: false, at: clock, undoUntil: clock + 4 * DAY_MS });
        expect(await endEveryNow({ meta }, name())).toMatchObject({ at: clock, ended: [], undone: false, running: true, undoUntil: clock + 4 * DAY_MS });
        await askEndEvery({ meta }, name(), { undo: true, at: clock + 1 });
        expect(await runEndEvery(deps(), name(), false, 'usr_1', null, clock)).toEqual({ done: 0, away: 0 });
        expect(await runEndEvery(deps(), name(), true, 'usr_1', null, clock + 1)).toEqual({ done: 0, away: 0 });
        expect(await stands(all)).toEqual(['active', 'active']);
        expect(await endEveryNow({ meta }, name())).toMatchObject({ undone: true, running: false, undoing: false });
      });

      it('says that it is taken back only once everybody is', async () => {
        const all = await many(3);
        const person = await owner();
        await runEndEvery(deps(), name(), false, 'usr_1', clock + 4 * DAY_MS, clock);
        expect(await told(person)).toEqual([expect.stringMatching(/^Every membership ends: .*Memberships: 3\. It can be taken back until Dec 5\.$/)]);
        clock += 60_000;
        const { update } = app.writes;
        app.writes.update = async () => {
          throw new Error('refused');
        };
        await expect(runEndEvery(deps(), name(), true, 'usr_1', null, clock)).rejects.toThrow('refused');
        expect(await endEveryNow({ meta }, name())).toMatchObject({ undone: false, undoing: true });
        expect(await told(person)).toHaveLength(1);
        app.writes.update = update;
        await runEndEvery(deps(), name(), true, 'usr_1', null, clock);
        expect(await endEveryNow({ meta }, name())).toMatchObject({ undone: true, back: 3 });
        expect(await stands(all)).toEqual(['active', 'active', 'active']);
        expect(await told(person)).toHaveLength(2);
      });

      /** One try of an ask, as the worker runs it. */
      const tryOnce = async (undo: boolean, askedAt: number, attempt: number, undoUntil: number | null = null) => {
        let run: (payload: unknown, ctx: unknown) => Promise<unknown> = async () => undefined;
        registerEndEveryJob({ registerJobHandler: (_kind: string, _schema: unknown, handler: never) => void (run = handler) } as never, { ...deps(), appName: async () => 'Studio' });
        const job = endEveryJob(name(), undo, 'usr_1', askedAt, undoUntil);
        return run(job.payload, { attempt, maxAttempts: job.maxAttempts });
      };
      /** The app's row of these members cannot be saved. */
      const refuse = (...keys: number[]) => {
        const { update } = app.writes;
        app.writes.update = async (input) => (input.target.table.name === 'memberships' && keys.includes(Number(input.pk['id'])) ? Promise.reject(new Error('refused')) : update(input));
        return () => void (app.writes.update = update);
      };

      it('after its last try the managers read how many are left, and the same asked again goes on with its list', async () => {
        const all = await many(4);
        const person = await owner();
        const until = clock + 4 * DAY_MS;
        const first = clock;
        let restore = refuse(12, 13);
        await expect(tryOnce(false, first, 7, until)).rejects.toThrow('refused');
        expect(await endEveryNow({ meta }, name())).toMatchObject({ running: true, stopped: null });
        expect(await told(person)).toEqual([]);
        await expect(tryOnce(false, first, 8, until)).rejects.toThrow('refused');
        expect(await endEveryNow({ meta }, name())).toMatchObject({ at: first, running: false, undoing: false, undoUntil: until, stopped: { undo: false, n: 2, at: clock } });
        expect(await told(person)).toEqual(['Some memberships are left: Studio: ending every membership has stopped after several tries. Memberships still to end: 2. "Try again" in Studio, under Payments, goes on with them.']);
        restore();
        // The route asks the same once more: at work again, then done with the list it had.
        clock += 60_000;
        await askEndEvery({ meta }, name(), { undo: false, at: clock, undoUntil: until });
        expect(await endEveryNow({ meta }, name())).toMatchObject({ running: true, stopped: null });
        await tryOnce(false, clock, 1, until);
        expect(await endEveryNow({ meta }, name())).toMatchObject({ at: first, running: false, undoUntil: until, stopped: null });
        expect((await state()).ended).toHaveLength(4);
        // The same of an undo.
        clock += 60_000;
        const undoAt = clock;
        restore = refuse(11);
        await expect(tryOnce(true, undoAt, 8)).rejects.toThrow('refused');
        expect(await endEveryNow({ meta }, name())).toMatchObject({ undone: false, running: false, undoing: false, stopped: { undo: true, n: 1, at: clock } });
        expect((await told(person)).filter((one) => one.includes('has stopped'))).toEqual(expect.arrayContaining([expect.stringMatching(/Memberships not taken back yet: 1\. "Try again"/)]));
        restore();
        clock += 60_000;
        await tryOnce(true, clock, 1);
        expect(await endEveryNow({ meta }, name())).toMatchObject({ undone: true, back: 4, stopped: null });
        expect(await stands(all)).toEqual(all.map(() => 'active'));
      });

      it('a last try that never got its turn says how many are left too, but not where something else was asked since', async () => {
        await many(3);
        const person = await owner();
        const lease = `membership-end-every-run:${connectionId}:studio:memberships`;
        const first = clock;
        await paymentSettingsRepo(meta).takeLease(lease, clock, clock + END_EVERY_LEASE_MS);
        await expect(tryOnce(false, first, 8)).rejects.toBeInstanceOf(EndEveryBusy);
        expect(await endEveryNow({ meta }, name())).toMatchObject({ ended: [], running: false, stopped: { undo: false, n: 3 } });
        expect(await told(person)).toHaveLength(1);
        clock += 1000;
        await askEndEvery({ meta }, name(), { undo: false, at: clock });
        await expect(tryOnce(false, first, 8)).rejects.toBeInstanceOf(EndEveryBusy);
        expect(await endEveryNow({ meta }, name())).toMatchObject({ running: true, stopped: null });
        expect(await told(person)).toHaveLength(1);
      });

      it('a member who cancelled in those days stays cancelled, and one who was erased; staff read how many', async () => {
        const all = await many(5);
        const person = await owner();
        await runEndEvery(deps(), name(), false, 'usr_1', null, clock);
        clock += 60_000;
        expect(await declared(all[0]!)).toMatchObject({ outcome: 'ending' });
        expect(await repo().get(all[0]!.id)).toMatchObject({ cancelledBy: 'form', cancelReceivedAt: clock });
        const erased = (await repo().get(all[1]!.id))!;
        await repo().move(erased.id, erased.version, { forgottenAt: clock }, clock);
        const over = (await repo().get(all[2]!.id))!;
        await repo().move(over.id, over.version, { paidThrough: clock }, clock);
        clock += 60_000;
        expect(await runEndEvery(deps(), name(), true, 'usr_1', null, clock)).toEqual({ done: 2, away: 0 });
        expect(await stands(all)).toEqual(['cancelling', 'cancelling', 'cancelling', 'active', 'active']);
        expect(await state()).toMatchObject({ undone: true, back: 2, left: { own: 2, atOnce: 0, over: 1 } });
        expect((await told(person))[0]).toMatch(/renew as before: 2\. Left to end: cancelled by the member: 2; ended at the payment service: 0; paid days run out: 1\.$/);
      });

      it('ended anew after an undo, it has a list of its own', async () => {
        const all = await many(2);
        for (const undo of [false, true]) await runEndEvery(deps(), name(), undo, 'usr_1', null, (clock += 60_000));
        clock += 60_000;
        // Signed in, as the app's own page does it: no word of how it arrived is kept by this one.
        expect(await cancelAtEnd(deps(), mapping, (await repo().get(all[0]!.id))!, null)).toEqual({ ok: true });
        for (const undo of [false, true]) await runEndEvery(deps(), name(), undo, 'usr_1', null, (clock += 60_000));
        expect(await stands(all)).toEqual(['cancelling', 'active']);
      });

      it('a member who cancels while the run is at others is not on its list', async () => {
        const all = await many(3);
        // The newest is first; the oldest cancels by themselves meanwhile.
        atSave(1, async () => {
          await cancelAtEnd(deps(), mapping, (await repo().get(all[0]!.id))!, null);
          // Another one's record moves for a reason of its own, and is ended all the same.
          const moved = (await repo().get(all[1]!.id))!;
          await repo().move(moved.id, moved.version, { quantity: 2 }, clock);
        });
        await runEndEvery(deps(), name(), false, 'usr_1', null, clock);
        expect(await stands(all)).toEqual(['cancelling', 'cancelling', 'cancelling']);
        expect((await state()).ended).toHaveLength(2);
        clock += 60_000;
        await runEndEvery(deps(), name(), true, 'usr_1', null, clock);
        expect((await stands(all)).sort()).toEqual(['active', 'active', 'cancelling']);
      });
    });

    it('ends one no-card trial early only with three days of notice', async () => {
      const trial = await repo().start({ ...name(), customerKey: '4', way: 'trial', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'trialing', trialEndsAt: T0 + 14 * DAY_MS });
      if (!trial.ok) throw new Error('slot');
      expect(await endTrialEarly(deps(), mapping, trial.membership, T0 + DAY_MS)).toMatchObject({ ok: false });
      expect(await endTrialEarly(deps(), mapping, trial.membership, T0 + 5 * DAY_MS)).toEqual({ ok: true });
      expect((await repo().get(trial.membership.id))!.trialEndsAt).toBe(T0 + 5 * DAY_MS);
    });

    /** The app's database gives the writes of this table up, once or `times` in a row, as MySQL does. */
    const loseOnce = (table: string, times = 1) => {
      const { update } = app.writes;
      let lost = 0;
      app.writes.update = async (input) => {
        if (lost < times && input.target.table.name === table) {
          lost += 1;
          throw Object.assign(new Error('Deadlock found when trying to get lock'), { code: 'ER_LOCK_DEADLOCK', errno: 1213 });
        }
        return update(input);
      };
      return () => lost;
    };
    const email = mapping.member.email;
    const privacy = () => ({ ...deps(), manager: { data: async () => { throw new Error('no database'); } } as never, membersOf: async (_c: string, table: string, column: string, address: string) => app.rows.get(table)!.filter((row) => String(row[column] ?? '').toLowerCase() === address).map((row) => String(row['id'])) });
    /** Every write that went through and every job asked for, while `run` runs. */
    const heard = async (run: (on: ReturnType<typeof privacy>) => Promise<unknown>) => {
      const { create, update } = app.writes;
      const written: string[] = [];
      const queued: unknown[] = [];
      let services = 0;
      app.writes.create = async (input) => (written.push(`new ${input.target.table.name}`), create(input));
      app.writes.update = async (input) => {
        const done = await update(input);
        written.push(`${input.target.table.name} ${String(input.pk['id'])} ${JSON.stringify(input.values)}`);
        return done;
      };
      await run({ ...privacy(), enqueue: async (job: unknown) => void queued.push(job), subscriptionFor: async () => ((services += 1), { ok: false as const, code: 'NOT_INSTALLED' as const, message: 'no' }) } as never);
      Object.assign(app.writes, { create, update });
      return { written: written.sort(), queued, services };
    };
    const ready = async () => {
      const one = await member();
      app.rows.get('memberships')![0]![email] = 'ana@example.test';
      clock = one.paidThrough! - 6 * DAY_MS;
      expect(await runMembershipsDaily(deps(), connectionId)).toMatchObject({ renewed: 1, failed: 0 });
      // An upgrade at once as well: two things are due.
      await upgradeLater(one);
      expect((await repo().periodsOf(one.id)).filter((period) => period.state === 'due')).toHaveLength(2);
      return one;
    };
    const state = async (id: string) => ({
      due: (await repo().periodsOf(id)).filter((period) => period.state === 'due').length,
      appDue: periodRows().filter((row) => row[mapping.periods.state.column] === mapping.periods.state.due).length,
      member: app.rows.get('memberships')![0]![mapping.member.status.column],
    });

    it('an erasure voids what is due and marks the member', async () => {
      const one = await ready();
      expect(await again(() => forgetMemberships(privacy(), 'ana@example.test'))).toEqual({ kept: 1, emptied: 0 });
      expect(await state(one.id)).toEqual({ due: 0, appDue: 0, member: mapping.member.status.values.cancelling });
    });

    it('does the same where the write of a period loses a race', async () => {
      const one = await ready();
      const lost = loseOnce('membership_periods');
      expect(await again(() => forgetMemberships(privacy(), 'ana@example.test'))).toEqual({ kept: 1, emptied: 0 });
      expect(lost()).toBe(1);
      const now = await state(one.id);
      await runMembershipsDaily(deps(), connectionId);
      expect({ now, afterDaily: await state(one.id) }).toEqual({ now: { due: 0, appDue: 0, member: mapping.member.status.values.cancelling }, afterDaily: { due: 0, appDue: 0, member: mapping.member.status.values.cancelling } });
    });

    it('does the same where the write of the member row loses a race', async () => {
      const one = await ready();
      loseOnce('memberships');
      expect(await again(() => forgetMemberships(privacy(), 'ana@example.test'))).toEqual({ kept: 1, emptied: 0 });
      await runMembershipsDaily(deps(), connectionId);
      expect(await state(one.id)).toEqual({ due: 0, appDue: 0, member: mapping.member.status.values.cancelling });
    });

    it('leaves nothing to pay that would move a forgotten membership on', async () => {
      const one = await ready();
      loseOnce('membership_periods');
      await again(() => forgetMemberships(privacy(), 'ana@example.test'));
      const open = (await repo().periodsOf(one.id)).filter((period) => period.state === 'due');
      const outcomes = [];
      for (const period of open) outcomes.push([period.kind, await pay(period.periodKey!)]);
      expect({ outcomes, status: (await repo().get(one.id))!.status, moved: (await repo().get(one.id))!.paidThrough !== one.paidThrough }).toEqual({ outcomes: [], status: 'cancelling', moved: false });
    });

    it('shows nothing due in the app once it has ended', async () => {
      const one = await ready();
      loseOnce('membership_periods');
      await again(() => forgetMemberships(privacy(), 'ana@example.test'));
      clock = one.paidThrough! + 60_000;
      await runMembershipsDaily(deps(), connectionId);
      expect((await repo().get(one.id))!.status).toBe('ended');
      expect(await state(one.id)).toMatchObject({ due: 0, appDue: 0 });
    });

    it('writes nothing twice, and asks no payment service and no mail for anything, however often it is asked', async () => {
      const one = await ready();
      const attempts = (await meta.db.selectFrom('adminium_payment_attempts').select('id').execute()).length;
      // Refused halfway, as a person pressing "Erase" would see it, then asked for again by hand.
      const lost = [loseOnce('membership_periods', 4), loseOnce('memberships', 4)];
      const told = await heard(async (on) => {
        await expect(forgetMemberships(on, 'ana@example.test')).rejects.toThrow('Deadlock');
        await expect(forgetMemberships(on, 'ana@example.test')).rejects.toThrow('Deadlock');
        expect(await forgetMemberships(on, 'ana@example.test')).toEqual({ kept: 1, emptied: 0 });
      });
      // Four tries each, and none by a step around them.
      expect(lost.map((count) => count())).toEqual([4, 4]);
      const { state: period } = mapping.periods;
      // The two periods voided and the member row moved, each once: every such write is what the app's rules and mails hear.
      expect(told.written).toHaveLength(3);
      expect(told.written.filter((line) => line.startsWith('membership_periods') && line.includes(JSON.stringify({ [period.column]: period.void })))).toHaveLength(2);
      expect(new Set(told.written).size).toBe(3);
      expect({ queued: told.queued, services: told.services }).toEqual({ queued: [], services: 0 });
      expect(await heard((on) => forgetMemberships(on, 'ana@example.test'))).toEqual({ written: [], queued: [], services: 0 });
      expect(await state(one.id)).toEqual({ due: 0, appDue: 0, member: mapping.member.status.values.cancelling });
      // What was paid stays paid.
      expect((await repo().periodsOf(one.id)).filter((each) => each.state === 'paid')).toHaveLength(1);
      expect((await meta.db.selectFrom('adminium_payment_attempts').select('id').execute()).length).toBe(attempts);
    });

    it('is finished by hand after it has ended: what the app still shows as due is voided there', async () => {
      const one = await ready();
      loseOnce('membership_periods', 4);
      await expect(forgetMemberships(privacy(), 'ana@example.test')).rejects.toThrow('Deadlock');
      clock = one.paidThrough! + 60_000;
      await runMembershipsDaily(deps(), connectionId);
      expect((await repo().get(one.id))!.status).toBe('ended');
      expect(await forgetMemberships(privacy(), 'ana@example.test')).toEqual({ kept: 0, emptied: 1 });
      expect(await state(one.id)).toMatchObject({ due: 0, appDue: 0 });
    });

    const cancel = async (id: string) => cancelAtEnd(deps(), mapping, (await repo().get(id))!, null);
    const clean = { due: 0, appDue: 0, member: mapping.member.status.values.cancelling };

    it('a cancel goes through though each of its writes loses a race, and writes nothing twice', async () => {
      const one = await ready();
      const lost = [loseOnce('membership_periods'), loseOnce('memberships')];
      const told = await heard(async () => expect(await cancel(one.id)).toEqual({ ok: true }));
      expect(lost.map((count) => count())).toEqual([1, 1]);
      expect(told.written).toHaveLength(3);
      expect(new Set(told.written).size).toBe(3);
      expect(await state(one.id)).toEqual(clean);
    });

    it.each(['membership_periods', 'memberships'])('a cancel refused halfway, its writes to %s lost every time, is finished by asking again', async (table) => {
      const one = await ready();
      loseOnce(table, 4);
      await expect(cancel(one.id)).rejects.toThrow('Deadlock');
      expect(await state(one.id)).not.toEqual(clean);
      expect(await cancel(one.id)).toEqual({ ok: true });
      expect(await state(one.id)).toEqual(clean);
      // Nothing is left of it: refused as before, and nothing is written.
      const told = await heard(async () => expect(await cancel(one.id)).toMatchObject({ ok: false, code: 'NOT_NOW' }));
      expect(told.written).toEqual([]);
      // Taken back, it runs on, and what the first cancel voided stays void.
      expect(await undoCancel(deps(), mapping, (await repo().get(one.id))!)).toEqual({ ok: true });
      expect(await state(one.id)).toEqual({ due: 0, appDue: 0, member: mapping.member.status.values.active });
    });

    it('does not cancel anew what was taken back meanwhile', async () => {
      const one = await ready();
      expect(await cancel(one.id)).toEqual({ ok: true });
      const seen = (await repo().get(one.id))!;
      expect(await undoCancel(deps(), mapping, seen)).toEqual({ ok: true });
      await upgradeLater(one);
      expect(await cancelAtEnd(deps(), mapping, seen, null)).toMatchObject({ ok: false, code: 'NOT_NOW' });
      expect(await state(one.id)).toMatchObject({ due: 1, appDue: 1 });
    });

    it('a cancel by the cancel page or a letter, stopped halfway, is finished by the next one', async () => {
      const one = await ready();
      const declared = async () => cancelDeclared(deps(), mapping, (await repo().get(one.id))!, { plan: null, earliest: one.paidThrough, wished: null, by: 'form', receivedAt: clock });
      loseOnce('membership_periods', 4);
      await expect(declared()).rejects.toThrow('Deadlock');
      expect(await declared()).toMatchObject({ outcome: 'ending' });
      expect(await state(one.id)).toEqual(clean);
    });

    it('ends it now though its writes lose a race, and finishes one refused halfway, with no refund asked for', async () => {
      const refunds: unknown[] = [];
      const staff = () => ({ ...deps(), refund: async (...asked: unknown[]) => (refunds.push(asked), true) });
      const one = await ready();
      loseOnce('membership_periods', 4);
      await expect(cancelNow(staff(), mapping, one, null)).rejects.toThrow('Deadlock');
      expect((await repo().get(one.id))!.status).toBe('active');
      loseOnce('memberships');
      expect(await cancelNow(staff(), mapping, (await repo().get(one.id))!, null)).toMatchObject({ ok: true });
      expect((await repo().get(one.id))!.status).toBe('ended');
      expect(await state(one.id)).toEqual({ due: 0, appDue: 0, member: mapping.member.status.values.ended });
      expect(refunds).toEqual([]);
    });

    it('cancels a forgotten member at the end, keeps it until then, and empties the address once ended', async () => {
      const one = await member();
      const email = mapping.member.email;
      app.rows.get('memberships')![0]![email] = 'Ana@Example.test';
      const privacy = () => ({ ...deps(), manager: { data: async () => { throw new Error('no database'); } } as never, membersOf: async (_c: string, table: string, column: string, address: string) => app.rows.get(table)!.filter((row) => String(row[column] ?? '').toLowerCase() === address).map((row) => String(row['id'])) });
      expect(await liveMembershipsOf(privacy(), 'ana@example.test')).toMatchObject([{ connectionId, table: 'memberships', count: 1 }]);
      expect(await liveMemberRowsOf(privacy(), 'ana@example.test')).toEqual([{ connectionId, table: 'memberships', key: '1' }]);
      expect(await forgetMemberships(privacy(), 'ANA@example.test')).toEqual({ kept: 1, emptied: 0 });
      expect(await repo().get(one.id)).toMatchObject({ status: 'cancelling', cancelAtPeriodEnd: true, forgottenAt: clock });
      expect(app.rows.get('memberships')![0]![email]).toBe('Ana@Example.test');
      // The member row reads ending, the move the app's "your membership ends" mail is keyed on.
      expect(app.rows.get('memberships')![0]![mapping.member.status.column]).toBe(mapping.member.status.values.cancelling);
      const exported = await exportMemberships(privacy(), 'ana@example.test');
      expect(exported).toHaveLength(1);
      expect(JSON.stringify(exported)).not.toMatch(/sub_|cus_|https?:/);
      expect(exported[0]).toMatchObject({ plan: '7', status: 'cancelling', periods: [expect.objectContaining({ kind: 'period', state: 'paid' })] });
      expect(await sweepForgottenMemberships(privacy())).toBe(0);
      clock = one.paidThrough! + 60_000;
      await runMembershipsDaily(deps(), connectionId);
      expect((await repo().get(one.id))!.status).toBe('ended');
      expect(await sweepForgottenMemberships(privacy())).toBe(1);
      expect(await sweepForgottenMemberships(privacy())).toBe(0);
      expect(await repo().get(one.id)).toMatchObject({ forgottenAt: expect.any(Number) });
      expect(app.rows.get('memberships')![0]![email]).toBeNull();
    });

    it('walks only a test membership through the test panel', async () => {
      const live = await member();
      expect(rehearseStepsOf(live)).toEqual([]);
      expect(await rehearse({ ...deps(), demo: null }, settings, mapping, live, 'next-renewal')).toMatchObject({ ok: false, code: 'NOT_NOW' });
      const trial = await repo().start({ ...name(), customerKey: '5', way: 'trial', provider: null, mode: 'test', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'trialing', trialEndsAt: T0 + 14 * DAY_MS });
      if (!trial.ok) throw new Error('slot');
      expect(rehearseStepsOf(trial.membership)).toEqual(['next-renewal']);
      expect(await rehearse({ ...deps(), demo: null }, settings, mapping, trial.membership, 'next-renewal')).toEqual({ ok: true });
      expect(await repo().get(trial.membership.id)).toMatchObject({ status: 'ended' });
    });

    it('ends no-card trials early only with three days of notice, and takes it back until then', async () => {
      const trial = await repo().start({ ...name(), customerKey: '3', way: 'trial', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'trialing', trialEndsAt: T0 + 14 * DAY_MS, memberKey: '1' });
      if (!trial.ok) throw new Error('slot');
      app.rows.get('memberships')!.push({ id: 1, status: 'trial' });
      expect(await endTrialsEarly(deps(), mapping, name(), T0 + 2 * DAY_MS, null)).toEqual({ ok: false, code: 'TOO_SOON' });
      expect(await endTrialsEarly(deps(), mapping, name(), T0 + 4 * DAY_MS, 'usr_1')).toEqual({ ok: true, moved: 1 });
      expect((await repo().get(trial.membership.id))!.trialEndsAt).toBe(T0 + 4 * DAY_MS);
      clock = T0 + DAY_MS;
      expect(await undoEndTrialsEarly(deps(), mapping, name())).toEqual({ ok: true, moved: 1 });
      expect((await repo().get(trial.membership.id))!.trialEndsAt).toBe(T0 + 14 * DAY_MS);
      expect(await undoEndTrialsEarly(deps(), mapping, name())).toEqual({ ok: false, code: 'NOTHING_TO_UNDO' });
    });
  });
}
