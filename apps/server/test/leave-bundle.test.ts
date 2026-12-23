// SPDX-License-Identifier: MIT
/**
 * ONE PERSON'S CLOSED YEAR, DELETED WHOLE, through the nightly class sweep, on
 * SQLite, Postgres and MySQL. Ann's 2026 closes into 2027 with three days
 * carried. The 2026 year goes only once its lots are past the class's six
 * years, once no run about it can be undone (her leaving later stands over the
 * close), and while she is under no hold. When it goes, every row still kept
 * (2027's carried lot, its entries, its summary) is exactly what it was, and
 * the audit log says what went. Run again, it removes nothing more.
 */
import { heldRowKey, heldSubjectKey, holdsRepo, NO_HELD_KEYS, settingsRepo, type HeldKeys } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { applyReplay, openYears } from '../src/leave/apply.js';
import { sweepLeaveBundles } from '../src/leave/periods/bundle.js';
import { appKeyOfTable } from '../src/leave/runtime.js';
import { sweepRecordClasses } from '../src/retention/record-classes.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { TEST_SECRET } from './helpers.js';
import { forgetStarts, startsOf, weekIsOver } from './record-classes.helpers.js';
import { inPersonTransaction, LEAVE_NOW, leaveMailManifest, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { LEGS, type Dialect } from './whole-server.helpers.js';

const TIME_OFF = {
  key: 'time-off',
  label: { 'en-US': 'Time off records' },
  tables: ['leave_lots', 'leave_balances', 'leave_entries', 'leave_days', 'leave_requests'],
  person: { leave_lots: 'employee_id', leave_balances: 'employee_id', leave_entries: 'employee_id', leave_days: 'employee_id', leave_requests: 'employee_id' },
  keep: { n: 6, unit: 'years', from: ['expires_on'] },
  then: 'bundle',
};

/** What was paid for a request, which the law keeps. */
const SICK_PAY = { ref: 'sick_pay', keep: { law: 'tax' }, columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'request_id', type: 'fk', references: 'leave_requests', nullable: true }] };

/** The company with its mail, whose notices and messages name the request they are about, as an app links them. */
function linked(): Record<string, unknown> {
  const doc = { ...leaveMailManifest(), recordClasses: [TIME_OFF] } as Record<string, unknown>;
  const request = { ref: 'request_id', type: 'fk', references: 'leave_requests', nullable: true };
  const required = doc['requiredSchema'] as { tables: { ref: string; columns: { ref: string }[] }[] };
  const naming = (table: (typeof required.tables)[number]) => ({ ...table, columns: [...table.columns.filter((column) => column.ref !== 'request_id'), request] });
  doc['requiredSchema'] = { ...required, tables: [...required.tables.map((table) => (table.ref === 'notices' || table.ref === 'outbox_messages' ? naming(table) : table)), SICK_PAY] };
  const outbox = doc['outbox'] as { links: Record<string, string> };
  doc['outbox'] = { ...outbox, links: { ...outbox.links, request: 'request_id' } };
  return doc;
}

/** The source engines with the meta store on SQLite, then SQLite as the source with each meta store: the sweep's audit line is written there. */
const CASES: { name: string; dialect: Dialect; available: boolean; meta?: (typeof META_ENGINES)[number] }[] = [
  ...LEGS.map(([dialect, available]) => ({ name: dialect, dialect, available })),
  ...META_ENGINES.map((engine) => ({ name: `meta on ${engine.name}`, dialect: 'sqlite' as const, available: engine.available, meta: engine })),
];

