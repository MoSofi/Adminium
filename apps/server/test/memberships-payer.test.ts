// SPDX-License-Identifier: MIT
/**
 * A CHILD'S MEMBERSHIP, PAID FOR BY A GUARDIAN, through the public door on
 * SQLite, Postgres and MySQL.
 *
 * A guardian joins for a child they follow, and for nobody else: not through a
 * link only invited, not for a stranger, not for themself by another's key.
 * The child is the member, the guardian pays, and two children on one plan
 * hold one each. Everything done to it is the guardian's: a teenager signed in
 * reads that they hold it, and every action of theirs is refused, one by one.
 * The guardian keeps their actions when the link ends, and starts nothing
 * more. The cancel page ends what an address pays for, never what it only
 * holds. Erasing either leaves the other's rows.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createPayableSources } from '../src/payments/payables.js';
import { exportMemberships, forgetMemberships } from '../src/memberships/privacy.js';
import { writeDue } from '../src/memberships/link.js';
import { entryOf } from '../src/memberships/settle.js';
import { heldNow, memberOf, payerOf } from '../src/memberships/who.js';
import { LEGS } from './invoicing-install.helpers.js';
import { loseRaceAt } from './lose-race.helpers.js';
import { openFamily, type Family } from './memberships-family.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.9' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const LEGAL = { version: '2027-01', earlyStart: true };
type Line = { id: string; for: string | null; paidByOther: boolean; current: boolean; actions: string[]; service: string | null; priceOffer: unknown; startsAt: string | null; status: string };

describe.each(LEGS)('a membership a guardian pays for — %s', (dialect, available) => {
  let f: Family;
  const s: Record<'gus' | 'ida' | 'sam', string> = {} as never;
  const post = (session: string, path: string, payload: Record<string, unknown>) => f.g.request('POST', `/memberships/${path}`, { payload, session, ...(path === 'start' ? { proof: 'pay-start' as const } : {}) });
  const mine = async (session: string) => ((await f.g.request('GET', '/memberships/mine', { session })).json() as { data: { member: boolean; memberships: Line[] } }).data;
  const join = (session: string, over: Record<string, unknown> = {}) => post(session, 'start', { plan: '7', way: 'trial', legal: LEGAL, ...over });
  const row = async (id: string) => (await f.h.rows(`select * from memberships where id = ${(await f.repo().get(id))!.memberKey!}`))[0]!;

  beforeAll(async () => {
    if (!available) return;
    f = await openFamily(dialect);
    s.gus = await f.g.signIn('gus@example.com');
    s.ida = await f.g.signIn('ida@example.com');
    s.sam = await f.g.signIn('sam@example.com');
  }, 240_000);
  afterAll(async () => {
    if (available) await f.close();
  });

  it.skipIf(!available)('one payer takes so many free trials for others, whatever became of the children', async () => {
    const yes = dialect === 'postgres' ? 'true' : '1';
    await f.h.rows(`insert into customers (id, name, email, minor) values (60, 'Nan Oak', 'nan@example.com', ${dialect === 'postgres' ? 'false' : '0'})`);
    const nan = await f.g.signIn('nan@example.com');
    const said: unknown[] = [];
    for (let i = 1; i <= 7; i += 1) {
      await f.h.rows(`insert into customers (id, name, email, minor) values (${String(60 + i)}, 'Kid ${String(i)}', null, ${yes})`);
      await f.h.rows(`insert into guardian_links (id, guardian_id, child_id, state, guardian_proved_at, office_confirmed_at) values (${String(60 + i)}, 60, ${String(60 + i)}, 'active', '2026-12-01 10:00:00', '2026-12-01 10:00:00')`);
      // The last two at once.
      if (i === 5) continue;
      const res = i === 6 ? await Promise.all([join(nan, { for: '65' }), join(nan, { for: '66' })]) : [await join(nan, { for: String(60 + i) })];
      for (const one of res) said.push(one.statusCode === 200 ? 'trial' : (one.json() as { error: { params?: { reason?: string } } }).error.params?.reason);
      await f.h.rows(`update guardian_links set state = 'ended' where guardian_id = 60`);
    }
    expect(said.slice(0, 4)).toEqual(['trial', 'trial', 'trial', 'trial']);
    expect(said.slice(4, 6).sort()).toEqual(['trial', 'trial-used']);
    expect(said[6]).toBe('trial-used');
    // Nan's own trial is her own.
    expect((await join(nan)).statusCode).toBe(200);
  });

  it.skipIf(!available)('is joined for each child they follow, two on one plan, and never by anybody else', async () => {
    // An invitation is not a link; a stranger, oneself, a key that is none: the same refusal.
    for (const child of ['2', '1', '5', '99', '2 or 1=1']) {
      const res = await join(s.sam, { for: child });
      expect(res.statusCode, `${child} ${res.body}`).toBe(403);
      expect(res.json()).toMatchObject({ error: { code: 'PUBLIC_NOT_GUARDIAN' } });
    }
    // The teenager follows nobody, and the header of a guardian's request opens nothing here.
    expect((await join(s.ida, { for: '2' })).statusCode).toBe(403);
    const header = await f.shop.composed.app.inject({ method: 'GET', url: '/api/v1/public/memberships/mine', remoteAddress: f.g.from(), headers: { ...f.shop.headers(s.gus), 'x-adminium-public-for': '2' } });
    expect(header.statusCode).toBe(404);
    expect(await f.repo().forCustomer(f.name(), '2')).toEqual([]);

    const ids: string[] = [];
    for (const child of ['2', '3']) {
      const res = await join(s.gus, { for: child });
      expect(res.statusCode, res.body).toBe(200);
      ids.push((res.json() as { data: { id: string } }).data.id);
    }
    const [lea, tim] = [(await f.repo().get(ids[0]!))!, (await f.repo().get(ids[1]!))!];
    expect([memberOf(lea), payerOf(lea), memberOf(tim), payerOf(tim)]).toEqual(['2', '1', '3', '1']);
    const stored = await row(lea.id);
    expect([Number(stored['customer_id']), Number(stored['payer_id']), stored['email']]).toEqual([2, 1, 'gus@example.com']);
    // One a child and plan; a trial once for each child, and Gus's own still his.
    expect((await join(s.gus, { for: '2' })).json()).toMatchObject({ error: { params: { reason: 'trial-used' } } });
    const own = await join(s.gus);
    expect(own.statusCode, own.body).toBe(200);
    const ownRow = await row((own.json() as { data: { id: string } }).data.id);
    expect([Number(ownRow['customer_id']), ownRow['payer_id']]).toEqual([1, null]);

    // Held by the child: what a class would be booked on, never the guardian's.
    const held = async (key: string) => (await heldNow(f.h.meta, { table: f.name(), personKey: key, now: Date.now() })).map((one) => one.id);
    expect(await held('2')).toEqual([lea.id]);
    expect(await held('1')).not.toContain(lea.id);
    const list = await mine(s.gus);
    expect(list.memberships.filter((one) => one.for !== null).map((one) => [one.for, one.paidByOther]).sort()).toEqual([['2', false], ['3', false]]);
    expect(list.memberships.find((one) => one.for === '2')!.actions).toContain('cancel');
    expect((await mine(s.sam)).memberships).toEqual([]);
  });

  it.skipIf(!available)('is read by the teenager who holds it, and changed by them in no way at all', async () => {
    const ida = await f.member({ customerKey: '4', payerKey: '1', memberKey: await f.memberRow(4, 1) });
    const version = ida.version;
    await f.repo().offerPrice({ membershipId: ida.id, amount: '35.00', previous: '30.00', currency: 'EUR', movesFrom: ida.paidThrough!, offeredBy: null });
    const hers = await mine(s.ida);
    expect(hers.member).toBe(true);
    expect(hers.memberships).toEqual([expect.objectContaining({ id: ida.id, for: null, paidByOther: true, current: true, actions: [], service: null, priceOffer: null })]);
    for (const [path, more] of [['pay', {}], ['cancel', {}], ['undo-cancel', {}], ['manage', {}], ['change', { plan: '7', when: 'renewal' }], ['preview', { plan: '7' }], ['join', {}], ['withdraw', {}], ['accept-price', {}], ['pause-preview', {}], ['pause', {}], ['resume', {}]] as const) {
      const res = await post(s.ida, path, { id: ida.id, ...more });
      expect(res.statusCode, `${path}: ${res.body}`).toBe(403);
      expect(res.json(), path).toMatchObject({ error: { code: 'PUBLIC_MEMBERSHIP_REFUSED', params: { reason: 'not-payer' } } });
      // To anybody else it does not exist.
      expect((await post(s.sam, path, { id: ida.id, ...more })).statusCode, path).toBe(404);
    }
    expect((await f.repo().get(ida.id))!.version).toBe(version);
    // Hers to use, his to change: the offer waits for him.
    const his = (await mine(s.gus)).memberships.find((one) => one.id === ida.id)!;
    expect(his).toMatchObject({ for: '4', paidByOther: false, priceOffer: { amount: '35.00' } });
    expect((await mine(s.gus)).member, 'his own trial, not hers').toBe(true);
    expect((await post(s.gus, 'cancel', { id: ida.id })).statusCode).toBe(200);
    expect((await post(s.gus, 'undo-cancel', { id: ida.id })).statusCode).toBe(200);
    expect(await f.repo().get(ida.id)).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
  });

  it.skipIf(!available)('is paused by who pays, after reading what the pause would be, with its fee paid first', async () => {
    const ida = (await f.repo().forCustomer(f.name(), '4')).find((one) => one.live)!;
    const his = async () => (await mine(s.gus)).memberships.find((one) => one.id === ida.id)! as Line & { pause: Record<string, unknown> | null };
    expect((await his()).actions).toContain('pause');
    const preview = async (periods?: number) => post(s.gus, 'pause-preview', { id: ida.id, ...(periods === undefined ? {} : { periods }) });
    const told = (await preview(2)).json() as { data: Record<string, unknown> };
    expect(told.data).toMatchObject({ from: new Date(ida.paidThrough!).toISOString(), periods: 2, shortest: 1, longest: 2, left: 1, fee: null, currency: 'EUR', movesTerm: true, termEndsAt: expect.any(String), termEndsAfter: expect.any(String), quote: expect.stringMatching(/^[0-9a-f]{32}$/) });
    expect(Date.parse(told.data['termEndsAfter'] as string)).toBeGreaterThan(Date.parse(told.data['termEndsAt'] as string));
    expect((await preview(3)).json()).toMatchObject({ error: { code: 'PUBLIC_MEMBERSHIP_REFUSED', params: { reason: 'not-now' } } });
    // Half an answer, and another pause's quote.
    expect((await post(s.gus, 'pause', { id: ida.id, periods: 1 })).statusCode).toBe(400);
    expect((await post(s.gus, 'pause', { id: ida.id, periods: 1, quote: told.data['quote'] })).statusCode).toBe(409);
    const made = await post(s.gus, 'pause', { id: ida.id, periods: 2, quote: told.data['quote'] });
    expect(made.statusCode, made.body).toBe(200);
    expect(await his()).toMatchObject({ pause: { state: 'booked', movesTerm: true, fee: null } });
    expect((await his()).actions).toEqual(expect.arrayContaining(['resume', 'cancel']));
    // Ida reads that hers pauses, and still may do nothing.
    expect((await mine(s.ida)).memberships.find((one) => one.id === ida.id)).toMatchObject({ actions: [], pause: { state: 'booked' } });
    const stored = await f.h.rows('select * from pauses order by id');
    expect(stored.map((one) => [one['state'], Number(one['fee']), Number(one['membership_id'])])).toEqual([['booked', 0, Number(ida.memberKey)]]);
    expect((await post(s.gus, 'resume', { id: ida.id })).statusCode).toBe(200);
    expect(await f.repo().get(ida.id)).toMatchObject({ status: 'active', pauseFrom: null, pauseUntil: null, termMovedBy: 0 });
    // With a fee and no payment service on: nothing to pay it with, so it is refused, and waits unpaid.
    await f.h.rows('update membership_plans set pause_fee = 5.00');
    const withFee = (await preview(1)).json() as { data: { quote: string; fee: string } };
    expect(withFee.data.fee).toBe('5.00');
    expect((await post(s.gus, 'pause', { id: ida.id, periods: 1, quote: withFee.data.quote })).statusCode).toBe(503);
    expect(await his()).toMatchObject({ pause: { state: 'unpaid', fee: '5.00' }, actions: expect.arrayContaining(['pay-pause', 'resume']) });
    expect((await f.repo().get(ida.id))!.pauseFrom).toBeNull();
    expect((await post(s.gus, 'resume', { id: ida.id })).statusCode).toBe(200);
    expect((await f.h.rows('select state from pauses order by id')).map((one) => one['state'])).toEqual(['dropped', 'dropped']);
  });

  it.skipIf(!available)('is ended on the cancel page by who pays for it, never by who only holds it', async () => {
    const ida = (await f.repo().forCustomer(f.name(), '4')).find((one) => one.live)!;
    const form = async (payload: Record<string, unknown>) => {
      const res = await f.g.request('POST', '/memberships/cancel-form', { payload, proof: 'claim' });
      expect(res.statusCode, res.body).toBe(202);
      await f.drainForms();
      return (await f.repo().get(ida.id))!;
    };
    expect(await form({ name: 'Ida Berg', email: 'ida@example.com' })).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
    // Gus pays for three: the child's first name tells them apart. His row's own address need not be on it.
    await f.h.rows(`update memberships set email = 'old@example.com' where id = ${ida.memberKey ?? '0'}`);
    expect(await form({ name: 'Gus Berg', email: 'gus@example.com', member: 'Ida' })).toMatchObject({ status: 'cancelling', cancelledBy: 'form' });
  });

  it.skipIf(!available)('stays the guardian’s to end once the link ends, and lets them start nothing more', async () => {
    await f.h.rows(`update guardian_links set state = 'ended', ended_at = '2026-12-20 10:00:00' where id = 2`);
    const tim = (await f.repo().forCustomer(f.name(), '3')).find((one) => one.live)!;
    expect((await mine(s.gus)).memberships.find((one) => one.id === tim.id)!.actions).toContain('cancel');
    const res = await post(s.gus, 'withdraw', { id: tim.id });
    expect(res.statusCode, res.body).toBe(200);
    expect((await f.repo().get(tim.id))!.status).toBe('ended');
    expect((await join(s.gus, { for: '3' })).json()).toMatchObject({ error: { code: 'PUBLIC_NOT_GUARDIAN' } });
  });

  it.skipIf(!available)('a cancel by the member, refused halfway in a race, is finished when they ask again', async () => {
    const one = await f.member({ customerKey: '5', memberKey: await f.memberRow(5, null) });
    const entry = (await entryOf((await f.repo().settingsOfConnection(f.h.connectionId))[0]!))!;
    const deps = { meta: f.h.meta, sources: createPayableSources({ meta: f.h.meta, manager: f.h.manager }) } as never;
    const ahead = await writeDue(deps, entry, one, { kind: 'period', amount: '30.00', startsAt: one.paidThrough!, endsAt: one.paidThrough! + 30 * 86_400_000 }, Date.now());
    const state = async () => (await f.h.rows(`select * from membership_periods where id = ${ahead.periodKey!}`))[0]![entry.periods.state.column];
    const restore = loseRaceAt(dialect, /update\s+\S*membership_periods\S*\s/i, 'race', 0, true);
    let refused;
    try {
      refused = await post(s.sam, 'cancel', { id: one.id });
    } finally {
      restore();
    }
    expect(refused.statusCode, refused.body).toBe(409);
    expect(refused.json()).toMatchObject({ error: { code: 'PUBLIC_SLOT_BUSY', message: expect.stringContaining('Try again') } });
    expect(await state()).toBe(entry.periods.state.due);
    const done = await post(s.sam, 'cancel', { id: one.id });
    expect(done.statusCode, done.body).toBe(200);
    expect(await state()).toBe(entry.periods.state.void);
    expect((await row(one.id))['status']).toBe(entry.member.status.values.cancelling);
    expect((await post(s.sam, 'cancel', { id: one.id })).json()).toMatchObject({ error: { params: { reason: 'not-now' } } });
  });

  it.skipIf(!available)('erased or downloaded for one, leaves the other’s', async () => {
    const people = f.tableId('customers');
    const sources = createPayableSources({ meta: f.h.meta, manager: f.h.manager });
    const deps = { meta: f.h.meta, sources, manager: f.h.manager, subscriptionFor: async () => ({ ok: false as const, code: 'NOT_INSTALLED' as const, message: 'no' }), enqueue: async () => undefined } as never;
    const old = (await f.repo().forCustomer(f.name(), '4')).filter((one) => one.live);
    for (const one of old) await f.repo().move(one.id, one.version, { status: 'ended' });
    const ida = await f.member({ customerKey: '4', payerKey: '1', memberKey: await f.memberRow(4, 1) });
    const idaRows = [{ connectionId: f.h.connectionId, table: people, key: '4' }];
    const hers = await exportMemberships(deps, 'ida@example.com', null, idaRows);
    expect(hers.filter((one) => one['status'] === 'active')).toEqual([expect.objectContaining({ plan: '7', paidBySomebodyElse: true })]);
    expect(JSON.stringify(hers)).not.toMatch(/30\.00|gus@|price|periods/);
    expect((await exportMemberships(deps, 'gus@example.com', null, [])).some((one) => one['paidForSomebodyElse'] === true && one['price'] === '30.00')).toBe(true);
    // A row of another table with the same key is nobody's child.
    expect(await exportMemberships(deps, 'x@example.com', null, [{ connectionId: f.h.connectionId, table: f.tableId('membership_plans'), key: '4' }])).toEqual([]);
    // The child erased: it ends with what was paid; the guardian's address and record stay, and it is not marked forgotten.
    expect(await forgetMemberships(deps, 'ida@example.com', null, idaRows)).toEqual({ kept: 1, emptied: 0 });
    expect(await f.repo().get(ida.id)).toMatchObject({ status: 'cancelling', forgottenAt: null, payerKey: '1' });
    expect((await row(ida.id))['email']).toBe('gus@example.com');
    // Halfway by a lost race the first time, it is finished the second: nothing stays due, here or in the app.
    const entry = (await entryOf((await f.repo().settingsOfConnection(f.h.connectionId))[0]!))!;
    const { state: period } = entry.periods;
    const ahead = await writeDue(deps, entry, (await f.repo().get(ida.id))!, { kind: 'period', amount: '30.00', startsAt: ida.paidThrough!, endsAt: ida.paidThrough! + 30 * 86_400_000 }, Date.now());
    const theirs = async () => (await f.h.rows(`select * from membership_periods where id = ${ahead.periodKey!}`))[0]![period.column];
    expect(await theirs()).toBe(period.due);
    const restore = loseRaceAt(dialect, /update\s+\S*membership_periods\S*\s/i, 'race', 0, true);
    try {
      await expect(forgetMemberships(deps, 'ida@example.com', null, idaRows)).rejects.toThrow();
    } finally {
      restore();
    }
    expect(await theirs()).toBe(period.due);
    expect(await forgetMemberships(deps, 'ida@example.com', null, idaRows)).toEqual({ kept: 1, emptied: 0 });
    expect(await theirs()).toBe(period.void);
    expect((await f.repo().periodsOf(ida.id)).map((one) => one.state)).toEqual(['void']);
    // The guardian erased: the same as anybody's, and the child's own row is not touched.
    expect((await forgetMemberships(deps, 'gus@example.com', null, [{ connectionId: f.h.connectionId, table: people, key: '1' }])).kept).toBeGreaterThan(0);
    expect((await f.repo().get(ida.id))!.forgottenAt).not.toBeNull();
    expect((await f.h.rows('select name from customers where id = 4'))[0]!['name']).toBe('Ida Berg');
  });
});
