// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE OVERVIEW'S FIGURES AS A SAMPLE STANDS, on SQLite, Postgres and MySQL
 * source databases: who decides is read from the people rows, today's
 * afternoon is still ahead, a notice whose mail bounced is read as bounced,
 * and the installed page counts the confidential documents falling due for
 * the owner, logged.
 *
 * The company is the door's (Cora manages Max, who manages Ann and Bob; Nia
 * leads Ned; Hana is HR), with Rex, HR too, who reads the figures. On Tuesday
 * 17 November 2026 Max's and Hana's accounts are a sample person's (no way in,
 * roles kept) and Cora has no account at all: the people rows still say who
 * manages whom. Ann waits on the 25th, Bob on the 26th and 8 December, Nia,
 * who reports to nobody, on 10 December. Ann spent 2 March and is off this
 * afternoon; Bob was off this morning. Max's, Ned's and Rex's 2026 notices
 * went on 1 September and nobody saw them: Max's mail failed at the relay,
 * Ned's address is on the stop list, Rex's mail was accepted, and no mail
 * service reports here, so none is proved and two bounced. A read-logged
 * table of confidential documents holds one that runs out within 90 days.
 */
import { pagesRepo, readLogRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createConsentService } from '../src/consent/index.js';
import { applyReplay, openYears } from '../src/leave/apply.js';
import { TEST_SECRET } from './helpers.js';
import { asking, inPersonTransaction, LEAVE_NOW, leaveDoorWorld, leaveMailManifest, PERSON, TYPE, withHrReadPii, type LeaveWorld } from './leave-world.helpers.js';
import { LEGS } from './whole-server.helpers.js';

type Doc = Record<string, unknown>;
const [CORA, NIA, NED, REX] = [5, 6, 7, 8];
const CONFIDENTIAL = { table: 'confidential_documents', column: 'expires_on', days: 90 };

