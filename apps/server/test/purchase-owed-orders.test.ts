// SPDX-License-Identifier: MIT
/**
 * What is owed back of a purchase withdrawn from, or cancelled for a part of its money (`refundOn.amount`), in whatever
 * order things happen to it, paid with one online payment
 * or two: refunds by hand on either, refusals, refunds that fail days later, disputes, sums ticked off, a server
 * stopped in between. By a fixed seed; the seed and the steps are named where one goes wrong. Three things hold in
 * each: never more is sent than is owed or was paid, nothing is owed at the end that nobody was told of, and the
 * payments together are never marked for more than is owed.
 *
 * A withdrawal says what is owed from then on. A cancelled one says what goes back in all: the app's formula leaves out
 * what its own books say went back before, and what they do not say yet (a refund by hand on its way) counts all the same.
 */
import { compareAmounts, subtractAmounts } from '@adminium/add-on-contracts';
import { validateManifest } from '@adminium/manifest';
import { auditRepo, notificationsRepo, payableProfilesRepo, paymentAttemptsRepo, refundsRepo, rolesRepo, snapshotsRepo, sumAmounts, usersRepo, type PaymentAttempt, type RefundRow } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { createPayableSources } from '../src/payments/payables.js';
import { disputeMoved } from '../src/payments/owed.js';
import { disputeEvent, owedLeft, refundEvent, requestRefund, settleRefund } from '../src/payments/refunds.js';
import { runPaymentWatch } from '../src/payments/watch.js';
import { createRefundMoveWatch, registerAutoRefundHandler } from '../src/payments/refund-moves.js';
import { heardRefundFailed, purchaseRef, registerWithdrawalHandlers, startWithdrawalRefund } from '../src/payments/withdrawals.js';
import { WITHDRAW_MADE } from '../src/payments/withdrawal-begun.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';
import { withdrawShop } from './withdraw-shop.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.4' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const DAY = 86_400_000;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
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
const less = (a: string, b: string): string => subtractAmounts(a, b, 2) ?? '0.00';
const least = (a: string, b: string): string => (compareAmounts(a, b) === 1 ? b : a);
const some = (a: string): boolean => compareAmounts(a, '0') === 1;
const stands = (row: RefundRow): boolean => row.state !== 'failed' && row.state !== 'cancelled';

