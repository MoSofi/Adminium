// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ONE PERSON'S CLOSED YEAR, DELETED WHOLE, through the nightly class sweep, on
 * SQLite, Postgres and MySQL. Ann's 2026 closes into 2027 with three days
 * carried. The 2026 year goes only once its lots are past the class's six
 * years, once no run about it can be undone (her leaving later stands over the
 * close), and while she is under no hold. When it goes, every row still kept
 * (2027's carried lot, its entries, its summary) is exactly what it was, and
 * the audit log says what went. Run again, it removes nothing more.
 */
import { heldSubjectKey, NO_HELD_KEYS, type HeldKeys } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { applyReplay, openYears } from '../src/leave/apply.js';
import { sweepLeaveBundles } from '../src/leave/periods/bundle.js';
import { appKeyOfTable } from '../src/leave/runtime.js';
import { sweepRecordClasses } from '../src/retention/record-classes.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { TEST_SECRET } from './helpers.js';
import { inPersonTransaction, LEAVE_NOW, leaveAppManifest, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';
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
    const sweep = (at: number, held: HeldKeys = NO_HELD_KEYS) =>
      sweepRecordClasses(
        {
          meta: w.meta,
          crypto: addOnCredentialCryptoFromSecret(TEST_SECRET),
          manager: w.manager,
          bundle: (input) => sweepLeaveBundles({ meta: w.meta, viewFor: (id) => factsViewFor(w.meta, id), data: (id) => w.manager.data(id) as never, appKeyOf: (id, table) => appKeyOfTable(w.meta, id, table), isSample: async () => false }, input),
        },
        at,
        held,
      );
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
      w = await leaveWorld(dialect, { ...leaveAppManifest(), recordClasses: [TIME_OFF] }, undefined, handle?.meta, [], () => now);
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

      const gone = await counted(late);
      expect(gone).toBeGreaterThan(0);
      expect(await w.rows(`SELECT id FROM ${w.real('leave_balances')} WHERE employee_id = '${String(PERSON.ann)}' AND year = 2026`)).toEqual([]);
      expect((await w.rows(`SELECT state FROM ${w.real('leave_lots')} WHERE employee_id = '${String(PERSON.ann)}'`)).map((row) => row['state'])).toEqual(['open']);
      // Every figure still kept is what it was.
      expect(await rest()).toEqual(before);
      expect(await audited()).toEqual([expect.objectContaining({ after: expect.objectContaining({ employeeId: String(PERSON.ann), year: 2026, rows: gone }) })]);
      expect(await counted(late)).toBe(0);
      expect(await audited()).toHaveLength(1);
    });
  });
}
