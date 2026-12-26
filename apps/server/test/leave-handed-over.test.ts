// SPDX-License-Identifier: MIT
/**
 * LEAVE HANDED TO AN ADD-ON, on SQLite, Postgres and MySQL: a rota keeps the
 * days somebody is away, one row a request, and nothing else about them.
 *
 *  - a request hands its days on when it is decided, a sick report when it is
 *    made; moved days move there, and a request taken back is taken back;
 *  - the state and the dates a verb decides reach the add-on as they were
 *    decided, also when a run (somebody leaving, a recount) wrote them;
 *  - which kind of leave it is never leaves the app: a sick day and a day's
 *    holiday are the same row there;
 *  - the add-on switched off, or absent: leave goes on as ever. One that
 *    cannot answer refuses the save, and a taking back always goes through.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

import { createAddOnStore, sha512Integrity } from '../src/add-ons/store.js';
import { packageTarball } from './app-bundle-helpers.js';
import { vanKit, vanKitFiles } from './fixtures/van-kit/index.js';
import { asking, clearLeave, leaveAppManifest, leaveWorld, PERSON, type LeaveWorld } from './leave-world.helpers.js';
import { refOf } from '../../../packages/manifest/test/leave-fixture.js';
import { LEGS, said } from './whole-server.helpers.js';

type Doc = Record<string, unknown>;
interface Card {
  id: string;
  status: string;
  first_day: string | null;
  last_day: string | null;
  updated_at: string | null;
}

/** The company, whose leave goes to the rota when there is one. */
function company(onChange: 'repost' | null = 'repost'): Doc {
  const doc = leaveAppManifest();
  const requests = (doc['requiredSchema'] as { tables: Doc[] }).tables.find((table) => table['ref'] === 'leave_requests')!;
  requests['postings'] = [
    {
      id: 'away',
      into: { addOn: 'van-kit', ledger: 'days', action: 'away' },
      post: { on: { to: ['approved', 'reported', 'recorded'] } },
      reverse: { on: { to: ['withdrawn', 'cancelled'] } },
      ...(onChange === null ? {} : { onChange }),
      map: { person: 'employee_id', first_day: 'first_day', last_day: 'last_day' },
    },
  ];
  doc['compatibility'] = { ...(doc['compatibility'] as Doc), minAdminiumVersion: '0.4.17' };
  doc['addOns'] = { suggests: [{ key: 'van-kit', range: '^1.0.0', reason: { 'en-US': 'Shows who is away on the plan.' } }] };
  return doc;
}

/** The add-on, put into the running company. */
async function addRota(w: LeaveWorld): Promise<void> {
  const kit = vanKit();
  const tarball = packageTarball({ 'package.json': JSON.stringify({ name: '@adminiumjs/add-on-van-kit' }), 'dist/client.js': 'export const register = () => {};', ...vanKitFiles(kit) });
  await createAddOnStore({ dataDir: w.dataDir }).stage({ key: 'van-kit', version: '1.0.0', tarball, expectedIntegrity: sha512Integrity(tarball) });
  const added = await w.send('owner', 'POST', '/api/v1/add-ons', { key: 'van-kit', version: '1.0.0', attachTo: ['people'] });
  expect(added.statusCode, added.body).toBe(200);
}

