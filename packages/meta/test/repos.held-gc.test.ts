// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The retention deletes with a hold in force, on every available dialect: what
 * a hold names stays, everything else old enough goes, a lifted hold's rows go
 * on the next sweep, and an unread notice survives any age.
 */
import { describe, expect, it } from 'vitest';

import {
  NO_HELD_KEYS,
  auditRepo,
  automationRunsRepo,
  automationsRepo,
  heldRowKey,
  heldSubjectKey,
  newId,
  notificationsRepo,
  readLogRepo,
  removedRowsRepo,
  usersRepo,
  type AutomationGraph,
  type AutomationTrigger,
  type AutomationTriggerEvent,
  type HeldKeys,
  type MetaDb,
} from '../src/index.js';
import { refIsHeld, sweepKeeping } from '../src/repos/held-sweep.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const DAY = 86_400_000;
const NOW = 1_780_000_000_000;
const OLD = NOW - 400 * DAY;
const CONN = 'conn_1';
const TABLE = 'public.letters';
const held: HeldKeys = {
  users: new Set(['usr_held']),
  rows: new Set([heldRowKey(CONN, TABLE, '7'), heldRowKey(CONN, 'letters', '7')]),
  subjects: new Set([heldSubjectKey(CONN, 'p7')]),
};

const TRIGGER: AutomationTrigger = { kind: 'record', event: 'created', connectionId: 'cnx_held', table: 'public.users', watch: true };
const GRAPH: AutomationGraph = { version: 1, nodes: [{ id: 'n1', kind: 'trigger', title: 'When' }] };
const EVENT: AutomationTriggerEvent = { event: 'record.created', origin: 'watch', hops: 0, record: null, snapshot: null, occurredAt: OLD };

describe('a stored reference', () => {
  it('is held when it names a held row, by pk or by record id', () => {
    expect(refIsHeld(held, { connectionId: CONN, table: TABLE, pk: { id: 7 }, label: 'x' })).toBe(true);
    expect(refIsHeld(held, { connectionId: CONN, table: TABLE, recordId: '7' })).toBe(true);
    expect(refIsHeld(held, { connectionId: CONN, table: TABLE, pk: { id: 8 }, label: 'x' })).toBe(false);
  });
  it('holds nothing when it names no row, and keeps what cannot be read', () => {
    expect(refIsHeld(held, null)).toBe(false);
    expect(refIsHeld(held, { kind: 'mention' })).toBe(false);
    expect(refIsHeld(held, 'garbled')).toBe(true);
  });
});

