// SPDX-License-Identifier: MIT
/**
 * RELEASED ADD-ONS UPDATED WHERE THEY STAND: WHAT THE NEW VERSION WORKS OUT IS
 * THERE FOR THE OLD ROWS TOO.
 *
 * A shop with Inventory's (or Offers') sample in it, which is a month of
 * trade, is updated from an earlier released version:
 *
 *  - by a server that fills the columns (`apps/worked-out-later.ts`): right
 *    after the update every column the new version works out reads as it would
 *    after a save of each row. The judge is the way an app's update works them
 *    out (`apps/derived-fill.ts`), which shares no statement with it: run over
 *    the same tables afterwards, it finds nothing to change.
 *  - by a server from before that did not: the columns stand empty, and the
 *    next start puts them right once. No other column of any row moves, and
 *    the sample's rows still count as untouched.
 *
 * Needs the earlier build beside the present one: `ADMINIUM_ADD_ONS_REPO_OLD`.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { appTablesRepo, manifestsRepo, settingsRepo } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { afterEach, describe, expect, it } from 'vitest';

import { addedDerivedColumns, fillDerivedColumns, workedOutAgain, type DerivedColumn } from '../../src/apps/derived-fill.js';
import { createSampleDataService, findSampleOwner } from '../../src/apps/sample-data.js';
import { createWorkedOutLater, LEFT_BEHIND } from '../../src/apps/worked-out-later.js';
import type { SourceDatabase } from '../../src/connections/manager.js';
import { loadSnapshotView } from '../../src/data-io/snapshot-view.js';
import { installCustomerKey } from '../../src/public-api/customer-key.js';
import { CRYPTO } from '../app-add-ons.helpers.js';
import { LEGS } from '../invoicing-install.helpers.js';
import { ADD_ONS_REPO, builtAddOn, installBuilt, type BuiltAddOn, type Installed } from './harness.js';

const OLD = process.env['ADMINIUM_ADD_ONS_REPO_OLD'];
const NEXT = '1.9.0';

type Rows = Map<string, Record<string, unknown>[]>;
type Tables = { ref: string; columns: { ref: string }[] }[];
const tablesOf = (manifest: unknown): Tables => (manifest as { requiredSchema: { tables: Tables } }).requiredSchema.tables;

const there = (repo: string | undefined, key: string): repo is string => repo !== undefined && existsSync(join(repo, 'packages', key, 'manifest.json'));

for (const key of ['inventory', 'offers']) {
  const now = there(ADD_ONS_REPO, key) ? builtAddOn(key) : null;
  const was = there(OLD, key) ? builtAddOn(key, OLD) : null;

  describe.each(LEGS)(`${key}, updated from ${was?.version ?? 'an earlier version'} — %s`, (dialect, available) => {
    const run = available && now !== null && was !== null && JSON.stringify(was.manifest) !== JSON.stringify(now.manifest);
    const open: Installed[] = [];
    afterEach(async () => {
      for (const one of open.splice(0)) await one.h.close();
    });

    async function shop(from: BuiltAddOn): Promise<Installed> {
      installCustomerKey('a secret only this test server knows, long enough');
      const i = await installBuilt(dialect, from);
      open.push(i);
      await createSampleDataService(i.h.sampleData).add((await findSampleOwner(i.h.meta, key, 'add-on'))!, { locale: 'en-US', userId: i.h.owner.id, userLabel: 'owner@test' });
      return i;
    }
    async function update(i: Installed): Promise<void> {
      await i.h.stageAddOn({ ...now!.manifest, version: NEXT }, { bundled: true, files: now!.files });
      const res = await i.h.inject({ method: 'POST', url: `/add-ons/${key}/update`, payload: { roleTables: true } });
      expect(res.statusCode, res.body.slice(0, 1500)).toBe(200);
    }
    const dump = async (i: Installed): Promise<Rows> => {
      const out: Rows = new Map();
      for (const table of tablesOf(now!.manifest)) out.set(table.ref, await i.rowsOf(table.ref, '1 = 1 ORDER BY id').catch(() => []));
      return out;
    };
    /** Which columns of which tables read otherwise, with the first row that does. */
    const moved = (a: Rows, b: Rows): string[] => {
      const out = new Map<string, string>();
      for (const [ref, rows] of b)
        for (const [index, row] of rows.entries())
          for (const [column, value] of Object.entries(row)) {
            const stood = a.get(ref)?.[index];
            if (stood === undefined || !(column in stood)) continue;
            if (JSON.stringify(stood[column]) !== JSON.stringify(value) && !out.has(`${ref}.${column}`)) out.set(`${ref}.${column}`, `row ${String(row['id'])}: ${JSON.stringify(stood[column])} became ${JSON.stringify(value)}`);
          }
      return [...out].map(([column, how]) => `${column} (${how})`);
    };
    /** The same columns worked out by the way an app's update does it: what it finds to change. */
    async function judged(i: Installed, columns: readonly DerivedColumn[]): Promise<string[]> {
      const before = await dump(i);
      const { db } = await i.h.manager.data(i.h.connectionId);
      const real = await appTablesRepo(i.h.meta).realNames(i.h.connectionId, key);
      const view = await loadSnapshotView(i.h.meta, i.h.connectionId, { lists: true });
      const done = await (db as Kysely<SourceDatabase>).transaction().execute((tx) => fillDerivedColumns({ db: tx, dialect, view, columns, realName: (ref) => real[ref] ?? ref, currency: () => Promise.resolve(null) }));
      expect(done.skipped).toEqual([]);
      return moved(before, await dump(i));
    }
    const changedSample = async (i: Installed) => (await createSampleDataService(i.h.sampleData).removePreview((await findSampleOwner(i.h.meta, key, 'add-on'))!)) as unknown as Record<string, unknown>;

    it.skipIf(!run)('every column the new version works out is there for the old rows', async () => {
      const i = await shop(was!);
      const stood = await dump(i);
      await update(i);
      const anew = addedDerivedColumns(was!.manifest, now!.manifest as never);
      expect(anew.length).toBeGreaterThan(0);
      // What moved of the columns that were there are columns worked out anew, and no others.
      const names = new Set(anew.map((one) => `${one.table}.${one.column}`));
      expect(moved(stood, await dump(i)).filter((line) => !names.has(line.split(' ')[0]!))).toEqual([]);
      const due = workedOutAgain(now!.manifest, [...names], { snapshotsStay: true });
      expect(await judged(i, due)).toEqual([]);
    }, 400_000);

    it.skipIf(!run)('taken out with its tables kept and installed again in the new version, what it adds is worked out', async () => {
      const i = await shop(was!);
      const gone = await i.h.inject({ method: 'DELETE', url: `/add-ons/${key}` });
      expect(gone.statusCode, gone.body.slice(0, 1500)).toBe(200);
      const stood = await dump(i);
      await i.h.stageAddOn({ ...now!.manifest, version: NEXT }, { bundled: true, files: now!.files });
      const back = await i.h.inject({ method: 'POST', url: '/add-ons', payload: { key, version: NEXT, attachTo: [] } });
      expect(back.statusCode, back.body.slice(0, 1500)).toBe(200);
      const knew = new Set(tablesOf(was!.manifest).flatMap((table) => table.columns.map((column) => `${table.ref}.${column.ref}`)));
      const added = tablesOf(now!.manifest).flatMap((table) => table.columns.map((column) => `${table.ref}.${column.ref}`)).filter((name) => !knew.has(name));
      const due = workedOutAgain(now!.manifest, [...added, ...LEFT_BEHIND[key]!], { snapshotsStay: true });
      const names = new Set(due.map((one) => `${one.table}.${one.column}`));
      expect(moved(stood, await dump(i)).filter((line) => !names.has(line.split(' ')[0]!))).toEqual([]);
      expect(await judged(i, due)).toEqual([]);
    }, 400_000);

    it.skipIf(!run)('a shop an older server updated is put right at the next start, once, and the sample still counts as untouched', async () => {
      const i = await shop(was!);
      const sample = await changedSample(i);
      // An older server: nothing is filled after the update, and nothing is written down.
      i.h.workedOut.stop();
      await update(i);
      await settingsRepo(i.h.meta).set('addOns.workedOutDue', {}, { updatedBy: null });
      const stood = await dump(i);
      const audit = async () => Number(((await i.h.meta.db.selectFrom('adminium_audit_log').select((eb) => eb.fn.countAll().as('n')).executeTakeFirst()) as { n: unknown }).n);
      const jobs = async () => Number(((await i.h.meta.db.selectFrom('adminium_jobs').select((eb) => eb.fn.countAll().as('n')).executeTakeFirst()) as { n: unknown }).n);
      const told = [await audit(), await jobs()];
      const warned: unknown[] = [];
      const said: unknown[] = [];
      const later = createWorkedOutLater({ meta: i.h.meta, credentialCrypto: CRYPTO, data: (id) => i.h.manager.data(id), log: { info: (obj) => void said.push(obj), warn: (obj) => void warned.push(obj) } });
      await later.atStart();
      expect(warned).toEqual([]);
      const due = workedOutAgain(now!.manifest, LEFT_BEHIND[key]!, { snapshotsStay: true });
      const names = new Set(due.map((one) => `${one.table}.${one.column}`));
      const after = await dump(i);
      const put = moved(stood, after);
      // A version that had all of these columns already filled them itself: then nothing is written.
      const knew = new Set((was!.manifest['requiredSchema'] as { tables: { ref: string; columns: { ref: string }[] }[] }).tables.flatMap((table) => table.columns.map((column) => `${table.ref}.${column.ref}`)));
      const missed = LEFT_BEHIND[key]!.some((name) => !knew.has(name));
      expect(put.length > 0).toBe(missed);
      expect(put.filter((line) => !names.has(line.split(' ')[0]!))).toEqual([]);
      expect(await judged(i, due)).toEqual([]);
      expect([await audit(), await jobs()]).toEqual(told);
      expect(await changedSample(i)).toEqual(sample);
      const id = (await manifestsRepo(i.h.meta, CRYPTO).listByKey(key))[0]!.row.id;
      expect((await settingsRepo(i.h.meta).get('addOns.workedOutDue'))[id]).toEqual([]);
      console.info(`[${dialect}] ${key} ${was!.version}: ${JSON.stringify(said)}`);
      // Every row is right now: a second look writes nothing.
      await settingsRepo(i.h.meta).set('addOns.workedOutDue', {}, { updatedBy: null });
      said.length = 0;
      await later.atStart();
      expect(said.filter((one) => (one as { rows?: unknown }).rows !== undefined)).toEqual([]);
    }, 400_000);
  });
}
