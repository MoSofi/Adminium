// SPDX-License-Identifier: MIT
/**
 * WHO MAY DO WHAT TO A MEMBERSHIP, through the staff routes.
 *
 * The front desk's right on the install's members (with a read of the member
 * table) opens the member panel and pause, resume, cancel at the end; never
 * cancel now, a price move, or the admin's settings. A payment manager does
 * everything; a person with neither sees no membership; an API key changes
 * nothing. Switching on is refused while the operator has payments off.
 *
 * A cancellation by letter is recorded by the front desk too. A serious
 * reason is read and decided by an owner only; another payment manager sees
 * that one waits. A dearer price where it needs the member's yes is offered,
 * not moved.
 */
import BetterSqlite3 from 'better-sqlite3';
import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { sql } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { membershipEntrySchema } from '@adminium/manifest';
import { connectionsRepo, createSqliteMetaDb, firstRun, membershipsRepo, permissionsRepo, rolesRepo, usersRepo, type Membership, type MetaDb, type User } from '@adminium/meta';

import { entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { errorEnvelope } from '../src/errors.js';
import { rbacPlugin } from '../src/plugins/rbac.js';
import { appMembershipsPermission, matrixRowsFromGrants, PERMISSIONS } from '../src/rbac/permissions.js';
import type { ActionDeps } from '../src/memberships/actions.js';
import { registerEndEveryJob, runEndEvery } from '../src/memberships/end-every.js';
import { membershipStaffRoutes } from '../src/routes/payments/memberships.js';
import { TEST_SECRET } from './helpers.js';

const mapping = membershipEntrySchema.parse(entry());
const NAME = { connectionId: '', appKey: 'studio', membersTable: 'memberships' };
const T0 = Date.UTC(2026, 8, 15, 10);

function planRow(key: string, amount: string, active: boolean, minimumPeriods: number | null = null) {
  const plans = mapping.plans;
  return { key, row: { id: Number(key), [plans.name]: `Plan ${key}`, [plans.amount]: amount, [plans.period]: 'month', [plans.periodCount]: 1, [plans.active]: active, [plans.minimumPeriods!]: minimumPeriods } };
}

const PLANS = [planRow('7', '25.00', true, 30), planRow('8', '40.00', true, 24), planRow('9', '15.00', false, 36)];

describe('membership staff routes', () => {
  let meta: MetaDb;
  let app: FastifyInstance;
  let owner: User;
  let desk: User;
  let stranger: User;
  let limited: User;
  let membership: Membership;
  let paymentsOn = true;
  let queued: unknown[] = [];
  let clock = T0;
  let actions: ActionDeps;
  let money: User;
  const crypto = dsnCryptoFromSecret(TEST_SECRET);

  const as = (user: User, extra: Record<string, string> = {}) => ({ 'x-test-user-id': user.id, ...extra });
  const act = (user: User, body: Record<string, unknown>, extra: Record<string, string> = {}) => app.inject({ method: 'POST', url: '/api/v1/payments/memberships/action', headers: as(user, extra), payload: body });

  beforeEach(async () => {
    paymentsOn = true;
    meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
    NAME.connectionId = (await connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Studio', engine: 'sqlite', introspectDsn: 'sqlite::memory:' })).id;
    const users = usersRepo(meta);
    const roles = rolesRepo(meta);
    const superAdmin = (await roles.findBySlug('super-admin'))!;
    owner = await users.create({ email: 'selma@studio.test', name: 'Selma', status: 'active' });
    desk = await users.create({ email: 'jun@studio.test', name: 'Jun', status: 'active' });
    stranger = await users.create({ email: 'kai@studio.test', name: 'Kai', status: 'active' });
    await roles.assignToUser(owner.id, superAdmin.id);
    const front = await roles.create({ slug: 'front-desk', name: 'Front desk' });
    for (const row of matrixRowsFromGrants([appMembershipsPermission('studio'), `table:${NAME.connectionId}:memberships:read`]).rows) await permissionsRepo(meta).grant(front.id, row.resourceKind, row.resourceRef, row.actions as never);
    await roles.assignToUser(desk.id, front.id);
    limited = await users.create({ email: 'lea@studio.test', name: 'Lea', status: 'active' });
    await roles.assignToUser(limited.id, front.id);
    // A payment manager who is no owner.
    const managers = await roles.create({ slug: 'money', name: 'Money' });
    await permissionsRepo(meta).grant(managers.id, 'system', 'payments.manage', { allowed: true } as never);
    money = await users.create({ email: 'rafa@studio.test', name: 'Rafa', status: 'active' });
    await roles.assignToUser(money.id, managers.id);
    const plain = await roles.create({ slug: 'plain', name: 'Plain' });
    await roles.assignToUser(stranger.id, plain.id);

    const repo = membershipsRepo(meta);
    await repo.installSettings(NAME, mapping, ['link'], T0);
    const started = await repo.start({ ...NAME, customerKey: '1', way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '25.00', currency: 'USD', quantity: 1, status: 'active' });
    if (!started.ok) throw new Error('slot');
    await repo.addPeriod({ membershipId: started.membership.id, kind: 'period', attemptId: null, providerRef: null, periodKey: null, amount: '25.00', currency: 'USD', startsAt: T0, endsAt: T0 + 30 * 86_400_000, state: 'paid' }, T0);
    membership = (await repo.move(started.membership.id, started.membership.version, { paidThrough: T0 + 30 * 86_400_000, memberKey: '41' }, T0))!;

    app = Fastify({ logger: false });
    app.setValidatorCompiler(validatorCompiler);
    app.setSerializerCompiler(serializerCompiler);
    app.setErrorHandler((error: { statusCode?: number; code?: string; message: string; details?: unknown }, request, reply) => {
      void reply.status(error.statusCode ?? 500).send(errorEnvelope(error.code ?? 'INTERNAL', error.message, request.id, error.details));
    });
    app.addHook('onRequest', async (request) => {
      const id = request.headers['x-test-user-id'];
      if (typeof id === 'string') {
        const user = await users.findById(id);
        if (user !== null) (request as unknown as { user: object }).user = { id: user.id, name: user.name, email: user.email };
      }
      if (request.headers['x-test-api-key'] !== undefined) (request as unknown as { apiKeyPrincipal: object }).apiKeyPrincipal = { id: 'key_1' };
    });
    await app.register(rbacPlugin, { meta });
    // The app's tables, as far as these routes reach them: the member row is not there to mirror.
    const table = (name: string) => ({ id: name, name, schema: 'main', primaryKey: ['id'], columns: new Map([['id', { name: 'id', logicalType: 'integer' }]]) });
    queued = [];
    clock = T0 + 86_400_000;
    const none = { table: async (connectionId: string, name: string) => ({ table: table(name), target: { connectionId, timezone: 'UTC', table: table(name) } }), connectionCurrency: async () => null, readRow: async (_connectionId: string, name: string, key: string) => (name === mapping.plans.table ? (PLANS.find((plan) => plan.key === key)?.row ?? null) : null) } as never;
    actions = { meta, sources: none, writes: { create: async () => ({}), update: async () => ({ row: {} }) } as never, subscriptionFor: async () => ({ ok: false, code: 'NOT_INSTALLED', message: 'no' }) as never, enqueue: async (job: unknown) => void queued.push(job), now: () => clock };
    await app.register(
      async (api) => {
        await api.register(
          membershipStaffRoutes({
            meta,
            sources: none,
            actions,
            refund: async () => true,
            policy: { allows: () => (paymentsOn ? { allowed: true } : { allowed: false, reason: 'trial-mode' }) } as never,
            app,
            demo: null,
            // The record page's own check, as row limits answer it: Lea is held to rows that leave member 41 out.
            reachesRow: async (request, _connectionId, table, key) => (await request.can(`table:${NAME.connectionId}:${table}:read`)) && !((request as unknown as { user?: { id: string } }).user?.id === limited.id && key === '41'),
            plansOf: async () => PLANS,
            crypto,
          }),
        );
      },
      { prefix: '/api/v1' },
    );
    await app.ready();
  });

  afterEach(async () => {
    await app?.close();
    await meta.db.destroy();
  });

  it('opens the panel to the front desk with its own actions only, and to nobody else', async () => {
    const url = `/api/v1/payments/memberships/member?connectionId=${NAME.connectionId}&table=memberships&memberKey=41`;
    const front = await app.inject({ method: 'GET', url, headers: as(desk) });
    expect(front.statusCode).toBe(200);
    expect(front.json().data.actions).toEqual(['pause', 'cancel', 'change', 'desk-payment', 'record-cancel']);
    expect(front.json().data.rehearse).toEqual([]);
    const managers = await app.inject({ method: 'GET', url, headers: as(owner) });
    expect(managers.json().data.actions).toEqual(expect.arrayContaining(['cancel-now', 'move-price']));
    // The plans it may change to: the active others, in its currency.
    expect(front.json().data).toMatchObject({ mayRefund: false, plans: [{ key: '8', name: 'Plan 8', amount: '40.00', currency: 'USD', interval: 'month', intervalCount: 1, active: true }] });
    expect(managers.json().data.mayRefund).toBe(true);
    // A record page asks of every record: no membership, or none this person may see, is null, never an error.
    const strangers = await app.inject({ method: 'GET', url, headers: as(stranger) });
    expect([strangers.statusCode, strangers.json().data]).toEqual([200, null]);
    // The front desk held to rows that leave this member out: as if it had none.
    const held = await app.inject({ method: 'GET', url, headers: as(limited) });
    expect([held.statusCode, held.json().data]).toEqual([200, null]);
    expect((await act(limited, { id: membership.id, action: 'pause' })).statusCode).toBe(404);
    const other = await app.inject({ method: 'GET', url: `/api/v1/payments/memberships/member?connectionId=${NAME.connectionId}&table=memberships&memberKey=99`, headers: as(owner) });
    expect([other.statusCode, other.json().data]).toEqual([200, null]);
    expect((await app.inject({ method: 'GET', url: `/api/v1/payments/memberships/member?id=${membership.id}`, headers: as(stranger) })).statusCode).toBe(404);
    // The Studio tab is the payment managers'.
    expect((await app.inject({ method: 'GET', url: '/api/v1/payments/memberships', headers: as(desk) })).statusCode).toBe(403);
    const tables = await app.inject({ method: 'GET', url: '/api/v1/payments/memberships', headers: as(owner) });
    expect(tables.json().data.tables).toEqual([expect.objectContaining({ counts: expect.objectContaining({ current: 1 }), endEvery: null, trialsEarly: null })]);
    // An active plan binding longer than 24 months is named for the card; 24 months, or an inactive plan, is not.
    expect(tables.json().data.tables[0].longTerms).toEqual([{ key: '7', name: 'Plan 7', months: 30 }]);
  });

  it('finishes a cancel that stopped halfway when staff ask again, and refuses one with nothing left', async () => {
    const repo = membershipsRepo(meta);
    expect((await act(desk, { id: membership.id, action: 'cancel' })).statusCode).toBe(200);
    const again = await act(desk, { id: membership.id, action: 'cancel' });
    expect([again.statusCode, again.json().error.details ?? again.json().error.params]).toEqual([422, expect.objectContaining({ reason: 'not-now' })]);
    // As a cancel stopped between its two steps leaves it: a renewal still due.
    const left = await repo.addPeriod({ membershipId: membership.id, kind: 'period', attemptId: null, providerRef: null, periodKey: null, amount: '25.00', currency: 'USD', startsAt: membership.paidThrough!, endsAt: membership.paidThrough! + 30 * 86_400_000, state: 'due' }, clock);
    expect((await act(stranger, { id: membership.id, action: 'cancel' })).statusCode).toBe(404);
    expect((await act(desk, { id: membership.id, action: 'cancel' })).statusCode).toBe(200);
    expect((await repo.periodsOf(membership.id)).find((one) => one.id === left.id)!.state).toBe('void');
    expect((await act(desk, { id: membership.id, action: 'cancel' })).statusCode).toBe(422);
  });

  it('lets the front desk pause, never cancel now; a payment manager cancels now', async () => {
    expect((await act(desk, { id: membership.id, action: 'cancel-now', refund: null })).statusCode).toBe(403);
    expect((await act(stranger, { id: membership.id, action: 'pause' })).statusCode).toBe(404);
    expect((await act(desk, { id: membership.id, action: 'pause' }, { 'x-test-api-key': '1' })).statusCode).toBe(403);
    const paused = await act(desk, { id: membership.id, action: 'pause' });
    expect(paused.statusCode).toBe(200);
    expect(await membershipsRepo(meta).get(membership.id)).toMatchObject({ pauseFrom: membership.paidThrough });
    expect((await act(desk, { id: membership.id, action: 'pause' })).statusCode).toBe(422);
    const ended = await act(owner, { id: membership.id, action: 'cancel-now', refund: null });
    expect(ended.statusCode).toBe(200);
    expect((await membershipsRepo(meta).get(membership.id))!.status).toBe('ended');
  });

  it('lets a payment manager alone check off what became of a second subscription’s money, and nothing else', async () => {
    const check = (user: User) => app.inject({ method: 'POST', url: '/api/v1/payments/memberships/checked', headers: as(user), payload: { id: membership.id } });
    const mark = async (reason: string) => {
      const now = (await membershipsRepo(meta).get(membership.id))!;
      await membershipsRepo(meta).move(now.id, now.version, { needsLook: true, needsLookReason: reason }, clock);
    };
    await mark('secondWaits');
    expect([(await check(desk)).statusCode, (await check(stranger)).statusCode]).toEqual([403, 403]);
    const done = await check(owner);
    expect(done.statusCode, done.body).toBe(200);
    expect(await membershipsRepo(meta).get(membership.id)).toMatchObject({ needsLook: false, needsLookReason: null });
    expect((await check(owner)).statusCode).toBe(409);
    // A mark that holds the access is not taken off here.
    await mark('binding');
    expect((await check(owner)).statusCode).toBe(409);
    expect(await membershipsRepo(meta).get(membership.id)).toMatchObject({ needsLook: true, needsLookReason: 'binding' });
  });

  it('ends every membership with a day to take it back at least three days ahead', async () => {
    const settings = (await membershipsRepo(meta).settingsFor(NAME))!;
    const end = (body: Record<string, unknown>) => app.inject({ method: 'POST', url: '/api/v1/payments/memberships/end-every', headers: as(owner), payload: { settingsId: settings.id, ...body } });
    const day = (days: number) => new Date(T0 + 86_400_000 + days * 86_400_000).toISOString();
    expect((await end({ undo: true })).json().error.details.reason).toBe('nothing-to-undo');
    expect((await end({ undoUntil: day(2) })).json().error.details.reason).toBe('too-soon');
    expect((await end({ undoUntil: day(3) })).statusCode).toBe(200);
    expect(queued).toEqual([expect.objectContaining({ kind: 'memberships.end-every', payload: expect.objectContaining({ undo: false, undoUntil: Date.parse(day(3)) }) })]);
    await runEndEvery(actions, NAME, false, owner.id, Date.parse(day(3)));
    const listed = (await app.inject({ method: 'GET', url: '/api/v1/payments/memberships', headers: as(owner) })).json().data.tables[0].endEvery;
    expect(listed).toMatchObject({ count: 1, undone: false, undoUntil: day(3) });
    expect((await end({ undo: true })).statusCode).toBe(200);
    clock = Date.parse(day(4));
    expect((await end({ undo: true })).json().error.details.reason).toBe('too-late');
  });

  it('offers to try again once the tries are used up, for the same thing, also after the last day to take it back', async () => {
    const settings = (await membershipsRepo(meta).settingsFor(NAME))!;
    const url = '/api/v1/payments/memberships/end-every';
    const post = (user: User, body: Record<string, unknown>) => app.inject({ method: 'POST', url, headers: as(user), payload: { settingsId: settings.id, ...body } });
    const card = async () => (await app.inject({ method: 'GET', url: '/api/v1/payments/memberships', headers: as(owner) })).json().data.tables[0].endEvery;
    type Asked = { payload: { undo: boolean; undoUntil: number | null; at: number } };
    let run: (payload: unknown, ctx: unknown) => Promise<unknown> = async () => undefined;
    registerEndEveryJob({ registerJobHandler: (_kind: string, _schema: unknown, handler: never) => void (run = handler) } as never, actions);
    /** The last try of the job queued last, while no membership can be saved. */
    const usedUp = async () => {
      await sql`create trigger refuse_memberships before update on adminium_memberships begin select raise(abort, 'refused'); end`.execute(meta.db);
      await expect(run((queued.at(-1) as Asked).payload, { attempt: 8, maxAttempts: 8 })).rejects.toThrow('refused');
      await sql`drop trigger refuse_memberships`.execute(meta.db);
    };
    const until = new Date(clock + 4 * 86_400_000).toISOString();
    expect((await post(owner, { again: true })).json().error.details.reason).toBe('nothing-to-try');
    expect((await post(owner, { undoUntil: until })).statusCode).toBe(200);
    expect((await post(owner, { again: true })).json().error.details.reason).toBe('nothing-to-try');
    await usedUp();
    expect(await card()).toMatchObject({ running: false, undoing: false, undoUntil: until, stopped: { undo: false, left: 1 } });
    expect((await post(desk, { again: true })).statusCode).toBe(403);
    clock += 60_000;
    expect((await post(owner, { again: true })).statusCode).toBe(200);
    // The same day to take it back as before.
    expect((queued.at(-1) as Asked).payload).toMatchObject({ undo: false, undoUntil: Date.parse(until), at: clock });
    expect(await card()).toMatchObject({ running: true, stopped: null });
    await run((queued.at(-1) as Asked).payload, { attempt: 1, maxAttempts: 8 });
    expect(await card()).toMatchObject({ count: 1, running: false, stopped: null });
    clock += 60_000;
    expect((await post(owner, { undo: true })).statusCode).toBe(200);
    await usedUp();
    expect(await card()).toMatchObject({ undone: false, undoing: false, stopped: { undo: true, left: 1 } });
    clock = Date.parse(until) + 86_400_000;
    expect((await post(owner, { undo: true })).json().error.details.reason).toBe('too-late');
    expect((await post(owner, { again: true })).statusCode).toBe(200);
    expect((queued.at(-1) as Asked).payload).toMatchObject({ undo: true, at: clock });
  });

  it('lets a payment manager upgrade a pay-link member at once, after reading what it makes due now', async () => {
    const repo = membershipsRepo(meta);
    const url = `/api/v1/payments/memberships/member?id=${membership.id}`;
    const preview = (user: User, plan: string) => app.inject({ method: 'POST', url: '/api/v1/payments/memberships/preview', headers: as(user), payload: { id: membership.id, plan } });
    // Off while the studio keeps every change for the renewal.
    expect((await app.inject({ method: 'GET', url, headers: as(owner) })).json().data.actions).not.toContain('upgrade');
    expect((await preview(owner, '8')).statusCode).toBe(403);
    const settings = (await repo.settingsFor(NAME))!;
    await repo.changeSettings(settings.id, settings.version, { upgradesAtOnce: true }, null, T0);
    expect((await app.inject({ method: 'GET', url, headers: as(owner) })).json().data.actions).toContain('upgrade');
    // Never the front desk's: it is money.
    expect((await app.inject({ method: 'GET', url, headers: as(desk) })).json().data.actions).not.toContain('upgrade');
    expect((await preview(desk, '8')).statusCode).toBe(403);
    expect((await act(desk, { id: membership.id, action: 'upgrade', plan: '8' })).statusCode).toBe(403);
    // 29 of 30 days left of a 25.00 period, 40.00 from now: 14.50 now, 40.00 each period after.
    const told = await preview(owner, '8');
    expect(told.statusCode).toBe(200);
    expect(told.json().data).toEqual({ amount: '14.50', currency: 'USD', until: new Date(T0 + 30 * 86_400_000).toISOString(), then: '40.00' });
    // Cheaper, or the same plan, is a change at the renewal, never an upgrade.
    expect((await preview(owner, '7')).statusCode).toBeGreaterThanOrEqual(400);
    expect(await repo.periodsOf(membership.id)).toHaveLength(1);
    const done = await act(owner, { id: membership.id, action: 'upgrade', plan: '8' });
    expect(done.statusCode).toBe(200);
    expect((await repo.get(membership.id))!.nextPlanKey).toBe('8');
    expect((await repo.periodsOf(membership.id)).find((period) => period.kind === 'difference')).toMatchObject({ state: 'due', amount: '14.50' });
  });

  it('shows why a period failed, when its dispute opened, and the dates a member waits on', async () => {
    const repo = membershipsRepo(meta);
    const [paid] = await repo.periodsOf(membership.id);
    await repo.movePeriod(paid!.id, ['paid'], { state: 'disputed', disputedAt: T0 + 3_600_000 }, T0);
    const due = await repo.addPeriod({ membershipId: membership.id, kind: 'period', attemptId: null, providerRef: null, periodKey: null, amount: '25.00', currency: 'USD', startsAt: T0 + 30 * 86_400_000, endsAt: T0 + 60 * 86_400_000, state: 'due' }, T0);
    await repo.movePeriod(due.id, ['due'], { state: 'failed', failureMessage: 'Your card was declined.' }, T0);
    const moved = await repo.move(membership.id, (await repo.get(membership.id))!.version, { status: 'past_due', graceEndsAt: T0 + 33 * 86_400_000 }, T0);
    expect(moved).not.toBeNull();
    const data = (await app.inject({ method: 'GET', url: `/api/v1/payments/memberships/member?id=${membership.id}`, headers: as(owner) })).json().data;
    expect(data.membership).toMatchObject({ graceEndsAt: new Date(T0 + 33 * 86_400_000).toISOString(), signupExpiresAt: null });
    expect(data.periods.find((period: { id: string }) => period.id === paid!.id)).toMatchObject({ disputedAt: new Date(T0 + 3_600_000).toISOString(), failureMessage: null, provider: null });
    expect(data.periods.find((period: { id: string }) => period.id === due.id)).toMatchObject({ state: 'failed', failureMessage: 'Your card was declined.', disputedAt: null });
  });

  it('keeps the settings with the payment managers, and switching on with the operator', async () => {
    const settings = (await membershipsRepo(meta).settingsFor(NAME))!;
    const patch = (user: User, change: Record<string, unknown>) => app.inject({ method: 'PATCH', url: '/api/v1/payments/memberships/settings', headers: as(user), payload: { id: settings.id, version: settings.version, change } });
    expect((await patch(desk, { enabled: true })).statusCode).toBe(403);
    paymentsOn = false;
    expect((await patch(owner, { enabled: true })).statusCode).toBeGreaterThanOrEqual(400);
    paymentsOn = true;
    const on = await patch(owner, { enabled: true, failedRule: 'grace', graceDays: 3 });
    expect(on.statusCode).toBe(200);
    expect(on.json().data).toMatchObject({ enabled: true, failedRule: 'grace', graceDays: 3 });
    expect((await patch(owner, { upgradesAtOnce: true })).statusCode).toBe(422);
    const current = (await membershipsRepo(meta).settingsFor(NAME))!;
    const again = (change: Record<string, unknown>) => app.inject({ method: 'PATCH', url: '/api/v1/payments/memberships/settings', headers: as(owner), payload: { id: current.id, version: current.version, change } });
    // A grace is at most 30 days; credits in a free trial only where the app takes a trial period.
    expect((await again({ graceDays: 31 })).statusCode).toBe(400);
    const credits = await again({ trialCredits: true });
    expect([credits.statusCode, credits.json().error?.details]).toEqual([422, { field: 'trialCredits', reason: 'trial-credits' }]);
    const tables = await app.inject({ method: 'GET', url: '/api/v1/payments/memberships', headers: as(owner) });
    expect(tables.json().data.tables[0].trialCredits).toBe(false);
    expect(PERMISSIONS.paymentsManage).toBe('system:payments:manage');
  });

  it('shows a serious reason to an owner only, and lets only an owner decide it', async () => {
    const repo = membershipsRepo(meta);
    await repo.addCancelRequest({ membershipId: membership.id, ...NAME, source: 'form', reason: crypto.encrypt('A long illness.'), address: crypto.encrypt('mia@studio.test'), locale: 'en_US', receivedAt: clock, wishedOn: null, fallbackAt: membership.paidThrough }, clock);
    const settings = (await repo.settingsFor(NAME))!;
    const list = (user: User, decided = false) => app.inject({ method: 'GET', url: `/api/v1/payments/memberships/requests?settingsId=${settings.id}${decided ? '&decided=1' : ''}`, headers: as(user) });
    const theirs = (await list(owner)).json().data;
    expect(theirs).toMatchObject({ mayDecide: true, requests: [{ reason: 'A long illness.', reasonHidden: false, state: 'open', source: 'form', memberKey: '41' }] });
    const others = (await list(money)).json().data;
    expect(others).toMatchObject({ mayDecide: false, requests: [{ reason: null, reasonHidden: true }] });
    expect(JSON.stringify(others)).not.toContain('illness');
    expect((await list(desk)).statusCode).toBe(403);
    expect((await app.inject({ method: 'GET', url: '/api/v1/payments/memberships', headers: as(owner) })).json().data.tables[0].counts.requests).toBe(1);
    const panel = (user: User) => app.inject({ method: 'GET', url: `/api/v1/payments/memberships/member?id=${membership.id}`, headers: as(user) });
    expect((await panel(money)).json().data.requests[0]).toMatchObject({ reason: null, reasonHidden: true });
    const id = theirs.requests[0].id as string;
    const decide = (user: User, body: Record<string, unknown>) => app.inject({ method: 'POST', url: '/api/v1/payments/memberships/request', headers: as(user), payload: { id, ...body } });
    expect((await decide(money, { decision: 'refuse', note: 'No.' })).statusCode).toBe(403);
    const refused = await decide(owner, { decision: 'refuse', note: 'A serious reason needs more than this.' });
    expect(refused.statusCode, refused.body).toBe(200);
    expect(refused.json().data.request).toMatchObject({ state: 'refused', note: 'A serious reason needs more than this.' });
    expect((await list(owner)).json().data.requests).toEqual([]);
    expect((await list(owner, true)).json().data.requests).toHaveLength(1);
    expect((await decide(owner, { decision: 'accept', end: 'now', refund: null })).statusCode).toBe(422);
  });

  it('records a letter at the front desk by the moment it arrived', async () => {
    const repo = membershipsRepo(meta);
    const started = await repo.start({ ...NAME, customerKey: '3', way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '25.00', currency: 'USD', quantity: 1, status: 'active' }, T0);
    if (!started.ok) throw new Error('slot');
    const membership = (await repo.move(started.membership.id, started.membership.version, { paidThrough: T0 + 30 * 86_400_000, renewsOn: T0 + 30 * 86_400_000, memberKey: '41' }, T0))!;
    const arrived = new Date(clock - 3_600_000).toISOString();
    const late = await act(desk, { id: membership.id, action: 'record-cancel', receivedAt: new Date(clock + 86_400_000).toISOString(), kind: 'ordinary', reason: null, endsOn: null });
    expect(late.statusCode, late.body).toBe(422);
    const res = await act(desk, { id: membership.id, action: 'record-cancel', receivedAt: arrived, kind: 'ordinary', reason: null, endsOn: null });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().data).toMatchObject({ done: true, request: false, endsAt: new Date(membership.paidThrough!).toISOString() });
    const view = (await app.inject({ method: 'GET', url: `/api/v1/payments/memberships/member?id=${membership.id}`, headers: as(owner) })).json().data;
    expect(view.membership).toMatchObject({ cancelledBy: 'letter', cancelReceivedAt: arrived, cancelAtPeriodEnd: true });
  });

  it('offers a dearer price where the member must say yes, and says so', async () => {
    const repo = membershipsRepo(meta);
    const settings = (await repo.settingsFor(NAME))!;
    await repo.changeSettings(settings.id, settings.version, { priceConsent: 'on' }, null);
    const started = await repo.start({ ...NAME, customerKey: '2', way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '20.00', currency: 'USD', quantity: 1, status: 'active' });
    if (!started.ok) throw new Error('slot');
    const cheap = (await repo.move(started.membership.id, started.membership.version, { paidThrough: T0 + 30 * 86_400_000, renewsOn: T0 + 30 * 86_400_000, memberKey: '42' }, T0))!;
    const res = await act(owner, { id: cheap.id, action: 'move-price' });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().data).toMatchObject({ done: true, offered: true });
    const view = (await app.inject({ method: 'GET', url: `/api/v1/payments/memberships/member?id=${cheap.id}`, headers: as(owner) })).json().data;
    expect(view).toMatchObject({ priceConsent: true, priceOffer: { amount: '25.00', previous: '20.00', acceptedAt: null }, membership: { priceMoveFrom: null } });
  });
});
