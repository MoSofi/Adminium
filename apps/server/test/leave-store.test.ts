// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The leave word as an installed app keeps it, on SQLite, Postgres and MySQL:
 * every table it names is the real table, read back on the model, and it
 * follows a table that is renamed (the gate reads these ids).
 */
import { LEAVE_KEPT_KEYS, LEAVE_TABLE_KEYS } from '@adminium/manifest';
import { overridesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { leaveManifest, refOf, requestTable, leaveTables } from '../../../packages/manifest/test/leave-fixture.js';
import { leaveValue } from '../src/apps/real-refs.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { isKeptLeaveTable } from '../src/leave/rule.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { repairAfterRename } from '../src/schema-ddl/rename-repair.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

describe('a leave word\'s refs', () => {
  it('map to real tables by what each is for, and say which are missing', () => {
    const word = requestTable()['leave'] as { version: 1; tables: Record<string, string> };
    expect(leaveValue(word, (ref) => `hr_${ref}`).value['tables']).toEqual(Object.fromEntries(LEAVE_TABLE_KEYS.map((key) => [key, `hr_${refOf(key)}`])));
    expect(leaveValue(word, (ref) => (ref === 'covers' ? undefined : ref)).missing).toEqual(['covers']);
  });

  it('map the absence-by-team switch\'s table too, and say when it is missing', () => {
    const word = { ...(requestTable()['leave'] as { version: 1; tables: Record<string, string> }), absenceByTeam: { table: 'settings', column: 'absence_by_team_on' } };
    expect(leaveValue(word, (ref) => `hr_${ref}`).value['absenceByTeam']).toEqual({ table: 'hr_settings', column: 'absence_by_team_on' });
    expect(leaveValue(word, (ref) => (ref === 'settings' ? undefined : ref)).missing).toEqual(['settings']);
    expect(leaveValue(requestTable()['leave'] as Record<string, unknown>, (ref) => ref).value).not.toHaveProperty('absenceByTeam');
  });
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a leave word installed [${dialect}]`, () => {
    let s: WholeServer;
    beforeAll(async () => {
      s = await wholeServer(dialect, leaveManifest({ tables: leaveTables() }));
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('is read back with every table its real id, and the kept tables known as kept', async () => {
      const view = await loadSnapshotView(s.meta, s.connectionId);
      const rule = view.table(s.t('leave_requests')).table?.leave;
      expect(rule?.version).toBe(1);
      for (const key of LEAVE_TABLE_KEYS) expect(rule?.tables[key], key).toBe(s.t(refOf(key)));
      for (const key of LEAVE_KEPT_KEYS) expect(isKeptLeaveTable(view, s.t(refOf(key))), key).toBe(true);
      expect(isKeptLeaveTable(view, s.t(refOf('people')))).toBe(false);
      expect(isKeptLeaveTable(view, s.t('leave_requests'))).toBe(false);
    });

    it('follows a kept table that is renamed, so the gate never loses it', async () => {
      const from = s.t(refOf('covers'));
      const to = `${from}_moved`;
      await repairAfterRename({ meta: s.meta, connectionId: s.connectionId, crypto: dsnCryptoFromSecret(TEST_SECRET), renames: [{ from, to }] });
      const stored = await overridesRepo(s.meta).listForConnection(s.connectionId);
      const word = stored.find((row) => row.op === 'table.leave')?.value as { tables: Record<string, string> };
      expect(word.tables['covers']).toBe(to);
      expect(word.tables['notices']).toBe(s.t(refOf('notices')));
      await repairAfterRename({ meta: s.meta, connectionId: s.connectionId, crypto: dsnCryptoFromSecret(TEST_SECRET), renames: [{ from: to, to: from }] });
    });
  });
}
