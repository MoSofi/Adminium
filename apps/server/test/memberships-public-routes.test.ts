// SPDX-License-Identifier: MIT
/**
 * THE PUBLIC MEMBERSHIP ROUTES, through the public door, on SQLite, Postgres
 * and MySQL, with a studio app installed whose memberships are switched on
 * and no payment service live.
 *
 * `available` answers the active plans the key reads, read from the app's
 * own table in the connection's currency, and every way `false` while no
 * live service is on. `start` owes a proof and a session that proved the
 * mailbox; a plan the key does not read is the 404 a missing one is; with
 * no service it is refused `service-away`, and nothing is left. `mine`
 * answers only to a proved session, and says plainly when the person holds
 * nothing. An action on a membership that is not theirs is the one 404. A
 * dearer price offered is shown with its yes, and accepted signed in.
 * Nothing of a payment service is ever in an answer.
 */
import { validateManifest, type AppManifest } from '@adminium/manifest';
import { membershipsRepo, payableProfilesRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { app as studio } from '../../../packages/manifest/test/memberships-fixture.js';
import { installMemberships } from '../src/memberships/install.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.13' }));

const REFS = ['customers', 'membership_plans', 'memberships', 'membership_periods', 'payments'] as const;

type Doc = Record<string, unknown>;

