// SPDX-License-Identifier: AGPL-3.0-only
/** The year close through its routes, on SQLite, Postgres and MySQL. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { applyReplay, openYears } from '../src/leave/apply.js';
import { LEGS, said, type Reply } from './whole-server.helpers.js';
import { asking, clearLeave, inPersonTransaction, LEAVE_NOW, leaveAppManifest, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

const JAN = Date.UTC(2027, 0, 5, 9, 0);

interface Line {
  id: string;
  employee_id: string;
  name: string;
  outcome: string;
  figures: Record<string, unknown>;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`closing a year [${dialect}]`, () => {
    let w: LeaveWorld;
    let now = LEAVE_NOW;
    const runs = (rest = '') => `/api/v1/leave/${w.connectionId}/runs${rest}`;
    const preview = (who = 'hana', body: Record<string, unknown> = { kind: 'close', year: 2026 }) => w.send(who, 'POST', runs(), body);
    const linesOf = (reply: Reply) => (JSON.parse(reply.body) as { data: { run: { id: string }; lines: Line[] } }).data;
    const byName = (lines: readonly Line[]) => Object.fromEntries(lines.map((line) => [line.name, line]));
    const open = async (person: number, amount: number) => {
      await inPersonTransaction(w, dialect, person, async (ctx) => {
        await openYears(ctx, [2026]);
        await applyReplay(ctx, { mode: 'absorb' });
      }, TYPE.annual, LEAVE_NOW);
      await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = ${String(amount)}, ${dialect === 'mysql' ? '`left`' : '"left"'} = ${String(amount)} WHERE employee_id = '${String(person)}'`);
    };
    const notice = (person: number, over: { at_risk?: number; carry_units?: number; sent_at?: string | null; seen_at?: string | null; kind?: string; generation?: number } = {}) => {
      const row = { at_risk: 2000, carry_units: 5000, sent_at: '2026-09-01 08:30:00', seen_at: '2026-09-02 09:00:00', kind: 'yearly', generation: 1, ...over };
      const value = (one: string | null) => (one === null ? 'NULL' : `'${one}'`);
      const who = Object.entries(PERSON).find(([, id]) => id === person)![0];
      return w.rows(`INSERT INTO ${w.real('expiry_notices')} (employee_id, person_user_id, leave_type_id, source_year, kind, generation, at_risk, carry_units, carry_until, text, language, sent_at, seen_at, post_key) VALUES ('${String(person)}', '${w.ids[who]!}', '${String(TYPE.annual)}', 2026, '${row.kind}', ${String(row.generation)}, ${String(row.at_risk)}, ${String(row.carry_units)}, '2027-03-31', 'You have days left.', 'en', ${value(row.sent_at)}, ${value(row.seen_at)}, 'expiry:${String(person)}:${row.kind}:${String(row.generation)}')`);
    };

    beforeAll(async () => {
      w = await leaveWorld(dialect, leaveAppManifest(), undefined, undefined, [], () => now);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      now = LEAVE_NOW;
      await clearLeave(w);
    });

    describe('the preview', () => {
      it('sorts people into the four groups, with totals on each line', async () => {
        await open(PERSON.ann, 3000);
        await open(PERSON.bob, 7000);
        await notice(PERSON.bob);
        await open(PERSON.max, 7000);
        await open(PERSON.hana, 7000);
        await notice(PERSON.hana);
        const sick = await w.send('hana', 'POST', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/sick`, { first_day: '2026-11-17', client_key: 'leave-close-sick-key-001' });
        expect(sick.statusCode, sick.body).toBe(201);
        const reply = await preview();
        expect(reply.statusCode, reply.body).toBe(201);
        const lines = byName(linesOf(reply).lines);
        expect(lines['Ann']!.figures).toMatchObject({ group: 'carries', carry: 3000, lapse: 0, held: 0, until: '2027-03-31' });
        expect(lines['Bob']!.figures).toMatchObject({ group: 'wouldLapse', carry: 5000, lapse: 2000, held: 0 });
        expect(lines['Max']!.figures).toMatchObject({ group: 'noNotice', carry: 5000, lapse: 0, held: 2000, why: 'no-notice', noticeDueBy: '2026-10-02' });
        expect(lines['Hana']!.figures).toMatchObject({ group: 'away', carry: 5000, lapse: 0, held: 2000 });
      });

      it('holds a notice nobody can prove reached them', async () => {
        await open(PERSON.bob, 7000);
        await notice(PERSON.bob, { seen_at: null });
        expect(byName(linesOf(await preview()).lines)['Bob']!.figures).toMatchObject({ group: 'noNotice', why: 'not-proved', held: 2000 });
      });

      it('holds a notice sent too late to count', async () => {
        await open(PERSON.bob, 7000);
        await notice(PERSON.bob, { sent_at: '2026-10-20 08:30:00', seen_at: '2026-10-21 09:00:00' });
        expect(byName(linesOf(await preview()).lines)['Bob']!.figures).toMatchObject({ group: 'noNotice', why: 'late' });
      });

      it('takes a recorded reason to carry everything', async () => {
        await open(PERSON.bob, 7000);
        const reply = await preview('hana', { kind: 'close', year: 2026, input: { carry: { [PERSON.bob]: { until: '2027-06-30' } } } });
        expect(byName(linesOf(reply).lines)['Bob']!.figures).toMatchObject({ group: 'carries', carry: 7000, until: '2027-06-30' });
      });

      it('refuses a reason that ends inside the year, and a close with no year', async () => {
        expect((await preview('hana', { kind: 'close', year: 2026, input: { carry: { [PERSON.bob]: { until: '2026-06-30' } } } })).statusCode).toBe(422);
        expect((await preview('hana', { kind: 'close' })).statusCode).toBe(422);
      });

      it('does not change its hash when somebody books next March', async () => {
        await open(PERSON.ann, 7000);
        await notice(PERSON.ann);
        const first = await preview();
        const hash = async (run: string) => String((await w.rows(`SELECT hash FROM ${w.real('period_run_lines')} WHERE run_id = '${run}' AND employee_id = '${String(PERSON.ann)}'`))[0]!['hash']);
        const asked = await w.ask('ann', asking({ first_day: '2027-03-08', last_day: '2027-03-09' }));
        expect(asked.statusCode, asked.body).toBe(201);
        const second = await preview();
        expect(await hash(linesOf(second).run.id)).toBe(await hash(linesOf(first).run.id));
      });

      it('changes its hash when a day of that year is booked', async () => {
        await open(PERSON.ann, 7000);
        const first = await preview();
        const asked = await w.ask('ann', asking({ first_day: '2026-12-07', last_day: '2026-12-07' }));
        expect(asked.statusCode, asked.body).toBe(201);
        const second = await preview();
        const hash = async (run: string) => String((await w.rows(`SELECT hash FROM ${w.real('period_run_lines')} WHERE run_id = '${run}' AND employee_id = '${String(PERSON.ann)}'`))[0]!['hash']);
        expect(await hash(linesOf(second).run.id)).not.toBe(await hash(linesOf(first).run.id));
      });

      it('is HR\'s: to anyone else it is not there', async () => {
        expect(said(await preview('max'))).toBe('404 NOT_FOUND');
        expect(said(await preview('ann'))).toBe('404 NOT_FOUND');
      });

      it('will not apply before the year has ended everywhere', async () => {
        await open(PERSON.bob, 7000);
        const { run } = linesOf(await preview());
        expect(said(await w.send('hana', 'POST', runs(`/${run.id}/apply`), {}))).toBe('409 LEAVE_YEAR_NOT_OVER');
        now = Date.UTC(2026, 11, 31, 23, 30);
        expect(said(await w.send('hana', 'POST', runs(`/${run.id}/apply`), {}))).toBe('409 LEAVE_YEAR_NOT_OVER');
        now = JAN;
        expect(said(await w.send('hana', 'POST', runs(`/${run.id}/apply`), {}))).not.toBe('409 LEAVE_YEAR_NOT_OVER');
      });
    });
  });
}