describe.each(LEGS)('money owed back of a purchase, in any order of events — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let purchasesId: string;
  let withdrawalsId: string;
  let owner = '';
  let clock = Date.now();
  let count = 0;
  const later = (ms: number) => void (clock += ms);

  beforeAll(async () => {
    if (!available) return;
    const parsed = validateManifest(withdrawShop());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    h = await installInvoicing(dialect, withdrawShop());
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    purchasesId = tables.find((one) => one.name === 'purchases')!.id;
    withdrawalsId = tables.find((one) => one.name === 'withdrawals')!.id;
    await mailReady(h.meta);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia Kowalska', 'mia@example.com')`);
    await h.rows(`insert into courses (id, title) values (1, 'Spanish')`);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    const person = await usersRepo(h.meta).create({ email: `any-${dialect}@adminium.test`, name: 'Ivy', status: 'active' });
    await rolesRepo(h.meta).assignToUser(person.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    owner = person.id;
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop?.close();
    await h?.close();
  });

  const paidOnline = async (purchase: number, amount: string, nth: number) => {
    const attempts = paymentAttemptsRepo(h.meta);
    const made = (await attempts.create({ provider: 'stripe', mode: 'live', accountId: null, payable: { kind: 'profile', connectionId: h.connectionId, tableName: purchasesId, rowKey: String(purchase) }, payableLabel: `Purchase ${String(purchase)}`, amount, currency: 'EUR', linkId: null, nonce: `o-${String(purchase)}-${String(nth)}-${dialect}`.padEnd(22, 'x'), createdBy: null }))!;
    for (const [to, patch] of [['open', {}], ['succeeded', { paymentRef: `pi_${made.id}`, takenAmount: amount, takenCurrency: 'EUR' }], ['recording', {}], ['recorded', { recordedKey: `row:x:${String(purchase)}-${String(nth)}` }]] as const) await attempts.move(made.id, to, patch);
    return made.id;
  };

  const order = async (seed: number, purchase: number, kind: 'withdrawn' | 'cancelled' = 'withdrawn'): Promise<string[]> => {
    const roll = dice(seed);
    const pick = <T>(from: readonly T[]): T => from[Math.floor(roll() * from.length)]!;
    const steps: string[] = [];
    const wrong: string[] = [];
    const DUE = pick(['40.00', '20.00', '30.00']);
    const parts = pick([['40.00'], ['25.00', '15.00']]);
    await h.rows(`insert into purchases (id, person_id, course_id, kind, total, balance, status, sessions, sessions_had, kept, refund) values (${String(purchase)}, 1, 1, 'service', 40, 0, 'paid', 4, ${DUE === '40.00' ? '0' : DUE === '20.00' ? '2' : '1'}, ${String(40 - Number(DUE))}, ${DUE})`);
    const ids: string[] = [];
    for (const [nth, amount] of parts.entries()) ids.push(await paidOnline(purchase, amount, nth));
    const paidBy = new Map(ids.map((id, nth) => [id, parts[nth]!]));
    clock = Math.max(clock, Date.now()) + HOUR;
    const books = new Map<string, { amount: string; paymentRef: string; status: string }>();
    const answers: (false | string)[] = [];
    let says = true;
    let byHand = false;
    const queued: { kind: string; payload: Record<string, unknown> }[] = [];
    let since: number | null = null;
    /** Cancelled where the app's books say all of it went back before: nothing is due. */
    let settled = false;
    const counts = (row: RefundRow): boolean => stands(row) && (kind === 'cancelled' || row.source === 'dispute' || row.createdAt >= since!);
    const ticked: { id: string; amount: string; at: number }[] = [];
    const dispute = new Map<string, 'none' | 'open' | 'lost' | 'won' | 'over'>(ids.map((id) => [id, 'none']));
    const taken = new Map<string, string>();
    const charge = async (id: string) => (await paymentAttemptsRepo(h.meta).byId(id))!;
    const rows = async (id?: string) => (await Promise.all((id === undefined ? ids : [id]).map((one) => refundsRepo(h.meta).forAttempt(one)))).flat();
    const holds = async (id: string): Promise<string> => {
      const ref = (await charge(id)).paymentRef;
      const gone = [...books.values()].filter((one) => one.paymentRef === ref && one.status !== 'failed').map((one) => one.amount);
      const bank = (await rows(id)).filter((one) => one.source === 'dispute' && stands(one)).map((one) => one.amount);
      return less(paidBy.get(id)!, sum([...gone, ...bank, ...ticked.filter((one) => one.id === id).map((one) => one.amount)]));
    };
    const sending = async (paymentRef: string, amount: string) => {
      const id = ids.find((one) => `pi_${one}` === paymentRef)!;
      if (since === null) return void wrong.push(`${amount} sent, and nothing is due`);
      if (compareAmounts(amount, await holds(id)) === 1) wrong.push(`${amount} sent, and only ${await holds(id)} is left`);
      const given = (await rows()).filter((one) => counts(one) && one.state !== 'requested').map((one) => one.amount);
      const all = sum([...given, ...ticked.filter((one) => one.at >= since!).map((one) => one.amount), amount]);
      if (compareAmounts(all, DUE) === 1) wrong.push(`${amount} sent: that makes ${all} of ${DUE}`);
      if (dispute.get(id) === 'open') wrong.push(`${amount} sent while the bank decides`);
    };
    const service = {
      refund: async (input: { amount: string; currency: string; paymentRef: string }) => {
        later(1);
        const answer = answers.shift() ?? 'succeeded';
        if (!byHand) await sending(input.paymentRef, input.amount);
        steps.push(`${byHand ? 'staff' : 'ADMINIUM'} ${input.amount} ${String(answer)}`);
        if (answer === false) return { ok: false, code: 'REFUND_REFUSED', message: 'no', providerMessage: 'Not possible for this payment.', retryable: false };
        const ref = `re_${dialect}_${String((count += 1))}`;
        books.set(ref, { amount: input.amount, paymentRef: input.paymentRef, status: answer });
        return { ok: true, ref, status: answer, failureMessage: null, amount: input.amount, currency: input.currency, paymentRef: input.paymentRef, createdAt: null };
      },
      refundStatus: async (ref: string) => ({ ok: true, ref, status: books.get(ref)?.status, failureMessage: null, amount: books.get(ref)?.amount ?? '0', currency: 'EUR', paymentRef: books.get(ref)?.paymentRef ?? 'x', createdAt: null }),
      refundedOf: async (paymentRef: string) => (later(1), says ? { ok: true, amount: sum([...books.values()].filter((one) => one.paymentRef === paymentRef && one.status !== 'failed').map((one) => one.amount)), currency: 'EUR' } : { ok: false, code: 'INVALID_REQUEST', message: 'cannot say', retryable: false }),
    };
    const now = () => clock;
    const notices = { meta: h.meta, now };
    const enqueue = async (job: unknown) => void queued.push(job as never);
    const deps = {
      meta: h.meta, now, notices, enqueue, manager: h.manager,
      sources: createPayableSources({ meta: h.meta, manager: h.manager }),
      viewFor: (id: string) => factsViewFor(h.meta, id),
      zoneOf: async () => 'UTC',
      providerFor: async () => ({ ok: true, key: 'stripe', mode: 'live', provider: service, redirectHosts: [] }),
      onMoneyMoved: async (attempt: PaymentAttempt, failing?: unknown) => {
        if (failing !== undefined) return heardRefundFailed(attempt, failing as never);
        await disputeMoved({ meta: h.meta, notices, now, enqueue } as never, attempt.id);
        return undefined;
      },
    } as never;
    const profiles = payableProfilesRepo(h.meta);
    let profile = (await profiles.byTable(h.connectionId, purchasesId))!;
    const { refundOn: _gone, ...plain } = profile.mapping!;
    await h.meta.db.updateTable('adminium_payable_profiles').set({ mapping: JSON.stringify(kind === 'withdrawn' ? plain : { ...plain, refundOn: { moves: [{ from: ['paid'], to: 'withdrawn', by: ['customer'] }], amount: { column: 'refund' } } }) as never }).where('id', '=', profile.id).execute();
    profile = (await profiles.byTable(h.connectionId, purchasesId))!;
    const start = () => startWithdrawalRefund({ meta: h.meta, now, notices, enqueue } as never, profile, purchaseRef(profile, h.connectionId, purchasesId, String(purchase)), { refund: DUE, since: since! });
    const done = new Set<string>();
    const jobs = async () => {
      const handlers: Record<string, (payload: unknown, ctx: unknown) => Promise<unknown>> = {};
      const registry = { registerJobHandler: (name: string, _schema: unknown, one: never) => void (handlers[name] = one) } as never;
      registerWithdrawalHandlers(registry, deps);
      registerAutoRefundHandler(registry, deps);
      let turns = 0;
      for (let more = true; more; later(1)) {
        more = false;
        if ((turns += 1) > 60) {
          wrong.push(`ENDLESS ${JSON.stringify(queued.map((job) => job.kind))}`);
          break;
        }
        const kept = (await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', 'in', Object.keys(handlers)).orderBy('id').execute()).filter((one) => !done.has(one.id)).map((one) => ({ id: one.id, kind: one.kind, payload: (typeof one.payload === 'string' ? JSON.parse(one.payload) : one.payload) as { attemptId: string } }));
        for (const one of kept) done.add(one.id);
        for (const one of [...kept.filter((job) => ids.includes(job.payload.attemptId)), ...queued.splice(0).filter((job) => ids.includes(String(job.payload['attemptId'])))]) {
          more = true;
          later(1);
          await handlers[one.kind]?.(one.payload, { attempt: 1, maxAttempts: 20 }).catch((error: unknown) => void steps.push(`job threw ${String(error).slice(0, 90)}`));
        }
      }
      await runPaymentWatch({ meta: h.meta, sources: (deps as { sources: never }).sources, serviceKeys: async () => [], now, notices, enqueue } as never);
    };
    let stopped = false;
    let cut = false;
    /** The purchase moves, and a sum of its money goes back: queued, whether the server runs on or stops. */
    const cancel = async () => {
      await h.rows(`update purchases set status = 'withdrawn' where id = ${String(purchase)}`);
      const table = (await factsViewFor(h.meta, h.connectionId))!.table(purchasesId);
      // Most refunds that are done are on the app's books by now, and its formula leaves those out.
      const booked: string[] = [];
      for (const one of (await rows()).filter((row) => row.state === 'succeeded')) {
        const written = roll() < 0.8;
        await h.meta.db.updateTable('adminium_refunds').set({ appliedAt: written ? clock : null } as never).where('id', '=', one.id).execute();
        if (written) booked.push(one.amount);
      }
      const says = less(DUE, sum(booked));
      settled = !some(says);
      if (!settled) since = clock;
      const row = { id: purchase, refund: says };
      await createRefundMoveWatch({ ...(deps as object), warn: (fields: unknown) => void wrong.push(`the watch failed: ${String((fields as { err: unknown }).err)}`) } as never).onRecordEvent({ connectionId: h.connectionId, table, action: 'update', before: { ...row, status: 'paid' }, after: { ...row, status: 'withdrawn' }, origin: 'public' } as never);
      stopped = roll() < 0.4;
      return `${says} of ${DUE}${stopped ? ', stopped' : ''}`;
    };
    const events: Record<string, () => Promise<string | null>> = {
      withdraw: async () => {
        if (since !== null || settled) return null;
        if (kind === 'cancelled') return cancel();
        since = clock;
        await h.rows(`insert into withdrawals (purchase_id, refund, kept, name, email) values (${String(purchase)}, ${DUE}, ${String(40 - Number(DUE))}, 'Mia', 'mia@example.com')`);
        await h.rows(`update purchases set status = 'withdrawn' where id = ${String(purchase)}`);
        const [row] = await h.rows(`select id from withdrawals where purchase_id = ${String(purchase)}`);
        const made = await auditRepo(h.meta).append({ actorKind: 'system', actorId: null, actorLabel: 'Mia', category: 'data', action: WITHDRAW_MADE, connectionId: h.connectionId, entity: { connectionId: h.connectionId, table: withdrawalsId, pk: { id: row!['id'] }, label: '1' } as never, changes: null });
        await h.meta.db.updateTable('adminium_audit_log').set({ createdAt: since }).where('id', '=', (made as unknown as { id: string }).id).execute();
        const how = roll();
        if (how < 0.3) {
          [stopped, cut] = [true, true];
          return `${DUE}, stopped`;
        }
        if (how < 0.45) {
          // Queued by an update ago: each payment's part, and nothing of the withdrawal.
          let rest = DUE;
          for (const [nth, id] of [...ids.entries()].reverse()) {
            const part = least(rest, parts[nth]!);
            if (some(part)) queued.push({ kind: 'payments.withdraw-refund', payload: { attemptId: id, amount: part, key: `withdraw:${id}` } });
            rest = less(rest, part);
          }
          stopped = true;
          return `${DUE}, asked for before an update`;
        }
        await start();
        return DUE;
      },
      refund: async () => {
        const id = pick(ids);
        const now = await charge(id);
        const can = least(less(paidBy.get(id)!, now.refundCommitted), await holds(id));
        if (!some(can)) return null;
        const owed = await owedLeft(h.meta, now);
        const amount = least(pick([owed ?? '7.00', owed ?? '10.00', '3.00', '12.00', can]), can);
        byHand = true;
        const made = await requestRefund(deps, { attemptId: id, amount, reason: 'requested_by_customer', note: null, key: `staff-${id}-${String((count += 1))}`.padEnd(20, 'x'), requestedBy: owner });
        byHand = false;
        return `${String(ids.indexOf(id))}: ${amount}${made.ok ? '' : ` ${made.refusal.code}`}`;
      },
      'a refund fails': async () => {
        const row = (await rows()).find((one) => one.providerRefundId !== null && one.source !== 'dispute' && books.get(one.providerRefundId)?.status === 'pending' && stands(one));
        if (row === undefined) return null;
        books.get(row.providerRefundId!)!.status = 'failed';
        await settleRefund(deps, row.id);
        return `${String(ids.indexOf(row.attemptId!))}: ${row.source} ${row.amount}`;
      },
      'refused next': async () => (answers.length > 0 ? null : (answers.push(false), '')),
      'on its way next': async () => (answers.length > 0 ? null : (answers.push('pending'), '')),
      dispute: async () => {
        const id = pick(ids);
        const was = dispute.get(id)!;
        const next = was === 'none' ? 'open' : was === 'open' ? pick(['lost', 'won'] as const) : was === 'lost' ? 'won' : null;
        if (next === null) return null;
        if (next === 'open') taken.set(id, pick([paidBy.get(id)!, paidBy.get(id)!, '10.00']));
        await disputeEvent(deps, await charge(id), { type: next === 'open' ? 'charge.dispute.created' : 'charge.dispute.closed', occurredAt: clock, dispute: { status: next, amount: taken.get(id)!, currency: 'EUR' } });
        dispute.set(id, was === 'lost' ? 'over' : next);
        return `${String(ids.indexOf(id))}: ${next} ${taken.get(id)!}`;
      },
      'ticked off': async () => {
        const id = pick(ids);
        const now = await charge(id);
        const left = now.problem?.waits === true || dispute.get(id) === 'open' ? null : await owedLeft(h.meta, now);
        if (left === null) return null;
        await paymentAttemptsRepo(h.meta).check(id, owner, 'paid by transfer', clock);
        ticked.push({ id, amount: left, at: clock });
        return `${String(ids.indexOf(id))}: ${left}`;
      },
      'the server runs': async () => {
        stopped = false;
        later(1);
        if (cut) await start();
        cut = false;
        await jobs();
        return '';
      },
    };
    const abroad = async () => {
      const id = pick(ids);
      const can = least(await holds(id), pick(['5.00', '12.00', '40.00']));
      if (!some(can)) return;
      const ref = `re_abroad_${dialect}_${String((count += 1))}`;
      books.set(ref, { amount: can, paymentRef: `pi_${id}`, status: roll() < 0.3 ? 'pending' : 'succeeded' });
      steps.push(`at the service ${String(ids.indexOf(id))}: ${can}`);
      return ref;
    };
    let unheard: string | undefined;
    /** The refund made at the service is heard of here: done, or failed after all. */
    const heard = async (ref: string) => {
      const one = books.get(ref)!;
      if (one.status === 'pending') one.status = roll() < 0.6 ? 'failed' : 'succeeded';
      steps.push(`heard of ${one.amount} ${one.status}`);
      await refundEvent(deps, { provider: 'stripe', mode: 'live', refundRef: ref });
    };
    const draw = [...Object.keys(events), 'refund', 'on its way next', 'a refund fails', 'a refund fails', 'ticked off', 'ticked off', 'dispute'];
    if (kind === 'cancelled' && roll() < 0.5) {
      // Given back by hand first, and mostly still on its way as the purchase is cancelled.
      answers.push(pick(['pending', 'pending', 'succeeded']));
      steps.push('by hand first');
      steps.push(`refund ${String(await events['refund']!())}`);
    }
    const length = 6 + Math.floor(roll() * 9);
    for (let n = 0; n < length; n += 1) {
      const name = n === 1 && roll() < 0.7 ? 'withdraw' : pick(draw);
      later(pick([MINUTE, 20 * MINUTE, 5 * HOUR, DAY, 2 * DAY]));
      if (stopped && name !== 'refund' && name !== 'the server runs') {
        if (unheard === undefined && roll() < 0.3) unheard = await abroad();
        says = roll() < 0.7;
        later(HOUR);
        steps.push(says ? 'up again' : 'up again, the service is away');
        await events['the server runs']!();
        says = true;
        if (unheard !== undefined && roll() < 0.5) {
          await heard(unheard);
          unheard = undefined;
        }
      }
      const at = steps.push(name) - 1;
      const said = await events[name]!();
      if (said === null) steps.splice(at, 1);
      else steps[at] = `${name} ${said}`.trim();
      if (!stopped && roll() < 0.6) await jobs();
    }
    for (const id of ids) {
      if (dispute.get(id) !== 'open') continue;
      later(DAY);
      const next = pick(['lost', 'won'] as const);
      await disputeEvent(deps, await charge(id), { type: 'charge.dispute.closed', occurredAt: clock, dispute: { status: next, amount: taken.get(id)!, currency: 'EUR' } });
      dispute.set(id, next);
      steps.push(`dispute ${String(ids.indexOf(id))}: ${next} ${taken.get(id)!}`);
    }
    if (unheard !== undefined) await heard(unheard);
    for (let n = 0; n < 4; n += 1) {
      await events['the server runs']!();
      later(DAY);
    }
    const lefts = await Promise.all(ids.map(async (id) => (await owedLeft(h.meta, await charge(id))) ?? '0.00'));
    const left = sum(lefts);
    if (since === null) {
      if (some(left)) wrong.push(`${left} is marked owed, and nothing is due`);
    } else {
      const standing = (await rows()).filter(stands);
      const paid = ticked.filter((one) => one.at >= since!).map((one) => one.amount);
      const all = sum([...standing.filter(counts).map((one) => one.amount), ...paid]);
      const room = sum(await Promise.all(ids.map(holds)));
      const missing = least(less(DUE, all), room);
      if (compareAmounts(left, missing) !== 0) wrong.push(`${left} is marked owed, and ${missing} of ${DUE} is missing`);
      /** The newest first. */
      const told = (await notificationsRepo(h.meta).listForUser(owner, { limit: 200 })).filter((one) => String(one.title).includes('refund is owed') && new RegExp(`Purchase ${String(purchase)}(\\D|$)`).test(String(one.body)));
      const named = told.map((note) => Number(/[\d.]+/.exec(String(note.body).split('€')[1] ?? '')?.[0] ?? 0));
      // With one payment the last word on it is what a person goes by; with two, any that named as much.
      for (const one of lefts.filter(some)) if (!(ids.length === 1 ? named.slice(0, 1) : named).some((amount) => amount >= Number(one))) wrong.push(`${one} is owed, and nobody was told: ${told.map((note) => String(note.body)).join(' | ')}`);
    }
    return wrong.length === 0 ? [] : [`seed ${String(seed)} (${parts.join('+')}): ${wrong.join('; ')}\n    ${steps.join(' > ')}\n    ${(await rows()).map((one) => `${String(ids.indexOf(one.attemptId!))}: ${one.source} ${one.amount} ${one.state}`).join(', ')}; marks ${JSON.stringify(await Promise.all(ids.map(async (id) => (await charge(id)).problem)))}`];
  };

  /** To look further than the seeds kept here: `ORDERS_FROM=5000 ORDERS_EACH=60`. */
  const FROM = Number(process.env['ORDERS_FROM'] ?? 0);
  const EACH = Number(process.env['ORDERS_EACH'] ?? (dialect === 'sqlite' ? 60 : 8));
  it.skipIf(!available).each(Array.from({ length: dialect === 'sqlite' ? 5 : 1 }, (_, one) => one))('part %i: never more than is owed or was paid, and marked for what is missing', async (part) => {
    const found: string[] = [];
    for (let n = 0; n < EACH; n += 1) {
      found.push(...(await order(FROM + 1000 * part + n, 1000 + part * 1000 + n)));
      await turn();
    }
    expect(found.join('\n'), `${String(found.length)} of ${String(EACH)} orders`).toBe('');
  }, 240_000);

  it.skipIf(!available).each(Array.from({ length: dialect === 'sqlite' ? 5 : 1 }, (_, one) => one))('part %i, where a move gives back a sum the app worked out: the same holds', async (part) => {
    const found: string[] = [];
    for (let n = 0; n < EACH; n += 1) {
      found.push(...(await order(FROM + 50_000 + 1000 * part + n, 20_000 + part * 1000 + n, 'cancelled')));
      await turn();
    }
    expect(found.join('\n'), `${String(found.length)} of ${String(EACH)} orders`).toBe('');
  }, 240_000);

  /** Orders from further on that once went wrong: a dispute won back on one of two payments, a sum ticked off as the service named less, marks on both payments. */
  it.skipIf(!available)('orders that once went wrong', async () => {
    const found: string[] = [];
    for (const [n, seed] of [363029, 472006, 514055, 541034].entries()) found.push(...(await order(seed, 9000 + n)));
    expect(found.join('\n')).toBe('');
  }, 240_000);
});
