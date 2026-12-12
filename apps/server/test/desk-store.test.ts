// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The desk word as an installed app keeps it, on SQLite, Postgres and MySQL:
 * every table it names is the real table, read back on the model, and it
 * follows a table that is renamed (the gate reads these ids).
 */
import { DESK_KEPT_KEYS, DESK_SETUP_KEYS, DESK_TABLE_KEYS } from '@adminium/manifest';
import { overridesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest, refOf, ticketTable } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import { deskValue } from '../src/apps/real-refs.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { isDeskTable, isKeptDeskTable } from '../src/desk/rule.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { repairAfterRename } from '../src/schema-ddl/rename-repair.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

describe("a desk word's refs", () => {
  it('map to real tables by what each is for, and say which are missing', () => {
    const word = ticketTable()['desk'] as { version: 1; tables: Record<string, string> };
    expect(deskValue(word, (ref) => `hd_${ref}`).value['tables']).toEqual(Object.fromEntries(DESK_TABLE_KEYS.map((key) => [key, `hd_${refOf(key)}`])));
    expect(deskValue(word, (ref) => (ref === 'held_mail' ? undefined : ref)).missing).toEqual(['held_mail']);
  });
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk word installed [${dialect}]`, () => {
    let s: WholeServer;
    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest());
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('is read back with every table its real id; the kept tables are the door\'s, the lists are not', async () => {
      const view = await loadSnapshotView(s.meta, s.connectionId);
      const ticket = view.table(s.t('tickets'));
      expect(ticket.table?.desk?.version).toBe(1);
      for (const key of DESK_TABLE_KEYS) expect(ticket.table?.desk?.tables[key], key).toBe(s.t(refOf(key)));
      expect(isDeskTable({ id: s.t('tickets'), table: ticket.table }, view)).toBe(true);
      for (const key of DESK_KEPT_KEYS) expect(isKeptDeskTable(view, s.t(refOf(key))), key).toBe(true);
      for (const key of DESK_SETUP_KEYS) expect(isKeptDeskTable(view, s.t(refOf(key))), key).toBe(false);
    });

    it('follows a kept table that is renamed, so the gate never loses it', async () => {
      const from = s.t(refOf('held'));
      const to = `${from}_moved`;
      await repairAfterRename({ meta: s.meta, connectionId: s.connectionId, crypto: dsnCryptoFromSecret(TEST_SECRET), renames: [{ from, to }] });
      const stored = await overridesRepo(s.meta).listForConnection(s.connectionId);
      const word = stored.find((row) => row.op === 'table.desk')?.value as { tables: Record<string, string> };
      expect(word.tables['held']).toBe(to);
      expect(word.tables['messages']).toBe(s.t(refOf('messages')));
      await repairAfterRename({ meta: s.meta, connectionId: s.connectionId, crypto: dsnCryptoFromSecret(TEST_SECRET), renames: [{ from: to, to: from }] });
    });
  });
}
