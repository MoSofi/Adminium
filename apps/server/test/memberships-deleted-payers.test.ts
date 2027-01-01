// SPDX-License-Identifier: MIT
/**
 * PEOPLE WHO DELETED THEIR OWN DETAILS AND ARE STILL CHARGED, found once by
 * the hourly run. An older store is built by hand: the membership runs, the
 * person's row is empty, and the audit log holds their delete as the public
 * door wrote it. Each is marked for a person to look at and the payment
 * managers are told how many; nothing is cancelled or given back. Whoever is
 * not certain to be one of them is left: emptied by staff, without an address
 * all along, back with an address, paid for by somebody else, already ending.
 *
 * First over a whole installed app on each database; then over each kind of
 * store Adminium keeps its own records in.
 */
import type { SubscriptionState } from '@adminium/add-on-contracts';
import { auditRepo, membershipsRepo, notificationsRepo, publicEndpointsRepo, rolesRepo, usersRepo, type Membership, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runMembershipsDaily, type MembershipsDailyDeps } from '../src/memberships/daily.js';
import { markDeletedPayers } from '../src/memberships/deleted-payers.js';
import { isCurrent, takesLook } from '../src/memberships/states.js';
import { createPayableSources } from '../src/payments/payables.js';
import { addingFamily, identityOf } from './family-app.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { openFamily, type Family } from './memberships-family.helpers.js';
import { makeWorld, type World } from './memberships-world.helpers.js';
import { META_ENGINES } from './meta-dialects.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.9' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** A payment service that answers what a subscription's state is, and can do nothing else: a cancel or a refund asked of it throws. */
function service() {
  const said = new Map<string, Partial<SubscriptionState> | 'gone'>();
  const away = { on: false };
  const asked: string[] = [];
  const status = async (ref: string) => {
    asked.push(ref);
    const one = said.get(ref);
    if (one === 'gone') return { ok: false, code: 'NOT_FOUND', providerMessage: 'no' };
    return { ok: true, subscriptionRef: ref, status: 'active', cancelAtPeriodEnd: false, cancelAt: null, ...one };
  };
  const subscriptionFor = async (key: string, mode: string) => (away.on ? { ok: false, code: 'NOT_INSTALLED', message: 'no' } : { ok: true, key, mode, provider: { status }, redirectHosts: [] });
  return { said, away, asked, subscriptionFor: subscriptionFor as unknown as MembershipsDailyDeps['subscriptionFor'] };
}

/** The entry a person's own delete left, as the public door writes it. */
const deleteEntry = (meta: MetaDb, connectionId: string, table: string, id: number, ref: string, at: number, column = 'id') =>
  auditRepo(meta).append(
    { actorKind: 'api-key', actorId: null, actorLabel: 'public:key', category: 'data', action: 'public.identity.forgotten', connectionId, entity: { connectionId, table, pk: { [column]: id }, label: String(id) }, changes: { after: { ref, claimed: true } } },
    at,
  );

const undoEntry = (meta: MetaDb, id: string, at: number) =>
  auditRepo(meta).append({ actorKind: 'user', actorId: null, actorLabel: 'Owner', category: 'payments', action: 'payments.membership.undo-cancel', connectionId: null, entity: null, changes: { after: { membership: id } } }, at);

async function managerOf(meta: MetaDb): Promise<string> {
  const person = await usersRepo(meta).create({ email: `mara-${String(Math.random()).slice(2)}@adminium.test`, name: 'Mara', status: 'active' });
  await rolesRepo(meta).assignToUser(person.id, (await rolesRepo(meta).findBySlug('super-admin'))!.id);
  return person.id;
}
const toldOf = async (meta: MetaDb, user: string) => (await notificationsRepo(meta).listForUser(user, { limit: 50 })).map((note) => JSON.stringify(note)).filter((note) => note.includes('deleted their own details') || note.includes('selfDeleted'));

