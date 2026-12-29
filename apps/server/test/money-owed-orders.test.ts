// SPDX-License-Identifier: MIT
/**
 * What is owed back of a payment, in whatever order things happen to it: an end by staff, a withdrawal, refunds by
 * hand, refusals, refunds that fail days later, a dispute won or lost, a sum ticked off as paid another way, and a
 * server stopped: after the payment service was told of the end and before that is written here, or right after it. A
 * few hundred orders by a fixed seed; the seed and the steps are named where one goes wrong. Three things hold in each:
 * Adminium never sends more than is owed or was paid, nothing is owed at the end that nobody was told of, and what is
 * marked is what is missing: every refund since the end was decided counts. Money paid at the desk is told once.
 */
import { compareAmounts, subtractAmounts } from '@adminium/add-on-contracts';
import { notificationsRepo, paymentAttemptsRepo, refundsRepo, rolesRepo, sumAmounts, usersRepo, type PaymentAttempt, type RefundRow } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { withdraw } from '../src/memberships/actions.js';
import { runMembershipsDaily } from '../src/memberships/daily.js';
import { givePauseFeeBack, registerPauseFeeJob, withdrawalOwes, withdrawnChargePaid } from '../src/memberships/give-back.js';
import { periodMoneyMoved } from '../src/memberships/money.js';
import { settleMembership } from '../src/memberships/settle.js';
import { startMembership } from '../src/memberships/signup.js';
import { cancelNow, deskPaid } from '../src/memberships/staff.js';
import { DAY_MS } from '../src/memberships/states.js';
import { disputeMoved } from '../src/payments/owed.js';
import { giveAutoRefund, membershipRefund, registerAutoRefundHandler } from '../src/payments/refund-moves.js';
import { disputeEvent, owedLeft, refundEvent, refundsSaid, requestRefund, settleRefund, type StillToGive } from '../src/payments/refunds.js';
import { heardRefundFailed, registerWithdrawalHandlers } from '../src/payments/withdrawals.js';
import { runPaymentWatch } from '../src/payments/watch.js';
import { META_ENGINES } from './meta-dialects.js';
import { makeWorld, type World } from './memberships-world.helpers.js';

const T0 = Date.UTC(2027, 0, 10, 9);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const PAID = '30.00';
const FEE = '5.00';

/** Numbers by a seed, the same on every run (mulberry32). */
const dice = (seed: number) => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
};

/** Between two orders the runner gets a turn: SQLite never gives it one, and it takes a long silence for a hang. */
const turn = () => new Promise<void>((done) => void setImmediate(done));
const sum = (amounts: readonly string[]): string => subtractAmounts(sumAmounts(amounts), '0', 2) ?? '0.00';
/** `a` less `b`, never below nothing. */
const less = (a: string, b: string): string => subtractAmounts(a, b, 2) ?? '0.00';
const least = (a: string, b: string): string => (compareAmounts(a, b) === 1 ? b : a);
const some = (a: string): boolean => compareAmounts(a, '0') === 1;
const stands = (row: RefundRow): boolean => row.state !== 'failed' && row.state !== 'cancelled';

