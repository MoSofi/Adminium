// SPDX-License-Identifier: MIT
/**
 * The memberships tables on every engine: one live membership per customer
 * of a member table, taken in the insert and let go when it ends; moves that
 * only the writer at the current version wins; an ended membership that keeps
 * its refs and moves no more; a service's invoice, price and event kept once;
 * settings that arrive switched off with no rule and keep a person's choices
 * through an update; a trial noted once per address.
 */
import { describe, expect, it } from 'vitest';

import {
  connectionsRepo,
  MEMBERSHIP_APP_WIDTH,
  MEMBERSHIP_KEY_WIDTH,
  MEMBERSHIP_REF_WIDTH,
  MEMBERSHIP_TABLE_WIDTH,
  membershipSlot,
  membershipsRepo,
  paymentAttemptsRepo,
  usersRepo,
  type DsnCrypto,
  type MembershipStart,
} from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const crypto: DsnCrypto = { encrypt: (plain) => `enc:test:${plain}`, decrypt: (token) => token.slice('enc:test:'.length) };

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`memberships [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);
    const table = async () => {
      const connectionId = (await connectionsRepo(meta(), crypto).create({ name: 'studio', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/studio' })).id;
      return { connectionId, appKey: 'a'.repeat(MEMBERSHIP_APP_WIDTH), membersTable: 't'.repeat(MEMBERSHIP_TABLE_WIDTH) };
    };
    const start = (name: Awaited<ReturnType<typeof table>>, over: Partial<MembershipStart> = {}): MembershipStart => ({
      ...name,
      customerKey: 'c'.repeat(MEMBERSHIP_KEY_WIDTH),
      way: 'provider',
      provider: 'demo',
      mode: 'test',
      planKey: '7',
      priceAmount: '30.00',
      currency: 'EUR',
      quantity: 1,
      status: 'pending',
      ...over,
    });

    it('takes one live slot per customer of a member table, and lets it go when the membership ends', async () => {
      const name = await table();
      const repo = membershipsRepo(meta());
      const first = await repo.start(start(name), 1_000);
      if (!first.ok) throw new Error('refused');
      expect(first.membership).toMatchObject({ status: 'pending', live: true, version: 1, cancelAtPeriodEnd: false, needsLook: false, rule: null, endedAt: null, createdAt: 1_000 });
      const second = await repo.start(start(name, { planKey: '8' }));
      expect(second).toEqual({ ok: false, code: 'SLOT_TAKEN', holder: first.membership });
      // Another member table, another customer, or a slot per plan: each its own.
      expect((await repo.start(start(name, { customerKey: 'other' }))).ok).toBe(true);
      expect((await repo.start(start({ ...name, membersTable: 'family' }))).ok).toBe(true);
      expect((await repo.start(start(name, { planKey: '9', slotPerPlan: true }))).ok).toBe(true);
      expect(await repo.liveFor(name, start(name).customerKey)).toEqual(first.membership);

      const ended = await repo.move(first.membership.id, 1, { status: 'ended' }, 2_000);
      expect(ended).toMatchObject({ status: 'ended', live: false, endedAt: 2_000, version: 2 });
      expect(await repo.liveFor(name, start(name).customerKey)).toBeNull();
      const again = await repo.start(start(name), 3_000);
      expect(again.ok).toBe(true);
      expect((await repo.forCustomer(name, start(name).customerKey)).map((one) => one.status)).toEqual(['pending', 'pending', 'ended']);
      expect(membershipSlot(name, 'x', null)).not.toBe(membershipSlot(name, 'x', '7'));
    });

    it('moves only at the version read, keeps every ref, and moves an ended membership no more', async () => {
      const name = await table();
      const repo = membershipsRepo(meta());
      const made = await repo.start(start(name));
      if (!made.ok) throw new Error('refused');
      const ref = 's'.repeat(MEMBERSHIP_REF_WIDTH);
      const bound = await repo.move(made.membership.id, 1, { signupRef: 'cs_1', signupExpiresAt: 9_000, memberKey: '41' }, 1_500);
      expect(bound).toMatchObject({ signupRef: 'cs_1', memberKey: '41', version: 2 });
      // The writer who read version 1 loses.
      expect(await repo.move(made.membership.id, 1, { status: 'active' })).toBeNull();
      const active = await repo.move(made.membership.id, 2, { status: 'active', subscriptionRef: ref, customerRef: 'cus_1', paidThrough: 5_000, renewsOn: 5_000, cancelAtPeriodEnd: true, rule: 'grace', graceEndsAt: 6_000, needsLook: true, needsLookReason: 'mismatch' });
      expect(active).toMatchObject({ status: 'active', subscriptionRef: ref, cancelAtPeriodEnd: true, rule: 'grace', needsLook: true, needsLookReason: 'mismatch', version: 3 });
      expect(await repo.bySignup('demo', 'test', 'cs_1')).toMatchObject({ id: made.membership.id });
      expect(await repo.bySubscription('demo', 'test', ref)).toMatchObject({ id: made.membership.id });
      expect(await repo.bySubscription('demo', 'live', ref)).toBeNull();
      expect(await repo.forMember(name, '41')).toHaveLength(1);
      const ended = await repo.move(made.membership.id, 3, { status: 'ended' });
      expect(ended).toMatchObject({ subscriptionRef: ref, customerRef: 'cus_1', live: false });
      expect(await repo.move(made.membership.id, 4, { status: 'active' })).toBeNull();
      await expect(repo.move(made.membership.id, 4, { subscriptionRef: 's'.repeat(MEMBERSHIP_REF_WIDTH + 1) })).rejects.toThrow('longer than its column');
    });

    it('counts the live memberships of a table, an app, a way and a service', async () => {
      const name = await table();
      const repo = membershipsRepo(meta());
      await repo.start(start(name));
      await repo.start(start(name, { customerKey: 'b', way: 'link', provider: null }));
      const third = await repo.start(start(name, { customerKey: 'c' }));
      if (!third.ok) throw new Error('refused');
      await repo.move(third.membership.id, 1, { status: 'ended' });
      expect(await repo.countLive({ connectionId: name.connectionId, appKey: name.appKey })).toBe(2);
      expect(await repo.countLive({ connectionId: name.connectionId, appKey: name.appKey, membersTable: name.membersTable, way: 'provider' })).toBe(1);
      expect(await repo.countLive({ connectionId: name.connectionId, appKey: name.appKey, membersTable: 'family' })).toBe(0);
      expect(await repo.countLive({ connectionId: name.connectionId, appKey: name.appKey, provider: 'demo' })).toBe(1);
      expect(await repo.countLiveWith('demo')).toBeGreaterThanOrEqual(1);
      expect(await repo.countLiveWith('nobody')).toBe(0);
    });

    it('keeps a service invoice once, and moves a period only from the states named', async () => {
      const name = await table();
      const repo = membershipsRepo(meta());
      const made = await repo.start(start(name));
      if (!made.ok) throw new Error('refused');
      const period = { membershipId: made.membership.id, kind: 'period' as const, attemptId: null, providerRef: 'in_1', periodKey: null, amount: '30.00', currency: 'EUR', startsAt: 1_000, endsAt: 2_000, state: 'open' as const };
      const kept = await repo.addPeriod(period, 1_000);
      expect(await repo.addPeriod({ ...period, amount: '99.00' })).toEqual(kept);
      const linked = await repo.addPeriod({ ...period, providerRef: null, periodKey: '12', startsAt: 2_000, endsAt: 3_000, state: 'due' });
      await repo.addPeriod({ ...period, providerRef: null, kind: 'fee', startsAt: 500, endsAt: 500 });
      expect((await repo.periodsOf(made.membership.id)).map((one) => one.kind)).toEqual(['fee', 'period', 'period']);
      expect(await repo.periodByRef(made.membership.id, 'in_1')).toEqual(kept);
      expect(await repo.movePeriod(kept.id, ['open', 'failed'], { state: 'paid', recordedKey: 'p1' })).toBe(true);
      expect(await repo.movePeriod(kept.id, ['open', 'failed'], { state: 'paid' })).toBe(false);
      expect(await repo.movePeriod(kept.id, [], { state: 'void' })).toBe(false);
      expect(await repo.period(kept.id)).toMatchObject({ state: 'paid', recordedKey: 'p1' });
      expect(await repo.period(linked.id)).toMatchObject({ periodKey: '12', state: 'due', providerRef: null });
    });

    it('writes down what staff give back before the end, lists what is left of it, and takes a withdrawal a moment after', async () => {
      const name = await table();
      const repo = membershipsRepo(meta());
      const made = await repo.start(start(name), 1_000);
      if (!made.ok) throw new Error('refused');
      const { id } = made.membership;
      const paid = (await paymentAttemptsRepo(meta()).create({ provider: 'demo', mode: 'test', accountId: 'acct', payable: { kind: 'profile', connectionId: null, tableName: 'studio', rowKey: id }, payableLabel: 'P', amount: '30.00', currency: 'EUR', linkId: null, nonce: `end-${dialect.name}`, createdBy: null }, 1_000))!;
      const period = await repo.addPeriod({ membershipId: id, kind: 'period', attemptId: paid.id, providerRef: 'in_end', periodKey: null, amount: '30.00', currency: 'EUR', startsAt: 1_000, endsAt: 9_000, state: 'paid' }, 1_000);
      const plain = await repo.addPeriod({ membershipId: id, kind: 'period', attemptId: null, providerRef: 'in_desk', periodKey: null, amount: '30.00', currency: 'EUR', startsAt: 1_000, endsAt: 9_000, state: 'paid' }, 1_000);
      expect(period.endRefund).toBeNull();
      expect(await repo.setEndRefund(period.id, '20.00', 2_000)).toBe(true);
      await repo.setEndRefund(plain.id, '5.00', 2_000);
      // Written, and the end never came.
      expect((await repo.endRefundsLeft(name.connectionId, 2_000)).length).toBe(0);
      expect((await repo.endRefundsLeft(name.connectionId, 2_001)).map((one) => [one.membership.id, one.period.endRefund]).sort()).toEqual([[id, '20.00'], [id, '5.00']]);
      expect(await repo.withdrawEnded(id, 'contract', 2_500)).toBeNull();
      const now = (await repo.get(id))!;
      expect(await repo.move(id, now.version, { status: 'ended' }, 3_000)).not.toBeNull();
      expect(await repo.endRefundsLeft(name.connectionId, 9_999)).toEqual([]);
      // What was written stands; only a charge taken online is followed.
      expect(await repo.setEndRefund(period.id, null, 3_100)).toBe(false);
      expect(await repo.addEndRefund(period.id, '1.00', 3_100)).toBe(false);
      expect((await repo.endedCharges(name.connectionId, 3_000)).map((one) => [one.endedAt, one.period.id, one.period.endRefund])).toEqual([[3_000, period.id, '20.00']]);
      expect(await repo.endedCharges(name.connectionId, 3_001)).toEqual([]);
      // What was due at its service was closed by the end: a debit on its way then is asked about once the member withdrew.
      const closed = await repo.addPeriod({ membershipId: id, kind: 'period', attemptId: null, providerRef: 'in_closed', periodKey: null, amount: '30.00', currency: 'EUR', startsAt: 1_000, endsAt: 9_000, state: 'void' }, 3_000);
      expect(await repo.withdrawnSince(name.connectionId, 0)).toEqual([]);
      expect(await repo.withdrawEnded(id, 'contract', 3_200)).toMatchObject({ status: 'ended', withdrawal: 'contract', endedAt: 3_000, withdrawnAt: 3_200 });
      expect((await repo.withdrawnSince(name.connectionId, 0)).map((one) => one.id)).toEqual([id]);
      await meta().db.updateTable('adminium_memberships').set({ withdrawnAt: 3_000 }).where('id', '=', id).execute();
      expect(await repo.withdrawnSince(name.connectionId, 0), 'one that ended with the withdrawal asks for what is due alone').toEqual([]);
      await meta().db.updateTable('adminium_memberships').set({ withdrawnAt: 3_200 }).where('id', '=', id).execute();
      expect(closed.state).toBe('void');
      expect(await repo.withdrawEnded(id, 'renewal', 3_300)).toBeNull();
    });

    it('makes a price once for its terms, and keeps the first of two', async () => {
      const name = await table();
      const repo = membershipsRepo(meta());
      const terms = { connectionId: name.connectionId, appKey: name.appKey, provider: 'demo', mode: 'test' as const, productKey: 'studio', planKey: '7', amount: '30.00', currency: 'EUR', period: 'month' as const, periodCount: 1, maxCycles: null };
      expect(await repo.priceFor(terms)).toBeNull();
      const first = await repo.keepPrice(terms, { productRef: 'prod_1', priceRef: 'price_1', cyclesEnforced: true });
      const second = await repo.keepPrice(terms, { productRef: 'prod_2', priceRef: 'price_2', cyclesEnforced: true });
      expect(second).toEqual(first);
      expect(first).toMatchObject({ priceRef: 'price_1', cyclesEnforced: true, maxCycles: null });
      const capped = await repo.keepPrice({ ...terms, maxCycles: 12 }, { productRef: 'prod_1', priceRef: 'price_3', cyclesEnforced: false });
      expect(capped).toMatchObject({ priceRef: 'price_3', maxCycles: 12, cyclesEnforced: false });
      expect(await repo.price(capped.id)).toEqual(capped);
      expect(await repo.priceFor({ ...terms, mode: 'live' })).toBeNull();
      // The last one made for a plan, in one currency.
      const dearer = await repo.keepPrice({ ...terms, amount: '45.00' }, { productRef: 'prod_1', priceRef: 'price_4', cyclesEnforced: true }, Date.now() + 1_000);
      await repo.keepPrice({ ...terms, amount: '7000', currency: 'JPY' }, { productRef: 'prod_1', priceRef: 'price_5', cyclesEnforced: true }, Date.now() + 2_000);
      expect(await repo.latestPrice(terms)).toEqual(dearer);
      expect(await repo.latestPrice({ ...terms, planKey: '8' })).toBeNull();
    });

    it('keeps an event once per service and mode, and tries it again until it is done', async () => {
      const repo = membershipsRepo(meta());
      const id = `evt_${dialect.name}_${Date.now()}`;
      const kept = await repo.keepEvent({ provider: 'demo', mode: 'test', eventId: id, type: 'subscription.updated', membershipId: null, body: { kind: 'subscription', n: 1 } }, 1_000);
      expect(kept).toMatchObject({ eventId: id, body: { kind: 'subscription', n: 1 }, tries: 0, nextTryAt: 1_000, processedAt: null });
      expect(await repo.keepEvent({ provider: 'demo', mode: 'test', eventId: id, type: 'x', membershipId: null, body: {} })).toBeNull();
      expect(await repo.keepEvent({ provider: 'demo', mode: 'live', eventId: id, type: 'x', membershipId: null, body: {} })).not.toBeNull();
      expect((await repo.eventsDue(1_000)).map((one) => one.id)).toContain(kept!.id);
      await repo.eventFailed(kept!.id, 'x'.repeat(900), 5_000);
      expect(await repo.event(kept!.id)).toMatchObject({ tries: 1, nextTryAt: 5_000 });
      expect((await repo.event(kept!.id))!.lastError).toHaveLength(500);
      expect((await repo.eventsDue(4_999)).map((one) => one.id)).not.toContain(kept!.id);
      await repo.eventFailed(kept!.id, 'gave up', null);
      expect(await repo.countStuckEvents()).toBeGreaterThanOrEqual(1);
      await repo.eventDone(kept!.id, null, 6_000);
      expect(await repo.event(kept!.id)).toMatchObject({ processedAt: 6_000, nextTryAt: null, lastError: null, tries: 2 });
      await repo.eventFailed('mbe_missing', 'nothing', null);
    });

    it('makes settings switched off with no rule, keeps a person’s choices through an update, and drops them', async () => {
      const name = await table();
      const user = await usersRepo(meta()).create({ email: 'owner@example.com', name: 'Owner', passwordHash: 'x' });
      const repo = membershipsRepo(meta());
      const made = await repo.installSettings(name, { members: 'memberships' }, ['provider', 'trial', 'nonsense' as never], 1_000);
      expect(made).toMatchObject({ enabled: false, failedRule: null, graceDays: null, trialsOn: false, trialsNeedCard: true, trialCredits: false, upgradesAtOnce: false, ways: ['provider', 'trial'], version: 1, mapping: { members: 'memberships' } });
      const changed = await repo.changeSettings(made.id, 1, { failedRule: 'grace', graceDays: 7, enabled: true, ways: ['provider', 'link'] }, user.id, 2_000);
      expect(changed).toMatchObject({ failedRule: 'grace', graceDays: 7, enabled: true, ways: ['provider', 'link'], updatedBy: user.id, version: 2 });
      expect(await repo.changeSettings(made.id, 1, { enabled: false }, null)).toBeNull();
      const updated = await repo.installSettings(name, { members: 'memberships', returnTo: '/m' }, ['provider']);
      expect(updated).toMatchObject({ failedRule: 'grace', enabled: true, ways: ['provider', 'link'], version: 3, mapping: { returnTo: '/m' } });
      expect(await repo.settingsOfApp(name.connectionId, name.appKey)).toHaveLength(1);
      expect(await repo.settingsOfConnection(name.connectionId)).toHaveLength(1);
      expect(await repo.dropSettings(name)).toBe(true);
      expect(await repo.dropSettings(name)).toBe(false);
      expect(await repo.settingsFor(name)).toBeNull();
    });

    it('counts declines, forgets start addresses and an ended membership\'s refs, and answers each sweep\'s questions', async () => {
      const name = await table();
      const repo = membershipsRepo(meta());
      const provider = `svc_${dialect.name}_${String(Date.now())}`;
      const made = await repo.start(start(name, { provider, startAddress: 'a'.repeat(64) }), 1_000);
      if (!made.ok) throw new Error('refused');
      const id = made.membership.id;
      expect(await repo.noteDecline(id, 1_100)).toBe(1);
      expect(await repo.noteDecline(id, 1_200)).toBe(2);
      expect(await repo.noteDecline('mbr_missing')).toBe(0);
      expect(await repo.clearStartAddresses(500)).toBe(0);
      expect(await repo.clearStartAddresses(2_000)).toBeGreaterThanOrEqual(1);

      // A live one, renewing at 5 000, needing a look for a reason, with an open sign-up.
      const live = await repo.move(id, 1, { status: 'active', subscriptionRef: `sub_${provider}`, signupRef: `cs_${provider}`, renewsOn: 5_000, needsLook: true, needsLookReason: 'second', cancelAtPeriodEnd: true, pauseFrom: 9_000 }, 1_300);
      expect(live).not.toBeNull();
      const other = await repo.start(start(name, { customerKey: 'other', provider, mode: 'live', status: 'past_due' }), 1_400);
      if (!other.ok) throw new Error('refused');
      expect(await repo.countLiveByProvider(provider)).toBe(2);
      expect(await repo.countLiveOf(provider, 'test')).toBe(1);
      expect(await repo.countLiveOf(provider, 'live', ['past_due'])).toBe(1);
      expect(await repo.countLiveOf(provider, 'live', [])).toBe(0);
      expect(await repo.countRenewedBetween(provider, 'test', 4_000, 6_000)).toBe(1);
      expect(await repo.countRenewedBetween(provider, 'test', 6_000, 7_000)).toBe(0);
      expect(await repo.servicesInUse()).toEqual(expect.arrayContaining([{ provider, mode: 'test' }, { provider, mode: 'live' }]));
      const byApp = await repo.countLiveByApp('test', { needsLookReason: 'second' });
      expect(byApp.find((row) => row.provider === provider)).toMatchObject({ connectionId: name.connectionId, appKey: name.appKey, n: 1 });
      expect((await repo.countLiveByApp('test', { needsLookReason: null })).some((row) => row.provider === provider)).toBe(true);
      expect((await repo.countLiveByApp('live', { status: 'past_due' })).find((row) => row.provider === provider)?.n).toBe(1);
      expect((await repo.toAskAgain(provider, 'test', { statuses: [], renewedBefore: 6_000 })).map((one) => one.id)).toEqual([id]);
      expect((await repo.toAskAgain(provider, 'live', { statuses: ['past_due'], renewedBefore: null })).map((one) => one.id)).toEqual([other.membership.id]);
      expect(await repo.toAskAgain(provider, 'test', { statuses: [], renewedBefore: null })).toEqual([]);

      const counts = await repo.countsOf(name);
      expect(counts).toMatchObject({ needsLook: 1, pausing: 1, ending: 1, signupsOpen: 0 });
      expect(counts.byStatus).toMatchObject({ active: 1, past_due: 1 });
      expect((await repo.ofTable(name, { statuses: ['active'] })).map((one) => one.id)).toEqual([id]);
      expect((await repo.ofTable(name, { needsLook: true })).map((one) => one.id)).toEqual([id]);
      const newest = await repo.ofTable(name, { limit: 1 });
      expect(newest).toHaveLength(1);
      expect(await repo.ofTable(name, { before: newest[0]!.id })).toHaveLength(1);
      const page = await repo.livePage(null, 500, name.connectionId);
      expect(page.map((one) => one.id).sort()).toEqual([id, other.membership.id].sort());
      expect(await repo.livePage(page.at(-1)!.id, 500, name.connectionId)).toEqual([]);
      expect((await repo.livePage(null, 1)).length).toBe(1);

      // An event about it, received after it ended: the service may still be charging.
      const ended = await repo.move(id, live!.version, { status: 'ended' }, 2_000);
      expect(ended).not.toBeNull();
      const event = await repo.keepEvent({ provider, mode: 'test', eventId: `evt_${provider}`, type: 'invoice.paid', membershipId: id, body: {} }, 3_000);
      expect(await repo.eventsOfEndedSince(2_500)).toEqual(expect.arrayContaining([{ provider, mode: 'test', membershipId: id }]));
      expect(await repo.eventsDoneFor(id, 2_999)).toBe(0);
      expect(await repo.eventsDoneFor(id, 3_000, 3_100)).toBe(1);
      expect(await repo.event(event!.id)).toMatchObject({ processedAt: 3_100 });

      // Forgotten: its refs go, once, and never from a live one.
      expect(await repo.forgetEnded(other.membership.id)).toBe(false);
      const refs = await repo.get(id);
      expect(refs!.signupRef).not.toBeNull();
      expect(await repo.forgetEnded(id, 3_900, true)).toBe(true);
      expect(await repo.get(id)).toMatchObject({ subscriptionRef: null, customerRef: null, signupRef: refs!.signupRef, forgottenAt: 3_900 });
      expect(await repo.forgetEnded(id, 3_950, true)).toBe(false);
      expect(await repo.forgetEnded(id, 4_000)).toBe(true);
      expect(await repo.get(id)).toMatchObject({ subscriptionRef: null, signupRef: null, forgottenAt: 3_900 });
      expect(await repo.forgetEnded(id)).toBe(false);
      // Ended and emptied: it is moved no more, and still takes a mark, and lets it go.
      const emptied = (await repo.get(id))!;
      expect(await repo.move(id, emptied.version, { needsLook: true, needsLookReason: 'price' })).toBeNull();
      const marked = await repo.setLook(id, emptied.version, 'secondKept', 5_000);
      expect(marked).toMatchObject({ status: emptied.status, endedAt: emptied.endedAt, needsLook: true, needsLookReason: 'secondKept', version: emptied.version + 1, updatedAt: 5_000 });
      expect(await repo.setLook(id, emptied.version, null)).toBeNull();
      expect(await repo.setLook(id, marked!.version, null, 6_000)).toMatchObject({ needsLook: false, needsLookReason: null });
      expect(await repo.forgetEnded('mbr_missing')).toBe(false);
    });

    it('finds a period by its key, none by an unknown attempt, and a price by its ref', async () => {
      const name = await table();
      const repo = membershipsRepo(meta());
      const made = await repo.start(start(name));
      if (!made.ok) throw new Error('refused');
      const period = await repo.addPeriod({ membershipId: made.membership.id, kind: 'period', attemptId: null, providerRef: null, periodKey: `pk_${dialect.name}`, amount: '30.00', currency: 'EUR', startsAt: 1_000, endsAt: 2_000, state: 'due' });
      // A pay-link period's attempt is a payments row; none here.
      expect(await repo.periodByAttempt('att_missing')).toBeNull();
      expect(await repo.periodsByKey(`pk_${dialect.name}`)).toEqual([period]);
      const terms = { connectionId: name.connectionId, appKey: name.appKey, provider: 'demo', mode: 'test' as const, productKey: 'studio', planKey: '8', amount: '12.00', currency: 'EUR', period: 'month' as const, periodCount: 1, maxCycles: null };
      const price = await repo.keepPrice(terms, { productRef: 'prod_9', priceRef: `price_${dialect.name}`, cyclesEnforced: true });
      expect(await repo.priceByRef('demo', 'test', `price_${dialect.name}`)).toEqual(price);
      expect(await repo.priceByRef('demo', 'live', `price_${dialect.name}`)).toBeNull();
      await repo.installSettings(name, { members: 'memberships' }, ['provider']);
      expect(await repo.connectionsWithSettings()).toContain(name.connectionId);
    });

    it('notes a trial once per address of an app', async () => {
      const name = await table();
      const repo = membershipsRepo(meta());
      const hash = 'h'.repeat(64);
      expect(await repo.hadTrial(name.connectionId, name.appKey, hash)).toBe(false);
      expect(await repo.noteTrial(name.connectionId, name.appKey, hash)).toBe(true);
      expect(await repo.noteTrial(name.connectionId, name.appKey, hash)).toBe(false);
      expect(await repo.hadTrial(name.connectionId, name.appKey, hash)).toBe(true);
      expect(await repo.hadTrial(name.connectionId, 'other', hash)).toBe(false);
    });
  });
}
