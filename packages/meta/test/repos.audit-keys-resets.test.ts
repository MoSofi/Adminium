// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import {
  AUDIT_CHANGES_MAX_BYTES,
  apiKeysRepo,
  auditRepo,
  passwordResetsRepo,
  rolesRepo,
  usersRepo,
} from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`auditRepo + apiKeysRepo + passwordResetsRepo [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);


    it('finds the entries of some actions on one connection since a moment', async () => {
      const audit = auditRepo(meta());
      const write = (action: string, connectionId: string, at: number, after: Record<string, unknown> | null) =>
        audit.append({ actorKind: 'user', actorId: 'usr_x', actorLabel: 'Ava', category: 'data', action, connectionId, ...(after === null ? {} : { changes: { before: null, after } }) }, at);
      await write('record.bulk', 'conn_x', T0 - 1, { rows: 1 });
      const bulk = await write('record.bulk', 'conn_x', T0, { rows: 2 });
      const bare = await write('record.import', 'conn_x', T0 + 1, null);
      await write('record.update', 'conn_x', T0 + 2, { rows: 3 });
      await write('record.bulk', 'conn_y', T0 + 3, { rows: 4 });
      const found = await audit.entriesNamed('conn_x', 'data', ['record.bulk', 'record.import'], T0);
      expect(found.sort((one, two) => one.at - two.at)).toEqual([{ id: bulk.id, at: T0, after: { rows: 2 } }, { id: bare.id, at: T0 + 1, after: null }]);
      expect(await audit.entriesNamed('conn_x', 'auth', ['record.bulk'], T0)).toEqual([]);
    });

    it('appends audit entries with the shape', async () => {
      const audit = auditRepo(meta());
      const entry = await audit.append(
        {
          actorKind: 'user',
          actorId: 'usr_x',
          actorLabel: 'Ava Reyes',
          category: 'data',
          action: 'record.update',
          connectionId: 'conn_x',
          entity: { connectionId: 'conn_x', table: 'public.orders', pk: { id: 4213 }, label: 'Order #4213' },
          changes: { before: { status: 'draft' }, after: { status: 'paid' } },
          requestId: 'req_123',
        },
        T0,
      );
      expect(entry.id.startsWith('aud_')).toBe(true);

      const listed = await audit.list({ actorId: 'usr_x' });
      expect(listed).toHaveLength(1);
      expect(listed[0]?.entity).toEqual({ connectionId: 'conn_x', table: 'public.orders', pk: { id: 4213 }, label: 'Order #4213' });
      expect(listed[0]?.changes).toEqual({ before: { status: 'draft' }, after: { status: 'paid' } });
    });

    it('reads the changes of some rows since a moment, oldest first', async () => {
      const audit = auditRepo(meta());
      const change = (key: number, at: number, changes: { before: Record<string, unknown> | null; after: Record<string, unknown> | null } | null, table = 'public.takings') =>
        audit.append({ actorKind: 'user', actorLabel: 'Ava Reyes', category: 'data', action: 'record.update', connectionId: 'conn_since', entity: { connectionId: 'conn_since', table, pk: { id: key }, label: String(key) }, ...(changes === null ? {} : { changes }) }, at);
      await change(1, T0, { before: { paid: 1 }, after: { paid: 2 } });
      await change(1, T0 + 20, { before: { paid: 2 }, after: { paid: 3 } });
      await change(2, T0 + 10, { before: null, after: { paid: 5 } });
      await change(2, T0 + 30, null);
      await change(3, T0 + 15, { before: { paid: 8 }, after: null });
      await change(1, T0 + 15, { before: { paid: 0 }, after: { paid: 9 } }, 'public.others');
      expect(await audit.changesSince('conn_since', 'public.takings', ['1', '2'], T0 + 10)).toEqual([
        { entityId: '2', at: T0 + 10, before: null, after: { paid: 5 } },
        { entityId: '1', at: T0 + 20, before: { paid: 2 }, after: { paid: 3 } },
        { entityId: '2', at: T0 + 30, before: null, after: null },
      ]);
      expect(await audit.changesSince('conn_since', 'public.takings', [], T0)).toEqual([]);
      expect(await audit.changesSince('conn_other', 'public.takings', ['1'], T0)).toEqual([]);
    });

    it('denormalizes entity keys at append (30 WS-A): single, composite, and none', async () => {
      const audit = auditRepo(meta());
      const single = await audit.append(
        {
          actorKind: 'user',
          actorLabel: 'Ava Reyes',
          category: 'data',
          action: 'record.update',
          entity: { connectionId: 'conn_x', table: 'public.orders', pk: { id: 4213 }, label: 'Order #4213' },
        },
        T0,
      );
      const composite = await audit.append(
        {
          actorKind: 'user',
          actorLabel: 'Ava Reyes',
          category: 'data',
          action: 'record.update',
          entity: {
            connectionId: 'conn_x',
            table: 'public.order_items',
            pk: { order_id: 4213, product_id: 7 },
            label: '[4213,7]',
          },
        },
        T0 + 1,
      );
      const none = await audit.append(
        { actorKind: 'user', actorLabel: 'Ava Reyes', category: 'auth', action: 'session.create' },
        T0 + 2,
      );

      const rows = await meta().db
        .selectFrom('adminium_audit_log')
        .select(['id', 'entityTable', 'entityId'])
        .execute();
      const byId = new Map(rows.map((row) => [row.id, row]));
      // The canonical `:recordId` forms: stringified single PK, JSON value
      // tuple for a composite — the same strings pkLabel/rowIdOf produce.
      expect(byId.get(single.id)).toMatchObject({ entityTable: 'public.orders', entityId: '4213' });
      expect(byId.get(composite.id)).toMatchObject({
        entityTable: 'public.order_items',
        entityId: '[4213,7]',
      });
      expect(byId.get(none.id)).toMatchObject({ entityTable: null, entityId: null });
    });

    it('rejects invalid categories/actor kinds and malformed RecordRefs', async () => {
      const audit = auditRepo(meta());
      await expect(
        audit.append({ actorKind: 'user', actorLabel: 'A', category: 'nope' as never, action: 'x' }),
      ).rejects.toThrow();
      await expect(
        audit.append({
          actorKind: 'user',
          actorLabel: 'A',
          category: 'data',
          action: 'x',
          entity: { table: 'public.orders' } as never,
        }),
      ).rejects.toThrow();
    });

    it('caps changes at 16 KB with the _truncated marker', async () => {
      const audit = auditRepo(meta());
      const huge = { before: { blob: 'x'.repeat(AUDIT_CHANGES_MAX_BYTES) }, after: {} };
      const entry = await audit.append(
        { actorKind: 'system', actorLabel: 'Adminium', category: 'system', action: 'x', changes: huge },
        T0,
      );
      expect(entry.changes).toEqual({ _truncated: true });
    });

    it('keeps that a write came through the assistant when its images are cut, and when there are none', async () => {
      const audit = auditRepo(meta());
      const via = { assistant: { sessionId: 'ast_1', turnId: 'atn_1' } };
      const cut = await audit.append(
        { actorKind: 'system', actorLabel: 'Adminium', category: 'data', action: 'record.update', changes: { before: { blob: 'x'.repeat(AUDIT_CHANGES_MAX_BYTES) }, after: {}, via } },
        T0,
      );
      expect(cut.changes).toEqual({ _truncated: true, via });
      const bare = await audit.append({ actorKind: 'system', actorLabel: 'Adminium', category: 'data', action: 'record.delete', changes: { via } }, T0);
      expect(bare.changes).toEqual({ via });
    });

    it('filters by category and orders newest first', async () => {
      const audit = auditRepo(meta());
      await audit.append({ actorKind: 'system', actorLabel: 'A', category: 'auth', action: 'session.create' }, T0);
      await audit.append({ actorKind: 'system', actorLabel: 'A', category: 'rbac', action: 'role.create' }, T0 + 1);
      await audit.append({ actorKind: 'system', actorLabel: 'A', category: 'auth', action: 'session.revoke' }, T0 + 2);

      const auth = await audit.list({ category: 'auth' });
      expect(auth.map((e) => e.action)).toEqual(['session.revoke', 'session.create']);
      // By one action, newest first, within the limit.
      expect((await audit.list({ action: 'session.create' })).map((e) => e.createdAt)).toEqual([T0]);
      expect((await audit.list({ category: 'auth', action: 'role.create' })).length).toBe(0);
    });

    it('gc deletes entries older than the retention window', async () => {
      const audit = auditRepo(meta());
      await audit.append({ actorKind: 'system', actorLabel: 'A', category: 'system', action: 'old' }, T0);
      await audit.append({ actorKind: 'system', actorLabel: 'A', category: 'system', action: 'new' }, T0 + 400 * 86_400_000);
      expect(await audit.gc(T0 + 400 * 86_400_000, 365)).toBe(1);
      expect((await audit.list()).map((e) => e.action)).toEqual(['new']);
    });

    it('api keys: create with hash, find by prefix, validity window, revoke', async () => {
      const roles = rolesRepo(meta());
      const keys = apiKeysRepo(meta());
      const role = await roles.create({ slug: 'admin', name: 'Admin' }, T0);

      const key = await keys.create(
        { name: 'CI key', prefix: 'adm_live_4f2', tokenHash: 'sha256-of-secret', roleId: role.id, expiresAt: T0 + 1_000 },
        T0,
      );
      expect((await keys.findByPrefix('adm_live_4f2'))[0]?.id).toBe(key.id);
      expect(await keys.findValidByTokenHash('sha256-of-secret', T0 + 1)).toMatchObject({ id: key.id });
      expect(await keys.findValidByTokenHash('sha256-of-secret', T0 + 1_001)).toBeNull();

      expect(await keys.revoke(key.id, T0 + 1)).toBe(true);
      expect(await keys.revoke(key.id, T0 + 2)).toBe(false);
      expect(await keys.findValidByTokenHash('sha256-of-secret', T0 + 2)).toBeNull();
    });

    it('password resets: single-use consume and gc', async () => {
      const users = usersRepo(meta());
      const resets = passwordResetsRepo(meta());
      const u = await users.create({ email: 'a@b.co', name: 'A' }, T0);

      const r = await resets.create({ userId: u.id, kind: 'reset', tokenHash: 'th', expiresAt: T0 + 7_200_000 }, T0);
      expect(await resets.findValidByTokenHash('th', T0 + 1)).toMatchObject({ id: r.id, kind: 'reset' });
      expect(await resets.findValidByTokenHash('th', T0 + 7_200_001)).toBeNull();

      expect(await resets.consume(r.id, T0 + 10)).toBe(true);
      expect(await resets.consume(r.id, T0 + 11)).toBe(false); // single-use
      expect(await resets.findValidByTokenHash('th', T0 + 12)).toBeNull();

      // gc: used tokens go immediately; unexpired-unused stay.
      const keep = await resets.create({ userId: u.id, kind: 'invite', tokenHash: 'th2', expiresAt: T0 + 7 * 86_400_000 }, T0);
      expect(await resets.gc(T0 + 20)).toBe(1);
      expect(await resets.findValidByTokenHash('th2', T0 + 21)).toMatchObject({ id: keep.id });
    });

    it('password resets: a new invite retires every unused link of that person, and nobody else\'s', async () => {
      const users = usersRepo(meta());
      const resets = passwordResetsRepo(meta());
      const person = await users.create({ email: 'new-invite@b.co', name: 'P' }, T0);
      const other = await users.create({ email: 'new-invite-other@b.co', name: 'O' }, T0);
      const expiresAt = T0 + 86_400_000;

      await resets.create({ userId: person.id, kind: 'invite', tokenHash: 'inv-1', expiresAt }, T0);
      await resets.create({ userId: person.id, kind: 'reset', tokenHash: 'rst-1', expiresAt }, T0);
      await resets.create({ userId: other.id, kind: 'invite', tokenHash: 'inv-other', expiresAt }, T0);
      await resets.create({ userId: person.id, kind: 'invite', tokenHash: 'inv-2', expiresAt }, T0 + 1);

      expect(await resets.findValidByTokenHash('inv-1', T0 + 2)).toBeNull();
      expect(await resets.findValidByTokenHash('rst-1', T0 + 2)).toBeNull();
      expect(await resets.findValidByTokenHash('inv-2', T0 + 2)).not.toBeNull();
      expect(await resets.findValidByTokenHash('inv-other', T0 + 2)).not.toBeNull();
    });

    it('password resets: a new reset retires earlier resets and leaves an invite working', async () => {
      const users = usersRepo(meta());
      const resets = passwordResetsRepo(meta());
      const person = await users.create({ email: 'new-reset@b.co', name: 'P' }, T0);
      const expiresAt = T0 + 86_400_000;

      await resets.create({ userId: person.id, kind: 'invite', tokenHash: 'keep-inv', expiresAt }, T0);
      await resets.create({ userId: person.id, kind: 'reset', tokenHash: 'old-rst', expiresAt }, T0);
      await resets.create({ userId: person.id, kind: 'reset', tokenHash: 'new-rst', expiresAt }, T0 + 1);

      expect(await resets.findValidByTokenHash('old-rst', T0 + 2)).toBeNull();
      expect(await resets.findValidByTokenHash('new-rst', T0 + 2)).not.toBeNull();
      // The forgot form is open to anyone: it must not be a way to kill someone's invitation.
      expect(await resets.findValidByTokenHash('keep-inv', T0 + 2)).not.toBeNull();
    });

    it('password resets: redeeming one link retires the rest, and only one can win', async () => {
      const users = usersRepo(meta());
      const resets = passwordResetsRepo(meta());
      const person = await users.create({ email: 'redeem@b.co', name: 'P' }, T0);
      const expiresAt = T0 + 86_400_000;

      const invite = await resets.create({ userId: person.id, kind: 'invite', tokenHash: 'r-inv', expiresAt }, T0);
      const reset = await resets.create({ userId: person.id, kind: 'reset', tokenHash: 'r-rst', expiresAt }, T0);
      expect(await resets.redeem(invite.id, person.id, T0 + 1)).toBe(true);
      expect(await resets.findValidByTokenHash('r-rst', T0 + 2)).toBeNull();
      expect(await resets.redeem(reset.id, person.id, T0 + 2)).toBe(false);
      expect(await resets.redeem(invite.id, person.id, T0 + 3)).toBe(false);

      // Two different live links sent at the same moment: never both.
      const racer = await users.create({ email: 'redeem-race@b.co', name: 'R' }, T0);
      const one = await resets.create({ userId: racer.id, kind: 'invite', tokenHash: 'race-inv', expiresAt }, T0);
      const two = await resets.create({ userId: racer.id, kind: 'reset', tokenHash: 'race-rst', expiresAt }, T0);
      const wins = await Promise.all([resets.redeem(one.id, racer.id, T0 + 1), resets.redeem(two.id, racer.id, T0 + 1)]);
      expect(wins.filter(Boolean).length).toBeLessThanOrEqual(1);
    });
  });
}
