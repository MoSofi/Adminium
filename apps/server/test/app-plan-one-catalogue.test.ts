// SPDX-License-Identifier: MIT
/**
 * CHECKING AN APP READS THE DATABASE'S CATALOGUE ONCE, on SQLite, Postgres
 * and MySQL: the app's plan and the plan of every add-on it names share one
 * read, where each used to make its own (seconds, on a MySQL database of many
 * tables). The plan is the one separate reads give, and the next check reads
 * again: nothing is kept between two.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { readLiveTables, sharingCatalogues } from '../src/add-ons/schema-target.js';
import { addOnHarness, addOnManifest, appManifest, ENGINES, type Harness } from './app-add-ons.helpers.js';

const KITS = ['ledger', 'letters', 'parcels'];
const kit = (key: string) =>
  addOnManifest(key, {
    requiredSchema: { tables: [{ ref: `${key}_entries`, columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'title', type: 'text', maxLength: 80, nullable: true }] }] },
  });
const studio = () => appManifest('studio', { addOns: { requires: KITS.map((key) => ({ key, range: '^1.0.0', reason: { 'en-US': 'It keeps them.' } })) } });

for (const [dialect, reachable] of ENGINES) {
  describe.skipIf(!reachable)(`one read of the catalogue, on ${dialect}`, () => {
    let h: Harness | null = null;
    afterEach(async () => {
      await h?.close();
      h = null;
    });

    it('serves the app and every add-on it names, and plans as separate reads do', async () => {
      h = await addOnHarness(dialect);
      for (const key of KITS) await h.stageAddOn(kit(key), { bundled: true });
      // Of the names the plans ask for, one table is there already, and a stranger's beside it.
      await h.rows('CREATE TABLE jobs (id integer PRIMARY KEY, title varchar(80))');
      await h.rows('CREATE TABLE elsewhere (id integer PRIMARY KEY, title varchar(80))');
      await h.introspect();

      let reads = 0;
      const { manager } = h;
      const real = manager.introspectAdapter.bind(manager);
      manager.introspectAdapter = async (id) => {
        reads += 1;
        return real(id);
      };
      const first = await h.plan(studio());
      expect(first.statusCode, first.body).toBe(200);
      expect(reads).toBe(1);
      const { plan } = first.json();
      expect(plan.addOns.flatMap((row: { problems: unknown[] }) => row.problems)).toEqual([]);
      expect(plan.addOns.map((row: { key: string; plan: { create: { ref: string }[] } }) => [row.key, row.plan.create.length])).toEqual(KITS.map((key) => [key, 1]));
      expect(plan.tables[0]).toMatchObject({ ref: 'jobs' });

      // The same tables as a read of their own gives, whichever way they are named.
      const names = new Set(['jobs', 'not_there']);
      const alone = await readLiveTables({ meta: h.meta, manager }, h.connectionId, names);
      expect(await sharingCatalogues(() => readLiveTables({ meta: h!.meta, manager }, h!.connectionId, names))).toEqual(alone);
      expect(alone.tables.map((table) => table.ref)).toEqual(['jobs']);

      // Another check, another read.
      reads = 0;
      await h.rows('DROP TABLE jobs');
      const second = (await h.plan(studio())).json().plan;
      expect(reads).toBe(1);
      expect(second.checksum).not.toBe(plan.checksum);
    });
  });
}