/** The door's company with its mail, Rex in HR, the confidential documents, and an Overview page asking for the count. */
function overviewManifest(): Doc {
  const doc = withHrReadPii(leaveMailManifest());
  (doc['requiredSchema'] as { tables: Doc[] }).tables.push({
    ref: 'confidential_documents',
    access: 'named',
    readLog: { subject: 'employee_id' },
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'employee_id', type: 'fk', references: 'employees' },
      { ref: 'title', type: 'text', maxLength: 200 },
      { ref: 'expires_on', type: 'date', nullable: true },
    ],
  });
  const binding = { kind: 'leave-figures', source: { name: 'leave_requests', type: 'table' }, shape: 'record-list', leave: { figure: 'needs-you', confidential: CONFIDENTIAL } };
  (doc['pages'] as Doc[]).push({
    ref: 'hr-overview',
    template: 'page-dashboard',
    title: { key: 't.overview', fallback: 'Overview' },
    nav: { group: 'people', icon: 'layout-dashboard', order: 0 },
    config: { layout: { version: 1, items: [{ i: 'needs-you', widget: 'mini-table', x: 0, y: 0, w: 6, h: 4, config: { binding } }] } },
  });
  return doc;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the Overview's figures as a sample stands [${dialect}]`, () => {
    let w: LeaveWorld;
    const source = () => {
      const id = w.t('leave_requests');
      return id.includes('.') ? { schema: id.split('.')[0]!, name: id.split('.')[1]! } : { name: id };
    };
    const ask = (who: string, descriptor: Doc) => w.send(who, 'POST', '/api/v1/widget-data/query', { descriptor });
    const figure = (who: string, shape: string, leave: Doc) => ask(who, { kind: 'leave-figures', connectionId: w.connectionId, source: source(), shape, leave });
    const result = <T>(reply: { body: string }) => (JSON.parse(reply.body) as { result: T; cached: boolean }).result;
    const day = (person: number, who: string, on: string, part: 'am' | 'pm', units: number) =>
      w.rows(`INSERT INTO ${w.real('leave_days')} (employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('${String(person)}', '${w.ids[who]!}', '${String(TYPE.annual)}', '${on}', '${part}', ${String(units)}, 1, 'approved', 'leave')`);
    const left = dialect === 'mysql' ? '`left`' : '"left"';
    /** Opens a person's 2026 with one lot of seven days. */
    const seven = async (person: number) => {
      await inPersonTransaction(w, dialect, person, async (ctx) => {
        await openYears(ctx, [2026]);
        await applyReplay(ctx, { mode: 'absorb' });
      }, TYPE.annual, LEAVE_NOW);
      const lots = await w.rows(`SELECT id FROM ${w.real('leave_lots')} WHERE employee_id = '${String(person)}' ORDER BY id`);
      for (const [i, lot] of lots.entries()) await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = ${i === 0 ? '7000' : '0'}, ${left} = ${i === 0 ? '7000' : '0'} WHERE id = ${String(lot['id'])}`);
    };
    /** A 2026 notice that went on 1 September as this mail, and was never seen. */
    const notice = async (person: number, who: string, status: 'sent' | 'failed', accepted: boolean) => {
      await w.rows(`INSERT INTO ${w.real('outbox_messages')} (kind, status, to_address, employee_id, sent_at, relay_accepted_at) VALUES ('leave-expiry', '${status}', '${who}@foundry.test', ${String(person)}, '2026-09-01 08:30:00', ${accepted ? "'2026-09-01 08:31:00'" : 'NULL'})`);
      const mail = Number((await w.rows(`SELECT MAX(id) AS id FROM ${w.real('outbox_messages')}`))[0]!['id']);
      await w.rows(`INSERT INTO ${w.real('expiry_notices')} (employee_id, person_user_id, leave_type_id, source_year, kind, generation, at_risk, carry_units, carry_until, text, language, outbox_id, sent_at, seen_at, post_key) VALUES ('${String(person)}', '${w.ids[who]!}', '${String(TYPE.annual)}', 2026, 'yearly', 1, 2000, 5000, '2027-03-31', 'You have days left.', 'en-US', ${String(mail)}, '2026-09-01 08:30:00', NULL, 'expiry:${String(person)}:yearly:1')`);
    };

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect, overviewManifest(), [{ id: REX, who: 'rex', manager: null, roles: ['staff', 'hr'] }]);
      for (const [who, person, first] of [['ann', PERSON.ann, '2026-11-25'], ['bob', PERSON.bob, '2026-11-26'], ['bob', PERSON.bob, '2026-12-08'], ['nia', NIA, '2026-12-10']] as const) {
        const reply = await w.ask(who, asking({ employee_id: person, first_day: first, last_day: first }));
        expect(reply.statusCode, reply.body).toBe(201);
      }
      await day(PERSON.ann, 'ann', '2026-03-02', 'am', 1000);
      await day(PERSON.ann, 'ann', '2026-11-17', 'pm', 500);
      await day(PERSON.bob, 'bob', '2026-11-17', 'am', 500);
      for (const person of [PERSON.max, NED, REX]) await seven(person);
      await notice(PERSON.max, 'max', 'failed', false);
      await notice(NED, 'ned', 'sent', true);
      await notice(REX, 'rex', 'sent', true);
      await createConsentService({ meta: w.meta, secret: TEST_SECRET }).stop.add({ address: 'ned@foundry.test', reason: 'bounce', origin: 'Postmark', at: Date.UTC(2026, 8, 3) });
      await w.rows(`INSERT INTO ${w.real('confidential_documents')} (id, employee_id, title, expires_on) VALUES (1, ${String(PERSON.ann)}, 'Passport', '2027-01-22'), (2, ${String(PERSON.bob)}, 'Visa', '2027-03-01'), (3, ${String(PERSON.bob)}, 'Contract', NULL)`);
      // A sample person's account: no way in, the roles kept. Cora holds none at all.
      await w.meta.db.updateTable('adminium_users').set({ status: 'sample' }).where('id', 'in', [w.ids['max']!, w.ids['hana']!]).execute();
      await w.rows(`UPDATE ${w.real('employees')} SET user_id = NULL WHERE id = ${String(CORA)}`);
    }, 240_000);
    afterAll(async () => {
      await w?.close();
    });

    it('splits what waits by the people rows: at a manager who has no account that signs in, at HR who is a sample person', async () => {
      // By accounts it was 0 at a manager and 4 at HR (Rex, the one HR who signs in, for all): Max and Cora are never "here".
      // By the people rows Max decides Ann's and Bob's three, and Nia's goes to Hana and Rex: 3 and 1.
      const reply = await figure('rex', 'record', { figure: 'tiles' });
      expect(reply.statusCode, reply.body).toBe(200);
      expect(result<{ row: Doc }>(reply).row).toMatchObject({ people: 8, active: 8, waiting: 4, waitingManager: 3, waitingHr: 1, waitingChange: 0 });
      const needs = result<{ rows: Doc[] }>(await figure('rex', 'record-list', { figure: 'needs-you' })).rows;
      expect(needs.filter((row) => row['kind'] === 'at-hr')).toEqual([{ kind: 'at-hr', request: expect.any(String), employee: String(NIA), name: 'Nia', days: 1, step: 1, change: false, sample: false }]);
    });

    it('counts this morning as taken and this afternoon as booked', async () => {
      // Taken: 2 March (1) and Bob's morning (0.5) = 1.5; booked: Ann's afternoon, 0.5. Counting all of today, it was 2 and 0.
      const tiles = result<{ row: Doc }>(await figure('rex', 'record', { figure: 'tiles' })).row;
      expect([tiles['taken'], tiles['booked'], tiles['pending']]).toEqual([1.5, 0.5, 4]);
      const months = result<{ points: { v: number }[]; total: number }>(await figure('rex', 'timeseries', { figure: 'months' }));
      expect([months.points.map((one) => one.v), months.total]).toEqual([[0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0.5], 1.5]);
    });

    it('reads a notice whose mail failed, or whose address is stopped, as bounced, with no mail service reporting here', async () => {
      // Ann, Bob and Nia hold days no notice went for; Max, Ned and Rex hold days a notice nothing proves: six without a notice.
      const closing = result<{ items: { key: string; value: number }[] }>(await figure('rex', 'categorical', { figure: 'closing' }));
      expect(Object.fromEntries(closing.items.map((one) => [one.key, one.value]))).toEqual({ carries: 0, wouldLapse: 0, noNotice: 6, away: 0 });
      // Max's (failed at the relay) and Ned's (stopped) bounced; Rex's was accepted and is only not proved. It read 0 bounced.
      const needs = result<{ rows: Doc[] }>(await figure('rex', 'record-list', { figure: 'needs-you' })).rows;
      expect(needs.find((row) => row['kind'] === 'notices')).toEqual({ kind: 'notices', due: 3, due_by: '2026-10-02', bounced: 2 });
    });

    it('binds the installed page\'s confidential table, so the owner gets the count, written to the read log as theirs', async () => {
      const page = await pagesRepo(w.meta).findBySlug(w.connectionId, 'hr-overview');
      const binding = (page?.config as { config: { layout: { items: { config: { binding: Doc & { leave: { confidential: { table: string } } } } }[] } } }).config.layout.items[0]!.config.binding;
      // It kept the short name, which names no table of the connection.
      expect([w.real(CONFIDENTIAL.table), w.t(CONFIDENTIAL.table)]).toContain(binding.leave.confidential.table);
      const table = w.t(CONFIDENTIAL.table);
      const logged = () => readLogRepo(w.meta).list({ connectionId: w.connectionId, door: 'count', tableRef: table });
      expect(await logged()).toEqual([]);
      const asked = { ...binding, connectionId: w.connectionId };
      const reply = await ask('owner', asked);
      expect(reply.statusCode, reply.body).toBe(200);
      // The passport, 22 January 2027, is 66 days away; the visa is 104, the contract has no date.
      expect(result<{ rows: Doc[] }>(reply).rows.find((row) => row['kind'] === 'confidential')).toEqual({ kind: 'confidential', count: 1, within: 90 });
      expect((await logged()).map((one) => [one.actorId, one.rowKey, one.subjectKey])).toEqual([[w.ids['owner']!, 'expiry-notice:1', null]]);
      // Never kept: the next read counts, and logs, again.
      expect((JSON.parse((await ask('owner', asked)).body) as { cached: boolean }).cached).toBe(false);
      // Rex holds no read of the table: no line, and nothing logged as his.
      const his = await ask('rex', asked);
      expect(his.statusCode, his.body).toBe(200);
      expect(result<{ rows: Doc[] }>(his).rows.map((row) => row['kind'])).not.toContain('confidential');
      expect((await logged()).filter((one) => one.actorId === w.ids['rex'])).toEqual([]);
    });
  });
}