function manifest(): Doc {
  const doc = studio();
  doc['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  doc['publicAccess'] = [
    { table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
    { table: 'membership_plans', methods: ['GET'], select: ['id', 'name', 'price', 'period', 'period_count', 'trial_days', 'active', 'joining_fee', 'max_periods', 'minimum_periods'] },
  ];
  return doc;
}

describe.each(LEGS)('the public membership routes — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let mia: string;
  let tableId: (ref: string) => string;

  beforeAll(async () => {
    if (!available) return;
    // The app goes in without the word, which this server does not install yet; its memberships are set up as the install will.
    const { memberships: _word, ...plain } = manifest();
    h = await installInvoicing(dialect, plain);
    const parsed = validateManifest(manifest());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    tableId = (ref) => tables.find((one) => one.name === ref)?.id ?? ref;
    await installMemberships({ meta: h.meta, manifest: parsed.manifest as AppManifest, connectionId: h.connectionId, realId: (ref) => ((REFS as readonly string[]).includes(ref) ? tableId(ref) : null), payables: { written: ['payable:membership_periods'], skipped: [] }, at: Date.now() });
    await mailReady(h.meta);
    await h.meta.db.updateTable('adminium_connections').set({ currency: 'EUR' }).where('id', '=', h.connectionId).execute();
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com')`);
    await h.rows(
      `insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods) values (7, 'Monthly', 30.00, 'month', 1, 14, ${dialect === 'postgres' ? 'true' : '1'}, null, null, null), (8, 'Old', 20.00, 'month', 1, null, ${dialect === 'postgres' ? 'false' : '0'}, null, null, null)`,
    );
    const [settings] = await membershipsRepo(h.meta).settingsOfApp(h.connectionId, 'studio');
    await membershipsRepo(h.meta).changeSettings(settings!.id, settings!.version, { enabled: true, trialsOn: true, ways: ['provider', 'link'] }, null);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    mia = await g.signIn('mia@example.com');
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  it.skipIf(!available)('answers the active plans the key reads, and no way open while no service is live', async () => {
    const res = await g.request('GET', '/memberships/available');
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({
      data: {
        // The app asks for nothing before somebody joins.
        admitted: null,
        plans: [{ key: '7', name: 'Monthly', amount: '30.00', currency: 'EUR', period: 'month', periodCount: 1, trialDays: 14, joiningFee: null, minimumPeriods: null, noticeMonths: null, maxPeriods: null, maxQuantity: 1, minimumTotal: '30.00', reminderDays: 7 }],
        // No shop country and no setting: the UK subscription rules do not apply.
        ukRules: false,
        ways: { provider: false, trial: false, trialWithCard: false, link: false, trialCredits: false },
      },
    });
    const other = await g.request('GET', '/memberships/available?members=nobody');
    expect(other.statusCode, other.body).toBe(404);
  });

  it.skipIf(!available)('owes a proof and a proved session to start, and starts nothing without a service', async () => {
    const payload = { plan: '7', way: 'provider', legal: { version: '2026-11', earlyStart: false } };
    const unproved = await g.request('POST', '/memberships/start', { payload, session: mia });
    expect(unproved.statusCode, unproved.body).toBe(403);
    expect(unproved.json()).toMatchObject({ error: { code: 'PUBLIC_PROOF_REQUIRED' } });
    const stranger = await g.request('POST', '/memberships/start', { payload, proof: 'pay-start' });
    expect(stranger.statusCode, stranger.body).toBe(404);
    // A plan that is not there, and one the person did not accept the terms for.
    const missing = await g.request('POST', '/memberships/start', { payload: { ...payload, plan: '99' }, session: mia, proof: 'pay-start' });
    expect(missing.statusCode, missing.body).toBe(404);
    const noTerms = await g.request('POST', '/memberships/start', { payload: { plan: '7', way: 'provider' }, session: mia, proof: 'pay-start' });
    expect(noTerms.statusCode, noTerms.body).toBe(400);
    const away = await g.request('POST', '/memberships/start', { payload, session: mia, proof: 'pay-start' });
    expect(away.statusCode, away.body).toBe(503);
    expect(away.json()).toMatchObject({ error: { code: 'PUBLIC_MEMBERSHIP_REFUSED', params: { reason: 'service-away' } } });
    const trial = await g.request('POST', '/memberships/start', { payload: { ...payload, way: 'link' }, session: mia, proof: 'pay-start' });
    expect(trial.statusCode, trial.body).toBe(503);
    // Nothing is left behind holding the slot.
    const live = (await membershipsRepo(h.meta).forCustomer({ connectionId: h.connectionId, appKey: 'studio', membersTable: tableId('memberships') }, '1')).filter((one) => one.live);
    expect(live).toEqual([]);
  });

  it.skipIf(!available)('answers what a proved person holds, and only to them', async () => {
    const stranger = await g.request('GET', '/memberships/mine');
    expect(stranger.statusCode, stranger.body).toBe(404);
    const mine = await g.request('GET', '/memberships/mine', { session: mia });
    expect(mine.statusCode, mine.body).toBe(200);
    expect(mine.json()).toEqual({ data: { member: false, memberships: [] } });
  });

  it.skipIf(!available)("answers one 404 for a membership that is not the person's", async () => {
    const repo = membershipsRepo(h.meta);
    const started = await repo.start({ connectionId: h.connectionId, appKey: 'studio', membersTable: tableId('memberships'), customerKey: '2', way: 'trial', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'trialing', trialEndsAt: Date.now() + 86_400_000 });
    if (!started.ok) throw new Error('slot taken');
    for (const path of ['cancel', 'undo-cancel', 'manage', 'join', 'withdraw', 'accept-price']) {
      const res = await g.request('POST', `/memberships/${path}`, { payload: { id: started.membership.id }, session: mia });
      expect(res.statusCode, `${path}: ${res.body}`).toBe(404);
    }
    const change = await g.request('POST', '/memberships/change', { payload: { id: started.membership.id, plan: '7', when: 'renewal' }, session: mia });
    expect(change.statusCode, change.body).toBe(404);
    expect((await repo.get(started.membership.id))!.status).toBe('trialing');
  });
  it.skipIf(!available)('previews what an upgrade at once charges now, to its member only, and only when it is one', async () => {
    const repo = membershipsRepo(h.meta);
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods) values (9, 'Unlimited', 60.00, 'month', 1, null, ${dialect === 'postgres' ? 'true' : '1'}, null, null, null), (10, 'Yearly', 300.00, 'year', 1, null, ${dialect === 'postgres' ? 'true' : '1'}, null, null, null)`);
    const at = Date.now();
    const started = await repo.start({ connectionId: h.connectionId, appKey: 'studio', membersTable: tableId('memberships'), customerKey: '1', way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
    if (!started.ok) throw new Error('slot taken');
    const day = 86_400_000;
    await repo.addPeriod({ membershipId: started.membership.id, kind: 'period', attemptId: null, providerRef: null, periodKey: null, amount: '30.00', currency: 'EUR', startsAt: at - 10 * day, endsAt: at + 20 * day, state: 'paid' });
    const [settings] = await repo.settingsOfApp(h.connectionId, 'studio');
    const off = await g.request('POST', '/memberships/preview', { payload: { id: started.membership.id, plan: '9' }, session: mia });
    expect(off.statusCode, off.body).toBe(409);
    expect(off.json()).toMatchObject({ error: { code: 'PUBLIC_MEMBERSHIP_REFUSED', params: { reason: 'not-an-upgrade' } } });
    await repo.changeSettings(settings!.id, settings!.version, { upgradesAtOnce: true }, null);
    const told = await g.request('POST', '/memberships/preview', { payload: { id: started.membership.id, plan: '9' }, session: mia });
    expect(told.statusCode, told.body).toBe(200);
    const data = (told.json() as { data: { amount: string; currency: string; until: string; then: string } }).data;
    // Two thirds of the period are left: two thirds of the 30.00 between them, rounded down.
    expect(Number(data.amount)).toBeGreaterThan(19.97);
    expect(Number(data.amount)).toBeLessThanOrEqual(20);
    expect(data).toMatchObject({ currency: 'EUR', then: '60.00', until: new Date(at + 20 * day).toISOString() });
    // Another period, a cheaper plan, the same plan: no upgrade at once. A stranger reads nothing.
    for (const [plan, reason] of [['10', 'not-an-upgrade'], ['8', 'not-now'], ['7', 'same-plan']] as const) {
      const res = await g.request('POST', '/memberships/preview', { payload: { id: started.membership.id, plan }, session: mia });
      expect(res.json(), plan).toMatchObject({ error: { params: { reason } } });
    }
    const stranger = await g.request('POST', '/memberships/preview', { payload: { id: started.membership.id, plan: '9' } });
    expect(stranger.statusCode, stranger.body).toBe(404);
    // Nothing moved: the preview writes nothing of the member's.
    expect(await repo.get(started.membership.id)).toMatchObject({ planKey: '7', nextPlanKey: null, version: started.membership.version });
    expect((await repo.periodsOf(started.membership.id)).length).toBe(1);
    await repo.move(started.membership.id, started.membership.version, { status: 'ended' });
    const now = (await repo.settingsOfApp(h.connectionId, 'studio'))[0]!;
    await repo.changeSettings(now.id, now.version, { upgradesAtOnce: false }, null);
  });

  it.skipIf(!available)('shows a dearer price offered with its yes, and moves it once the member accepts', async () => {
    const repo = membershipsRepo(h.meta);
    const day = 86_400_000;
    const started = await repo.start({ connectionId: h.connectionId, appKey: 'studio', membersTable: tableId('memberships'), customerKey: '1', way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '25.00', currency: 'EUR', quantity: 1, status: 'active' });
    if (!started.ok) throw new Error('slot taken');
    const renewal = Date.now() + 40 * day;
    const held = (await repo.move(started.membership.id, started.membership.version, { paidThrough: renewal, renewsOn: renewal }))!;
    await repo.offerPrice({ membershipId: held.id, amount: '30.00', previous: '25.00', currency: 'EUR', movesFrom: renewal, offeredBy: null });
    const mine = await g.request('GET', '/memberships/mine', { session: mia });
    const line = (mine.json() as { data: { memberships: { id: string; actions: string[]; priceOffer: unknown; coolingOffUntil: unknown }[] } }).data.memberships.find((one) => one.id === held.id)!;
    expect(line).toMatchObject({ priceOffer: { amount: '30.00', previous: '25.00', currency: 'EUR', from: new Date(renewal).toISOString() }, coolingOffUntil: null });
    expect(line.actions).toContain('accept-price');
    const yes = await g.request('POST', '/memberships/accept-price', { payload: { id: held.id }, session: mia });
    expect(yes.statusCode, yes.body).toBe(200);
    expect((await repo.get(held.id))!.priceMoveFrom).toBe(renewal);
    const again = await g.request('POST', '/memberships/accept-price', { payload: { id: held.id }, session: mia });
    expect(again.statusCode, again.body).toBe(409);
    const after = (await g.request('GET', '/memberships/mine', { session: mia })).json() as { data: { memberships: { id: string; actions: string[]; priceOffer: unknown }[] } };
    expect(after.data.memberships.find((one) => one.id === held.id)).toMatchObject({ priceOffer: null });
    await repo.move(held.id, (await repo.get(held.id))!.version, { status: 'ended' });
  });

  it.skipIf(!available)('offers a withdrawal after the business ended it, until the 14 days are over, and says what still comes back', async () => {
    const repo = membershipsRepo(h.meta);
    const day = 86_400_000;
    const at = Date.now();
    const ended = async (joinedAt: number, paid: boolean, earlyStart = false) => {
      const started = await repo.start({ connectionId: h.connectionId, appKey: 'studio', membersTable: tableId('memberships'), customerKey: '1', way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active', earlyStart } as never, joinedAt);
      if (!started.ok) throw new Error('slot taken');
      await repo.addPeriod({ membershipId: started.membership.id, kind: 'period', attemptId: null, providerRef: null, periodKey: null, amount: '30.00', currency: 'EUR', startsAt: joinedAt, endsAt: joinedAt + 2 * day, state: paid ? 'paid' : 'void' }, joinedAt);
      await repo.move(started.membership.id, started.membership.version, { status: 'ended' }, joinedAt + 2 * day);
      return started.membership.id;
    };
    const [paid, used, unpaid, old] = [await ended(at - 5 * day, true), await ended(at - 6 * day, true, true), await ended(at - 7 * day, false), await ended(at - 15 * day, true)];
    const offered = async () => {
      const { data } = (await g.request('GET', '/memberships/mine', { session: mia })).json() as { data: { memberships: { id: string; actions: string[] }[] } };
      return [paid, used, unpaid, old].map((id) => data.memberships.find((one) => one.id === id)!.actions);
    };
    expect(await offered()).toEqual([['withdraw'], ['withdraw'], [], []]);
    const press = (id: string, session = mia) => g.request('POST', '/memberships/withdraw', { payload: { id }, session });
    const first = await press(paid);
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json()).toEqual({ data: { done: true, url: null, refund: '30.00', pending: false } });
    expect((await press(used)).json()).toEqual({ data: { done: true, url: null, refund: null, pending: false } });
    const late = await press(old);
    expect(late.statusCode, late.body).toBe(409);
    expect(late.json()).toMatchObject({ error: { params: { reason: 'not-now' } } });
    expect(await offered()).toEqual([[], [], [], []]);
    // Another action answers no sum.
    expect((await repo.get(old))!.withdrawal).toBeNull();
  });

  it.skipIf(!available)("starts no sign-up while the app's payments are switched off, a no-card trial neither", async () => {
    const repo = membershipsRepo(h.meta);
    const [settings] = await repo.settingsOfApp(h.connectionId, 'studio');
    await repo.changeSettings(settings!.id, settings!.version, { trialsOn: true, trialsNeedCard: false }, null);
    const profiles = payableProfilesRepo(h.meta);
    const periods = (await profiles.byTable(h.connectionId, tableId('membership_periods')))!;
    const payload = { plan: '7', way: 'trial', legal: { version: '2026-11', earlyStart: false } };
    await profiles.update(periods.id, { enabled: false });
    const off = await g.request('POST', '/memberships/start', { payload, session: mia, proof: 'pay-start' });
    expect(off.statusCode, off.body).toBe(503);
    expect(off.json()).toMatchObject({ error: { code: 'PUBLIC_MEMBERSHIP_REFUSED', params: { reason: 'service-away' } } });
    await profiles.update(periods.id, { enabled: true });
    const on = await g.request('POST', '/memberships/start', { payload, session: mia, proof: 'pay-start' });
    expect(on.statusCode, on.body).toBe(200);
    expect(on.json()).toMatchObject({ data: { next: 'trialing' } });
    // Switched off again, the trial goes on: what a person holds is never taken by the switch.
    await profiles.update(periods.id, { enabled: false });
    const mine = await g.request('GET', '/memberships/mine', { session: mia });
    expect(mine.json()).toMatchObject({ data: { member: true } });
    // A no-card trial: no service charges it, no grace, no pause; a cancel now takes effect when the trial ends.
    const trial = mine.json().data.memberships[0];
    expect(trial).toMatchObject({ way: 'trial', service: null, graceEndsAt: null, pausesAt: null, startedAt: expect.any(String) });
    expect(trial.actions).toContain('cancel');
    expect(trial.cancelTakesAt).toBeNull();
    const held = (await repo.forCustomer({ connectionId: h.connectionId, appKey: 'studio', membersTable: tableId('memberships') }, '1')).filter((one) => one.live);
    for (const one of held) await repo.move(one.id, one.version, { status: 'ended' });
  });
});