describe.each(LEGS)('people who deleted their details and are still charged — %s', (dialect, available) => {
  let f: Family;
  let manager: string;
  let pay: ReturnType<typeof service>;
  let clock = 0;
  let identity: string;
  beforeEach(async () => {
    if (!available) return;
    f = await openFamily(dialect, (doc) => {
      addingFamily(doc);
      identityOf(doc)['forget'] = { columns: ['name', 'email', 'born_on'] };
    });
    await f.h.rows('update membership_plans set minimum_periods = null where id = 7');
    const no = dialect === 'postgres' ? 'false' : '0';
    await f.h.rows(`insert into customers (id, name, email, minor) values ${Array.from({ length: 14 }, (_, n) => `(${String(n + 10)}, 'P${String(n + 10)}', 'p${String(n + 10)}@example.com', ${no})`).join(', ')}`);
    manager = await managerOf(f.h.meta);
    pay = service();
    clock = Date.now() + HOUR;
    identity = '';
    for (const one of await publicEndpointsRepo(f.h.meta).listByConnection(f.h.connectionId)) if (JSON.stringify(one.definition).includes('email-link') && JSON.stringify(one.definition).includes('forget')) identity = one.ref;
    expect(identity).not.toBe('');
  }, 240_000);
  afterEach(async () => {
    if (available) await f.close();
  });

  const deps = (): MembershipsDailyDeps =>
    ({ meta: f.h.meta, sources: createPayableSources({ meta: f.h.meta, manager: f.h.manager }), writes: {}, subscriptionFor: pay.subscriptionFor, enqueue: async () => undefined, now: () => clock }) as unknown as MembershipsDailyDeps;
  const get = async (one: Membership) => (await f.repo().get(one.id))!;
  /** A membership a payment service charges, renewing in twenty days. */
  const charged = async (customer: number, payer: number | null = null, over: Record<string, unknown> = {}) => {
    const made = await f.member({ customerKey: String(customer), ...(payer === null ? {} : { payerKey: String(payer) }), memberKey: await f.memberRow(customer, payer), way: 'provider', provider: 'demo', ...over } as never);
    return (await f.repo().move(made.id, made.version, { subscriptionRef: `sub_${made.id}` }))!;
  };
  const empty = (id: number) => f.h.rows(`update customers set name = null, email = null, born_on = null where id = ${String(id)}`);
  /** What an older version left of a person who deleted their details. */
  const deleted = async (id: number, at = Date.now() + 60_000) => {
    await empty(id);
    await deleteEntry(f.h.meta, f.h.connectionId, f.tableId('customers'), id, identity, at);
  };

  it.skipIf(!available)('are marked, their own membership and a child’s, and nothing is cancelled or given back', async () => {
    // Sam, through the door itself: let through while theirs was ending, then running again as it did before.
    const own = await charged(5);
    const ending = (await f.repo().move(own.id, own.version, { cancelAtPeriodEnd: true, status: 'cancelling', renewsOn: null }))!;
    const sam = await f.g.signIn('sam@example.com');
    expect((await f.g.request('DELETE', '/account', { session: sam })).statusCode).toBe(200);
    await f.repo().move(ending.id, ending.version, { cancelAtPeriodEnd: false, status: 'active', renewsOn: own.paidThrough });
    // Gus, who pays for Lea; and one whose card failed, one paused.
    const childs = await charged(2, 1);
    await deleted(1);
    const failing = await charged(10);
    await f.repo().move(failing.id, failing.version, { status: 'past_due', rule: 'grace', graceEndsAt: Date.now() + 5 * DAY });
    await deleted(10);
    pay.said.set(`sub_${failing.id}`, { status: 'past_due' });
    const paused = await charged(11);
    await f.repo().move(paused.id, paused.version, { status: 'paused' });
    await deleted(11);
    pay.said.set(`sub_${paused.id}`, { status: 'paused' });

    expect(await runMembershipsDaily(deps(), f.h.connectionId)).toMatchObject({ marked: 4, failed: 0 });
    for (const [one, status] of [[own, 'active'], [childs, 'active'], [failing, 'past_due'], [paused, 'paused']] as const) {
      expect(await get(one)).toMatchObject({ needsLook: true, needsLookReason: 'selfDeleted', status, cancelAtPeriodEnd: false, endsOn: null });
    }
    // A child whose guardian deleted their details keeps the access that is paid for.
    expect(isCurrent(await get(childs), clock)).toBe(true);
    const notes = await toldOf(f.h.meta, manager);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain('4');
    expect(notes[0]).not.toMatch(/example\.com/);

    // Once: one more in the same state is not looked for again.
    const later = await charged(12);
    await deleted(12);
    clock += 30 * HOUR;
    expect(await markDeletedPayers(deps(), f.h.connectionId)).toBeNull();
    expect(await runMembershipsDaily(deps(), f.h.connectionId)).toMatchObject({ marked: 0 });
    expect(await get(later)).toMatchObject({ needsLook: false });
    expect(await toldOf(f.h.meta, manager)).toHaveLength(1);
  });

  it.skipIf(!available)('are told apart from everybody else', async () => {
    const left: [string, Membership, Record<string, unknown>?][] = [];
    // Emptied by staff: no delete of their own, whatever the row looks like.
    left.push(['emptied by staff', await charged(10)]);
    await empty(10);
    const erased = await charged(11);
    left.push(['erased by staff, cancelled', (await f.repo().move(erased.id, erased.version, { cancelAtPeriodEnd: true, status: 'cancelling', forgottenAt: Date.now() }))!]);
    await empty(11);
    // Never gave an address.
    await f.h.rows('update customers set email = null where id = 12');
    left.push(['no address all along', await charged(12)]);
    // Deleted their own details, and nothing charges them for it.
    left.push(['a test', await charged(13, null, { mode: 'test' })]);
    const over = await charged(21);
    left.push(['ended', (await f.repo().move(over.id, over.version, { status: 'ended' }))!]);
    const cancelled = await charged(22);
    left.push(['cancelled', (await f.repo().move(cancelled.id, cancelled.version, { cancelAtPeriodEnd: true, status: 'cancelling' }))!]);
    left.push(['a pay link', await f.member({ customerKey: '14', memberKey: await f.memberRow(14, null) } as never)]);
    left.push(['a trial without a card', await f.member({ customerKey: '15', way: 'trial', status: 'trialing', memberKey: await f.memberRow(15, null) } as never)]);
    const until = await charged(16);
    left.push(['ending on a later day', (await f.repo().move(until.id, until.version, { endsOn: Date.now() + 90 * DAY }))!]);
    // Somebody else pays, who is still there.
    left.push(['paid by somebody else', await charged(17, 18)]);
    // Ended at the service, or set to end there.
    const gone = await charged(19);
    pay.said.set(`sub_${gone.id}`, 'gone');
    left.push(['gone at the service', gone]);
    const set = await charged(20);
    pay.said.set(`sub_${set.id}`, { cancelAtPeriodEnd: true });
    left.push(['ending at the service', set]);
    for (const id of [13, 14, 15, 16, 17, 19, 20, 21, 22]) await deleted(id);
    expect(await markDeletedPayers(deps(), f.h.connectionId)).toEqual({ marked: 0, unsure: 0, away: 0 });
    for (const [why, one] of left) expect(await get(one), why).toEqual(one);
    expect(await toldOf(f.h.meta, manager)).toEqual([]);
  });

  it.skipIf(!available)('are left where it is not certain', async () => {
    const back = await charged(10);
    await deleted(10);
    await f.h.rows("update customers set email = 'back@example.com' where id = 10");
    const since = await charged(11);
    await deleted(11, Date.now() - DAY);
    const kept = await charged(12);
    await deleted(12);
    await undoEntry(f.h.meta, kept.id, Date.now() + 2 * 60_000);
    // The same row key on another connection, on another table, and by an identity that is there no more.
    const elsewhere = await charged(13);
    await empty(13);
    await deleteEntry(f.h.meta, 'con_other', f.tableId('customers'), 13, identity, Date.now() + 60_000);
    await deleteEntry(f.h.meta, f.h.connectionId, f.tableId('memberships'), 13, identity, Date.now() + 60_000);
    const unnamed = await charged(14);
    await empty(14);
    await deleteEntry(f.h.meta, f.h.connectionId, f.tableId('customers'), 14, 'no-such-identity', Date.now() + 60_000);
    // Held for a reason that takes the access: that reason stands.
    const held = await charged(15);
    const holding = (await f.repo().move(held.id, held.version, { needsLook: true, needsLookReason: 'discounted' }))!;
    await deleted(15);
    expect(await markDeletedPayers(deps(), f.h.connectionId)).toEqual({ marked: 0, unsure: 4, away: 0 });
    for (const one of [back, since, kept, elsewhere, unnamed, holding]) expect(await get(one)).toEqual(one);
    expect(await toldOf(f.h.meta, manager)).toEqual([]);
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`people who deleted their details, in Adminium's own store [${engine.name}]`, () => {
    let w: World;
    let pay: ReturnType<typeof service>;
    const people = new Map<string, string | null>();
    const T0 = Date.UTC(2026, 11, 10, 9);
    beforeEach(async () => {
      w = await makeWorld(engine, { at: T0 });
      pay = service();
      people.clear();
      await publicEndpointsRepo(w.meta).create({ connectionId: w.connectionId, name: 'Me', ref: 'me', origin: 'custom', definition: JSON.stringify({ path: '/me', source: 'customers', methods: ['GET'], select: ['id'], pagination: { default_limit: 1, max_limit: 1, order: 'id.asc' }, auth: { role: 'anon' }, rate_limit: { requests: 30, window: '1m' }, response: { shape: 'object', envelope: 'data' }, identity: { strategy: 'email-link', match: ['id'], column: 'id', email: 'email' } }) } as never);
    });
    afterEach(async () => {
      await w.close();
    });
    const deps = () => {
      const base = w.deps();
      const customers = { id: 'customers', name: 'customers', primaryKey: ['id'], columns: new Map() };
      const view = {
        model: { relations: [{ through: null, from: { tableId: w.mapping.members, columns: [w.mapping.member.customer] }, to: { tableId: 'customers', columns: ['id'] } }] },
        table: () => customers,
      };
      const sources = {
        table: async (connectionId: string, name: string) => {
          if (name === 'customers') return { table: customers, target: { connectionId, view, table: customers } };
          const found = await base.sources.table(connectionId, name);
          return found === null ? null : { ...found, target: { ...found.target, view } };
        },
        connectionCurrency: async () => null,
        readRow: async (connectionId: string, name: string, key: string) => (name === 'customers' ? (people.has(key) ? { id: Number(key), email: people.get(key) } : null) : base.sources.readRow(connectionId, name, key)),
      };
      return { ...base, sources, subscriptionFor: pay.subscriptionFor } as unknown as MembershipsDailyDeps;
    };
    const charged = async (customerKey: string, over: Record<string, unknown> = {}) => {
      const made = await membershipsRepo(w.meta).start({ ...w.table(), customerKey, way: 'provider', provider: 'demo', mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active', slotPerPlan: true, ...over } as never, T0);
      if (!made.ok) throw new Error('slot taken');
      return (await w.repo().move(made.membership.id, made.membership.version, { subscriptionRef: `sub_${made.membership.id}`, paidThrough: T0 + 20 * DAY }, T0))!;
    };

    it('are marked once, after a service that was away answers, and counted for the managers', async () => {
      const manager = await managerOf(w.meta);
      const own = await charged('1');
      const childs = await charged('3', { payerKey: '1' });
      const marked = await charged('4');
      await w.repo().move(marked.id, marked.version, { needsLook: true, needsLookReason: 'periodCount' }, T0);
      const stays = await charged('5');
      const back = await charged('6');
      for (const key of ['1', '4']) people.set(key, null);
      people.set('5', null);
      people.set('6', 'six@example.com');
      for (const id of [1, 4, 6]) await deleteEntry(w.meta, w.connectionId, 'customers', id, 'me', T0 + HOUR);
      w.clock.now = T0 + DAY;
      pay.away.on = true;
      expect(await markDeletedPayers(deps(), w.connectionId)).toEqual({ marked: 0, unsure: 1, away: 3 });
      pay.away.on = false;
      expect(await markDeletedPayers(deps(), w.connectionId), 'asked again after some hours, not every run').toBeNull();
      w.clock.now += 7 * HOUR;
      expect(await markDeletedPayers(deps(), w.connectionId)).toEqual({ marked: 3, unsure: 1, away: 0 });
      for (const one of [own, childs, marked]) expect(await w.get(one.id)).toMatchObject({ needsLook: true, needsLookReason: 'selfDeleted', status: 'active' });
      for (const one of [stays, back]) expect(await w.get(one.id)).toMatchObject({ needsLook: false });
      expect(pay.asked).not.toContain(`sub_${stays.id}`);
      const notes = await toldOf(w.meta, manager);
      expect(notes).toHaveLength(1);
      expect(notes[0]).toContain('3');
      w.clock.now += 7 * HOUR;
      expect(await markDeletedPayers(deps(), w.connectionId), 'once').toBeNull();
    });
  });
}

describe('the mark of a person who cannot cancel any more', () => {
  it('stands until one that holds the access takes its place', () => {
    const marked = { needsLook: true, needsLookReason: 'selfDeleted' };
    expect(takesLook(marked, 'price')).toBe(false);
    expect(takesLook(marked, 'selfDeleted')).toBe(false);
    expect(takesLook(marked, 'discounted')).toBe(true);
    // So does money that a person still has to give back.
    expect(takesLook({ needsLook: true, needsLookReason: 'secondKept' }, 'price')).toBe(false);
    expect(takesLook({ needsLook: true, needsLookReason: 'secondWaits' }, 'secondKept')).toBe(true);
    expect(takesLook({ needsLook: true, needsLookReason: 'price' }, 'amount')).toBe(true);
    expect(takesLook({ needsLook: true, needsLookReason: 'price' }, 'price')).toBe(false);
    expect(takesLook({ needsLook: false, needsLookReason: null }, 'price')).toBe(true);
  });
});
