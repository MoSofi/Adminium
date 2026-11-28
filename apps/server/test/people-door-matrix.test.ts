// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE WHOLE DOOR, OVER HTTP, ON A REAL META STORE OF EACH ENGINE: the nine
 * things HR's door must never get wrong, and every route of it that writes to
 * the meta store (invite, settle, confirm, suspend, a sign-in link, the leaving
 * run, reconcile, rehire, claim).
 *
 * The app's own database is SQLite here. Its other engines are the door suites'
 * (`people-door-*.test.ts`), which run with a SQLite meta store.
 */
import { apiKeysRepo, jobsRepo, passwordResetsRepo, personLinksRepo, rolesRepo, sessionsRepo, settingsRepo, usersRepo, type User } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';

import { resolveCampaignAudience } from '../src/email/audience.js';
import { USER_INVITE_TEMPLATE_KEY, enqueueEmail } from '../src/email/send.js';
import { PEOPLE_ACCESS_END_JOB } from '../src/people-accounts/end-access.js';
import { settlePersonLinks } from '../src/people-accounts/links.js';
import { generateApiKey } from '../src/rbac/api-keys.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from './auth-helpers.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { peopleApp } from './people-door.fixture.js';
import { said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const NEW_PASSWORD = 'Correct-Horse-Battery-9!';
const NO = 'PEOPLE_ASK_ROLES_MANAGER';
const DAY = 86_400_000;
type Result = { row: string; outcome: string; reason?: string; userId?: string; emailSent?: boolean; slip?: { token: string; short: string | null } };
const reasonOf = (body: string): unknown => (JSON.parse(body) as { error?: { details?: { reason?: unknown } } }).error?.details?.reason;

/** The smallest app with a private calendar feed: a team, and the visits booked with them. */
function feedApp(): Record<string, unknown> {
  const id = { ref: 'id', type: 'int', role: 'pk' };
  const text = (ref: string, maxLength = 120) => ({ ref, type: 'text', maxLength, nullable: true });
  const fk = (ref: string, references: string, nullable = true) => ({ ref, type: 'fk', references, nullable });
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'feeds',
    name: 'Feeds',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: 'mft.feeds.desc', fallback: 'Visits.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.3.71', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'feeds', label: { 'en-US': 'Feeds' }, order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'settings', columns: [id, text('name'), text('address'), text('website'), text('calendar_detail', 16), { ref: 'grid', type: 'int', default: 15 }] },
        { ref: 'team', columns: [id, text('first_name'), { ref: 'email', type: 'text', maxLength: 254, nullable: true }, { ref: 'active', type: 'bool', default: true }, { ref: 'position', type: 'int', default: 1 }] },
        { ref: 'services', columns: [id, text('name'), { ref: 'minutes', type: 'int', default: 60 }] },
        { ref: 'team_services', columns: [id, fk('team_id', 'team', false), fk('service_id', 'services', false)] },
        { ref: 'hours', columns: [id, { ref: 'weekday', type: 'enum', enum: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] }, text('opens', 5), text('closes', 5)] },
        { ref: 'customers', columns: [id, { ref: 'email', type: 'text', maxLength: 254, unique: true }, text('name')] },
        {
          ref: 'visits',
          columns: [
            id,
            fk('customer_id', 'customers', false),
            fk('team_id', 'team'),
            fk('service_id', 'services', false),
            { ref: 'starts_at', type: 'timestamptz' },
            { ref: 'minutes', type: 'int', default: 60 },
            { ref: 'state', type: 'enum', enum: ['booked', 'cancelled'], default: 'booked' },
            text('code', 20),
            { ref: 'revision', type: 'int', default: 0 },
          ],
          booking: {
            start: 'starts_at',
            minutes: 'minutes',
            resource: 'team_id',
            kind: 'service_id',
            countWhere: { column: 'state', values: ['booked'] },
            eligible: { table: 'team_services', resource: 'team_id', kind: 'service_id', order: { table: 'team', column: 'position', active: 'active' } },
            hours: { practice: { table: 'hours', weekday: 'weekday', opens: 'opens', closes: 'closes' } },
            grid: { table: 'settings', column: 'grid' },
            calendar: {
              revision: 'revision',
              title: ['service_id', 'name'],
              code: 'code',
              person: ['team_id', 'first_name'],
              studio: { name: { table: 'settings', column: 'name' }, address: { table: 'settings', column: 'address' }, website: { table: 'settings', column: 'website' } },
              notice: { 'en-US': 'Declining in your calendar does not cancel.' },
              feed: { own: 'email', active: 'active', detail: { table: 'settings', column: 'calendar_detail' }, customer: ['customer_id', 'name'] },
            },
          },
        },
      ],
    },
    roles: [{ key: 'rep', name: 'Rep', permissions: ['app:@:staff', 'table:@team:read', 'table:@team:update', 'table:@visits:read', 'page:@feeds-visits:view'] }],
    pages: [{ ref: 'feeds-visits', template: 'page-crud', title: { key: 't.visits', fallback: 'Visits' }, nav: { group: 'feeds', icon: 'list', order: 1 }, bindings: { rows: 'visits' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a calendar feed under an end date (meta on ${engine.name})`, () => {
    let handle: MetaHandle;
    let f: WholeServer;

    beforeAll(async () => {
      handle = await engine.make();
      f = await wholeServer('sqlite', feedApp(), { meta: handle.meta, people: { ivy: ['rep'] } });
      await settingsRepo(f.meta).set('system.publicOrigin', 'https://admin.feeds.example' as never);
      await settingsRepo(f.meta).set('system.instanceId', 'install-test' as never);
      const real = (ref: string): string => f.t(ref).slice(f.t(ref).lastIndexOf('.') + 1);
      await f.rows(`INSERT INTO ${real('team')} (id, first_name, email, position) VALUES (1, 'Ivy', 'ivy@feeds.test', 1)`);
    }, 240_000);
    afterAll(async () => {
      await f?.close();
      await handle?.destroy();
    }, 60_000);

    it('the link stops the moment the date passes, and stays stopped after the leaving run', async () => {
      const query = `connection=${f.connectionId}&table=${encodeURIComponent(f.t('visits'))}&row=1`;
      const asked = await f.get('ivy', `/api/v1/calendar-feed?${query}`);
      expect(asked.statusCode, asked.body).toBe(200);
      const { link, own } = (asked.json() as { data: { link: string; own: boolean } }).data;
      expect(own).toBe(true);
      const path = new URL(link).pathname;
      const feed = () => f.app.inject({ method: 'GET', url: path, remoteAddress: '10.97.0.1' });
      const open = await feed();
      expect(open.statusCode, open.body).toBe(200);
      expect(open.body).toContain('BEGIN:VCALENDAR');
      const dead = await f.app.inject({ method: 'GET', url: `/x/cal/${'A'.repeat(80)}.ics`, remoteAddress: '10.97.0.2' });
      expect(dead.statusCode).toBe(404);

      await usersRepo(f.meta).setAccessEnd(f.ids['ivy']!, Date.now() - 1);
      const ended = await feed();
      expect([ended.statusCode, ended.body], 'before the run').toEqual([404, dead.body]);

      await jobsRepo(f.meta).enqueue({ kind: PEOPLE_ACCESS_END_JOB, payload: {}, dedupeKey: `${PEOPLE_ACCESS_END_JOB}:feed`, maxAttempts: 1 });
      await f.jobs();
      expect(await usersRepo(f.meta).findById(f.ids['ivy']!)).toMatchObject({ status: 'suspended', accessEndsAt: null });
      const after = await feed();
      expect([after.statusCode, after.body], 'after the run').toEqual([404, dead.body]);
    }, 120_000);
  });

  describe.skipIf(!engine.available)(`the people door, whole (meta on ${engine.name})`, () => {
    let handle: MetaHandle;
    let s: WholeServer;
    let hash: string;
    let made = 0;
    let calls = 0;
    let port = 0;
    const ip = (): string => {
      calls += 1;
      return `10.${String(80 + (engine.name.length % 10))}.${String(Math.floor(calls / 250))}.${String((calls % 250) + 1)}`;
    };
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const nextKey = async (): Promise<string> => String(Math.max(1000, Number((await s.rows(`SELECT COALESCE(MAX(id), 0) AS n FROM ${real('employees')}`))[0]!['n'])) + 1);
    const slugs = async (id: string): Promise<string[]> => (await rolesRepo(s.meta).rolesForUser(id)).map((role) => role.slug).sort();
    const roleId = async (slug: string): Promise<string> => (await rolesRepo(s.meta).findBySlug(slug))!.id;
    const holder = async (key: string): Promise<unknown> => (await s.rows(`SELECT user_id AS who FROM ${real('employees')} WHERE id = ${key}`))[0]?.['who'] ?? null;
    const signIn = (email: string, password = ADMIN_PASSWORD) => s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: ip(), payload: { email, password } });
    const redeem = (token: string) => s.app.inject({ method: 'POST', url: '/api/v1/auth/password/reset', remoteAddress: ip(), payload: { token, newPassword: NEW_PASSWORD } });
    const me = (cookie: string) => s.app.inject({ method: 'GET', url: '/api/v1/me', headers: { cookie } });
    const suspend = (key: string) => s.send('hana', 'POST', `/api/v1/apps/hr/people/${key}/suspend`);
    const issue = (key: string, deliver: 'mail' | 'slip' = 'slip') => s.send('hana', 'POST', `/api/v1/apps/hr/people/${key}/sign-in-link`, { deliver });
    async function invite(line: Record<string, unknown>): Promise<Result> {
      const res = await s.send('hana', 'POST', '/api/v1/apps/hr/people/invite', { rows: [line] });
      expect(res.statusCode, res.body).toBe(200);
      return (res.json() as { results: Result[] }).results[0]!;
    }
    async function runLeaving(): Promise<void> {
      made += 1;
      await jobsRepo(s.meta).enqueue({ kind: PEOPLE_ACCESS_END_JOB, payload: {}, dedupeKey: `${PEOPLE_ACCESS_END_JOB}:matrix${String(made)}`, maxAttempts: 1 });
      await s.jobs();
    }

    /** An account holding these roles, signed in, on a row of its own; `mailbox: false` signs in with a name. */
    async function person(roles: readonly string[] = ['hr-employee'], mailbox = true): Promise<{ key: string; user: User; cookie: string }> {
      made += 1;
      const key = await nextKey();
      const user = await usersRepo(s.meta).create({ email: mailbox ? `m${String(made)}@example.test` : `m${String(made)}.${engine.name}@no-mailbox.invalid`, name: `M ${String(made)}`, passwordHash: hash });
      for (const role of roles) await rolesRepo(s.meta).assignToUser(user.id, await roleId(role));
      await s.rows(`INSERT INTO ${real('employees')} (id, user_id, work_email) VALUES (${key}, '${user.id}', ${mailbox ? `'${user.email}'` : 'NULL'})`);
      const login = await signIn(user.email);
      expect(login.statusCode, login.body).toBe(200);
      return { key, user, cookie: sessionCookie(login.headers['set-cookie']) };
    }
    async function emptyRow(email: string | null, start?: string): Promise<string> {
      const key = await nextKey();
      await s.rows(`INSERT INTO ${real('employees')} (id, work_email) VALUES (${key}, ${email === null ? 'NULL' : `'${email}'`})`);
      if (start !== undefined) await s.rows(`INSERT INTO ${real('employment')} (id, employee_id, start_date) VALUES (${key}, ${key}, '${start}')`);
      return key;
    }
    const inDays = (days: number): string => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

    /** A socket subscribed to its holder's own channel, and every frame it hears. */
    async function socket(user: User, cookie: string): Promise<{ frames: unknown[]; closed: Promise<number>; ws: WebSocket }> {
      const ws = new WebSocket(`ws://127.0.0.1:${String(port)}/ws`, { headers: { cookie } });
      const frames: unknown[] = [];
      const closed = new Promise<number>((resolve) => ws.on('close', (code) => resolve(code)));
      const subscribed = new Promise<void>((resolve, reject) => {
        ws.on('error', reject);
        ws.on('message', (raw) => {
          const frame = JSON.parse(String(raw)) as { op?: string };
          if (frame.op === 'subscribed') resolve();
          else frames.push(frame);
        });
      });
      await new Promise<void>((resolve, reject) => {
        ws.once('open', () => resolve());
        ws.once('error', reject);
      });
      ws.send(JSON.stringify({ op: 'subscribe', channel: `notifications:${user.id}` }));
      await subscribed;
      return { frames, closed, ws };
    }
    const until = async (done: () => boolean): Promise<void> => {
      const deadline = Date.now() + 10_000;
      while (!done() && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 20));
    };

    beforeAll(async () => {
      hash = await adminPasswordHash();
      handle = await engine.make();
      s = await wholeServer('sqlite', peopleApp(), { meta: handle.meta, smtp: true, people: { hana: ['hr'] } });
      await s.app.listen({ host: '127.0.0.1', port: 0 });
      port = (s.app.server.address() as { port: number }).port;
    }, 240_000);
    afterAll(async () => {
      await s?.close();
      await handle?.destroy();
    }, 60_000);

    describe('1. HR picks no role', () => {
      it('the invite takes none, and the server picks from the start date', async () => {
        const refusedKey = await emptyRow('picks@example.test');
        for (const body of [{ rows: [{ row: refusedKey, role: 'hr-hr' }] }, { rows: [{ row: refusedKey, roleId: 'x' }] }, { rows: [{ row: refusedKey }], roleIds: ['x'] }]) {
          expect(said(await s.send('hana', 'POST', '/api/v1/apps/hr/people/invite', body))).toBe('422 VALIDATION_FAILED');
        }
        const later = await invite({ row: await emptyRow('later@example.test', inDays(5)) });
        expect(await slugs(later.userId!)).toEqual(['hr-starter']);
        const started = await invite({ row: await emptyRow('started@example.test', inDays(-5)) });
        expect(await slugs(started.userId!)).toEqual(['hr-employee']);
      });
    });

    describe('2. HR cannot touch who it must not', () => {
      it.each([['HR', ['hr-hr']], ['Confidential', ['hr-confidential']], ['a Super Admin', ['super-admin']], ['a console account', ['viewer']]])('%s', async (_who, roles) => {
        const target = await person(roles);
        for (const res of [await suspend(target.key), await issue(target.key)]) {
          expect(said(res), res.body).toBe('403 FORBIDDEN');
          expect(reasonOf(res.body)).toBe(NO);
        }
        expect((await usersRepo(s.meta).findById(target.user.id))!.status).toBe('active');
        expect(await passwordResetsRepo(s.meta).heldFor([target.user.id])).toEqual([]);
        expect((await me(target.cookie)).statusCode).toBe(200);
      });

      it('an employee of another install', async () => {
        const target = await person();
        made += 1;
        const other = await rolesRepo(s.meta).create({ slug: `other-staff-${String(made)}`, name: 'Other', appKey: 'other', manifestId: null, screensOnly: true });
        await rolesRepo(s.meta).assignToUser(target.user.id, other.id);
        expect(reasonOf((await suspend(target.key)).body)).toBe(NO);
        expect(reasonOf((await issue(target.key)).body)).toBe(NO);
      });
    });

    describe('3. a Manager', () => {
      it('can be suspended, and never given a link', async () => {
        const boss = await person();
        const report = await person();
        expect((await s.change('owner', 'employees', Number(report.key), { manager_id: Number(boss.key) })).statusCode).toBe(200);
        expect(await slugs(boss.user.id)).toEqual(['hr-employee', 'hr-manager']);
        expect(reasonOf((await issue(boss.key)).body)).toBe(NO);
        expect((await suspend(boss.key)).statusCode).toBe(200);
        expect((await usersRepo(s.meta).findById(boss.user.id))!.status).toBe('suspended');
        expect((await s.change('owner', 'employees', Number(report.key), { manager_id: null })).statusCode).toBe(200);
        expect(await slugs(boss.user.id)).toEqual(['hr-employee']);
      });
    });

    describe('4. a held slip', () => {
      it('dies when its holder becomes a manager', async () => {
        const boss = await person(['hr-employee'], false);
        const report = await person();
        const token = (((await issue(boss.key)).json()) as { slip: { token: string } }).slip.token;
        expect((await s.change('owner', 'employees', Number(report.key), { manager_id: Number(boss.key) })).statusCode).toBe(200);
        expect((await redeem(token)).statusCode).toBe(401);
        await s.change('owner', 'employees', Number(report.key), { manager_id: null });
      });

      it('keeps working from Starter to Employee', async () => {
        const key = await emptyRow('first-day@example.test', inDays(2));
        const got = await s.mailOff(() => invite({ row: key, deliver: 'slip' }));
        expect(await slugs(got.userId!)).toEqual(['hr-starter']);
        await s.rows(`UPDATE ${real('employees')} SET user_id = '${got.userId!}' WHERE id = ${key}`);
        await s.rows(`UPDATE ${real('employment')} SET start_date = '${inDays(-1)}' WHERE id = ${key}`);
        const { reconcileAccountRoles } = await import('../src/people-accounts/reconcile.js');
        const { manifestsRepo } = await import('@adminium/meta');
        const install = (await manifestsRepo(s.meta, { encrypt: (v) => v, decrypt: (v) => v }).list('app')).find((one) => one.row.manifestKey === 'hr')!;
        const tally = await reconcileAccountRoles({ meta: s.meta, manager: s.manager, viewFor: (id) => factsViewFor(s.meta, id), log: { warn: () => undefined } }, install, [got.userId!]);
        expect(tally.moved).toBe(1);
        expect(await slugs(got.userId!)).toEqual(['hr-employee']);
        expect((await redeem(got.slip!.short!)).statusCode).toBe(200);
      });
    });

    describe('5. after the date passes', () => {
      it('every door refuses, before the leaving run and after it', async () => {
        const { key, user, cookie } = await person();
        const made2 = generateApiKey();
        await apiKeysRepo(s.meta).create({ name: 'theirs', prefix: made2.prefix, tokenHash: made2.tokenHash, roleId: await roleId('hr-employee'), createdBy: user.id });
        const byKey = () => s.app.inject({ method: 'GET', url: `/api/v1/data/${s.connectionId}/${s.t('employees')}`, headers: { authorization: `Bearer ${made2.key}` } });
        const inAudience = async () => (await resolveCampaignAudience(s.meta, { kind: 'users' } as never)).recipients.some((one) => (one as { id?: string }).id === user.id || (one as { email?: string }).email === user.email);
        const live = await socket(user, cookie);
        s.hub.publish(`notifications:${user.id}`, 'probe', { n: 1 });
        await until(() => live.frames.length > 0);
        expect(live.frames).toHaveLength(1);
        expect((await byKey()).statusCode).toBe(200);
        expect(await inAudience()).toBe(true);

        await usersRepo(s.meta).setAccessEnd(user.id, Date.now() - 1);
        const refused = async (): Promise<void> => {
          expect((await me(cookie)).statusCode, 'session').toBe(401);
          expect((await byKey()).statusCode, 'api key').toBe(401);
          expect((await signIn(user.email)).statusCode, 'sign-in').toBe(401);
          expect(await inAudience(), 'all-staff mail').toBe(false);
          const forgot = await s.app.inject({ method: 'POST', url: '/api/v1/auth/password/forgot', remoteAddress: ip(), payload: { email: user.email } });
          expect(forgot.statusCode).toBe(200);
          expect(await s.meta.db.selectFrom('adminium_password_resets').select('id').where('userId', '=', user.id).where('usedAt', 'is', null).execute(), 'forgot').toEqual([]);
        };
        await refused();

        s.hub.publish(`notifications:${user.id}`, 'probe', { n: 2 });
        expect(await Promise.race([live.closed, new Promise<number>((resolve) => setTimeout(() => resolve(-1), 10_000))]), 'socket').toBe(1008);
        expect(live.frames).toHaveLength(1);

        await runLeaving();
        expect(await usersRepo(s.meta).findById(user.id)).toMatchObject({ status: 'suspended', accessEndsAt: null });
        expect(await rolesRepo(s.meta).rolesForUser(user.id)).toEqual([]);
        expect(await apiKeysRepo(s.meta).unrevokedBy(user.id)).toEqual([]);
        expect(await sessionsRepo(s.meta).listForUser(user.id)).toEqual([]);
        expect(await holder(key)).toBeNull();
        expect(await personLinksRepo(s.meta).liveForUser(user.id)).toEqual([]);
        await refused();
      }, 120_000);
    });

    describe('6. coming back', () => {
      it('reinstating a date-ended account works', async () => {
        const { user } = await person();
        await usersRepo(s.meta).setAccessEnd(user.id, Date.now() - 1);
        expect(said(await s.send('owner', 'PATCH', `/api/v1/users/${user.id}`, { status: 'active' }))).toBe('ok');
        expect(await usersRepo(s.meta).findById(user.id)).toMatchObject({ status: 'active', accessEndsAt: null });
        expect((await signIn(user.email)).statusCode).toBe(200);
      });

      it('no date locks out a Super Admin: the run leaves them signed in and empties it', async () => {
        const owner = await person(['super-admin']);
        await usersRepo(s.meta).setAccessEnd(owner.user.id, Date.now() - 1);
        await runLeaving();
        expect(await usersRepo(s.meta).findById(owner.user.id)).toMatchObject({ status: 'active', accessEndsAt: null });
        expect(await slugs(owner.user.id)).toContain('super-admin');
      });

      it('a leaver rehired on their old address starts from nothing', async () => {
        const { key, user } = await person();
        const opened = await personLinksRepo(s.meta).open({ installId: (await rolesRepo(s.meta).findBySlug('hr-employee'))!.manifestId!, tableRef: s.t('employees'), rowKey: key, userId: user.id });
        if (opened.ok) await personLinksRepo(s.meta).markLinked(opened.link.id);
        await usersRepo(s.meta).setAccessEnd(user.id, Date.now() - 1);
        await runLeaving();
        const back = await s.mailOff(async () => invite({ row: await emptyRow(user.email), rehireOf: key, deliver: 'slip' }));
        expect(back).toMatchObject({ outcome: 'invited', userId: user.id });
        expect(await usersRepo(s.meta).findById(user.id)).toMatchObject({ status: 'invited', passwordHash: null });
        expect((await redeem(back.slip!.token)).statusCode).toBe(200);
      });

      it('after the leaving run the row reads ended, with the sign-in name Bring back takes', async () => {
        const { manifestsRepo, signInKey } = await import('@adminium/meta');
        const { peopleDoorOf } = await import('../src/people-accounts/guard.js');
        const { personTableOf, setAccessEnd } = await import('../src/people-accounts/service.js');
        const name = `lea.${engine.name}`;
        const user = await usersRepo(s.meta).create({ email: signInKey(name), name: 'Lea', passwordHash: hash });
        await rolesRepo(s.meta).assignToUser(user.id, await roleId('hr-employee'));
        const key = await emptyRow(null);
        await s.rows(`UPDATE ${real('employees')} SET user_id = '${user.id}' WHERE id = ${key}`);
        const opened = await personLinksRepo(s.meta).open({ installId: (await rolesRepo(s.meta).findBySlug('hr-employee'))!.manifestId!, tableRef: s.t('employees'), rowKey: key, userId: user.id });
        if (opened.ok) await personLinksRepo(s.meta).markLinked(opened.link.id);
        const install = (await manifestsRepo(s.meta, { encrypt: (v) => v, decrypt: (v) => v }).list('app')).find((one) => one.row.manifestKey === 'hr')!;
        const door = peopleDoorOf(install)!;
        const deps = { meta: s.meta, manager: s.manager, viewFor: (id: string) => factsViewFor(s.meta, id) };
        await setAccessEnd(deps, { door, person: (await personTableOf(deps, door))!, actorId: null, rowKey: key, lastDay: '2020-03-31' });
        await runLeaving();
        const access = async () => ((await s.get('hana', `/api/v1/apps/hr/people/access?rows=${key}`)).json() as { people: Record<string, unknown>[] }).people[0];
        expect(await access()).toEqual({ row: key, state: 'ended', signInName: name, linkLive: false, linkExpiresAt: null, mayIssue: false, why: 'ACCESS_ENDED' });
        const back = await invite({ row: key, rehireOf: key, signInName: name, deliver: 'slip' });
        expect(back).toMatchObject({ outcome: 'invited', userId: user.id });
        expect(await access()).toMatchObject({ state: 'invited', signInName: name });
        expect((await redeem(back.slip!.token)).statusCode).toBe(200);
        expect(await holder(key)).toBe(user.id);
      });

      it('GET /users/:id says when their access ends, to whoever may read the user', async () => {
        const { manifestsRepo } = await import('@adminium/meta');
        const { peopleDoorOf } = await import('../src/people-accounts/guard.js');
        const { personTableOf, setAccessEnd } = await import('../src/people-accounts/service.js');
        const { key, user } = await person();
        const read = async () => s.get('owner', `/api/v1/users/${user.id}`);
        expect((await read()).json()).toMatchObject({ id: user.id, status: 'active', accessEndsAt: null });
        const install = (await manifestsRepo(s.meta, { encrypt: (v) => v, decrypt: (v) => v }).list('app')).find((one) => one.row.manifestKey === 'hr')!;
        const door = peopleDoorOf(install)!;
        const deps = { meta: s.meta, manager: s.manager, viewFor: (id: string) => factsViewFor(s.meta, id) };
        const set = await setAccessEnd(deps, { door, person: (await personTableOf(deps, door))!, actorId: null, rowKey: key, lastDay: '2031-07-01' });
        expect(set.accessEndsAt).toBeGreaterThan(Date.now());
        const res = await read();
        expect(res.statusCode, res.body).toBe(200);
        expect(res.json()).toMatchObject({ id: user.id, status: 'active', accessEndsAt: set.accessEndsAt });
        // Whoever may not read users today may not read this either: a console viewer, and HR behind the screens-only wall.
        const viewer = await person(['viewer']);
        expect(said(await s.app.inject({ method: 'GET', url: `/api/v1/users/${user.id}`, headers: { cookie: viewer.cookie } }))).toBe('403 FORBIDDEN');
        expect(said(await s.get('hana', `/api/v1/users/${user.id}`))).toBe('403 APP_SCREENS_ONLY');
        await usersRepo(s.meta).setAccessEnd(user.id, Date.now() - 1);
        await runLeaving();
        expect((await read()).json()).toMatchObject({ status: 'suspended', accessEndsAt: null });
      });
    });

    describe('7. a link that could not be written', () => {
      it('leaves them active and unlinked, and the next sign-in repairs it', async () => {
        const key = await emptyRow('repair@example.test');
        const got = await s.mailOff(() => invite({ row: key, deliver: 'slip' }));
        const decorated = s.app as unknown as { settlePersonLinks: (id: string) => Promise<unknown> };
        const live = decorated.settlePersonLinks;
        decorated.settlePersonLinks = (id) => settlePersonLinks({ meta: s.meta, manager: s.manager, viewFor: (one) => factsViewFor(s.meta, one), writes: { update: () => Promise.reject(new Error('the source is down')) }, log: { warn: () => undefined } }, id);
        try {
          expect((await redeem(got.slip!.token)).statusCode).toBe(200);
        } finally {
          decorated.settlePersonLinks = live;
        }
        expect((await usersRepo(s.meta).findById(got.userId!))!.status).toBe('active');
        expect(await holder(key)).toBeNull();
        expect((await signIn('repair@example.test', NEW_PASSWORD)).statusCode).toBe(200);
        expect(await holder(key)).toBe(got.userId);
        expect((await personLinksRepo(s.meta).liveForUser(got.userId!))[0]?.linkedAt).not.toBeNull();
      });

      it('an account that already exists links only when its holder says so', async () => {
        const account = await usersRepo(s.meta).create({ email: 'existing@example.test', name: 'Existing', passwordHash: hash });
        const login = await signIn(account.email);
        const cookie = sessionCookie(login.headers['set-cookie']);
        const key = await emptyRow(account.email);
        await s.emails();
        expect(await invite({ row: key })).toMatchObject({ outcome: 'confirm-sent', emailSent: true });
        expect(await holder(key)).toBeNull();
        const mail = (await s.emails()).find((one) => one.to === account.email);
        const token = /confirm-person\/([A-Za-z0-9_-]+)/.exec(JSON.stringify(mail))![1]!;
        const yes = await s.app.inject({ method: 'POST', url: '/api/v1/me/person-link/confirm', headers: { cookie }, payload: { token } });
        expect(yes.statusCode, yes.body).toBe(200);
        expect(await holder(key)).toBe(account.id);
        expect(await slugs(account.id)).toEqual(['hr-employee']);
      });

      it('an account holding a console role or another app\'s is never mailed to confirm a row', async () => {
        made += 1;
        const viewer = await usersRepo(s.meta).create({ email: `viewer${String(made)}@example.test`, name: 'Viewer', passwordHash: hash });
        await rolesRepo(s.meta).assignToUser(viewer.id, await roleId('viewer'));
        const owner = (await usersRepo(s.meta).findById(s.ids['owner']!))!;
        for (const email of [viewer.email, owner.email]) {
          const key = await emptyRow(email);
          await s.emails();
          expect(await invite({ row: key })).toEqual({ row: key, outcome: 'refused', reason: 'ADDRESS_ON_ANOTHER_ACCOUNT' });
          expect(await s.mailOff(() => invite({ row: key, deliver: 'slip' }))).toEqual({ row: key, outcome: 'refused', reason: 'ADDRESS_ON_ANOTHER_ACCOUNT' });
          expect((await s.emails()).filter((one) => one.to === email)).toEqual([]);
          expect(await holder(key)).toBeNull();
        }
      });

      it('a Super Admin claims their own row once', async () => {
        const claimed = await s.send('owner', 'POST', '/api/v1/apps/hr/people/claim-me', { name: 'The Owner' });
        expect(claimed.statusCode, claimed.body).toBe(200);
        expect(await holder((claimed.json() as { row: string }).row)).toBe(s.ids['owner']);
        expect(reasonOf((await s.send('owner', 'POST', '/api/v1/apps/hr/people/claim-me', {})).body)).toBe('ALREADY_LINKED');
      });
    });

    describe('8. no mailbox, no mail', () => {
      it('an invitation, forgot and the queue itself', async () => {
        await s.emails();
        const got = await invite({ row: await emptyRow(null), signInName: `noa.${engine.name}` });
        expect(got).toMatchObject({ outcome: 'invited', emailSent: false });
        expect(got.slip?.short).toMatch(/^[0-9A-Z]{5}-[0-9A-Z]{5}$/);
        await s.app.inject({ method: 'POST', url: '/api/v1/auth/password/forgot', remoteAddress: ip(), payload: { email: `noa.${engine.name}` } });
        const queued = await enqueueEmail({ meta: s.meta, secret: TEST_SECRET }, { to: `noa.${engine.name}@no-mailbox.invalid`, templateKey: USER_INVITE_TEMPLATE_KEY, account: true, locale: 'en-US', vars: { appName: 'A', name: 'N', email: 'x', inviterName: 'I', activationUrl: 'https://example.test/x' }, counts: { expiresInDays: 7 } });
        expect(queued).toBeNull();
        expect((await s.emails()).filter((one) => one.to.includes('no-mailbox'))).toEqual([]);
        expect((await redeem(got.slip!.short!.toLowerCase())).statusCode).toBe(200);
        expect((await signIn(`noa.${engine.name}`, NEW_PASSWORD)).statusCode).toBe(200);
      });
    });

    describe('10. a way in HR made is shown to the person', () => {
      it('a printed slip is only for somebody with no mailbox', async () => {
        const target = await person();
        const res = await issue(target.key, 'slip');
        expect([said(res), reasonOf(res.body)], res.body).toEqual(['409 CONFLICT', 'HAS_MAILBOX']);
        expect(await passwordResetsRepo(s.meta).heldFor([target.user.id])).toEqual([]);
        expect((await me(target.cookie)).statusCode).toBe(200);
        await s.emails();
        expect((await issue(target.key, 'mail')).json()).toEqual({ emailSent: true });
        expect((await s.emails()).map((one) => one.to)).toContain(target.user.email);
      });

      it('whoever spends it, their next sign-in says so until they dismiss it; their notices and the log keep it', async () => {
        const target = await person(['hr-employee'], false);
        const token = (((await issue(target.key)).json()) as { slip: { token: string } }).slip.token;
        const issuedAt = (await usersRepo(s.meta).findById(target.user.id))!.credentialIssuedAt!;
        expect((await redeem(token)).statusCode).toBe(200);
        const cookie = sessionCookie((await signIn(target.user.email, NEW_PASSWORD)).headers['set-cookie']);
        const told = async () => ((await me(cookie)).json() as { data: { signInIssued: { at: number } | null } }).data.signInIssued;
        expect(await told()).toEqual({ at: issuedAt });
        const notices = (await s.app.inject({ method: 'GET', url: '/api/v1/me/notifications', headers: { cookie } })).json() as { data: { items: { kind: string; title: string }[] } };
        expect(notices.data.items.filter((one) => one.kind === 'account.signin-issued').map((one) => one.title)).toEqual([expect.stringMatching(/^HR issued a sign-in for you on /)]);
        const logged = await s.meta.db.selectFrom('adminium_audit_log').select(['action', 'changes']).where('actorId', '=', target.user.id).where('action', '=', 'password_reset').execute();
        expect(logged.map((one) => (typeof one.changes === 'string' ? JSON.parse(one.changes) : one.changes))).toEqual([{ after: { issuedBy: s.ids['hana'], issuedAt } }]);
        const issuedEntry = await s.meta.db.selectFrom('adminium_audit_log').select('id').where('action', '=', 'user.signin_link.issue').where('actorId', '=', s.ids['hana']!).execute();
        expect(issuedEntry.length).toBeGreaterThan(0);
        s.cookie[`told-${target.key}`] = cookie;
        expect(said(await s.send(`told-${target.key}`, 'POST', '/api/v1/me/sign-in-issued/dismiss'))).toBe('ok');
        expect(await told()).toBeNull();
        const again = sessionCookie((await signIn(target.user.email, NEW_PASSWORD)).headers['set-cookie']);
        expect(((await me(again)).json() as { data: { signInIssued: unknown } }).data.signInIssued).toBeNull();
      });
    });

    describe('11. a first invite to an address goes by mail', () => {
      it('a slip for somebody with an address is 409 HAS_MAILBOX, and no line of the request is made', async () => {
        const good = await emptyRow('s52-mail@example.test');
        const slipped = await emptyRow('s52-slip@example.test');
        const links = async () => (await s.meta.db.selectFrom('adminium_person_links').select('id').execute()).length;
        const before = await links();
        await s.emails();
        const res = await s.send('hana', 'POST', '/api/v1/apps/hr/people/invite', { rows: [{ row: good }, { row: slipped, deliver: 'slip' }] });
        expect([said(res), reasonOf(res.body)], res.body).toEqual(['409 CONFLICT', 'HAS_MAILBOX']);
        expect(res.body).not.toMatch(/"token"/);
        for (const email of ['s52-mail@example.test', 's52-slip@example.test']) expect(await usersRepo(s.meta).findByEmail(email)).toBeNull();
        expect(await links()).toBe(before);
        expect(await s.emails()).toEqual([]);
        const mailed = await invite({ row: slipped });
        expect(mailed).toMatchObject({ outcome: 'invited', emailSent: true });
        expect(mailed.slip).toBeUndefined();
        expect((await s.emails()).map((one) => one.to)).toContain('s52-slip@example.test');
      });

      it('while the install has no mail (MAIL_OFF) a slip is allowed, and the person is told on first use', async () => {
        const key = await emptyRow('s52-off@example.test');
        const got = await s.mailOff(() => invite({ row: key, deliver: 'slip' }));
        expect(got).toMatchObject({ outcome: 'invited', emailSent: false });
        const issuedAt = (await usersRepo(s.meta).findById(got.userId!))!.credentialIssuedAt;
        expect(issuedAt).not.toBeNull();
        expect((await redeem(got.slip!.token)).statusCode).toBe(200);
        const cookie = sessionCookie((await signIn('s52-off@example.test', NEW_PASSWORD)).headers['set-cookie']);
        expect(((await me(cookie)).json() as { data: { signInIssued: unknown } }).data.signInIssued).toEqual({ at: issuedAt });
      });

      it('somebody with no mailbox keeps the slip, mail on or not', async () => {
        const key = await emptyRow(null);
        made += 1;
        const got = await invite({ row: key, signInName: `s52.nomail${String(made)}`, deliver: 'slip' });
        expect(got).toMatchObject({ outcome: 'invited', emailSent: false });
        expect(got.slip?.token).toBeTruthy();
      });
    });

    describe('9. the limits', () => {
      it('a wrong token earns no counter of its own', async () => {
        const remoteAddress = `10.99.${String(engine.name.length)}.1`;
        const wrong = (n: number) => s.app.inject({ method: 'POST', url: '/api/v1/auth/password/reset', remoteAddress, payload: { token: `WRONG${String(10000 + n)}`, newPassword: NEW_PASSWORD } });
        for (let n = 0; n < 5; n += 1) expect((await wrong(n)).statusCode).toBe(401);
        expect((await wrong(5)).statusCode).toBe(429);
      });

      it('many people on one address sign in; one name does not get past five', async () => {
        const remoteAddress = `10.98.${String(engine.name.length)}.1`;
        const people = await Promise.all(Array.from({ length: 8 }, async (_, at) => usersRepo(s.meta).create({ email: `room${String(at)}.${engine.name}@example.test`, name: 'Room', passwordHash: hash })));
        const attempt = (email: string, password: string) => s.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress, payload: { email, password } });
        for (const one of people) expect((await attempt(one.email, ADMIN_PASSWORD)).statusCode).toBe(200);
        for (let at = 0; at < 4; at += 1) expect((await attempt(people[0]!.email, 'not-it')).statusCode).toBe(401);
        expect((await attempt(people[0]!.email, ADMIN_PASSWORD)).statusCode).toBe(429);
      }, 60_000);
    });
  });
}