describe('a sweep in batches', () => {
  it('passes what it keeps, and ends', async () => {
    const rows = Array.from({ length: 1203 }, (_, i) => ({ id: String(i).padStart(5, '0') }));
    const gone: string[] = [];
    const removed = await sweepKeeping({
      read: async (after, limit) => rows.filter((row) => (after === null || row.id > after) && !gone.includes(row.id)).slice(0, limit),
      keep: (row) => Number(row.id) % 2 === 0,
      remove: async (ids) => {
        gone.push(...ids);
        return ids.length;
      },
    });
    expect(removed).toBe(601);
  });
});

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`retention with a hold [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);
    const entry = (m: MetaDb, actorId: string, pk: number) =>
      auditRepo(m).append({ actorKind: 'user', actorId, actorLabel: 'A', category: 'data', action: 'record.update', connectionId: CONN, entity: { connectionId: CONN, table: TABLE, pk: { id: pk }, label: 'x' } }, OLD);

    it('keeps the activity log of a held person and a held row', async () => {
      const m = meta();
      const byHeld = await entry(m, 'usr_held', 1);
      const aboutHeld = await entry(m, 'usr_other', 7);
      const plain = await entry(m, 'usr_other', 8);
      expect(await auditRepo(m).gc(NOW, 30, held)).toBeGreaterThanOrEqual(1);
      const left = (await m.db.selectFrom('adminium_audit_log').select('id').execute()).map((row) => row.id);
      expect(left).toContain(byHeld.id);
      expect(left).toContain(aboutHeld.id);
      expect(left).not.toContain(plain.id);
      await auditRepo(m).gc(NOW, 30, NO_HELD_KEYS);
      expect(await m.db.selectFrom('adminium_audit_log').select('id').execute()).toEqual([]);
    });

    it('keeps a held row\'s removed copy', async () => {
      const m = meta();
      const add = (entityId: string) =>
        removedRowsRepo(m).add({ connectionId: CONN, entityTable: TABLE, entityId, pk: { id: entityId }, links: [{ via: 'person_id', parentTable: 'public.people', parentValue: '1' }], removedAt: OLD, actorKind: 'user', actorId: null, actorLabel: 'A', reason: null, image: {} });
      await add('7');
      await add('8');
      await removedRowsRepo(m).gc(NOW, 30, held);
      expect((await m.db.selectFrom('adminium_removed_rows').select('entityId').execute()).map((row) => row.entityId)).toEqual(['7']);
    });

    it('keeps the read log by whoever opened and whoever it was about', async () => {
      const m = meta();
      const open = { actorLabel: 'A', connectionId: CONN, tableRef: TABLE, door: 'record' as const };
      await readLogRepo(m).record([
        { ...open, actorId: 'usr_held', rowKey: '1', subjectKey: 'p1' },
        { ...open, actorId: 'usr_other', rowKey: '7', subjectKey: 'p2' },
        { ...open, actorId: 'usr_other', rowKey: '3', subjectKey: 'p7' },
        { ...open, actorId: 'usr_other', rowKey: '4', subjectKey: 'p4' },
      ], OLD);
      expect(await readLogRepo(m).gc(NOW, 365, held)).toBe(1);
      expect((await readLogRepo(m).list()).map((row) => row.rowKey).sort()).toEqual(['1', '3', '7']);
    });

    it('keeps a run that names a held row, and one it cannot read', async () => {
      const m = meta();
      const rule = await automationsRepo(m).create({ connectionId: null, name: 'R', trigger: TRIGGER, graph: GRAPH }, OLD);
      const run = async (record: unknown): Promise<string> => {
        const made = await automationRunsRepo(m).begin({ automationId: rule.id, dedupeKey: newId('job'), origin: 'watch', triggerEvent: { ...EVENT, record } as never }, OLD);
        await m.db.updateTable('adminium_automation_runs').set({ status: 'succeeded', startedAt: OLD }).where('id', '=', made!.id).execute();
        return made!.id;
      };
      const about = await run({ connectionId: CONN, table: TABLE, pk: { id: 7 }, label: 'x' });
      const other = await run({ connectionId: CONN, table: TABLE, pk: { id: 8 }, label: 'x' });
      const garbled = await run({ connectionId: CONN, table: TABLE, pk: { id: 9 }, label: 'x' });
      await m.db.updateTable('adminium_automation_runs').set({ triggerEvent: JSON.stringify('garbled') }).where('id', '=', garbled).execute();
      await automationRunsRepo(m).gc(NOW, 30, held);
      const left = (await m.db.selectFrom('adminium_automation_runs').select('id').execute()).map((row) => row.id);
      expect(left).toContain(about);
      expect(left).toContain(garbled);
      expect(left).not.toContain(other);
    });

    it('keeps a held person\'s notices, and every unread one', async () => {
      const m = meta();
      const notices = notificationsRepo(m);
      const person = async (name: string) => (await usersRepo(m).create({ email: `${name}@held.test`, name, passwordHash: 'x' })).id;
      const heldPerson = await person('held');
      const other = await person('other');
      const keeping: HeldKeys = { ...held, users: new Set([heldPerson]) };
      const make = async (userId: string, read: boolean, entity: Record<string, unknown> | null = null) => {
        const made = await notices.create({ userId, kind: 'mention', actorLabel: 'A', title: 'T', body: null, entity, actionUrl: null }, OLD);
        if (read) await notices.markRead(made.id, userId, OLD);
        return made.id;
      };
      const heldUser = await make(heldPerson, true);
      const heldEntity = await make(other, true, { connectionId: CONN, table: TABLE, pk: { id: 7 }, label: 'x' });
      const unread = await make(other, false);
      const plain = await make(other, true);
      await notices.gc(NOW, 90, keeping);
      const left = (await m.db.selectFrom('adminium_notifications').select('id').execute()).map((row) => row.id);
      expect(left).toEqual(expect.arrayContaining([heldUser, heldEntity, unread]));
      expect(left).not.toContain(plain);
      await notices.gc(NOW, 90);
      expect((await m.db.selectFrom('adminium_notifications').select('id').execute()).map((row) => row.id)).toEqual([unread]);
    });
  });
}
