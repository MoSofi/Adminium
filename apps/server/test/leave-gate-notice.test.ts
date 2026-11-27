// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE GATE THROUGH THE ROUTES, on SQLite, Postgres and MySQL: what proves a
 * notice reached somebody (read live from its outbox row), what the close does
 * with days nothing proves, how a held lot leaves on a fresh notice, and what
 * the outer limit of a German policy does (nothing, by itself).
 */
import { emailNoticeEndpointsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createConsentService } from '../src/consent/index.js';
import { createNoticeEndpoints } from '../src/email/notices/endpoints.js';
import { applyReplay, openYears } from '../src/leave/apply.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, type Reply } from './whole-server.helpers.js';
import { asking, clearLeave, inPersonTransaction, LEAVE_NOW, leaveMailManifest, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

const JAN = Date.UTC(2027, 0, 5, 9, 0);

interface Line {
  id: string;
  name: string;
  outcome: string;
  figures: Record<string, unknown>;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the gate's notice [${dialect}]`, () => {
    let w: LeaveWorld;
    let now = LEAVE_NOW;
    const runs = (rest = '') => `/api/v1/leave/${w.connectionId}/runs${rest}`;
    const linesOf = (reply: Reply) => (JSON.parse(reply.body) as { data: { run: { id: string }; lines: Line[] } }).data;
    const bob = async (): Promise<Line> => {
      const reply = await w.send('hana', 'POST', runs(), { kind: 'close', year: 2026 });
      expect(reply.statusCode, reply.body).toBe(201);
      return linesOf(reply).lines.find((line) => line.name === 'Bob')!;
    };
    const run = async (): Promise<{ id: string; line: Line }> => {
      const reply = await w.send('hana', 'POST', runs(), { kind: 'close', year: 2026 });
      expect(reply.statusCode, reply.body).toBe(201);
      const data = linesOf(reply);
      return { id: data.run.id, line: data.lines.find((line) => line.name === 'Bob')! };
    };
    const apply = async (id: string) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/apply`), {});
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { applied: string[]; changed: string[]; failed: unknown[] } }).data;
    };
    const left = dialect === 'mysql' ? '`left`' : '"left"';
    /** Opens Bob's 2026 and sets each of its lots to these amounts, in the order they were made. */
    const open = async (...amounts: number[]) => {
      await inPersonTransaction(w, dialect, PERSON.bob, async (ctx) => {
        await openYears(ctx, [2026]);
        await applyReplay(ctx, { mode: 'absorb' });
      }, TYPE.annual, LEAVE_NOW);
      const lots = await w.rows(`SELECT id FROM ${w.real('leave_lots')} WHERE employee_id = '${String(PERSON.bob)}' ORDER BY id`);
      for (const [i, lot] of lots.entries()) await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = ${String(amounts[i] ?? 0)}, ${left} = ${String(amounts[i] ?? 0)} WHERE id = ${String(lot['id'])}`);
    };
    const value = (one: string | null | number) => (one === null ? 'NULL' : typeof one === 'number' ? String(one) : `'${one}'`);
    const notice = (over: { at_risk?: number; carry_units?: number; sent_at?: string | null; seen_at?: string | null; kind?: string; generation?: number; outbox_id?: number | null } = {}) => {
      const row = { at_risk: 2000, carry_units: 5000, sent_at: '2026-09-01 08:30:00', seen_at: '2026-09-02 09:00:00', kind: 'yearly', generation: 1, outbox_id: null, ...over };
      return w.rows(`INSERT INTO ${w.real('expiry_notices')} (employee_id, person_user_id, leave_type_id, source_year, kind, generation, at_risk, carry_units, carry_until, text, language, outbox_id, sent_at, seen_at, post_key) VALUES ('${String(PERSON.bob)}', '${w.ids['bob']!}', '${String(TYPE.annual)}', 2026, '${row.kind}', ${String(row.generation)}, ${String(row.at_risk)}, ${String(row.carry_units)}, '2027-03-31', 'You have days left.', 'en-US', ${value(row.outbox_id)}, ${value(row.sent_at)}, ${value(row.seen_at)}, 'expiry:${String(PERSON.bob)}:${row.kind}:${String(row.generation)}')`);
    };
    /** The mail a notice went as, as the sender leaves it: sent, and stamped by the relay or not. */
    const mail = async (accepted: string | null): Promise<number> => {
      await w.rows(`INSERT INTO ${w.real('outbox_messages')} (kind, status, to_address, employee_id, sent_at, relay_accepted_at) VALUES ('leave-expiry', 'sent', 'bob@foundry.test', ${String(PERSON.bob)}, '2026-09-01 08:30:00', ${value(accepted)})`);
      return Number((await w.rows(`SELECT MAX(id) AS id FROM ${w.real('outbox_messages')}`))[0]!['id']);
    };
    const liveEndpoint = async (): Promise<void> => {
      const endpoints = createNoticeEndpoints({ meta: w.meta, secret: TEST_SECRET, now: () => Date.UTC(2026, 7, 1) });
      const opened = (await endpoints.open('postmark'))!;
      const row = (await emailNoticeEndpointsRepo(w.meta, { encrypt: (x) => x, decrypt: (x) => x }).byService(opened.status.service))!;
      await endpoints.noticed(row.id);
    };
    const lotsOf = async () => (await w.rows(`SELECT state, amount, used, moved, ${left} AS remaining, tier FROM ${w.real('leave_lots')} WHERE employee_id = '${String(PERSON.bob)}' ORDER BY id`)).map((row) => ({ state: String(row['state']), amount: Number(row['amount']), used: Number(row['used']), moved: Number(row['moved']), left: Number(row['remaining']) }));
    const entries = async () => (await w.rows(`SELECT kind, out_units FROM ${w.real('leave_entries')} WHERE employee_id = '${String(PERSON.bob)}' ORDER BY id`)).map((row) => `${String(row['kind'])}:${String(row['out_units'])}`);

    beforeAll(async () => {
      w = await leaveWorld(dialect, leaveMailManifest(), undefined, undefined, [], () => now);
      await w.rows(`UPDATE ${w.real('employees')} SET work_email = 'bob@foundry.test' WHERE id = ${String(PERSON.bob)}`);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      now = JAN;
      await w.rows(`DELETE FROM ${w.real('outbox_messages')}`);
      await clearLeave(w);
      await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'england-wales'`);
      await w.meta.db.deleteFrom('adminium_email_notice_endpoints').execute();
      await w.meta.db.deleteFrom('adminium_stop_list').execute();
      await w.meta.db.updateTable('adminium_users').set({ credentialIssuedAt: null, credentialIssuedBy: null }).execute();
    });

    describe('what proves a notice nobody said they saw', () => {
      it('takes the relay\'s stamp on its outbox row, once a mail service reports here', async () => {
        await open(7000);
        await notice({ seen_at: null, outbox_id: await mail('2026-09-01 08:31:00') });
        expect((await bob()).figures).toMatchObject({ group: 'noNotice', why: 'not-proved', noticeMissing: 'no-provider', lapse: 0, held: 2000 });
        await liveEndpoint();
        expect((await bob()).figures).toMatchObject({ group: 'wouldLapse', why: 'ok', noticeMissing: null, lapse: 2000, held: 0 });
      });

      it('reads the stamp live: a bounce that took it off takes the proof away', async () => {
        await liveEndpoint();
        await open(7000);
        const id = await mail('2026-09-01 08:31:00');
        await notice({ seen_at: null, outbox_id: id });
        expect((await bob()).figures).toMatchObject({ lapse: 2000 });
        await w.rows(`UPDATE ${w.real('outbox_messages')} SET status = 'failed', relay_accepted_at = NULL WHERE id = ${String(id)}`);
        expect((await bob()).figures).toMatchObject({ why: 'not-proved', noticeMissing: 'not-accepted', lapse: 0, held: 2000 });
      });

      it('takes nothing from an address on the stop list', async () => {
        await liveEndpoint();
        await open(7000);
        await notice({ seen_at: null, outbox_id: await mail('2026-09-01 08:31:00') });
        await createConsentService({ meta: w.meta, secret: TEST_SECRET }).stop.add({ address: 'bob@foundry.test', reason: 'bounce', origin: 'Postmark', at: Date.UTC(2026, 8, 3) });
        expect((await bob()).figures).toMatchObject({ why: 'not-proved', noticeMissing: 'stopped', held: 2000 });
      });

      it('takes nothing from a notice with no mail, though it was marked sent', async () => {
        await liveEndpoint();
        await open(7000);
        await notice({ seen_at: null });
        expect((await bob()).figures).toMatchObject({ why: 'not-proved', noticeMissing: 'not-accepted', held: 2000 });
      });

      it('does not take a "seen" within 14 days of a sign-in link HR was handed', async () => {
        await open(7000);
        await notice();
        expect((await bob()).figures).toMatchObject({ lapse: 2000 });
        await usersRepo(w.meta).stampCredentialIssued(w.ids['bob']!, w.ids['hana']!, Date.UTC(2026, 7, 28));
        expect((await bob()).figures).toMatchObject({ why: 'not-proved', noticeMissing: 'no-provider', lapse: 0, held: 2000 });
      });
    });

    describe('held days', () => {
      it('holds what nothing proves, keeps it spendable first, and lapses it only on a fresh notice in good time', async () => {
        await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'germany'`);
        await open(3000, 1000);
        const first = await run();
        expect(first.line.figures).toMatchObject({ stage: 'year-end', group: 'noNotice', why: 'no-notice', carry: 0, lapse: 0, held: 4000, atHoldLimit: false });
        expect((await apply(first.id)).applied).toHaveLength(1);
        expect((await lotsOf()).map((lot) => lot.state)).toEqual(['held', 'held']);
        expect(await entries()).toEqual(['grant:0', 'grant:0']);

        // A day next year takes the held days before the new year's.
        const asked = await w.ask('bob', asking({ employee_id: PERSON.bob, first_day: '2027-02-08', last_day: '2027-02-08' }));
        expect(asked.statusCode, asked.body).toBe(201);
        const lots = await lotsOf();
        expect(lots.slice(0, 2).reduce((sum, lot) => sum + lot.used, 0)).toBe(1000);
        expect(lots.slice(2).reduce((sum, lot) => sum + lot.used, 0)).toBe(0);

        await notice({ kind: 'fresh', generation: 2, at_risk: 3000, carry_units: 0, sent_at: '2027-02-01 09:00:00', seen_at: '2027-02-02 09:00:00' });
        now = Date.UTC(2027, 2, 1, 9, 0);
        expect((await bob()).figures).toMatchObject({ stage: 'held', why: 'late', lapse: 0, held: 3000 });
        now = Date.UTC(2027, 4, 3, 9, 0);
        const late = await run();
        expect(late.line.figures).toMatchObject({ stage: 'held', group: 'wouldLapse', why: 'ok', lapse: 3000, held: 0 });
        expect((await apply(late.id)).applied).toHaveLength(1);
        expect((await lotsOf()).slice(0, 2).map((lot) => [lot.state, lot.left])).toEqual([['sealed', 0], ['sealed', 0]]);
        expect((await entries()).filter((one) => one.startsWith('lapse:')).reduce((sum, one) => sum + Number(one.split(':')[1]), 0)).toBe(3000);
      });

      it('lapses no more than the fresh notice said', async () => {
        await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'germany'`);
        await open(3000, 1000);
        await apply((await run()).id);
        await notice({ kind: 'fresh', generation: 2, at_risk: 2500, carry_units: 0, sent_at: '2027-01-06 09:00:00', seen_at: '2027-01-06 10:00:00' });
        now = Date.UTC(2027, 4, 3, 9, 0);
        expect((await bob()).figures).toMatchObject({ stage: 'held', group: 'wouldLapse', lapse: 2500, held: 1500 });
      });

      it('at a German policy\'s outer limit, goes to HR\'s list and lapses nothing by itself', async () => {
        await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'germany'`);
        await open(2000, 1000);
        await apply((await run()).id);
        now = Date.UTC(2028, 2, 30, 9, 0);
        expect((await bob()).figures).toMatchObject({ stage: 'held', atHoldLimit: false, held: 3000 });
        now = Date.UTC(2028, 3, 3, 9, 0);
        const limit = await run();
        expect(limit.line.figures).toMatchObject({ stage: 'held', group: 'noNotice', atHoldLimit: true, lapse: 0, held: 3000 });
        expect((await apply(limit.id)).applied).toHaveLength(1);
        expect((await lotsOf()).map((lot) => [lot.state, lot.left])).toEqual([['held', 2000], ['held', 1000]]);
        expect((await entries()).some((one) => one.startsWith('lapse:'))).toBe(false);
      });

      it('has no outer limit on a policy without one', async () => {
        await open(7000);
        await apply((await run()).id);
        now = Date.UTC(2029, 0, 10, 9, 0);
        expect((await bob()).figures).toMatchObject({ atHoldLimit: false });
      });
    });
  });
}