for (const { name, dialect, available, meta } of CASES) {
  describe.skipIf(!available)(`a closed year deleted whole [${name}]`, () => {
    let handle: MetaHandle | undefined;
    let w: LeaveWorld;
    let now = LEAVE_NOW;
    const runs = (rest = '') => `/api/v1/leave/${w.connectionId}/runs${rest}`;
    const left = dialect === 'mysql' ? '`left`' : '"left"';
    const once = (at: number, held: HeldKeys = NO_HELD_KEYS) =>
      sweepRecordClasses(
        {
          meta: w.meta,
          crypto: addOnCredentialCryptoFromSecret(TEST_SECRET),
          manager: w.manager,
          bundle: (input) => sweepLeaveBundles({ releases: async (id, table) => (await w.app.outbox.releasing?.(id, table)) ?? [], meta: w.meta, viewFor: (id) => factsViewFor(w.meta, id), data: (id) => w.manager.data(id) as never, appKeyOf: (id, table) => appKeyOfTable(w.meta, id, table), isSample: async () => false }, input),
        },
        at,
        held,
      );
    /** A night a class's rows go: where more are due than on other days, the week they are counted for is over. */
    const sweep = async (at: number, held?: HeldKeys) => {
      await forgetStarts(w.meta);
      const first = await once(at, held);
      if (Object.values(first).some((one) => one.count > 0 || one.failed)) return first;
      await weekIsOver(w.meta, at);
      return once(at, held);
    };
    const counted = async (at: number, held?: HeldKeys): Promise<number> => Object.values(await sweep(at, held)).reduce((sum, one) => sum + (one.action === 'bundle' ? one.count : 0), 0);
    /** Every row of Ann's still kept, other than the 2026 year's. */
    const rest = async () => {
      const years = await w.rows(`SELECT id, year FROM ${w.real('leave_balances')} WHERE employee_id = '${String(PERSON.ann)}' ORDER BY id`);
      const kept = years.filter((row) => Number(row['year']) !== 2026).map((row) => `'${String(row['id'])}'`);
      if (kept.length === 0) return [];
      const lots = await w.rows(`SELECT id, balance_id, state, amount, used, moved, ${left} AS remaining, expires_on FROM ${w.real('leave_lots')} WHERE balance_id IN (${kept.join(', ')}) ORDER BY id`);
      const ids = lots.map((row) => `'${String(row['id'])}'`);
      return [
        await w.rows(`SELECT * FROM ${w.real('leave_balances')} WHERE id IN (${kept.join(', ')}) ORDER BY id`),
        lots,
        ids.length === 0 ? [] : await w.rows(`SELECT id, lot_id, kind, in_units, out_units, run_line_id FROM ${w.real('leave_entries')} WHERE lot_id IN (${ids.join(', ')}) ORDER BY id`),
      ];
    };
    const audited = async () => (await w.meta.db.selectFrom('adminium_audit_log').select('changes').where('action', '=', 'leave.year.removed').execute()).map((row) => (typeof row.changes === 'string' ? (JSON.parse(row.changes) as unknown) : row.changes));
    const apply = async (body: Record<string, unknown>): Promise<void> => {
      const preview = await w.send('hana', 'POST', runs(), body);
      expect(preview.statusCode, preview.body).toBe(201);
      const data = (JSON.parse(preview.body) as { data: { run: { id: string } } }).data;
      const applied = await w.send('hana', 'POST', runs(`/${data.run.id}/apply`), {});
      expect((JSON.parse(applied.body) as { data: { applied: string[] } }).data.applied, applied.body).toHaveLength(1);
    };

    beforeAll(async () => {
      handle = meta === undefined ? undefined : await meta.make();
      w = await leaveWorld(dialect, linked(), undefined, handle?.meta, [], () => now);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
      await handle?.destroy();
    });

    it('keeps the year while a run about it can be undone, while she is held, and before its time; then deletes it whole, once', async () => {
      await inPersonTransaction(w, dialect, PERSON.ann, async (ctx) => {
        await openYears(ctx, [2026]);
        await applyReplay(ctx, { mode: 'absorb' });
      }, TYPE.annual, LEAVE_NOW);
      await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = 3000, ${left} = 3000 WHERE employee_id = '${String(PERSON.ann)}'`);
      now = Date.UTC(2027, 0, 5, 9, 0);
      await apply({ kind: 'close', year: 2026, scope: { employee_id: String(PERSON.ann) } });
      const lots = await w.rows(`SELECT state FROM ${w.real('leave_lots')} WHERE employee_id = '${String(PERSON.ann)}' ORDER BY id`);
      expect(lots.map((row) => row['state'])).toEqual(['sealed', 'open']);

      const late = Date.UTC(2034, 0, 10, 3, 0);
      // The close could still be undone: nothing stands over it.
      expect(await counted(late)).toBe(0);
      now = Date.UTC(2027, 1, 1, 9, 0);
      await apply({ kind: 'leaver', scope: { employee_id: String(PERSON.ann) }, input: { last_day: '2027-06-30', announced: true } });
      const before = await rest();
      // Held, nothing of hers goes.
      expect(await counted(late, { users: new Set(), rows: new Set(), subjects: new Set([heldSubjectKey(w.connectionId, String(PERSON.ann))]) })).toBe(0);
      // Six years after the lots' last day have not passed.
      expect(await counted(Date.UTC(2030, 0, 10, 3, 0))).toBe(0);
      expect(await audited()).toEqual([]);

      // A request of that year, with the notice and the mails somebody got about it.
      await w.rows(`INSERT INTO ${w.real('leave_requests')} (id, employee_id, leave_type_id, first_day, last_day, status) VALUES (900, ${String(PERSON.ann)}, ${String(TYPE.annual)}, '2026-12-10', '2026-12-10', 'declined')`);
      await w.rows(`INSERT INTO ${w.real('notices')} (id, employee_id, kind, request_id) VALUES (900, '${String(PERSON.ann)}', 'declined', 900)`);
      await w.rows(`INSERT INTO ${w.real('outbox_messages')} (id, kind, status, employee_id, request_id) VALUES (900, 'leave-asked', 'sent', ${String(PERSON.ann)}, 900), (901, 'leave-asked', 'queued', ${String(PERSON.ann)}, 900)`);

      // Bob, who was told of it, is on hold: his notice and his waiting mail stay as they are, so the year stays too.
      await w.rows(`INSERT INTO ${w.real('notices')} (id, employee_id, kind, request_id) VALUES (950, '${String(PERSON.bob)}', 'asked', 900)`);
      await w.rows(`INSERT INTO ${w.real('outbox_messages')} (id, kind, status, employee_id, request_id) VALUES (951, 'leave-asked', 'queued', ${String(PERSON.bob)}, 900)`);
      const bobs = async () => [...(await w.rows(`SELECT request_id FROM ${w.real('notices')} WHERE id = 950`)), ...(await w.rows(`SELECT request_id, status FROM ${w.real('outbox_messages')} WHERE id = 951`))].map((row) => [Number(row['request_id']), row['status']]);
      const plain = (ref: string): string => w.real(ref).replaceAll('"', '').replaceAll('`', '');
      expect(await counted(late, { users: new Set(), rows: new Set([heldRowKey(w.connectionId, plain('notices'), '950')]), subjects: new Set() })).toBe(0);
      const hold = await holdsRepo(w.meta).place({ connectionId: w.connectionId, appKey: 'leave-co', personTable: plain('employees'), personKey: String(PERSON.bob), reason: 'A claim', placedBy: 'usr_owner' });
      expect(await counted(late)).toBe(0);
      expect(await bobs()).toEqual([[900, undefined], [900, 'queued']]);
      const stays = async () => Object.values(await settingsRepo(w.meta).get('retention.recordClassStays'));
      expect(await stays()).toEqual([]);
      await holdsRepo(w.meta).lift(hold.id, 'usr_owner');
      // What was paid for it is kept by law, and says for what: the year stays, and that is said.
      await w.rows(`INSERT INTO ${w.real('sick_pay')} (id, request_id) VALUES (1, 900)`);
      expect(await counted(late)).toBe(0);
      expect((await w.rows(`SELECT request_id FROM ${w.real('sick_pay')}`)).map((row) => Number(row['request_id']))).toEqual([900]);
      expect(await stays()).toEqual([expect.objectContaining({ rows: 1, by: [expect.stringContaining('sick_pay')] })]);
      await w.rows(`DELETE FROM ${w.real('sick_pay')}`);

      // Two years late: said first, with its week, and gone on the day.
      await forgetStarts(w.meta);
      const nights = [];
      for (const day of [0, 6]) nights.push(Object.values(await once(late + day * 86_400_000)).map((one) => one.count));
      expect(nights).toEqual([[0], [0]]);
      const [start] = Object.values(await startsOf(w.meta));
      expect(start).toMatchObject({ from: '2034-01-17', why: 'new' });
      expect(await w.rows(`SELECT id FROM ${w.real('leave_requests')}`)).toHaveLength(1);
      const [week] = Object.values(await once(late + 7 * 86_400_000));
      const gone = week!.count;
      expect(start!.rows).toBe(gone);
      expect(gone).toBeGreaterThan(0);
      expect(await w.rows(`SELECT id FROM ${w.real('leave_balances')} WHERE employee_id = '${String(PERSON.ann)}' AND year = 2026`)).toEqual([]);
      expect((await w.rows(`SELECT state FROM ${w.real('leave_lots')} WHERE employee_id = '${String(PERSON.ann)}'`)).map((row) => row['state'])).toEqual(['open']);
      // The request went with it. What only named it stays for its own time, and a mail that waited is not sent.
      expect(await w.rows(`SELECT id FROM ${w.real('leave_requests')}`)).toEqual([]);
      expect(await w.rows(`SELECT request_id FROM ${w.real('notices')} WHERE id = 900`)).toEqual([{ request_id: null }]);
      expect(await w.rows(`SELECT status, request_id FROM ${w.real('outbox_messages')} WHERE id IN (900, 901) ORDER BY id`)).toEqual([
        { status: 'sent', request_id: null },
        { status: 'skipped', request_id: null },
      ]);
      // Every figure still kept is what it was.
      expect(await rest()).toEqual(before);
      expect(await audited()).toEqual([expect.objectContaining({ after: expect.objectContaining({ employeeId: String(PERSON.ann), year: 2026, rows: gone }) })]);
      expect(await counted(late)).toBe(0);
      expect(await audited()).toHaveLength(1);
    }, 120_000);

    it.skipIf(dialect !== 'sqlite')('takes the later years of somebody one of whose years cannot go, and says that one failed', async () => {
      const balances = w.real('leave_balances');
      await w.rows(`INSERT INTO ${balances} (id, employee_id, leave_type_id, year) VALUES (910, '${String(PERSON.bob)}', '${String(TYPE.annual)}', 2021), (911, '${String(PERSON.bob)}', '${String(TYPE.annual)}', 2022)`);
      await w.rows(`CREATE TRIGGER stuck BEFORE DELETE ON ${balances} WHEN old.year = 2021 BEGIN SELECT RAISE(ABORT, 'not this one'); END`);
      const swept = Object.values(await sweep(Date.UTC(2034, 0, 10, 3, 0)));
      expect(swept).toEqual([{ action: 'bundle', count: 1, failed: true }]);
      expect((await w.rows(`SELECT year FROM ${balances} WHERE employee_id = '${String(PERSON.bob)}' ORDER BY year`)).map((row) => Number(row['year']))).toEqual([2021]);
      await w.rows('DROP TRIGGER stuck');
    });

    it.skipIf(dialect !== 'sqlite')('takes on its day only the year that was said: another under the same number waits its own week', async () => {
      const balances = w.real('leave_balances');
      const at = Date.UTC(2034, 0, 10, 3, 0);
      const day = 86_400_000;
      await w.rows(`DELETE FROM ${balances} WHERE employee_id = '${String(PERSON.bob)}' AND year < 2026`);
      await w.rows(`INSERT INTO ${balances} (id, employee_id, leave_type_id, year) VALUES (920, '${String(PERSON.bob)}', '${String(TYPE.annual)}', 2020), (921, '${String(PERSON.bob)}', '${String(TYPE.annual)}', 2021)`);
      const lot = async (id: number, balance: number, expires: string) => {
        const [like] = await w.rows(`SELECT * FROM ${w.real('leave_lots')} LIMIT 1`);
        const row = { ...like, id, balance_id: balance, employee_id: String(PERSON.bob), state: 'sealed', amount: 0, used: 0, moved: 0, left: 0, expires_on: expires, post_key: null } as Record<string, unknown>;
        const value = (one: unknown): string => (one === null ? 'NULL' : typeof one === 'number' ? String(one) : `'${String(one)}'`);
        await w.rows(`INSERT INTO ${w.real('leave_lots')} (${Object.keys(row).map((name) => `"${name}"`).join(', ')}) VALUES (${Object.values(row).map(value).join(', ')})`);
      };
      await lot(920, 920, '2020-12-31');
      await lot(921, 921, '2021-12-31');
      await forgetStarts(w.meta);
      const years = async () => (await w.rows(`SELECT year FROM ${balances} WHERE employee_id = '${String(PERSON.bob)}' AND year < 2026 ORDER BY year`)).map((row) => Number(row['year']));
      await once(at);
      await w.rows(`UPDATE ${w.real('leave_lots')} SET expires_on = '2022-03-31' WHERE id = 921`);
      await once(at + 7 * day);
      expect(await years()).toEqual([2021]);
      await once(at + 13 * day);
      expect(await years()).toEqual([2021]);
      await once(at + 14 * day);
      expect(await years()).toEqual([]);
    });
  });
}
