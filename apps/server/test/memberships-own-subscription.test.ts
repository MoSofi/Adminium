// SPDX-License-Identifier: MIT
/**
 * A MEMBER'S OWN SUBSCRIPTION IS NEVER TAKEN FOR A SECOND ONE, on every meta store.
 *
 * A service's news of a new subscription, and of its first payment, may name
 * the subscription and the membership but no sign-up, and may come before the
 * sign-up is bound: a member who joins from a trial without a card runs, and
 * holds no subscription yet. Whatever comes first, by the webhook, the sweep or
 * a job that waited already, theirs is bound and nothing of it is cancelled or
 * paid back; while the service cannot say whose it is, it is looked at again.
 * A true second one is still stopped and paid back in full. The same news about
 * a membership paused, resumed, on another plan, paid for by somebody else or
 * taken out again after it ended stops nothing.
 *
 * A person erased with a sign-up open: the page is closed at the service; one
 * it cannot close, paid afterwards, is stopped and paid back.
 */
import { createDemoSubscriptionProvider, isProviderError, providerError, type SubscriptionProvider } from '@adminium/add-on-contracts';
import type { Membership } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { changePlan } from '../src/memberships/actions.js';
import { claimMembershipEvent } from '../src/memberships/events.js';
import { forgetMemberships, sweepForgottenMemberships } from '../src/memberships/privacy.js';
import { MEMBERSHIPS_SETTLE_JOB, MEMBERSHIPS_STRAY_JOB } from '../src/memberships/settle-job.js';
import { settleMembership, type SettleDeps } from '../src/memberships/settle.js';
import { joinFromTrial, startMembership, type SignupDeps } from '../src/memberships/signup.js';
import { pauseMembership, resumeMembership } from '../src/memberships/staff.js';
import { DAY_MS } from '../src/memberships/states.js';
import { stopSecondSubscription } from '../src/memberships/stray.js';
import { runMembershipSweep } from '../src/memberships/sweep.js';
import { credentials, makeWorld, type World } from './memberships-world.helpers.js';
import { META_ENGINES } from './meta-dialects.js';

