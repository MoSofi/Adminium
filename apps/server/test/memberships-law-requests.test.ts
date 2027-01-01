// SPDX-License-Identifier: MIT
/**
 * The second half of the membership law fixes, on every meta store, with the
 * app's tables in memory (as the daily job's tests).
 *
 * The UK rules (memberships made from 1 January 2027): a reminder before the
 * renewal that ends each six months, before every yearly one and 60 days
 * ahead of it; the renewal cooling-off after a yearly renewal, with withdraw
 * open and the renewed part given back; the app's own mails they replace
 * held. A dearer price waits for the member's yes where it must, and the US
 * second notice goes 7 to 30 days before a moved price. A membership
 * cancelled on the cancel page is told three days before its end. A letter
 * staff record sets the end by the moment it arrived. A serious reason is
 * accepted (now, or on the day asked) or refused, and the member is mailed.
 */
import { addInterval } from '@adminium/add-on-contracts';
import { membershipEntrySchema } from '@adminium/manifest';
import { auditRepo, connectionsRepo, membershipsRepo, paymentAttemptsRepo, type Membership, type MembershipSettings, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import type { Row } from '../src/crud/mask.js';
import { seedBuiltinEmailTemplates } from '../src/email/builtins.js';
import { configureEmailRuntime, resetEmailRuntime } from '../src/email/send.js';
import { undoCancel, withdraw } from '../src/memberships/actions.js';
import { cancelDeclared } from '../src/memberships/cancel-form.js';
import { runMembershipsDaily } from '../src/memberships/daily.js';
import { acceptedFrom, acceptPrice, openOffer } from '../src/memberships/price-consent.js';
import { decideRequest, earliestFromReceipt, recordLetter } from '../src/memberships/requests.js';
import { cancelNow, movePrice } from '../src/memberships/staff.js';
import { DAY_MS } from '../src/memberships/states.js';
import type { SignupDeps } from '../src/memberships/signup.js';
import { remindsBefore, sendRenewalReminder, ukHoldsAppMail } from '../src/memberships/uk.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { mailOf, mailReady } from './person-fixture.js';

const mapping = membershipEntrySchema.parse(entry());
const T0 = Date.UTC(2027, 0, 5, 9);
const crypto = dsnCryptoFromSecret(TEST_SECRET);

describe('the days the UK rules remind before', () => {
  it('reminds before the renewal that ends each six months of a monthly plan, and before every longer one', () => {
    const base = Date.UTC(2027, 0, 15);
    const monthly = { interval: 'month', intervalCount: 1 } as const;
    expect(remindsBefore(base, Date.UTC(2027, 1, 15), monthly)).toBe(false);
    expect(remindsBefore(base, Date.UTC(2027, 5, 15), monthly)).toBe(false);
    expect(remindsBefore(base, Date.UTC(2027, 6, 15), monthly)).toBe(true);
    expect(remindsBefore(base, Date.UTC(2027, 7, 15), monthly)).toBe(false);
    expect(remindsBefore(base, Date.UTC(2028, 0, 15), monthly)).toBe(true);
    expect(remindsBefore(base, Date.UTC(2028, 0, 15), { interval: 'year', intervalCount: 1 })).toBe(true);
    expect(remindsBefore(base, base, monthly)).toBe(false);
  });
  it('takes the first weekly renewal on or after each six-month mark', () => {
    const base = Date.UTC(2027, 0, 15);
    const weekly = { interval: 'week', intervalCount: 1 } as const;
    const mark = Date.UTC(2027, 6, 15);
    const first = base + Math.ceil((mark - base) / (7 * DAY_MS)) * 7 * DAY_MS;
    expect(remindsBefore(base, first, weekly)).toBe(true);
    expect(remindsBefore(base, first - 7 * DAY_MS, weekly)).toBe(false);
    expect(remindsBefore(base, first + 7 * DAY_MS, weekly)).toBe(false);
  });
  it('ends a letter’s cancel at the period that ran when it arrived', () => {
    const periods = [
      { kind: 'period' as const, state: 'paid' as const, startsAt: Date.UTC(2027, 0, 1), endsAt: Date.UTC(2027, 1, 1) },
      { kind: 'period' as const, state: 'paid' as const, startsAt: Date.UTC(2027, 1, 1), endsAt: Date.UTC(2027, 2, 1) },
    ];
    const plan = { minimumPeriods: null, interval: 'month' as const, intervalCount: 1 };
    expect(earliestFromReceipt({ paidThrough: Date.UTC(2027, 2, 1), createdAt: Date.UTC(2027, 0, 1) }, plan, periods, Date.UTC(2027, 0, 28))).toBe(Date.UTC(2027, 1, 1));
    expect(earliestFromReceipt({ paidThrough: Date.UTC(2027, 2, 1), createdAt: Date.UTC(2027, 0, 1) }, { ...plan, minimumPeriods: 6 }, periods, Date.UTC(2027, 0, 28))).toBe(Date.UTC(2027, 6, 1));
    expect(earliestFromReceipt({ paidThrough: Date.UTC(2027, 2, 1), createdAt: Date.UTC(2027, 0, 1) }, plan, [], Date.UTC(2027, 0, 28))).toBe(Date.UTC(2027, 2, 1));
  });
  it('charges an accepted price from the renewal offered, or the next one after now', () => {
    const member = { paidThrough: Date.UTC(2027, 1, 5), renewsOn: Date.UTC(2027, 1, 5) };
    const monthly = { interval: 'month' as const, intervalCount: 1 };
    expect(acceptedFrom(member, monthly, Date.UTC(2027, 2, 5), Date.UTC(2027, 1, 1))).toBe(Date.UTC(2027, 2, 5));
    expect(acceptedFrom(member, monthly, Date.UTC(2027, 2, 5), Date.UTC(2027, 2, 6))).toBe(Date.UTC(2027, 3, 5));
  });
});

/** The app's tables, in memory: member rows by id, and plans that can be repriced. */
function appTables() {
  const rows = new Map<string, Row[]>([
    ['memberships', []],
    ['membership_periods', []],
  ]);
  let next = 100;
  const columns = [...new Set(['id', 'staff_note', ...Object.values(mapping.member).flatMap((one) => (typeof one === 'string' ? [one] : [])), mapping.member.status.column, 'legal_version', 'terms_accepted_at', 'early_start', ...Object.values(mapping.periods).flatMap((one) => (typeof one === 'string' ? [one] : [])), mapping.periods.state.column])];
  const tableOf = (name: string) => ({ id: name, name, schema: 'main', primaryKey: ['id'], columns: new Map(columns.map((column) => [column, { name: column, logicalType: column === 'id' ? 'integer' : 'text' }])) });
  const plans = new Map<string, Row>([
    ['7', { id: 7, name: 'Monthly', price: '30.00', period: 'month', period_count: 1, trial_days: 0, active: 1, joining_fee: null, max_periods: null, minimum_periods: null }],
    ['8', { id: 8, name: 'Yearly', price: '300.00', period: 'year', period_count: 1, trial_days: 0, active: 1, joining_fee: null, max_periods: null, minimum_periods: null }],
  ]);
  /** The app's currency now; none set is the one everybody joined in. */
  const sells: { in: string | null } = { in: null };
  const sources = {
    table: async (connectionId: string, name: string) => (rows.has(name) ? ({ table: tableOf(name), target: { connectionId, timezone: 'UTC', table: tableOf(name) } } as never) : null),
    connectionCurrency: async () => sells.in,
    readRow: async (_connectionId: string, name: string, key: string) => (name === mapping.plans.table ? (plans.get(key) ?? null) : (rows.get(name)?.find((row) => String(row['id']) === key) ?? null)),
  };
  const writes = {
    create: async (input: { target: { table: { name: string } }; values: Row }) => {
      const row = { id: next++, ...input.values };
      rows.get(input.target.table.name)!.push(row);
      return row;
    },
    update: async (input: { target: { table: { name: string } }; pk: Row; values: Row }) => {
      const row = rows.get(input.target.table.name)!.find((one) => one['id'] === input.pk['id'])!;
      Object.assign(row, input.values);
      return { row } as never;
    },
  };
  const memberRow = (email: string): string => {
    const row = { id: next++, email };
    rows.get('memberships')!.push(row);
    return String(row['id']);
  };
  return { rows, sells, sources, writes, plans, memberRow };
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`memberships: reminders, consent, letters and serious reasons [${engine.name}]`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let clock = T0;
    let app: ReturnType<typeof appTables>;
    let connectionId: string;
    let settings: MembershipSettings;
    let customers = 1;
    const refunds: { attemptId: string; amount: string }[] = [];
    const deps = (): SignupDeps => ({ meta, sources: app.sources as never, writes: app.writes as never, subscriptionFor: async () => ({ ok: false, code: 'NOT_INSTALLED', message: 'no' }) as never, enqueue: async () => undefined, now: () => clock, secret: TEST_SECRET });
    const refund = async (attemptId: string, amount: string) => {
      refunds.push({ attemptId, amount });
      return true;
    };
    const repo = () => membershipsRepo(meta);
    const set = async (change: Parameters<ReturnType<typeof membershipsRepo>['changeSettings']>[2]) => {
      settings = (await repo().changeSettings(settings.id, settings.version, change, null, clock))!;
    };
    const run = () => runMembershipsDaily({ ...deps(), refund }, connectionId);
    let nonce = 0;
    /** A paid online attempt a period was charged by. */
    const attempt = async (amount: string): Promise<string> => {
      const made = (await paymentAttemptsRepo(meta).create({ provider: 'demo', mode: 'test', accountId: 'demo', payable: { kind: 'profile', connectionId, tableName: 'membership_periods', rowKey: String((nonce += 1)) }, payableLabel: 'Monthly', amount, currency: 'GBP', linkId: null, nonce: `nonce-law-${String(nonce)}`.padEnd(22, 'x'), createdBy: null }))!;
      return made.id;
    };
    const mails = async (template: string) => (await mailOf(meta)).filter((one) => one.template === template);

    /** A running pay-link membership made `at`, on a plan, renewing at `renewal`, with its member row. */
    const held = async (input: { planKey?: string; price?: string; at?: number; renewal: number; email?: string }): Promise<Membership> => {
      const memberKey = app.memberRow(input.email ?? 'mia@example.com');
      const started = await repo().start(
        { connectionId, appKey: 'studio', membersTable: 'memberships', customerKey: String(customers++), memberKey, way: 'link', provider: null, mode: 'test', planKey: input.planKey ?? '7', priceAmount: input.price ?? '30.00', currency: 'GBP', quantity: 1, status: 'active' },
        input.at ?? clock,
      );
      if (!started.ok) throw new Error('slot taken');
      return (await repo().move(started.membership.id, started.membership.version, { paidThrough: input.renewal, renewsOn: input.renewal }, input.at ?? clock))!;
    };

    beforeEach(async () => {
      handle = await engine.make();
      meta = handle.meta;
      clock = T0;
      refunds.length = 0;
      app = appTables();
      configureEmailRuntime({ secret: TEST_SECRET });
      await seedBuiltinEmailTemplates(meta);
      await mailReady(meta);
      connectionId = (await connectionsRepo(meta, crypto).create({ name: 'Studio', engine: 'sqlite', introspectDsn: 'sqlite::memory:' })).id;
      settings = await repo().installSettings({ connectionId, appKey: 'studio', membersTable: 'memberships' }, mapping, ['link'], clock);
      await set({ enabled: true, failedRule: 'grace', graceDays: 3, ways: ['link'], ukRules: 'on', priceConsent: 'off', usNotices: 'off' });
    }, 60_000);
    afterEach(async () => {
      resetEmailRuntime();
      await handle.destroy();
    });

    it('keeps the price and US switches, and reads them back', async () => {
      await set({ priceConsent: 'on', usNotices: null });
      expect(settings).toMatchObject({ priceConsent: 'on', usNotices: null });
    });

    it('reminds a monthly member before the renewal that ends six months, not before the others', async () => {
      const july = Date.UTC(2027, 6, 5, 9);
      const member = await held({ renewal: Date.UTC(2027, 5, 5, 9) });
      clock = Date.UTC(2027, 5, 1);
      expect(await run()).toMatchObject({ notices: 0, failed: 0 });
      const later = (await repo().get(member.id))!;
      await repo().move(later.id, later.version, { paidThrough: july, renewsOn: july }, clock);
      clock = july - 6 * DAY_MS;
      expect(await run()).toMatchObject({ notices: 1, failed: 0 });
      expect(await run()).toMatchObject({ notices: 0 });
      const [reminder] = await mails('membership-renewal-reminder');
      expect(reminder).toMatchObject({ to: 'mia@example.com' });
      expect(reminder!.subject).toMatch(/^Reminder: your membership renews on July 5, 2027/);
      expect(reminder!.text).toContain('Your membership renews automatically unless you end it.');
      expect(reminder!.text).toContain('On July 5, 2027 you will be charged £30.00.');
      expect(reminder!.text).toContain('Your last payment was £30.00, the same as this one.');
      expect(reminder!.text).toContain('If you do nothing, you will pay at least £30.00 from this renewal on.');
      expect(reminder!.text).toContain('The payment after that is on August 5, 2027.');
      expect(reminder!.text).toMatch(/To end it, cancel by July [45], 2027/);
    });

    it('reminds nobody of a renewal past the last payment of their plan, and counts none paid on another plan', async () => {
      const july = Date.UTC(2027, 6, 5, 9);
      const member = await held({ renewal: july });
      app.plans.get('7')!['max_periods'] = 6;
      for (let month = 0; month < 6; month += 1) {
        const startsAt = Date.UTC(2027, month, 5, 9);
        await repo().addPeriod({ membershipId: member.id, kind: 'period', attemptId: null, providerRef: null, periodKey: null, amount: month < 3 ? '25.00' : '30.00', currency: 'GBP', startsAt, endsAt: Date.UTC(2027, month + 1, 5, 9), state: 'paid' }, startsAt);
      }
      const act = (action: string, at: number) => auditRepo(meta).append({ actorKind: 'system', actorId: null, actorLabel: 'x', category: 'data', action, connectionId, entity: null, changes: { after: { membership: member.id } } }, at);
      await act('membership.start', T0);
      clock = july - 6 * DAY_MS;
      expect(await sendRenewalReminder(deps(), mapping, settings, member, clock)).toBe('skip');
      // Three of the six were another plan's: this one renews, and they are told.
      await act('membership.change', Date.UTC(2027, 2, 20));
      expect(await sendRenewalReminder(deps(), mapping, settings, member, clock)).toBe('sent');
    });

    it("says the price a member has, where the app's currency was changed after a price was moved or a plan booked", async () => {
      const july = Date.UTC(2027, 6, 5, 9);
      const moved = await held({ renewal: july });
      await repo().move(moved.id, moved.version, { priceMoveFrom: july }, clock);
      const booked = await held({ renewal: july, email: 'noor@example.com' });
      await repo().move(booked.id, booked.version, { nextPlanKey: '8' }, clock);
      app.plans.get('7')!['price'] = '4500.00';
      app.plans.get('8')!['price'] = '45000.00';
      app.sells.in = 'JPY';
      clock = july - 6 * DAY_MS;
      expect(await run()).toMatchObject({ notices: 2 });
      const sent = await mails('membership-renewal-reminder');
      expect(sent).toHaveLength(2);
      for (const one of sent) expect(one.text).toContain('On July 5, 2027 you will be charged £30.00.');
    });

    it('reminds a yearly member 60 days and 30 days before the renewal, and a moved price says the difference', async () => {
      const renewal = Date.UTC(2028, 0, 5, 9);
      const member = await held({ planKey: '8', price: '300.00', renewal });
      app.plans.get('8')!['price'] = '320.00';
      await repo().move(member.id, member.version, { priceMoveFrom: renewal }, clock);
      clock = renewal - 61 * DAY_MS;
      expect(await run()).toMatchObject({ notices: 0 });
      clock = renewal - 59 * DAY_MS;
      expect(await run()).toMatchObject({ notices: 1 });
      clock = renewal - 29 * DAY_MS;
      expect(await run()).toMatchObject({ notices: 1 });
      const sent = await mails('membership-renewal-reminder');
      expect(sent).toHaveLength(2);
      expect(sent[1]!.text).toContain('On January 5, 2028 you will be charged £320.00.');
      expect(sent[1]!.text).toContain('Your last payment was £300.00: this one is £20.00 more.');
      expect(sent[1]!.text).toContain('every year');
    });

    it('gives a yearly renewal its cooling-off: the notice, withdraw open, the unused part back', async () => {
      const start = Date.UTC(2027, 0, 5, 9);
      const renewal = Date.UTC(2028, 0, 5, 9);
      const member = await held({ planKey: '8', price: '300.00', at: start, renewal: addInterval(renewal, 'year', 1) });
      await repo().addPeriod({ membershipId: member.id, kind: 'period', state: 'paid', amount: '300.00', currency: 'GBP', startsAt: start, endsAt: renewal, attemptId: await attempt('300.00'), periodKey: null, providerRef: null }, start);
      await repo().addPeriod({ membershipId: member.id, kind: 'period', state: 'paid', amount: '300.00', currency: 'GBP', startsAt: renewal, endsAt: addInterval(renewal, 'year', 1), attemptId: await attempt('300.00'), periodKey: null, providerRef: null }, renewal);
      clock = renewal + 2 * 3_600_000;
      expect(await run()).toMatchObject({ notices: 1, failed: 0 });
      expect(await run()).toMatchObject({ notices: 0 });
      const [notice] = await mails('membership-cooling-off');
      expect(notice!.subject).toMatch(/^You can still cancel until January 19, 2028/);
      expect(notice!.text).toContain('Your membership renewed on January 5, 2028.');
      clock = renewal + 3 * DAY_MS;
      expect(await withdraw({ ...deps(), refund }, mapping, (await repo().get(member.id))!)).toMatchObject({ ok: true });
      expect(refunds).toHaveLength(1);
      expect(refunds[0]!.attemptId).toBe((await repo().periodsOf(member.id)).find((one) => one.startsAt === renewal)!.attemptId);
      expect(Number(refunds[0]!.amount)).toBeGreaterThan(296);
      expect(Number(refunds[0]!.amount)).toBeLessThan(300);
      expect((await repo().get(member.id))!.status).toBe('ended');
      // Past the 14 days: closed again.
      const other = await held({ planKey: '8', price: '300.00', at: start, renewal: addInterval(renewal, 'year', 1), email: 'noor@example.com' });
      await repo().addPeriod({ membershipId: other.id, kind: 'period', state: 'paid', amount: '300.00', currency: 'GBP', startsAt: renewal, endsAt: addInterval(renewal, 'year', 1), attemptId: await attempt('300.00'), periodKey: null, providerRef: null }, renewal);
      clock = renewal + 15 * DAY_MS;
      expect(await withdraw({ ...deps(), refund }, mapping, other)).toMatchObject({ ok: false, code: 'NOT_NOW' });
    });

    it('keeps a renewal’s cooling-off open when staff ended it meanwhile', async () => {
      const renewal = Date.UTC(2028, 0, 5, 9);
      const member = await held({ planKey: '8', price: '300.00', at: Date.UTC(2027, 0, 5, 9), renewal: addInterval(renewal, 'year', 1) });
      await repo().addPeriod({ membershipId: member.id, kind: 'period', state: 'paid', amount: '300.00', currency: 'GBP', startsAt: renewal, endsAt: addInterval(renewal, 'year', 1), attemptId: await attempt('300.00'), periodKey: null, providerRef: null }, renewal);
      clock = renewal + DAY_MS;
      await cancelNow({ ...deps(), refund }, mapping, (await repo().get(member.id))!, null);
      clock += 2 * DAY_MS;
      const answer = await withdraw({ ...deps(), refund }, mapping, (await repo().get(member.id))!);
      expect(answer).toMatchObject({ ok: true, pending: false });
      expect(refunds).toHaveLength(1);
      expect(await repo().get(member.id)).toMatchObject({ status: 'ended', withdrawal: 'renewal' });
      clock += 14 * DAY_MS;
      expect(await withdraw({ ...deps(), refund }, mapping, (await repo().get(member.id))!)).toMatchObject({ ok: false, code: 'NOT_NOW' });
    });

    it('gives a monthly renewal no cooling-off', async () => {
      const start = Date.UTC(2027, 0, 5, 9);
      const renewal = Date.UTC(2027, 1, 5, 9);
      const member = await held({ at: start, renewal: Date.UTC(2027, 2, 5, 9) });
      await repo().addPeriod({ membershipId: member.id, kind: 'period', state: 'paid', amount: '30.00', currency: 'GBP', startsAt: renewal, endsAt: Date.UTC(2027, 2, 5, 9), attemptId: await attempt('30.00'), periodKey: null, providerRef: null }, renewal);
      clock = renewal + DAY_MS * 15;
      expect(await run()).toMatchObject({ notices: 0 });
      expect(await withdraw({ ...deps(), refund }, mapping, member)).toMatchObject({ ok: false });
    });

    it('holds the app’s own reminder and ending mails the UK notices stand for, and no others', async () => {
      const member = await held({ renewal: Date.UTC(2027, 6, 5, 9) });
      const name = { connectionId, appKey: 'studio', membersTable: 'memberships' };
      const monthly = { interval: 'month' as const, intervalCount: 1 };
      expect(await ukHoldsAppMail(meta, name, member.memberKey!, 'renewal', null, monthly)).toBe(true);
      await repo().move(member.id, member.version, { renewsOn: Date.UTC(2027, 5, 5, 9) }, clock);
      expect(await ukHoldsAppMail(meta, name, member.memberKey!, 'renewal', null, monthly)).toBe(false);
      expect(await ukHoldsAppMail(meta, name, member.memberKey!, 'ending')).toBe(true);
      expect(await ukHoldsAppMail(meta, name, member.memberKey!, 'ended', 'cancelling')).toBe(true);
      // A lapse sends no UK notice: the app's own ending mail goes.
      expect(await ukHoldsAppMail(meta, name, member.memberKey!, 'ended', 'past_due')).toBe(false);
      await set({ ukRules: 'off' });
      expect(await ukHoldsAppMail(meta, name, member.memberKey!, 'ending')).toBe(false);
    });

    it('offers a dearer price where it needs a yes, moves it once accepted, and a cheaper one at once', async () => {
      await set({ priceConsent: 'on' });
      const member = await held({ renewal: Date.UTC(2027, 1, 5, 9) });
      app.plans.get('7')!['price'] = '35.00';
      const plan = { key: '7', name: 'Monthly', amount: '35.00', currency: 'GBP', interval: 'month' as const, intervalCount: 1, trialDays: 0, active: true, maxQuantity: 1, joiningFee: null, maxPeriods: null, minimumPeriods: null };
      expect(await movePrice(deps(), mapping, member, plan, { settings, by: 'usr_staff' })).toEqual({ ok: true, offered: true });
      const waiting = (await repo().get(member.id))!;
      expect(waiting.priceMoveFrom).toBeNull();
      const offer = (await openOffer(meta, waiting))!;
      expect(offer).toMatchObject({ amount: '35.00', previous: '30.00', movesFrom: Date.UTC(2027, 1, 5, 9), acceptedAt: null, offeredBy: 'usr_staff' });
      const [mail] = await mails('membership-price-offer');
      expect(mail!.to).toBe('mia@example.com');
      expect(mail!.text).toContain('from £30.00 to £35.00, charged from February 5, 2027');
      expect(mail!.text).toContain('If you do not agree, you go on paying £30.00.');
      // Offered twice: refused, nothing more sent.
      expect(await movePrice(deps(), mapping, waiting, plan, { settings })).toMatchObject({ ok: false, code: 'SAME_PLAN' });
      clock += DAY_MS;
      expect(await acceptPrice(deps(), mapping, waiting)).toEqual({ ok: true });
      const accepted = (await repo().get(member.id))!;
      expect(accepted.priceMoveFrom).toBe(Date.UTC(2027, 1, 5, 9));
      expect((await repo().latestOffer(member.id))!.acceptedAt).toBe(clock);
      expect(await acceptPrice(deps(), mapping, accepted)).toMatchObject({ ok: false });
      // A cheaper price moves without a yes.
      const other = await held({ renewal: Date.UTC(2027, 1, 5, 9), price: '40.00', email: 'noor@example.com' });
      expect(await movePrice(deps(), mapping, other, plan, { settings })).toEqual({ ok: true });
      expect((await repo().get(other.id))!.priceMoveFrom).toBe(Date.UTC(2027, 1, 5, 9));
      // Off: a dearer one moves at once, as before.
      await set({ priceConsent: 'off' });
      const third = await held({ renewal: Date.UTC(2027, 1, 5, 9), email: 'ida@example.com' });
      expect(await movePrice(deps(), mapping, third, plan, { settings })).toEqual({ ok: true });
      expect((await repo().get(third.id))!.priceMoveFrom).toBe(Date.UTC(2027, 1, 5, 9));
    });

    it('refuses a yes once the plan’s price moved again', async () => {
      await set({ priceConsent: 'on' });
      const member = await held({ renewal: Date.UTC(2027, 1, 5, 9) });
      app.plans.get('7')!['price'] = '35.00';
      const plan = { key: '7', name: 'Monthly', amount: '35.00', currency: 'GBP', interval: 'month' as const, intervalCount: 1, trialDays: 0, active: true, maxQuantity: 1, joiningFee: null, maxPeriods: null, minimumPeriods: null };
      await movePrice(deps(), mapping, member, plan, { settings });
      app.plans.get('7')!['price'] = '38.00';
      expect(await acceptPrice(deps(), mapping, (await repo().get(member.id))!)).toMatchObject({ ok: false, code: 'NOT_NOW' });
      expect((await repo().get(member.id))!.priceMoveFrom).toBeNull();
    });

    it('sends the US second price notice 7 to 30 days before a moved price, once, only with the switch on', async () => {
      const from = Date.UTC(2027, 2, 5, 9);
      const member = await held({ renewal: Date.UTC(2027, 1, 5, 9) });
      app.plans.get('7')!['price'] = '35.00';
      await repo().move(member.id, member.version, { priceMoveFrom: from }, clock);
      clock = from - 10 * DAY_MS;
      expect(await run()).toMatchObject({ notices: 0 });
      await set({ usNotices: 'on' });
      clock = from - 20 * DAY_MS;
      expect(await run()).toMatchObject({ notices: 0 });
      clock = from - 10 * DAY_MS;
      expect(await run()).toMatchObject({ notices: 1 });
      expect(await run()).toMatchObject({ notices: 0 });
      const [notice] = await mails('membership-price-notice');
      expect(notice!.subject).toMatch(/^Your membership price changes on March 5, 2027/);
      expect(notice!.text).toContain('from £30.00 to £35.00, charged from March 5, 2027');
    });

    it('tells a member cancelled on the cancel page, three days before the end, that signing in keeps it', async () => {
      await set({ ukRules: 'off' });
      const end = Date.UTC(2027, 1, 5, 9);
      const member = await held({ renewal: end });
      const done = await cancelDeclared(deps(), mapping, member, { plan: null, earliest: end, wished: null, by: 'form', receivedAt: clock });
      expect(done).toEqual({ outcome: 'cancelled', endsAt: end, final: false });
      expect((await repo().get(member.id))!).toMatchObject({ cancelledBy: 'form', cancelReceivedAt: clock, status: 'cancelling' });
      clock = end - 4 * DAY_MS;
      expect(await run()).toMatchObject({ notices: 0 });
      clock = end - 2 * DAY_MS;
      expect(await run()).toMatchObject({ notices: 1 });
      expect(await run()).toMatchObject({ notices: 0 });
      const [notice] = await mails('membership-form-ending');
      expect(notice!.to).toBe('mia@example.com');
      expect(notice!.text).toContain('because of a cancellation we received on January 5, 2027');
      expect(notice!.text).toContain('Not you? Sign in');
      // Taken back: the mark goes with it.
      expect(await undoCancel(deps(), mapping, (await repo().get(member.id))!)).toEqual({ ok: true });
      expect((await repo().get(member.id))!).toMatchObject({ cancelledBy: null, cancelReceivedAt: null });
    });

    it('records a letter by the moment it arrived, and mails the receipt', async () => {
      const member = await held({ at: clock - 10 * DAY_MS, renewal: Date.UTC(2027, 1, 5, 9) });
      const arrived = clock - 2 * DAY_MS;
      const done = await recordLetter({ ...deps(), refund, crypto }, mapping, member, { receivedAt: arrived, kind: 'ordinary', reason: null, endsOn: null, locale: 'en_US' });
      expect(done).toEqual({ ok: true, endsAt: Date.UTC(2027, 1, 5, 9), request: false });
      expect((await repo().get(member.id))!).toMatchObject({ status: 'cancelling', cancelledBy: 'letter', cancelReceivedAt: arrived });
      const [receipt] = await mails('membership-cancel-received');
      expect(receipt!.to).toBe('mia@example.com');
      expect(receipt!.text).toContain('received your cancellation on January 3, 2027');
      expect(await recordLetter({ ...deps(), refund, crypto }, mapping, member, { receivedAt: clock + DAY_MS, kind: 'ordinary', reason: null, endsOn: null, locale: 'en_US' })).toMatchObject({ ok: false });
    });

    it('ends now a letter whose end passed while it waited, the period charged after it given back', async () => {
      const start = Date.UTC(2026, 11, 5, 9);
      clock = Date.UTC(2027, 0, 8, 9);
      const member = await held({ at: Date.UTC(2027, 0, 1), renewal: Date.UTC(2027, 1, 5, 9) });
      await repo().addPeriod({ membershipId: member.id, kind: 'period', state: 'paid', amount: '30.00', currency: 'GBP', startsAt: start, endsAt: Date.UTC(2027, 0, 5, 9), attemptId: await attempt('30.00'), periodKey: null, providerRef: null }, start);
      await repo().addPeriod({ membershipId: member.id, kind: 'period', state: 'paid', amount: '30.00', currency: 'GBP', startsAt: Date.UTC(2027, 0, 5, 9), endsAt: Date.UTC(2027, 1, 5, 9), attemptId: await attempt('30.00'), periodKey: null, providerRef: null }, start);
      const done = await recordLetter({ ...deps(), refund, crypto }, mapping, member, { receivedAt: Date.UTC(2027, 0, 2, 9), kind: 'ordinary', reason: null, endsOn: null, locale: 'en_US' });
      expect(done).toMatchObject({ ok: true, endsAt: clock });
      expect((await repo().get(member.id))!.status).toBe('ended');
      expect(refunds).toEqual([{ attemptId: (await repo().periodsOf(member.id)).find((one) => one.startsAt === Date.UTC(2027, 0, 5, 9))!.attemptId, amount: '30.00' }]);
    });

    it('decides a serious reason: accepted now with the refund, refused with why, or on the day asked', async () => {
      const decider = { ...deps(), refund, crypto };
      // Accepted now.
      const mia = await held({ renewal: Date.UTC(2027, 1, 5, 9) });
      await repo().addPeriod({ membershipId: mia.id, kind: 'period', state: 'paid', amount: '30.00', currency: 'GBP', startsAt: Date.UTC(2027, 0, 5, 9), endsAt: Date.UTC(2027, 1, 5, 9), attemptId: await attempt('30.00'), periodKey: null, providerRef: null }, clock);
      expect(await recordLetter(decider, mapping, mia, { receivedAt: clock, kind: 'extraordinary', reason: 'Moved abroad for work.', endsOn: null, locale: 'en_US' })).toMatchObject({ ok: true, request: true });
      const [open] = await repo().cancelRequestsOf({ connectionId, appKey: 'studio', membersTable: 'memberships' }, { open: true });
      expect(open).toMatchObject({ source: 'letter', state: 'open', address: null, fallbackAt: Date.UTC(2027, 1, 5, 9) });
      expect(crypto.decrypt(open!.reason)).toBe('Moved abroad for work.');
      const accepted = await decideRequest(decider, open!, { accept: true, end: 'now', refund: '15.00' }, 'usr_owner');
      expect(accepted).toMatchObject({ ok: true, refunded: true, request: { state: 'accepted', decidedBy: 'usr_owner', refund: '15.00', doneAt: clock } });
      expect((await repo().get(mia.id))!.status).toBe('ended');
      expect(refunds).toEqual([{ attemptId: (await repo().periodsOf(mia.id))[0]!.attemptId, amount: '15.00' }]);
      const [decision] = await mails('membership-cancel-decision');
      expect(decision!.to).toBe('mia@example.com');
      expect(decision!.text).toContain('We accept the serious reason you gave when you cancelled on January 5, 2027');
      expect(decision!.text).toContain('We refund £15.00 to you');
      expect(await decideRequest(decider, accepted.ok ? accepted.request : open!, { accept: false, note: 'no' }, 'usr_owner')).toMatchObject({ ok: false });

      // Refused: why, and the ordinary end.
      const noor = await held({ renewal: Date.UTC(2027, 1, 5, 9), email: 'noor@example.com' });
      await recordLetter(decider, mapping, noor, { receivedAt: clock, kind: 'extraordinary', reason: 'I do not like it any more.', endsOn: null, locale: 'en_US' });
      const [second] = await repo().cancelRequestsOf({ connectionId, appKey: 'studio', membersTable: 'memberships' }, { open: true });
      expect(await decideRequest(decider, second!, { accept: false, note: '' }, 'usr_owner')).toMatchObject({ ok: false });
      expect(await decideRequest(decider, second!, { accept: false, note: 'Not liking it is not a serious reason.' }, 'usr_owner')).toMatchObject({ ok: true, request: { state: 'refused' } });
      expect((await repo().get(noor.id))!).toMatchObject({ status: 'cancelling' });
      const refusal = (await mails('membership-cancel-decision')).find((one) => one.to === 'noor@example.com')!;
      expect(refusal.text).toContain('Why: Not liking it is not a serious reason.');
      expect(refusal.text).toContain('Your cancellation stands as an ordinary one: your membership ends on February 5, 2027.');

      // On the day asked: the hourly run ends it then.
      const ida = await held({ planKey: '8', price: '300.00', renewal: Date.UTC(2028, 0, 5, 9), email: 'ida@example.com' });
      await recordLetter(decider, mapping, ida, { receivedAt: clock, kind: 'extraordinary', reason: 'A long illness.', endsOn: '2027-03-31', locale: 'en_US' });
      const [third] = await repo().cancelRequestsOf({ connectionId, appKey: 'studio', membersTable: 'memberships' }, { open: true });
      // The last moment of that day on the app's clock.
      const wished = third!.wishedOn!;
      expect(Math.abs(wished - (Date.UTC(2027, 3, 1) - 1))).toBeLessThan(DAY_MS);
      expect(await decideRequest(decider, third!, { accept: true, end: 'asked', refund: null }, 'usr_owner')).toMatchObject({ ok: true, request: { state: 'accepted', endsAt: wished, doneAt: null } });
      expect((await repo().get(ida.id))!.status).toBe('cancelling');
      clock = wished - 3_600_000;
      expect(await run()).toMatchObject({ decided: 0 });
      clock = wished + 3_600_000;
      expect(await run()).toMatchObject({ decided: 1, failed: 0 });
      expect((await repo().get(ida.id))!.status).toBe('ended');
      expect(await run()).toMatchObject({ decided: 0 });
    });
  });
}
