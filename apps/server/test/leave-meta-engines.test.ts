// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LEAVE DOOR ON EVERY META STORE. Leave's own rows are the app's, in the
 * source database; what the door writes to the meta store is its audit trail,
 * and what it reads there is who holds an account and the HR role. This runs
 * each kind of door on real SQLite, Postgres and MySQL meta stores.
 */
import { emailNoticeEndpointsRepo, jobsRepo, overridesRepo, permissionsRepo, rolesRepo, settingsRepo, userPrefsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { refOf } from '../../../packages/manifest/test/leave-fixture.js';
import { roleSlugFor } from '../src/apps/manifest-roles.js';
import { createNoticeEndpoints } from '../src/email/notices/endpoints.js';
import { applyReplay, openYears } from '../src/leave/apply.js';
import { leaveDailyJob } from '../src/leave/daily.js';
import { LEAVE_WEEKLY_JOB, leaveWeeklyJob } from '../src/leave/weekly.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { adminPasswordHash } from './auth-helpers.js';
import { asking, inPersonTransaction, LEAVE_NOW, leaveMailManifest, leavePeopleDoorManifest, leaveWorld, PERSON, TYPE, withTeamReportSwitch, withWeeklyMail, type LeaveWorld } from './leave-world.helpers.js';
import { said } from './whole-server.helpers.js';

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the leave door, meta on ${engine.name}`, () => {
    let handle: MetaHandle;
    let w: LeaveWorld;
    let now = LEAVE_NOW;
    const door = (rest: string) => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}${rest}`;
    const kept = (rest: string) => `/api/v1/leave/${w.connectionId}${rest}`;
    const audited = async (action: string): Promise<number> => (await handle.meta.db.selectFrom('adminium_audit_log').select('id').where('action', '=', action).execute()).length;
    const made = (reply: { body: string }) => (JSON.parse(reply.body) as { data: { id: unknown; updated_at: unknown } }).data;

    beforeAll(async () => {
      handle = await engine.make();
      w = await leaveWorld('sqlite', leaveMailManifest(), undefined, handle.meta, [], () => now);
      for (const [id, who] of [[PERSON.max, 'max'], [PERSON.ann, 'ann'], [PERSON.hana, 'hana']] as const) await w.rows(`UPDATE ${w.real('employees')} SET work_email = '${who}@foundry.test' WHERE id = ${String(id)}`);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
      await handle?.destroy();
    });

    it('audits a move, and reads who decides from the store', async () => {
      const asked = await w.ask('ann', asking());
      expect(asked.statusCode, asked.body).toBe(201);
      const row = made(asked);
      const before = await audited('record.update');
      // Hana holds HR by the store's roles, so she is told she does not decide this one by a 403, not a 404.
      expect(said(await w.send('hana', 'POST', door(`/${String(row.id)}/cancel`), { seen: { status: 'pending' } }))).toBe('403 LEAVE_NOT_DECIDER');
      const reply = await w.send('ann', 'POST', door(`/${String(row.id)}/cancel`), { seen: { status: 'pending', updated_at: String(row.updated_at) } });
      expect(said(reply), reply.body).toBe('ok');
      expect(await audited('record.update')).toBe(before + 1);
    });

    it('audits a decision and a cover', async () => {
      const asked = await w.ask('ann', asking({ first_day: '2026-12-21', last_day: '2026-12-22' }));
      expect(asked.statusCode, asked.body).toBe(201);
      const row = made(asked);
      const before = await audited('record.update');
      const decided = await w.send('max', 'POST', door(`/${String(row.id)}/decide`), { to: 'approved', seen: { status: 'pending', updated_at: String(row.updated_at) } });
      expect(said(decided), decided.body).toBe('ok');
      expect(await audited('record.update')).toBe(before + 1);
      const set = await w.send('max', 'POST', kept('/covers'), { for_user_id: w.ids['max'], cover_user_id: w.ids['hana'], from_day: '2026-12-28', to_day: '2026-12-29' });
      expect(set.statusCode, set.body).toBe(201);
      expect(await audited('leave.cover.set')).toBe(1);
      const ended = await w.send('max', 'DELETE', kept(`/covers/${String((JSON.parse(set.body) as { data: { id: string } }).data.id)}`));
      expect(said(ended), ended.body).toBe('ok');
      expect(await audited('leave.cover.end')).toBe(1);
      // Named by the cover's row: the account is read from the store's people, and the audit says which account it was.
      const byRow = await w.send('max', 'POST', kept('/covers'), { for_user_id: w.ids['max'], cover: { employee: PERSON.hana }, from_day: '2026-12-28', to_day: '2026-12-29' });
      expect(byRow.statusCode, byRow.body).toBe(201);
      expect((JSON.parse(byRow.body) as { data: { cover_user_id: string } }).data.cover_user_id).toBe(w.ids['hana']);
      const audit = await handle.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', 'leave.cover.set').orderBy('id').execute();
      expect(audit).toHaveLength(2);
      expect(JSON.stringify(audit.at(-1))).toContain(String(w.ids['hana']));
      expect(said(await w.send('max', 'DELETE', kept(`/covers/${String((JSON.parse(byRow.body) as { data: { id: string } }).data.id)}`)))).toBe('ok');
      const another = await w.ask('bob', asking({ employee_id: PERSON.bob, first_day: '2026-12-21', last_day: '2026-12-22' }));
      expect(another.statusCode, another.body).toBe(201);
      const held = made(another);
      const at = await audited('record.update');
      const applied = await w.send('max', 'POST', door('/contested/apply'), { approve: [String(held.id)], decline: [], seen: { [String(held.id)]: { status: 'pending', updated_at: String(held.updated_at) } } });
      expect(applied.statusCode, applied.body).toBe(200);
      expect((JSON.parse(applied.body) as { data: { approved: string[] } }).data.approved).toEqual([String(held.id)]);
      expect(await audited('record.update')).toBe(at + 1);
    });

    it('audits a report and a recorded absence', async () => {
      const before = await audited('record.create');
      const sick = await w.send('ann', 'POST', door('/sick'), { first_day: '2026-11-17', client_key: 'leave-meta-engine-key-0001' });
      expect(sick.statusCode, sick.body).toBe(201);
      const past = await w.send('hana', 'POST', door('/record-past'), { employee_id: PERSON.bob, type: TYPE.annual, first_day: '2026-11-02', last_day: '2026-11-02', reason: 'Forgot to book it' });
      expect(past.statusCode, past.body).toBe(201);
      expect(await audited('record.create')).toBe(before + 2);
    });

    it('audits a notice read, and an expiry notice sent and seen', async () => {
      const [notice] = await w.rows(`SELECT id FROM ${w.real('notices')} WHERE person_user_id = '${w.ids['max']!}' ORDER BY id`);
      expect(said(await w.send('max', 'POST', kept(`/notices/${String(notice!['id'])}/read`)))).toBe('ok');
      expect(await audited('leave.notice.read')).toBe(1);
      await w.rows(`INSERT INTO ${w.real('expiry_notices')} (employee_id, person_user_id, leave_type_id, source_year, kind, generation, at_risk, text, post_key) VALUES ('${String(PERSON.ann)}', '${w.ids['ann']!}', '${String(TYPE.annual)}', 2026, 'yearly', 1, 3000, 'You have 3 days left.', 'meta-engine-expiry')`);
      const [expiry] = await w.rows(`SELECT id FROM ${w.real('expiry_notices')}`);
      const sent = await w.send('hana', 'POST', kept(`/expiry/${String(expiry!['id'])}/send`));
      expect(said(sent), sent.body).toBe('ok');
      expect(await audited('leave.expiry.send')).toBe(1);
      const seen = await w.send('ann', 'POST', kept(`/expiry/${String(expiry!['id'])}/seen`));
      expect(said(seen), seen.body).toBe('ok');
      expect(await audited('leave.expiry.seen')).toBe(1);
    });

    it("reads HR from the role's named grant on the period runs, and audits a run only for HR", async () => {
      const role = (await rolesRepo(handle.meta).findBySlug(roleSlugFor('people', 'hr')))!;
      const ref = `${w.connectionId}/${w.t('period_runs')}`;
      const run = () => w.send('hana', 'POST', kept('/runs'), { kind: 'close', year: 2026 });
      const asked = await w.ask('ann', asking({ first_day: '2027-01-11', last_day: '2027-01-12' }));
      expect(asked.statusCode, asked.body).toBe(201);
      const card = async () => {
        const reply = await w.get('hana', door(`/${String(made(asked).id)}/card`));
        return reply.statusCode === 200 ? (JSON.parse(reply.body) as { data: { as: string } }).data.as : said(reply);
      };
      expect(await card()).toBe('hr');
      const ran = await run();
      expect(ran.statusCode, ran.body).toBe(201);
      expect(await audited('leave.run.preview')).toBe(1);
      const held = (await permissionsRepo(handle.meta).find(role.id, 'table', ref))!;
      expect(await permissionsRepo(handle.meta).revoke(role.id, 'table', ref)).toBe(true);
      try {
        expect(await card()).toBe('404 NOT_FOUND');
        expect(said(await run())).toBe('404 NOT_FOUND');
        expect(await audited('leave.run.preview')).toBe(1);
      } finally {
        await permissionsRepo(handle.meta).grant(role.id, 'table', ref, held.actions);
      }
      expect(await card()).toBe('hr');
    });

    it("answers the leave figures and Get started by this store's HR role and its personal columns", async () => {
      const role = (await rolesRepo(handle.meta).findBySlug(roleSlugFor('people', 'hr')))!;
      const ref = `${w.connectionId}/${w.t('leave_requests')}`;
      const id = w.t('leave_requests');
      const source = id.includes('.') ? { schema: id.split('.')[0]!, name: id.split('.')[1]! } : { name: id };
      const tiles = (who: string) => w.send(who, 'POST', '/api/v1/widget-data/query', { descriptor: { kind: 'leave-figures', connectionId: w.connectionId, source, shape: 'single-metric', leave: { figure: 'tiles', metric: 'people' } } });
      // HR's role shows no personal column of the requests yet: the figures are refused to HR as well.
      expect(said(await tiles('hana'))).toBe('403 TEAM_FIGURE_WHOLE_ONLY');
      const held = (await permissionsRepo(handle.meta).find(role.id, 'table', ref))!;
      await permissionsRepo(handle.meta).grant(role.id, 'table', ref, { ...held.actions, read_pii: true } as never);
      try {
        const reply = await tiles('hana');
        expect(reply.statusCode, reply.body).toBe(200);
        expect((JSON.parse(reply.body) as { result: { value: number } }).result.value).toBe(4);
        expect(said(await tiles('ann'))).toBe('403 TEAM_FIGURE_WHOLE_ONLY');
      } finally {
        await permissionsRepo(handle.meta).grant(role.id, 'table', ref, held.actions);
      }
      const setup = await w.get('hana', kept('/setup'));
      expect(setup.statusCode, setup.body).toBe(200);
      expect((JSON.parse(setup.body) as { data: { people: number; linked: number } }).data).toMatchObject({ people: 4, linked: 4 });
      expect(said(await w.get('ann', kept('/setup')))).toBe('404 NOT_FOUND');
    });

    it('proves a notice by its relay stamp read through this store, and audits runs applied and undone, and a fresh notice', async () => {
      await inPersonTransaction(w, 'sqlite', PERSON.bob, async (ctx) => {
        await openYears(ctx, [2026]);
        await applyReplay(ctx, { mode: 'absorb' });
      });
      await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = used + 7000, "left" = 7000 WHERE employee_id = '${String(PERSON.bob)}' AND source_year = 2026`);
      await w.rows(`INSERT INTO ${w.real('outbox_messages')} (kind, status, to_address, employee_id, sent_at, relay_accepted_at) VALUES ('leave-expiry', 'sent', 'bob@foundry.test', ${String(PERSON.bob)}, '2026-09-01 08:30:00', '2026-09-01 08:31:00')`);
      const [mail] = await w.rows(`SELECT MAX(id) AS id FROM ${w.real('outbox_messages')}`);
      await w.rows(`INSERT INTO ${w.real('expiry_notices')} (employee_id, person_user_id, leave_type_id, source_year, kind, generation, at_risk, carry_units, carry_until, text, outbox_id, sent_at, post_key) VALUES ('${String(PERSON.bob)}', '${w.ids['bob']!}', '${String(TYPE.annual)}', 2026, 'yearly', 1, 2000, 5000, '2027-03-31', 'You have days left.', ${String(mail!['id'])}, '2026-09-01 08:30:00', 'meta-engine-relay')`);
      const bob = async () => {
        const reply = await w.send('hana', 'POST', kept('/runs'), { kind: 'close', year: 2026 });
        expect(reply.statusCode, reply.body).toBe(201);
        const data = (JSON.parse(reply.body) as { data: { run: { id: string }; lines: { name: string; figures: Record<string, unknown> }[] } }).data;
        return { run: data.run.id, figures: data.lines.find((line) => line.name === 'Bob')!.figures };
      };
      expect((await bob()).figures).toMatchObject({ why: 'not-proved', noticeMissing: 'no-provider', lapse: 0 });
      const endpoints = createNoticeEndpoints({ meta: handle.meta, secret: TEST_SECRET, now: () => Date.UTC(2026, 7, 1) });
      const opened = (await endpoints.open('postmark'))!;
      await endpoints.noticed((await emailNoticeEndpointsRepo(handle.meta, { encrypt: (x) => x, decrypt: (x) => x }).byService(opened.status.service))!.id);
      const proved = await bob();
      expect(proved.figures).toMatchObject({ why: 'ok', lapse: 2000 });
      now = Date.UTC(2027, 0, 5, 9, 0);
      try {
        const applied = await w.send('hana', 'POST', kept(`/runs/${proved.run}/apply`), {});
        expect(said(applied), applied.body).toBe('ok');
        expect(await audited('leave.run.apply')).toBe(1);
        const [line] = await w.rows(`SELECT id FROM ${w.real('period_run_lines')} WHERE run_id = '${proved.run}' AND employee_id = '${String(PERSON.bob)}'`);
        const undone = await w.send('hana', 'POST', kept(`/runs/${proved.run}/undo`), { lines: [String(line!['id'])] });
        expect(said(undone), undone.body).toBe('ok');
        expect((JSON.parse(undone.body) as { data: { undone: string[] } }).data.undone).toEqual([String(line!['id'])]);
        expect(await audited('leave.run.undo')).toBe(1);
        // A lot the gate held gets a fresh notice from HR, and that is audited too. Held days go first, so Bob's booked days take some.
        await w.rows(`INSERT INTO ${w.real('leave_lots')} (employee_id, person_user_id, leave_type_id, tier, source_year, usable_from, expires_on, state, amount, used, moved, "left", post_key) VALUES ('${String(PERSON.bob)}', '${w.ids['bob']!}', '${String(TYPE.annual)}', NULL, 2025, '2025-01-01', '2025-12-31', 'held', 50000, 0, 0, 50000, 'grant:meta-engine-held')`);
        const [lot] = await w.rows(`SELECT id FROM ${w.real('leave_lots')} WHERE post_key = 'grant:meta-engine-held'`);
        const fresh = await w.send('hana', 'POST', kept(`/expiry/${String(lot!['id'])}/fresh`));
        expect(fresh.statusCode, fresh.body).toBe(201);
        expect((JSON.parse(fresh.body) as { data: { at_risk: number } }).data.at_risk).toBeGreaterThan(40_000);
        expect(await audited('leave.expiry.fresh')).toBe(1);
        // Every kind of run audits the same way: a change of terms here.
        const terms = await w.send('hana', 'POST', kept('/runs'), { kind: 'terms', year: 2026, scope: { employee_id: String(PERSON.bob) } });
        expect(terms.statusCode, terms.body).toBe(201);
        const run = (JSON.parse(terms.body) as { data: { run: { id: string }; lines: unknown[] } }).data;
        expect(run.lines).toHaveLength(1);
        const posted = await w.send('hana', 'POST', kept(`/runs/${run.run.id}/apply`), {});
        expect((JSON.parse(posted.body) as { data: { applied: string[] } }).data.applied).toHaveLength(1);
        expect(await audited('leave.run.apply')).toBe(2);
      } finally {
        now = LEAVE_NOW;
      }
    });

    it('audits nothing for a refusal', async () => {
      const before = await audited('leave.notice.read');
      expect(said(await w.send('ann', 'POST', kept('/notices/999999/read')))).toBe('404 NOT_FOUND');
      expect(await audited('leave.notice.read')).toBe(before);
    });
  });

  describe.skipIf(!engine.available)(`leaving, closure and opening runs, meta on ${engine.name}`, () => {
    let handle: MetaHandle;
    let w: LeaveWorld;
    const runs = (rest = '') => `/api/v1/leave/${w.connectionId}/runs${rest}`;
    const audited = async (action: string): Promise<number> => (await handle.meta.db.selectFrom('adminium_audit_log').select('id').where('action', '=', action).execute()).length;

    beforeAll(async () => {
      handle = await engine.make();
      w = await leaveWorld('sqlite', leavePeopleDoorManifest(), undefined, handle.meta);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
      await handle?.destroy();
    });

    it('ends access in this store, audits it with the run, and gives it back on undo', async () => {
      const asked = await w.ask('bob', asking({ employee_id: PERSON.bob, first_day: '2026-12-14', last_day: '2026-12-14' }));
      expect(asked.statusCode, asked.body).toBe(201);
      const preview = await w.send('hana', 'POST', runs(), { kind: 'leaver', scope: { employee_id: String(PERSON.bob) }, input: { last_day: '2026-11-30', announced: true } });
      expect(preview.statusCode, preview.body).toBe(201);
      const data = (JSON.parse(preview.body) as { data: { run: { id: string }; lines: { id: string }[] } }).data;
      const applied = await w.send('hana', 'POST', runs(`/${data.run.id}/apply`), {});
      expect((JSON.parse(applied.body) as { data: { applied: string[] } }).data.applied, applied.body).toHaveLength(1);
      expect((await usersRepo(handle.meta).findById(w.ids['bob']!))!.accessEndsAt).toBe(Date.UTC(2026, 11, 1));
      expect(await audited('leave.run.apply')).toBe(1);
      expect(await audited('user.access_end.set')).toBe(1);
      const undone = await w.send('hana', 'POST', runs(`/${data.run.id}/undo`), { lines: [data.lines[0]!.id] });
      expect((JSON.parse(undone.body) as { data: { undone: string[] } }).data.undone, undone.body).toHaveLength(1);
      expect((await usersRepo(handle.meta).findById(w.ids['bob']!))!.accessEndsAt).toBeNull();
      expect(await audited('user.access_end.set')).toBe(2);
      expect(await audited('leave.run.undo')).toBe(1);
    });

    it('audits opening balances applied and undone', async () => {
      const preview = await w.send('hana', 'POST', runs(), { kind: 'opening', input: { go_live: '2026-12-01', balances: [{ employee_id: String(PERSON.ann), left: 7000 }] } });
      expect(preview.statusCode, preview.body).toBe(201);
      const data = (JSON.parse(preview.body) as { data: { run: { id: string }; lines: { id: string; error: string | null }[] } }).data;
      expect(data.lines.map((line) => line.error)).toEqual([null]);
      const before = await audited('leave.run.apply');
      const applied = await w.send('hana', 'POST', runs(`/${data.run.id}/apply`), {});
      expect((JSON.parse(applied.body) as { data: { applied: string[] } }).data.applied, applied.body).toHaveLength(1);
      expect(await audited('leave.run.apply')).toBe(before + 1);
      const undone = await w.send('hana', 'POST', runs(`/${data.run.id}/undo`), { lines: [data.lines[0]!.id] });
      expect((JSON.parse(undone.body) as { data: { undone: string[] } }).data.undone, undone.body).toHaveLength(1);
      expect(await audited('leave.run.undo')).toBe(2);
    });

    it('audits a closure applied and undone', async () => {
      await w.rows(`INSERT INTO ${w.real(refOf('days'))} (id, location_id, day, name, kind) VALUES (200, '1', '2026-12-31', 'Closed', 'company')`);
      const preview = await w.send('hana', 'POST', runs(), { kind: 'closure', year: 2026 });
      expect(preview.statusCode, preview.body).toBe(201);
      const data = (JSON.parse(preview.body) as { data: { run: { id: string }; lines: { id: string }[] } }).data;
      expect(data.lines.length).toBeGreaterThan(0);
      const before = await audited('leave.run.apply');
      const applied = await w.send('hana', 'POST', runs(`/${data.run.id}/apply`), {});
      expect((JSON.parse(applied.body) as { data: { applied: string[] } }).data.applied, applied.body).toHaveLength(data.lines.length);
      expect(await audited('leave.run.apply')).toBe(before + 1);
      const undone = await w.send('hana', 'POST', runs(`/${data.run.id}/undo`), { lines: data.lines.map((line) => line.id) });
      expect((JSON.parse(undone.body) as { data: { undone: string[] } }).data.undone, undone.body).toHaveLength(data.lines.length);
      expect(await audited('leave.run.undo')).toBe(3);
    });
  });

  describe.skipIf(!engine.available)(`the leave morning, meta on ${engine.name}`, () => {
    let handle: MetaHandle;
    let w: LeaveWorld;
    let now = LEAVE_NOW;
    const morning = async (at: number): Promise<void> => {
      now = at;
      await jobsRepo(handle.meta).enqueue(leaveDailyJob(w.connectionId, at));
      await w.jobs();
    };
    const slugs = async (id: string): Promise<string[]> => (await rolesRepo(handle.meta).rolesForUser(id)).map((role) => role.slug).sort();

    beforeAll(async () => {
      handle = await engine.make();
      // The company with a Starter role beside its Employee one: a starter becomes an employee on their first day.
      const manifest = leavePeopleDoorManifest();
      const roles = manifest['roles'] as Record<string, unknown>[];
      const employee = roles.find((role) => role['key'] === 'employee')!;
      manifest['roles'] = [...roles, { ...employee, key: 'starter', name: 'Starter', invitedByApp: 'before-start' }];
      w = await leaveWorld('sqlite', withTeamReportSwitch(withWeeklyMail(manifest)), undefined, handle.meta, [], () => now);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
      await handle?.destroy();
    });

    it("moves a starter to employee on the morning of their first day, audited in this store, once; and tells the next person up", async () => {
      const noa = await usersRepo(handle.meta).create({ email: 'noa@foundry.test', name: 'Noa', passwordHash: await adminPasswordHash(), status: 'active' });
      await rolesRepo(handle.meta).assignToUser(noa.id, (await rolesRepo(handle.meta).findBySlug(roleSlugFor('people', 'starter')))!.id);
      await w.rows(`INSERT INTO ${w.real('employees')} (id, name, user_id, manager_id, position_id, location_id, listed, work_email) VALUES (20, 'Noa', '${noa.id}', 1, 1, 1, 1, 'noa@foundry.test')`);
      await w.rows(`INSERT INTO ${w.real(refOf('employment'))} (id, employee_id, start_date, status) VALUES (20, 20, '2026-11-19', 'active')`);
      await w.rows(`INSERT INTO ${w.real(refOf('terms'))} (id, employee_id, valid_from, pattern_id, share) VALUES (20, 20, '2026-11-19', 1, 1000)`);
      const started = async () => (await handle.meta.db.selectFrom('adminium_audit_log').select('changes').where('action', '=', 'user.role.follow').execute()).filter((row) => JSON.stringify(row.changes).includes(noa.id)).length;
      const asked = await w.ask('ann', asking());
      expect(asked.statusCode, asked.body).toBe(201);
      // Wednesday at 06:10 in Sheffield: not her day yet.
      await morning(Date.UTC(2026, 10, 18, 6, 10));
      expect(await slugs(noa.id)).toEqual([roleSlugFor('people', 'starter')]);
      // Thursday at 05:10 there: her day, but not yet her morning.
      await morning(Date.UTC(2026, 10, 19, 5, 10));
      expect(await slugs(noa.id)).toEqual([roleSlugFor('people', 'starter')]);
      await morning(Date.UTC(2026, 10, 19, 6, 10));
      expect(await slugs(noa.id)).toEqual([roleSlugFor('people', 'employee')]);
      expect(await started()).toBe(1);
      await morning(Date.UTC(2026, 10, 19, 6, 40));
      expect(await started()).toBe(1);
      // Max manages Ann and reports to nobody: once his wait has run out, HR may decide it too.
      expect((await w.rows(`SELECT employee_id, reason FROM ${w.real('notices')} WHERE kind = 'waited'`)).map((row) => [String(row['employee_id']), row['reason']])).toEqual([[String(PERSON.hana), 'hr']]);
    });

    it("keeps the absence-by-team switch in this store's leave word, and answers the report only while it is on", async () => {
      const stored = (await overridesRepo(handle.meta).listForConnection(w.connectionId)).find((row) => row.op === 'table.leave');
      expect(stored?.value['absenceByTeam']).toEqual({ table: w.t('settings'), column: 'absence_by_team_on' });
      const route = `/api/v1/leave/${w.connectionId}/absence-by-team?from=2026-11-01&to=2026-11-17`;
      // HR holds the role by this store's grants; with no settings row the report is off.
      expect(said(await w.get('hana', route))).toBe('403 LEAVE_TEAM_REPORT_OFF');
      await w.rows(`INSERT INTO ${w.real('settings')} (id, absence_by_team_on) VALUES (1, 1)`);
      const reply = await w.get('hana', route);
      expect(reply.statusCode, reply.body).toBe(200);
      // Every team is under five: each is named with its people and no figure.
      const data = (JSON.parse(reply.body) as { data: { teams: unknown[]; withheld: { key: string; people: number }[] } }).data;
      expect(data.teams).toEqual([]);
      expect(data.withheld.map((one) => one.key)).toEqual(['10', '20']);
      expect(said(await w.get('ann', route))).toBe('404 NOT_FOUND');
    });

    it("writes the weekly team note through this store's job queue, in the manager's language as this store keeps it", async () => {
      await w.rows(`UPDATE ${w.real('employees')} SET work_email = 'max@foundry.test' WHERE id = ${String(PERSON.max)}`);
      // The desk's address is read from this store: the server's public address and the install's slug.
      await settingsRepo(handle.meta).set('system.publicOrigin', 'https://people.foundry.test', { updatedBy: null });
      await userPrefsRepo(handle.meta).set(w.ids['max']!, { locale: 'de_DE' });
      for (const part of ['am', 'pm']) await w.rows(`INSERT INTO ${w.real('leave_days')} (request_id, employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('9901', '${String(PERSON.ann)}', '${w.ids['ann']!}', '${String(TYPE.sick)}', '2026-11-23', '${part}', 500, 1, 'reported', 'leave')`);
      // Friday 20 November at 06:10 in Sheffield.
      now = Date.UTC(2026, 10, 20, 6, 10);
      for (const at of [now, now + 20 * 60_000]) {
        await jobsRepo(handle.meta).enqueue(leaveWeeklyJob(w.connectionId, at));
        await w.jobs();
      }
      const jobs = await handle.meta.db.selectFrom('adminium_jobs').select(['status']).where('kind', '=', LEAVE_WEEKLY_JOB).execute();
      // Run twice in the hour, it is written once.
      expect(jobs.map((job) => job.status)).toEqual(['succeeded', 'succeeded']);
      expect((await w.rows(`SELECT employee_id, reason FROM ${w.real('notices')} WHERE kind = 'weekly'`)).map((row) => [String(row['employee_id']), row['reason']])).toEqual([[String(PERSON.max), 'manager']]);
      const [mail] = await w.rows(`SELECT body_override, to_address FROM ${w.real('outbox_messages')} WHERE kind = 'leave-weekly'`);
      expect(mail!['to_address']).toBe('max@foundry.test');
      // Ann's request of the first case still waits for Max, from this store's accounts.
      expect(String(mail!['body_override']).split('\n\n').slice(0, 4)).toEqual([
        'Offene Entscheidungen · 1\nAbwesenheit · Mo., 7. Dez. bis Mi., 9. Dez. 2026 · 3 Tage',
        'Warteschlange öffnen: https://people.foundry.test/apps/people/staff/approvals',
        'Nächste Woche abwesend · Mo., 23. Nov. bis So., 29. Nov. 2026',
        'Ann: Mo., 23. Nov.',
      ]);
    });
  });
}