const T0 = Date.UTC(2026, 11, 1, 9);
const HOUR_MS = 3_600_000;

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a member's own subscription [${engine.name}]`, () => {
    let w: World;
    /** What was asked of the service that ends something or gives money back. */
    let asked: string[];
    let queued: { kind: string; payload: Record<string, unknown> }[];
    /** Jobs for another day: the next look at a second subscription. */
    let later: { kind: string; runAt: number }[];
    /** Laid over the demo's own answers, as another service's would be. */
    let over: Partial<SubscriptionProvider>;
    const demo = () => createDemoSubscriptionProvider({ http: w.backend.http, credentials, mode: 'test' });
    const ok = <T>(answer: T): Exclude<T, { ok: false }> => {
      if (isProviderError(answer)) throw new Error(`${answer.code}: ${answer.providerMessage}`);
      return answer as Exclude<T, { ok: false }>;
    };
    const deps = (): SignupDeps & SettleDeps => ({
      ...w.deps(),
      enqueue: async (input) => void (input.runAt === undefined ? queued : later).push(input as never),
      subscriptionFor: async (key, mode) => {
        const real = demo();
        return {
          ok: true,
          key,
          mode,
          redirectHosts: [],
          provider: {
            ...real,
            // Arrived at once: how one on its way is followed has tests of its own.
            refund: async (input) => (asked.push('refund'), { ...(await real.refund(input)), status: 'succeeded' }) as never,
            cancel: async (ref, how) => (asked.push('cancel'), await real.cancel(ref, how)),
            ...over,
          },
        };
      },
    });
    const taken = async (join: ReturnType<typeof joinFromTrial>) => {
      const answer = await join;
      if (!answer.ok) throw new Error(JSON.stringify(answer));
      return answer;
    };
    /** In a trial without a card, with the service's page open to join from it; `days`: what is left of the trial. */
    const joining = async (days: number): Promise<Membership> => {
      const plan = w.plan({ trialDays: 14 });
      const { membershipId } = await taken(startMembership(deps(), w.request({ way: 'trial', plan, service: null })));
      w.clock.now += (14 - days) * DAY_MS;
      const { way: _way, quantity: _quantity, legal: _legal, ...rest } = w.request({ plan });
      await taken(joinFromTrial(deps(), rest, await w.get(membershipId)));
      const one = await w.get(membershipId);
      expect(one).toMatchObject({ status: 'trialing', way: 'provider', subscriptionRef: null });
      expect(one.signupRef).not.toBeNull();
      return one;
    };
    /** One more page for the same membership, as a service that answers every create anew makes it. */
    const anotherPage = async (one: Membership): Promise<string> => {
      const customer = ok(await demo().ensureCustomer({ membershipId: one.id, email: 'mia@example.com', locale: null, knownRef: null, idempotencyKey: `cus-${one.id}` }));
      return ok(await demo().startSignup({ priceRef: one.priceRef!, quantity: 1, customerRef: customer.customerRef, customerEmail: 'mia@example.com', locale: null, firstChargeAt: null, joiningFee: null, successUrl: 'https://studio.example.test/m', cancelUrl: 'https://studio.example.test/m', membershipId: one.id, idempotencyKey: `another-${one.id}` })).signupRef;
    };
    type News = ReturnType<World['backend']['events']>[number];
    const tell = async (event: News) => await claimMembershipEvent(deps(), { provider: 'demo', mode: 'test', delivery: await w.backend.deliveryFor(event.id, credentials.webhookSecret) });
    /** The news of a subscription that names no sign-up: it was made, or was paid. */
    const unnamed = (ref: string) => w.backend.events().filter((one) => one.subscriptionRef === ref && one.signupRef === null);
    const work = async (kind: string) => {
      const out: unknown[] = [];
      for (const job of queued.filter((one) => one.kind === kind)) {
        out.push(kind === MEMBERSHIPS_STRAY_JOB ? await stopSecondSubscription(deps(), job.payload as never) : await settleMembership(deps(), job.payload['membershipId'] as string));
      }
      queued = queued.filter((one) => one.kind !== kind);
      return out;
    };
    const subscriptionOf = async (signupRef: string) => ok(await demo().signupStatus(signupRef)).subscriptionRef!;
    const statusOf = async (ref: string) => ok(await demo().status(ref)).status;

    beforeEach(async () => {
      asked = [];
      queued = [];
      later = [];
      over = {};
      // A store of its own: the sweep and an erasure reach every membership in it.
      w = await makeWorld(engine, { at: T0, fresh: true });
      await w.set({ trialsOn: true, trialsNeedCard: false });
    });
    afterEach(async () => {
      await w.close();
    });

    // Under two days before the trial's end the first charge is taken at once; earlier, at its end.
    for (const [days, status, news] of [[1, 'active', 2], [10, 'trialing', 1]] as const) {
      it(`binds it to a member who joins ${days} days before the trial's end, whichever news comes first`, async () => {
        const one = await joining(days);
        await w.backend.completeSignup(one.signupRef!, 'succeeds');
        const ref = await subscriptionOf(one.signupRef!);
        expect(unnamed(ref)).toHaveLength(news);
        for (const event of unnamed(ref)) expect(await tell(event)).toBe('claimed');
        expect(queued.filter((job) => job.kind === MEMBERSHIPS_STRAY_JOB)).toEqual([]);
        await work(MEMBERSHIPS_SETTLE_JOB);
        expect(await w.get(one.id)).toMatchObject({ status, subscriptionRef: ref, needsLook: false });
        // The sign-up's own news after it, and all of it once more by the sweep.
        for (const event of w.backend.events().filter((each) => each.signupRef === one.signupRef)) expect(await tell(event)).toBe('claimed');
        await runMembershipSweep(deps(), 'demo', 'test');
        await work(MEMBERSHIPS_STRAY_JOB);
        await work(MEMBERSHIPS_SETTLE_JOB);
        expect([asked, await statusOf(ref)]).toEqual([[], days === 1 ? 'active' : 'delayed']);
      });
    }

    it('binds it by the sweep alone, and by a job that waited already', async () => {
      const one = await joining(1);
      await w.backend.completeSignup(one.signupRef!, 'succeeds');
      const ref = await subscriptionOf(one.signupRef!);
      expect(await stopSecondSubscription(deps(), { membershipId: one.id, signupRef: ref, subscriptionRef: ref })).toBe('bound');
      expect(queued.map((job) => [job.kind, job.payload])).toEqual([[MEMBERSHIPS_SETTLE_JOB, { membershipId: one.id }]]);
      queued = [];
      await runMembershipSweep(deps(), 'demo', 'test');
      await work(MEMBERSHIPS_STRAY_JOB);
      await work(MEMBERSHIPS_SETTLE_JOB);
      expect(await w.get(one.id)).toMatchObject({ status: 'active', subscriptionRef: ref });
      expect(asked).toEqual([]);
      // The same job once it is bound.
      expect(await stopSecondSubscription(deps(), { membershipId: one.id, signupRef: ref, subscriptionRef: ref })).toBe('bound');
      expect(asked).toEqual([]);
    });

    it('waits while the service is silent, or says nothing certain of the sign-up', async () => {
      const one = await joining(1);
      await w.backend.completeSignup(one.signupRef!, 'succeeds');
      const ref = await subscriptionOf(one.signupRef!);
      const waited = { membershipId: one.id, signupRef: ref, subscriptionRef: ref };
      over = { signupStatus: async () => providerError('UNAVAILABLE', 'Not now.') };
      for (const event of unnamed(ref)) expect(await tell(event)).toBe('retry');
      await expect(stopSecondSubscription(deps(), waited)).rejects.toThrow('Not now.');
      // Looked at again the next day too, should the service stay silent until this job gives up.
      expect(later).toMatchObject([{ kind: MEMBERSHIPS_STRAY_JOB, runAt: expect.any(Number) }]);
      expect(queued).toEqual([]);
      // Its page not closed yet at the service, or not found: the news is kept, and looked at again.
      for (const signupStatus of [async (signupRef: string) => (signupRef === one.signupRef ? { ...ok(await demo().signupStatus(signupRef)), status: 'open' as const, subscriptionRef: null } : demo().signupStatus(signupRef)), async () => providerError('NOT_FOUND', 'Unknown.')]) {
        over = { signupStatus };
        for (const event of unnamed(ref)) expect(await tell(event)).toBe('claimed');
        await expect(work(MEMBERSHIPS_STRAY_JOB)).rejects.toThrow('cannot be told yet');
      }
      over = {};
      expect(new Set(await work(MEMBERSHIPS_STRAY_JOB))).toEqual(new Set(['bound']));
      await work(MEMBERSHIPS_SETTLE_JOB);
      expect(await w.get(one.id)).toMatchObject({ status: 'active', subscriptionRef: ref });
      expect([asked, await statusOf(ref)]).toEqual([[], 'active']);
    });

    it('leaves a sign-up that names another membership to a person', async () => {
      const one = await joining(1);
      await w.backend.completeSignup(one.signupRef!, 'succeeds');
      const ref = await subscriptionOf(one.signupRef!);
      over = { signupStatus: async (signupRef) => ({ ...ok(await demo().signupStatus(signupRef)), membershipId: 'mbr_someone_else', subscriptionRef: 'sub_of_someone_else' }) };
      for (const event of unnamed(ref)) expect(await tell(event)).toBe('claimed');
      expect(await stopSecondSubscription(deps(), { membershipId: one.id, signupRef: ref, subscriptionRef: ref })).toBe('bound');
      await work(MEMBERSHIPS_SETTLE_JOB);
      expect(await w.get(one.id)).toMatchObject({ status: 'trialing', subscriptionRef: null, needsLook: true, needsLookReason: 'binding' });
      expect(asked).toEqual([]);
    });

    it('still stops a true second one, before and after its own is bound', async () => {
      const one = await joining(1);
      const other = await anotherPage(one);
      await w.backend.completeSignup(one.signupRef!, 'succeeds');
      await w.backend.completeSignup(other, 'succeeds');
      const [ref, second] = [await subscriptionOf(one.signupRef!), await subscriptionOf(other)];
      for (const event of unnamed(second)) expect(await tell(event)).toBe('claimed');
      expect(new Set(await work(MEMBERSHIPS_STRAY_JOB))).toEqual(new Set(['stopped']));
      expect(new Set(asked)).toEqual(new Set(['cancel', 'refund']));
      await work(MEMBERSHIPS_SETTLE_JOB);
      expect(await w.get(one.id)).toMatchObject({ status: 'active', subscriptionRef: ref, needsLook: true, needsLookReason: 'second' });
      expect([await statusOf(ref), await statusOf(second)]).toEqual(['active', 'ended']);
      for (const event of w.backend.events().filter((each) => each.signupRef === other)) expect(await tell(event)).toBe('claimed');
      expect(await work(MEMBERSHIPS_STRAY_JOB)).toEqual(['stopped']);
      expect([await statusOf(ref), await statusOf(second)]).toEqual(['active', 'ended']);
    });

    it('takes the other page where the member finished that one, and stops the first if it is paid too', async () => {
      const one = await joining(1);
      const other = await anotherPage(one);
      await w.backend.completeSignup(other, 'succeeds');
      const ref = await subscriptionOf(other);
      for (const event of w.backend.events().filter((each) => each.signupRef === other)) expect(await tell(event)).toBe('claimed');
      await work(MEMBERSHIPS_SETTLE_JOB);
      expect(await w.get(one.id)).toMatchObject({ status: 'active', signupRef: other, subscriptionRef: ref });
      expect(asked).toEqual([]);
      await w.backend.completeSignup(one.signupRef!, 'succeeds');
      for (const event of w.backend.events().filter((each) => each.signupRef === one.signupRef)) expect(await tell(event)).toBe('claimed');
      expect(await work(MEMBERSHIPS_STRAY_JOB)).toEqual(['stopped']);
      expect([await statusOf(ref), await statusOf(await subscriptionOf(one.signupRef!))]).toEqual(['active', 'ended']);
    });

    it('stops nothing of one paused, resumed, on another plan, paid for by somebody else, or taken out again', async () => {
      const hear = async (id: string, ref: string) => {
        for (const event of w.backend.events()) if (event.subscriptionRef === ref) expect(await tell(event)).toBe('claimed');
        await runMembershipSweep(deps(), 'demo', 'test');
        await work(MEMBERSHIPS_SETTLE_JOB);
        expect(queued.filter((job) => job.kind === MEMBERSHIPS_STRAY_JOB)).toEqual([]);
        expect((await w.get(id)).subscriptionRef).toBe(ref);
        expect(asked).toEqual([]);
      };
      const one = await w.joined({ payerKey: '2' });
      const ref = one.subscriptionRef!;
      await hear(one.id, ref);
      expect(await pauseMembership(deps(), w.mapping, await w.get(one.id))).toMatchObject({ ok: true });
      await hear(one.id, ref);
      expect(await resumeMembership(deps(), w.mapping, await w.get(one.id), w.plan())).toMatchObject({ ok: true });
      await hear(one.id, ref);
      const change = { plan: w.plan({ key: '8', name: 'Plus', amount: '45.00' }), current: w.plan(), settings: w.settings(), when: 'renewal' as const, returnUrl: 'https://studio.example.test/m' };
      expect(await changePlan(deps(), w.mapping, await w.get(one.id), change)).toMatchObject({ ok: true });
      w.clock.now += 32 * DAY_MS;
      await hear(one.id, ref);
      expect(await w.get(one.id)).toMatchObject({ status: 'active', planKey: '8' });
      // Ended, and taken out again: a membership of its own, and news of both.
      ok(await demo().cancel(ref, { at: 'now' }));
      for (let n = 0; n < 4 && (await w.get(one.id)).status !== 'ended'; n += 1) {
        w.clock.now += 32 * DAY_MS;
        await settleMembership(deps(), one.id);
      }
      expect((await w.get(one.id)).status).toBe('ended');
      const again = await w.joined({ payerKey: '2' });
      expect(again.id).not.toBe(one.id);
      await hear(one.id, ref);
      await hear(again.id, again.subscriptionRef!);
      expect(await statusOf(again.subscriptionRef!)).toBe('active');
    });

    describe('of a person erased with a sign-up open', () => {
      const privacy = () => ({ ...deps(), manager: { data: async () => { throw new Error('no database'); } }, membersOf: async (_connection: string, table: string, column: string, address: string) => w.rows.get(table)!.filter((row) => row[column] === address).map((row) => String(row['id'])) }) as never;
      const cannotClose = { endSignup: async () => providerError('NOT_SUPPORTED', 'This page cannot be closed.') };
      const pending = async () => w.get((await taken(startMembership(deps(), w.request()))).membershipId);

      it('closes the page at the service', async () => {
        for (const start of [pending, () => joining(10)]) {
          const one = await start();
          await forgetMemberships(privacy(), 'mia@example.com');
          expect(ok(await demo().signupStatus(one.signupRef!)).status).toBe('expired');
          expect((await w.get(one.id)).forgottenAt).not.toBeNull();
          w.clock.now += 15 * DAY_MS;
          await w.run();
          expect((await w.get(one.id)).status).toBe('ended');
          await sweepForgottenMemberships(privacy());
          expect(w.memberRow(one)[w.mapping.member.email]).toBeNull();
        }
        expect(asked).toEqual([]);
      });

      it('goes on as before where the page was paid meanwhile: cancelled at the end of what was paid', async () => {
        const one = await pending();
        await w.backend.completeSignup(one.signupRef!, 'succeeds');
        expect(await forgetMemberships(privacy(), 'mia@example.com')).toEqual({ kept: 1, emptied: 0 });
        expect(await w.get(one.id)).toMatchObject({ status: 'cancelling', cancelAtPeriodEnd: true, forgottenAt: w.clock.now });
        expect(asked).toEqual(['cancel']);
      });

      it('leaves it as it is while the service is away, and closes it when asked again', async () => {
        const one = await pending();
        over = { endSignup: async () => providerError('UNAVAILABLE', 'Not now.') };
        await forgetMemberships(privacy(), 'mia@example.com');
        expect(await w.get(one.id)).toMatchObject({ status: 'pending', signupRef: one.signupRef });
        over = {};
        await forgetMemberships(privacy(), 'mia@example.com');
        expect(await w.get(one.id)).toMatchObject({ status: 'ended' });
      });

      for (const [named, start] of [['a new sign-up', pending], ['a join from a trial', () => joining(1)]] as const) {
        it(`stops and pays back one it could not close, paid afterwards: ${named}`, async () => {
          const one = await start();
          over = cannotClose;
          await forgetMemberships(privacy(), 'mia@example.com');
          // Nothing of the person is left but the page's own ref.
          expect(await w.get(one.id)).toMatchObject({ status: 'ended', customerRef: null, signupRef: one.signupRef });
          expect(w.memberRow(one)[w.mapping.member.email]).toBeNull();
          expect(await sweepForgottenMemberships(privacy())).toBe(0);
          await w.backend.completeSignup(one.signupRef!, 'succeeds');
          const ref = await subscriptionOf(one.signupRef!);
          for (const event of w.backend.events()) if (event.signupRef === one.signupRef || event.subscriptionRef === ref) expect(await tell(event)).toBe('claimed');
          await work(MEMBERSHIPS_SETTLE_JOB);
          expect(new Set(await work(MEMBERSHIPS_STRAY_JOB))).toEqual(new Set(['stopped']));
          expect(new Set(asked)).toEqual(new Set(['cancel', 'refund']));
          expect(await statusOf(ref)).toBe('ended');
          const [paid] = ok(await demo().periods(ref, { since: null, cursor: null })).periods;
          const more = await demo().refund({ paymentRef: paid!.chargeRef!, amount: '0.01', currency: 'EUR', reason: 'other', idempotencyKey: 'more' });
          expect(isProviderError(more) && more.code).toBe('REFUND_REFUSED');
        });
      }

      it('empties the ref of a page nobody paid a week after it lapsed', async () => {
        const one = await pending();
        over = cannotClose;
        await forgetMemberships(privacy(), 'mia@example.com');
        w.clock.now = one.signupExpiresAt! + 7 * DAY_MS - HOUR_MS;
        expect(await sweepForgottenMemberships(privacy())).toBe(0);
        expect((await w.get(one.id)).signupRef).toBe(one.signupRef);
        w.clock.now += 2 * HOUR_MS;
        expect(await sweepForgottenMemberships(privacy())).toBe(1);
        expect(await w.get(one.id)).toMatchObject({ signupRef: null, subscriptionRef: null, customerRef: null });
        expect(await sweepForgottenMemberships(privacy())).toBe(0);
      });
    });
  });
}