type Kind = 'membership' | 'cancelled' | 'pause fee' | 'desk';

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`money owed back, in any order of events [${engine.name}]`, () => {
    let w: World;
    let owner: string;
    let count = 0;
    let steps: string[] = [];
    /** What went wrong as Adminium asked for money by itself. */
    let wrong: string[] = [];
    /** What the service gave back, by its own books. */
    let books = new Map<string, { amount: string; paymentRef: string; status: string }>();
    let answers: (false | string)[] = [];
    let says = true;
    let byHand = false;
    let queued: { kind: string; payload: Record<string, unknown> }[] = [];
    /** Looked at before each sending by Adminium itself. */
    let sending: (amount: string) => Promise<void> = async () => undefined;

    const service = {
      refund: async (input: { amount: string; currency: string; paymentRef: string }) => {
        later(1);
        const answer = answers.shift() ?? 'succeeded';
        if (!byHand) await sending(input.amount);
        steps.push(`${byHand ? 'staff' : 'ADMINIUM'} ${input.amount} ${String(answer)}`);
        if (answer === false) return { ok: false, code: 'REFUND_REFUSED', message: 'no', providerMessage: 'Not possible for this payment.', retryable: false };
        const ref = `re_${w.connectionId}_${String((count += 1))}`;
        books.set(ref, { amount: input.amount, paymentRef: input.paymentRef, status: answer });
        return { ref, status: answer, failureMessage: null, amount: input.amount, currency: input.currency, paymentRef: input.paymentRef, createdAt: null };
      },
      refundStatus: async (ref: string) => ({ ref, status: books.get(ref)?.status, failureMessage: null, amount: books.get(ref)?.amount ?? '0', currency: 'EUR', paymentRef: books.get(ref)?.paymentRef ?? 'x', createdAt: null }),
      refundedOf: async (paymentRef: string) => (later(1), says ? { amount: sum([...books.values()].filter((one) => one.paymentRef === paymentRef && one.status !== 'failed').map((one) => one.amount)), currency: 'EUR' } : { ok: false, code: 'INVALID_REQUEST', message: 'cannot say', retryable: false }),
    };
    const notices = () => ({ meta: w.meta, now: () => w.clock.now });
    const refunds = () =>
      ({
        meta: w.meta,
        sources: w.deps().sources,
        now: () => w.clock.now,
        notices: notices(),
        providerFor: async () => ({ ok: true, provider: service }),
        subscriptionFor: async () => ({ ok: true, provider: service }),
        onMoneyMoved: async (attempt: PaymentAttempt, failing?: unknown) => {
          if (failing !== undefined) return heardRefundFailed(attempt, failing as never);
          const enqueue = async (job: unknown) => void queued.push(job as never);
          await periodMoneyMoved({ meta: w.meta, enqueue }, attempt);
          await disputeMoved({ meta: w.meta, notices: notices(), now: () => w.clock.now, enqueue }, attempt.id);
        },
      }) as never;
    const money = () => ({
      ...w.deps(),
      refund: async (attemptId: string, amount: string, key: string, still?: StillToGive) => membershipRefund(refunds(), { attemptId, amount, key, note: 'w', requestedBy: null, byMember: true, still }),
      heard: async (attemptId: string) => refundsSaid(refunds(), attemptId),
    });
    const later = (ms: number) => void (w.clock.now += ms);

    afterEach(async () => {
      await w.close();
    });

    /** A pay-link membership paid at the desk: no service to ask, so the managers are told what goes back by hand, once. */
    const desk = async (seed: number, roll: () => number): Promise<string[]> => {
      w.planRow({ period: 'week' });
      const started = await startMembership(w.deps(), w.request({ way: 'link', plan: w.plan({ interval: 'week' }), legal: { version: '1', acceptedAt: T0, earlyStart: roll() < 0.5 } }));
      if (!started.ok) throw new Error('not started');
      const member = started.membershipId;
      const [paid] = await w.repo().periodsOf(member);
      expect(await deskPaid(w.deps(), w.mapping, await w.get(member), paid!.id)).toEqual({ ok: true });
      const hourly = () => runMembershipsDaily({ ...w.deps(), refund: money().refund, giveBack: money().refund, heard: money().heard, withdrawnCharge: (one: string) => withdrawnChargePaid(money(), one) } as never, w.connectionId);
      const events: Record<string, () => Promise<unknown>> = {
        end: async () => ((await w.get(member)).endedAt === null ? cancelNow(money(), w.mapping, await w.get(member), null) : null),
        withdraw: async () => withdraw(money(), w.mapping, await w.get(member)),
        'withdraw, stopped': async () => {
          const now = await w.get(member);
          if (now.withdrawal !== null) return null;
          return now.endedAt === null ? w.repo().move(member, now.version, { status: 'ended', withdrawal: 'contract', withdrawnAt: w.clock.now }, w.clock.now) : w.repo().withdrawEnded(member, 'contract', w.clock.now);
        },
        'the server runs': hourly,
      };
      for (let n = 0; n < 6; n += 1) {
        later([MINUTE, 5 * HOUR, DAY_MS][Math.floor(roll() * 3)]!);
        const name = Object.keys(events)[Math.floor(roll() * 4)]!;
        steps.push(name);
        await events[name]!();
      }
      for (let n = 0; n < 3; n += 1) {
        later(HOUR);
        await hourly();
      }
      const now = await w.get(member);
      const amount = now.withdrawal === null ? null : withdrawalOwes({ ...now, withdrawal: now.withdrawal }, (await w.repo().period(paid!.id))!, false, 'UTC');
      const told = (await notificationsRepo(w.meta).listForUser(owner, { limit: 100 })).map((one) => String(one.body));
      if (told.length !== (amount === null ? 0 : 1) || (amount !== null && !told[0]!.includes(amount))) wrong.push(`${String(amount)} goes back by hand, and the managers were told: ${told.join(' | ')}`);
      return wrong.length === 0 ? [] : [`seed ${String(seed)}: ${wrong.join('; ')}\n    ${steps.join(' > ')}`];
    };

    const order = async (seed: number): Promise<string[]> => {
      const roll = dice(seed);
      const pick = <T>(from: readonly T[]): T => from[Math.floor(roll() * from.length)]!;
      const kind: Kind = pick(['membership', 'membership', 'membership', 'membership', 'cancelled', 'pause fee', 'desk']);
      w = await makeWorld(engine, { at: T0, fresh: true });
      [steps, wrong, answers, queued, says, books] = [[kind], [], [], [], true, new Map()];
      const person = await usersRepo(w.meta).create({ email: `any-${w.connectionId.toLowerCase()}@adminium.test`, name: 'Mara', status: 'active' });
      await rolesRepo(w.meta).assignToUser(person.id, (await rolesRepo(w.meta).findBySlug('super-admin'))!.id);
      owner = person.id;
      if (kind === 'desk') return desk(seed, roll);
      const member = (await w.joined({ legal: { version: '1', acceptedAt: T0, earlyStart: true } })).id;
      const period = async () => (await w.repo().periodsOf(member)).find((one) => one.attemptId !== null)!;
      const id = (await period()).attemptId!;
      await w.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded', recordedAt: w.clock.now, provider: 'stripe', mode: 'live' }).where('id', '=', id).execute();
      const charge = async () => (await paymentAttemptsRepo(w.meta).byId(id))!;
      const rows = async () => refundsRepo(w.meta).forAttempt(id);
      later(DAY_MS);

      /** Ticked off as paid another way. */
      const ticked: { amount: string; at: number }[] = [];
      /** When staff decided on the refund at the end, written here or not. */
      let decided: number | null = null;
      /** Since when a cancelled order's or a pause fee's money is owed. */
      let since: number | null = null;
      let dispute = 'none' as 'none' | 'open' | 'lost' | 'won' | 'over';
      let taken = PAID;

      /** What is due back, and since when; null for nothing yet. `parts`: the keys of Adminium's own refunds of it. */
      const due = async (): Promise<{ amount: string; since: number; mine: (key: string) => boolean } | null> => {
        if (kind === 'membership') {
          const [now, paid] = [await w.get(member), await period()];
          if (now.endedAt === null) return null;
          const amount = now.withdrawal === null ? paid.endRefund : withdrawalOwes({ ...now, withdrawal: now.withdrawal }, paid, false, 'UTC');
          return amount === null ? null : { amount, since: Math.min(now.endedAt, decided ?? now.endedAt), mine: (key) => /^mb[wcn]:/.test(key) };
        }
        if (since === null) return null;
        if (kind === 'pause fee') return { amount: FEE, since, mine: (key) => key.startsWith('mbu:') };
        return { amount: PAID, since: 0, mine: (key) => key.startsWith('auto:') };
      };
      /** What the payment holds, by all that is known to anybody. */
      const holds = async (): Promise<string> => {
        const unheard = [...books].filter(([, one]) => one.status !== 'failed').map(([, one]) => one.amount);
        const bank = (await rows()).filter((one) => one.source === 'dispute' && stands(one)).map((one) => one.amount);
        return less(PAID, sum([...unheard, ...bank, ...ticked.map((one) => one.amount)]));
      };
      sending = async (amount) => {
        const owes = await due();
        if (owes === null) return void wrong.push(`${amount} sent, and nothing is due`);
        if (compareAmounts(amount, await holds()) === 1) wrong.push(`${amount} sent, and only ${await holds()} is left`);
        // Its own row is written before it is asked for.
        const given = (await rows()).filter((one) => stands(one) && one.state !== 'requested' && (one.source === 'dispute' || one.createdAt >= owes.since)).map((one) => one.amount);
        const all = sum([...given, ...ticked.filter((one) => one.at >= owes.since).map((one) => one.amount), amount]);
        if (compareAmounts(all, owes.amount) === 1) wrong.push(`${amount} sent: that makes ${all} of ${owes.amount}`);
        if (dispute === 'open') wrong.push(`${amount} sent while the bank decides`);
      };

      const done = new Set<string>();
      /** What the worker does: the jobs queued so far. */
      const jobs = async () => {
        const handlers: Record<string, (payload: unknown, ctx: unknown) => Promise<unknown>> = {};
        const registry = { registerJobHandler: (name: string, _schema: unknown, run: never) => void (handlers[name] = run) } as never;
        registerWithdrawalHandlers(registry, { ...(refunds() as object), viewFor: async () => null, withdrawnCharge: (one: string) => withdrawnChargePaid(money(), one) } as never);
        registerAutoRefundHandler(registry, refunds());
        registerPauseFeeJob(registry, money());
        // No two things happen in the same millisecond.
        for (let more = true; more; later(1)) {
          more = false;
          const kept = (await w.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', 'in', Object.keys(handlers)).orderBy('id').execute()).filter((one) => !done.has(one.id));
          for (const one of kept) done.add(one.id);
          for (const one of [...kept.map((job) => ({ kind: job.kind, payload: typeof job.payload === 'string' ? (JSON.parse(job.payload) as unknown) : job.payload })), ...queued.splice(0)]) {
            more = true;
            later(1);
            await handlers[one.kind]?.(one.payload, { attempt: 1, maxAttempts: 20 }).catch(() => undefined);
          }
        }
        await settleMembership({ ...w.deps(), withdrawnCharge: (one: string) => withdrawnChargePaid(money(), one) }, member).catch(() => undefined);
        await runPaymentWatch({ meta: w.meta, sources: w.deps().sources, serviceKeys: async () => [], now: () => w.clock.now, notices: notices(), enqueue: async (job: never) => void queued.push(job) } as never);
      };
      const hourly = () => runMembershipsDaily({ ...w.deps(), refund: money().refund, giveBack: money().refund, heard: money().heard, withdrawnCharge: (one: string) => withdrawnChargePaid(money(), one) } as never, w.connectionId);

      /** A server stopped: nothing it queued or began runs until it is up again. */
      let stopped = false;
      /** The money of a cancelled order or a pause fee, asked for when the server is up again. */
      let cut: (() => Promise<unknown>) | null = null;
      const fee = (how?: { since: number }) => givePauseFeeBack(money(), { connectionId: w.connectionId, appKey: 'studio', mode: 'live' }, { id: 'pause-1', fee: FEE, currency: 'EUR' }, id, how);

      const events: Record<string, () => Promise<string | null>> = {
        end: async () => {
          if (kind !== 'membership') {
            if (since !== null) return null;
            since = w.clock.now;
            const at = { since };
            const give = () => (kind === 'cancelled' ? giveAutoRefund(refunds(), id, false, null, at) : fee(at));
            if (roll() < 0.3) {
              [stopped, cut] = [true, give];
              return 'stopped';
            }
            await give();
            return '';
          }
          const now = await w.get(member);
          if (now.endedAt !== null) return null;
          const amount = pick([null, '12.00', '12.00', PAID]);
          decided = amount === null ? null : (decided ?? w.clock.now);
          const how = roll();
          if (how < 0.3) {
            // The service has ended it, and nothing of that is written here.
            stopped = true;
            const found = await w.deps().subscriptionFor(now.provider!, now.mode);
            if (!found.ok) throw new Error('no service');
            const cancel = async (ref: string, at: never) => {
              await found.provider.cancel(ref, at);
              throw new Error('stopped');
            };
            await cancelNow({ ...money(), subscriptionFor: async () => ({ ...found, provider: { ...found.provider, cancel } }) } as never, w.mapping, now, amount).catch(() => undefined);
            return `${String(amount)}, stopped at the service`;
          }
          if (how < 0.5) {
            stopped = true;
            // A sum of an end that never came goes first, as staff end it anew.
            await w.repo().setEndRefund((await period()).id, amount, w.clock.now);
            await w.repo().move(member, now.version, { status: 'ended' }, w.clock.now);
            return `${String(amount)}, stopped`;
          }
          await cancelNow(money(), w.mapping, now, amount);
          return String(amount);
        },
        withdraw: async () => {
          const now = await w.get(member);
          if (kind !== 'membership' || now.withdrawal !== null || w.clock.now > T0 + 13 * DAY_MS) return null;
          if (roll() < 0.3) {
            stopped = true;
            if (now.endedAt === null) await w.repo().move(member, now.version, { status: 'ended', withdrawal: 'contract', withdrawnAt: w.clock.now }, w.clock.now);
            else await w.repo().withdrawEnded(member, 'contract', w.clock.now);
            return 'stopped';
          }
          const answer = await withdraw(money(), w.mapping, now);
          return answer.ok ? '' : null;
        },
        refund: async () => {
          const left = (await charge()).refundCommitted;
          const can = least(less(PAID, left), await holds());
          if (!some(can)) return null;
          const owed = await owedLeft(w.meta, await charge());
          const amount = least(pick([owed ?? '7.00', owed ?? '10.00', '3.00', '12.00', can]), can);
          byHand = true;
          const made = await requestRefund(refunds(), { attemptId: id, amount, reason: 'requested_by_customer', note: null, key: `staff-${id}-${String((count += 1))}`.padEnd(20, 'x'), requestedBy: owner });
          byHand = false;
          return made.ok ? amount : `${amount} ${made.refusal.code}`;
        },
        'a refund fails': async () => {
          const row = (await rows()).find((one) => one.providerRefundId !== null && one.source !== 'dispute' && books.get(one.providerRefundId)?.status === 'pending' && stands(one));
          if (row === undefined) return null;
          books.get(row.providerRefundId!)!.status = 'failed';
          await settleRefund(refunds(), row.id);
          return `${row.source} ${row.amount}`;
        },
        'refused next': async () => (answers.length > 0 ? null : (answers.push(false), '')),
        'on its way next': async () => (answers.length > 0 ? null : (answers.push('pending'), '')),
        dispute: async () => {
          const next = dispute === 'none' ? 'open' : dispute === 'open' ? pick(['lost', 'won'] as const) : dispute === 'lost' ? 'won' : null;
          if (next === null) return null;
          if (next === 'open') taken = pick([PAID, PAID, '20.00']);
          await disputeEvent(refunds(), await charge(), { type: next === 'open' ? 'charge.dispute.created' : 'charge.dispute.closed', occurredAt: w.clock.now, dispute: { status: next, amount: taken, currency: 'EUR' } });
          dispute = dispute === 'lost' ? 'over' : next;
          return `${next} ${taken}`;
        },
        'ticked off': async () => {
          const now = await charge();
          // While a dispute is open, a check is a look at the dispute.
          const left = now.problem?.waits === true || dispute === 'open' ? null : await owedLeft(w.meta, now);
          if (left === null) return null;
          await paymentAttemptsRepo(w.meta).check(id, owner, 'paid by transfer', w.clock.now);
          ticked.push({ amount: left, at: w.clock.now });
          return left;
        },
        'the server runs': async () => {
          stopped = false;
          later(1);
          await cut?.();
          cut = null;
          await jobs();
          await hourly();
          await jobs();
          return '';
        },
      };
      /** A refund in the service's own dashboard while the server is stopped; heard of later, or never. */
      const abroad = async () => {
        const can = least(await holds(), pick(['5.00', '12.00', PAID]));
        if (!some(can)) return;
        const ref = `re_abroad_${w.connectionId}_${String((count += 1))}`;
        books.set(ref, { amount: can, paymentRef: (await charge()).paymentRef!, status: roll() < 0.3 ? 'pending' : 'succeeded' });
        steps.push(`at the service ${can}`);
        return ref;
      };

      let unheard: string | undefined;
      /** The refund made at the service is heard of here: done, or failed after all. */
      const heard = async (ref: string) => {
        const one = books.get(ref)!;
        if (one.status === 'pending') one.status = roll() < 0.6 ? 'failed' : 'succeeded';
        steps.push(`heard of ${one.amount} ${one.status}`);
        await refundEvent(refunds(), { provider: 'stripe', mode: 'live', refundRef: ref });
      };
      /** Refunds that fail late and sums ticked off are where it is easily counted wrong: drawn more often. */
      const draw = [...Object.keys(events), 'refund', 'on its way next', 'a refund fails', 'a refund fails', 'ticked off', 'ticked off'];
      const length = 6 + Math.floor(roll() * 9);
      for (let n = 0; n < length; n += 1) {
        const name = n === 1 && roll() < 0.6 ? 'end' : pick(draw);
        later(pick([MINUTE, 20 * MINUTE, 5 * HOUR, DAY_MS, 2 * DAY_MS]));
        if (stopped && name !== 'refund' && name !== 'the server runs') {
          if (unheard === undefined && roll() < 0.3) unheard = await abroad();
          says = roll() < 0.7;
          // In one order of four the server is back within minutes.
          later(seed % 4 === 0 ? 7 * MINUTE : HOUR);
          steps.push(says ? 'up again' : 'up again, the service is away');
          await events['the server runs']!();
          says = true;
          if (unheard !== undefined && roll() < 0.5) {
            await heard(unheard);
            [unheard] = [undefined];
          }
        }
        const at = steps.push(name) - 1;
        const said = await events[name]!();
        if (said === null) steps.splice(at, 1);
        else steps[at] = `${name} ${said}`.trim();
        if (!stopped && roll() < 0.6) await jobs();
      }
      // The bank decides in the end, everything is heard of, and the server runs for ten days.
      if (dispute === 'open') {
        later(DAY_MS);
        steps.push(`dispute ${String(await events['dispute']!())}`);
      }
      if (unheard !== undefined) await heard(unheard);
      for (let n = 0; n < 10; n += 1) {
        await events['the server runs']!();
        later(DAY_MS);
      }

      // What is marked at the end is what is missing.
      const owes = await due();
      const now = await charge();
      const left = (await owedLeft(w.meta, now)) ?? '0.00';
      if (owes === null) {
        if (some(left)) wrong.push(`${left} is marked owed, and nothing is due`);
      } else {
        const standing = (await rows()).filter(stands);
        const paid = ticked.filter((one) => one.at >= owes.since).map((one) => one.amount);
        const given = sum([...standing.filter((one) => one.source === 'dispute' || one.createdAt >= owes.since || owes.mine(one.idempotencyKey)).map((one) => one.amount), ...paid]);
        const missing = least(less(owes.amount, given), await holds());
        if (compareAmounts(left, missing) !== 0) wrong.push(`${left} is marked owed, and ${missing} of ${owes.amount} is missing`);
        if (some(left)) {
          const told = (await notificationsRepo(w.meta).listForUser(owner, { limit: 100 })).filter((one) => String(one.title).includes('refund is owed'));
          if (!told.some((one) => Number(/[\d.]+/.exec(String(one.body).split('€')[1] ?? '')?.[0] ?? 0) >= Number(left))) wrong.push(`${now.problem?.amount ?? left} is owed, and nobody was told: ${told.map((one) => String(one.body)).join(' | ')}`);
        }
      }
      return wrong.length === 0 ? [] : [`seed ${String(seed)}: ${wrong.join('; ')}\n    ${steps.join(' > ')}\n    ${(await rows()).map((one) => `${one.source} ${one.amount} ${one.state}`).join(', ')}; mark ${JSON.stringify(now.problem)}`];
    };

    /** To look further than the seeds kept here: `ORDERS_FROM=5000 ORDERS_EACH=60`. */
    const FROM = Number(process.env['ORDERS_FROM'] ?? 0);
    /** A few hundred orders on one engine, a handful on the others: they only have to store the same. */
    const RUNS = engine.name === 'sqlite' ? 6 : 1;
    const EACH = Number(process.env['ORDERS_EACH'] ?? (engine.name === 'sqlite' ? 80 : 8));
    it.each(Array.from({ length: RUNS }, (_, run) => run))('part %i: never more than is owed or was paid, and nothing owed that nobody was told of', async (run) => {
      const found: string[] = [];
      for (let n = 0; n < EACH; n += 1) {
        found.push(...(await order(FROM + 1000 * run + n)));
        await turn();
        if (n < EACH - 1) await w.close();
      }
      expect(found.join('\n'), `${String(found.length)} of ${String(EACH)} orders`).toBe('');
    }, 240_000);

    /** Orders from further on that once went wrong: a sum ticked off while the service named a refund nobody had heard of yet. */
    it('orders that once went wrong', async () => {
      const found: string[] = [];
      for (const [n, seed] of [303041, 305013, 332023, 332054].entries()) {
        if (n > 0) await w.close();
        found.push(...(await order(seed)));
      }
      expect(found.join('\n')).toBe('');
    }, 240_000);
  });
}