let keys = 0;
const key = () => `leave-handed-over-key-${String((keys += 1)).padStart(6, '0')}`;

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`leave handed to an add-on [${dialect}]`, () => {
    let w: LeaveWorld;
    const trusted = process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
    const base = () => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}`;
    const runs = (rest = '') => `/api/v1/leave/${w.connectionId}/runs${rest}`;
    const verb = (who: string, card: Card, name: string, body: Doc) => w.send(who, 'POST', `${base()}/${card.id}/${name}`, { seen: { status: card.status, updated_at: card.updated_at }, ...body });
    const ok = async (reply: ReturnType<LeaveWorld['send']>): Promise<Card> => {
      const res = await reply;
      expect(res.statusCode, res.body).toBeLessThan(300);
      return (JSON.parse(res.body) as { data: Card }).data;
    };
    const day = (value: unknown): string => (value instanceof Date ? new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString() : String(value)).slice(0, 10);
    /** The rota's days away, as `request: person first–last state`. */
    const plan = async () => (await w.rows('SELECT source_row, person_row, first_day, last_day, state FROM van_kit_days_off ORDER BY id')).map((row) => `${String(row['source_row'])}: ${String(row['person_row'])} ${day(row['first_day'])}–${day(row['last_day'])} ${String(row['state'])}`);
    const receipts = async (id: string) => (await w.rows(`SELECT phase, round FROM van_kit_postings WHERE source_row = '${id}' ORDER BY id`)).map((row) => `${String(row['phase'])}${String(row['round'])}`);
    const ask = (who: 'ann' | 'bob', first: string, last: string) => ok(w.ask(who, asking({ employee_id: PERSON[who], first_day: first, last_day: last })) as never);
    const approved = async (who: 'ann' | 'bob', first: string, last: string) => ok(verb('max', await ask(who, first, last), 'decide', { to: 'approved' }));
    const misbehave = (how: string | null) => w.rows(`UPDATE van_kit_settings SET misbehave = ${how === null ? 'NULL' : `'${how}'`}`);
    const attach = (enabled: boolean) => w.send('owner', 'PATCH', '/api/v1/add-ons/van-kit', { attachedTo: 'people', enabled });
    const rule = (enabled: boolean) => w.send('owner', 'PATCH', `/api/v1/connections/${w.connectionId}/tables/${encodeURIComponent(w.t('leave_requests'))}/postings/away/switch`, { enabled });
    const run = async (body: Doc): Promise<{ id: string; lines: { id: string }[] }> => {
      const reply = await w.send('hana', 'POST', runs(), body);
      expect(reply.statusCode, reply.body).toBe(201);
      const { data } = JSON.parse(reply.body) as { data: { run: { id: string }; lines: { id: string }[] } };
      return { id: data.run.id, lines: data.lines };
    };
    const apply = async (id: string) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/apply`), {});
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { applied: string[]; failed: { code: string }[] } }).data;
    };
    const undo = async (id: string, lines: string[]) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/undo`), { lines });
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { undone: string[]; refused: { code: string }[] } }).data;
    };

    beforeAll(async () => {
      process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = 'van-kit';
      w = await leaveWorld(dialect, company());
      // Before there is a rota, leave is leave.
      const before = await approved('ann', '2027-01-11', '2027-01-12');
      expect(before.status).toBe('approved');
      await addRota(w);
      expect(await plan()).toEqual([]);
    }, 240_000);
    afterAll(async () => {
      await w?.close();
      if (trusted === undefined) delete process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
      else process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = trusted;
    });
    beforeEach(async () => {
      await misbehave(null);
      await w.rows('DELETE FROM van_kit_days_off');
      await w.rows('DELETE FROM van_kit_postings');
      await clearLeave(w);
      await w.rows(`UPDATE ${w.real('employees')} SET left_on = NULL`);
    });

    it('hands the days on when a request is approved, moves them with it, and takes them back when it is withdrawn', async () => {
      const waiting = await ask('ann', '2026-12-07', '2026-12-09');
      expect(await plan()).toEqual([]);
      const yes = await ok(verb('max', waiting, 'decide', { to: 'approved' }));
      expect(await plan()).toEqual([`${yes.id}: 2 2026-12-07–2026-12-09 on`]);

      const asked = await ok(verb('ann', yes, 'change/ask', { first_day: '2026-12-08', last_day: '2026-12-10' }));
      // Asked is not decided.
      expect(await plan()).toEqual([`${yes.id}: 2 2026-12-07–2026-12-09 on`]);
      const moved = await ok(verb('max', asked, 'change/decide', { to: 'approved' }));
      expect(moved).toMatchObject({ first_day: '2026-12-08', last_day: '2026-12-10' });
      expect(await plan()).toEqual([`${yes.id}: 2 2026-12-08–2026-12-10 on`]);
      expect(await receipts(yes.id)).toEqual(['post1', 'reverse1', 'post2']);

      await ok(verb('max', moved, 'withdraw', { reason: 'Needed that week' }));
      expect(await plan()).toEqual([`${yes.id}: 2 2026-12-08–2026-12-10 off`]);
      expect(await receipts(yes.id)).toEqual(['post1', 'reverse1', 'post2', 'reverse2']);
    });

    it('says a sick day as it says any other, a day longer and back early with it', async () => {
      const sick = await ok(w.send('ann', 'POST', `${base()}/sick`, { first_day: '2026-11-16', client_key: key() }));
      const longer = `${sick.id}: 2 2026-11-16–2026-11-17 on`;
      expect(sick).toMatchObject({ status: 'reported', last_day: '2026-11-17' });
      expect(await plan()).toEqual([longer]);
      const back = await ok(verb('max', sick, 'sick/end', { day: '2026-11-16' }));
      expect(await plan()).toEqual([`${sick.id}: 2 2026-11-16–2026-11-16 on`]);
      expect(await receipts(sick.id)).toEqual(['post1', 'reverse1', 'post2']);
      expect(back.status).toBe('closed');

      // Beside it, a day's holiday, and a day off recorded by HR: nothing the rota holds tells them apart.
      const holiday = await approved('bob', '2026-11-18', '2026-11-18');
      const past = await ok(w.send('hana', 'POST', `${base()}/record-past`, { employee_id: PERSON.bob, type: 3, first_day: '2026-11-12', last_day: '2026-11-12', reason: 'Forgot to ask' }));
      expect(past.status).toBe('recorded');
      const rows = await w.rows('SELECT * FROM van_kit_days_off ORDER BY id');
      expect(rows).toHaveLength(3);
      const own = new Set(['id', 'source_row', 'person_row', 'first_day', 'last_day', 'receipt_id']);
      const same = rows.map((row) => Object.fromEntries(Object.entries(row).filter(([column]) => !own.has(column))));
      expect(same[1]).toEqual(same[0]);
      expect(same[2]).toEqual(same[0]);
      expect(rows.map((row) => String(row['source_row']))).toEqual([sick.id, holiday.id, past.id]);
      const told = JSON.stringify([rows, await w.rows('SELECT * FROM van_kit_postings')]);
      expect(told).not.toMatch(/reported|recorded|approved|sick|annual|unpaid/);
    });

    it('takes a sick report that runs on another day further', async () => {
      const friday = await ok(w.send('bob', 'POST', `${base()}/sick`, { first_day: '2026-11-13', client_key: key() }));
      await w.rows(`UPDATE ${w.real('leave_requests')} SET last_day = '2026-11-16' WHERE id = ${friday.id}`);
      await w.rows(`DELETE FROM ${w.real('leave_days')} WHERE request_id = '${friday.id}' AND day > '2026-11-16'`);
      await ok(verb('bob', { ...friday }, 'sick/extend', { day: '2026-11-17' }));
      expect(await plan()).toEqual([`${friday.id}: 3 2026-11-13–2026-11-17 on`]);
    });

    it('tells of somebody leaving: a leave cut short ends there too, a closed one stays, and the undo puts it back', async () => {
      const across = await approved('bob', '2026-11-27', '2026-12-02');
      const later = await approved('bob', '2026-12-14', '2026-12-14');
      const stands = [`${across.id}: 3 2026-11-27–2026-12-02 on`, `${later.id}: 3 2026-12-14–2026-12-14 on`];
      expect(await plan()).toEqual(stands);
      const left = await run({ kind: 'leaver', scope: { employee_id: String(PERSON.bob) }, input: { last_day: '2026-11-30', announced: true } });
      expect(await plan()).toEqual(stands);
      expect(await apply(left.id)).toMatchObject({ applied: [left.lines[0]!.id], failed: [] });
      // Closed is not withdrawn: the days were theirs, and nobody plans somebody who left.
      expect(await plan()).toEqual([`${across.id}: 3 2026-11-27–2026-11-30 on`, stands[1]]);
      expect(await undo(left.id, [left.lines[0]!.id])).toMatchObject({ undone: [left.lines[0]!.id], refused: [] });
      expect(await plan()).toEqual(stands);
      expect(await receipts(across.id)).toEqual(['post1', 'reverse1', 'post2', 'reverse2', 'post3']);
      expect(await receipts(later.id)).toEqual(['post1']);
      const audited = await w.meta.db.selectFrom('adminium_audit_log').select(['action', 'actorId']).where('action', 'like', 'ledger.%').where('actorId', '=', w.ids['hana']!).execute();
      expect(audited.map((row) => row.action).slice(-4)).toEqual(['ledger.reversed', 'ledger.posted', 'ledger.reversed', 'ledger.posted']);
    });

    it('says nothing of a recount, which moves neither the days nor the state', async () => {
      const across = await approved('bob', '2026-12-14', '2026-12-16');
      await w.rows(`INSERT INTO ${w.real(refOf('days'))} (id, location_id, day, name, kind) VALUES (90, '1', '2026-12-15', 'Founders', 'holiday')`);
      const recount = await run({ kind: 'recount', year: 2026, input: { reason: 'Extra day off' } });
      const done = await apply(recount.id);
      expect(done.failed).toEqual([]);
      expect(done.applied).not.toEqual([]);
      await w.rows(`DELETE FROM ${w.real(refOf('days'))} WHERE id = 90`);
      expect((await w.rows(`SELECT units FROM ${w.real('leave_requests')} WHERE id = ${across.id}`)).map((row) => Number(row['units']))).toEqual([2000]);
      expect(await receipts(across.id)).toEqual(['post1']);
    });

    it('takes leave brought over as history, and does not remove one that was handed on since', async () => {
      const opening = await run({ kind: 'opening', input: { go_live: '2026-11-17', balances: [{ employee_id: String(PERSON.bob), left: 9000 }], agreed: [{ employee_id: String(PERSON.bob), first_day: '2026-12-14', last_day: '2026-12-15' }] } });
      expect((await apply(opening.id)).failed).toEqual([]);
      const [brought] = await w.rows(`SELECT id, status FROM ${w.real('leave_requests')}`);
      expect(brought!['status']).toBe('approved');
      expect(await plan()).toEqual([]);
      // Closed when they leave, and approved again by the undo: that is the engine's own move, and it hands the days on.
      const left = await run({ kind: 'leaver', scope: { employee_id: String(PERSON.bob) }, input: { last_day: '2026-11-30', announced: true } });
      expect((await apply(left.id)).failed).toEqual([]);
      expect((await undo(left.id, [left.lines[0]!.id])).refused).toEqual([]);
      expect(await plan()).toEqual([`${String(brought!['id'])}: 3 2026-12-14–2026-12-15 on`]);
      const gone = await undo(opening.id, opening.lines.map((line) => line.id));
      expect(gone.undone).toEqual([]);
      expect(gone.refused.map((one) => one.code)).toEqual(['POSTING_REFUSED']);
      expect(await w.rows(`SELECT id FROM ${w.real('leave_requests')}`)).toHaveLength(1);
    });

    it('goes on as ever while the rota is switched off, and still takes back what it was given', async () => {
      const yes = await approved('ann', '2026-12-07', '2026-12-09');
      expect((await rule(false)).statusCode).toBe(200);
      try {
        const quiet = await approved('ann', '2026-12-14', '2026-12-14');
        expect(quiet.status).toBe('approved');
        await ok(verb('max', yes, 'withdraw', { reason: 'Needed that week' }));
        expect(await plan()).toEqual([`${yes.id}: 2 2026-12-07–2026-12-09 off`]);
      } finally {
        expect((await rule(true)).statusCode).toBe(200);
      }
      await approved('ann', '2026-12-21', '2026-12-21');
      expect(await plan()).toHaveLength(2);
    });

    it('refuses to approve what the rota cannot take, and always lets it be withdrawn', async () => {
      const yes = await approved('ann', '2026-12-07', '2026-12-09');
      const waiting = await ask('ann', '2026-12-14', '2026-12-14');
      await misbehave('throw');
      const refused = await verb('max', waiting, 'decide', { to: 'approved' });
      expect(said(refused)).toBe('409 POSTING_REFUSED');
      const [still] = await w.rows(`SELECT status FROM ${w.real('leave_requests')} WHERE id = ${waiting.id}`);
      expect(still!['status']).toBe('pending');
      // Nothing of the refused approval stays: no signature, no notice of it.
      expect((await w.rows(`SELECT kind FROM ${w.real('request_events')} WHERE request_id = '${waiting.id}'`)).map((row) => row['kind'])).not.toContain('approved');
      // A run says so on the person's line, and goes on.
      const left = await run({ kind: 'leaver', scope: { employee_id: String(PERSON.ann) }, input: { last_day: '2026-12-08', announced: true } });
      expect((await apply(left.id)).failed.map((one) => one.code)).toEqual(['POSTING_REFUSED']);
      expect((await w.rows(`SELECT left_on FROM ${w.real('employees')} WHERE id = 2`))[0]!['left_on']).toBeNull();

      // An add-on that cannot be asked at all, here one switched off for the app: nothing new, and what was given is still taken back.
      await misbehave(null);
      expect((await attach(false)).statusCode).toBe(200);
      try {
        expect(said(await verb('max', waiting, 'decide', { to: 'approved' }))).toBe('409 POSTING_REFUSED');
        expect((await ok(verb('max', yes, 'withdraw', { reason: 'Needed that week' }))).status).toBe('withdrawn');
      } finally {
        expect((await attach(true)).statusCode).toBe(200);
      }
      expect(await receipts(yes.id)).toEqual(['post1', 'reverse1']);
    });

    it('takes twenty decisions at once, each handed on once', async () => {
      const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14'];
      const waiting: Card[] = [];
      for (const one of days) for (const who of ['ann', 'bob'] as const) waiting.push(await ask(who, one, one));
      const replies = await Promise.all(waiting.map((card) => verb('max', card, 'decide', { to: 'approved' })));
      expect(replies.map(said)).toEqual(replies.map(() => 'ok'));
      const rows = await plan();
      expect(rows).toHaveLength(20);
      expect(new Set(rows).size).toBe(20);
      for (const card of waiting) expect(await receipts(card.id)).toEqual(['post1']);
    }, 60_000);
  });

  describe.skipIf(!available)(`leave handed on by a rule that is not posted again [${dialect}]`, () => {
    let w: LeaveWorld;
    const trusted = process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
    beforeAll(async () => {
      process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = 'van-kit';
      w = await leaveWorld(dialect, company(null));
      await addRota(w);
    }, 240_000);
    afterAll(async () => {
      await w?.close();
      if (trusted === undefined) delete process.env['ADMINIUM_ADD_ON_DEV_TRUST'];
      else process.env['ADMINIUM_ADD_ON_DEV_TRUST'] = trusted;
    });

    it('holds the days as they were handed over, whoever moves them', async () => {
      const at = `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}`;
      const sick = JSON.parse((await w.send('ann', 'POST', `${at}/sick`, { first_day: '2026-11-16', client_key: key() })).body) as { data: Card };
      const seen = { status: 'reported', updated_at: sick.data.updated_at };
      const moved = await w.send('max', 'POST', `${at}/${sick.data.id}/sick/end`, { seen, day: '2026-11-16' });
      expect(said(moved), moved.body).toBe('409 POSTING_REFUSED');
      expect((JSON.parse(moved.body) as { error: { details: Doc } }).error.details).toMatchObject({ reason: 'mapped-changed', column: 'last_day' });
      expect((await w.rows(`SELECT status FROM ${w.real('leave_requests')}`))[0]!['status']).toBe('reported');
    });
  });
}
