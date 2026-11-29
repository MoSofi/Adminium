// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A MOVE OF A LEAVE REQUEST, on SQLite, Postgres and MySQL. Only the door's own
 * write reaches it: under the person's lock, with the row held, its work done
 * after the UPDATE and in the same transaction, so a refusal takes the move back.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { heldNames } from '../src/crud/capacity/locks.js';
import { createWriteService } from '../src/crud/write-service.js';
import type { LeaveAct, WriteContext, WriteTarget } from '../src/crud/write-context.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { AppError } from '../src/errors.js';
import { personLock } from '../src/leave/locks.js';
import { createLeaveSave } from '../src/leave/save.js';
import type { LeaveRuntime } from '../src/leave/types.js';
import { LEGS } from './whole-server.helpers.js';
import { asking, LEAVE_NOW, leaveWorld, PERSON, type LeaveWorld } from './leave-world.helpers.js';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a leave request moves [${dialect}]`, () => {
    let w: LeaveWorld;
    let id: number;
    const statusOf = async () => String((await w.rows(`SELECT status FROM ${w.real('leave_requests')} WHERE id = ${String(id)}`))[0]!['status']);
    const targetOf = async (): Promise<WriteTarget> => {
      const view = await loadSnapshotView(w.meta, w.connectionId);
      const { db } = await w.manager.data(w.connectionId);
      return { connectionId: w.connectionId, view, table: view.table(w.t('leave_requests')), db, dialect } as unknown as WriteTarget;
    };
    const act: LeaveAct = { verb: 'decide', by: 'tester' };
    const context = (over: Partial<WriteContext> = {}): WriteContext => ({ origin: 'leave', hops: 0, actor: { kind: 'user', id: w.ids['max']!, label: 'Max' }, request: null, leave: act, ...over });
    const move = async (runtime: LeaveRuntime, values: Record<string, unknown>, over: Partial<WriteContext> = {}, mode?: 'dry') =>
      createWriteService({ leave: () => runtime }).update({ target: await targetOf(), pk: { id }, values, context: context(over), announce: async () => undefined, ...(mode === undefined ? {} : { mode }) } as never);
    const fake = (write: LeaveRuntime['write']): LeaveRuntime => ({
      names: (step) => Promise.resolve([personLock(step.target.connectionId, PERSON.ann)]),
      decide: () => Promise.resolve({}),
      write,
      quote: () => Promise.reject(new Error('not asked')),
      standing: () => Promise.reject(new Error('not asked')),
      sickFor: () => Promise.reject(new Error('not asked')),
      noticeRead: () => Promise.reject(new Error('not asked')),
      expirySeen: () => Promise.reject(new Error('not asked')),
      expirySend: () => Promise.reject(new Error('not asked')),
      clock: () => LEAVE_NOW,
      isSample: () => Promise.resolve(false),
    });

    beforeAll(async () => {
      w = await leaveWorld(dialect);
      const reply = await w.ask('ann', asking());
      expect(reply.statusCode, reply.body).toBe(201);
      id = Number((JSON.parse(reply.body) as { data: { id: unknown } }).data.id);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('does its work after the UPDATE, under the person\'s lock, with the row as it stood', async () => {
      let seen: { held: boolean; status: unknown; before: unknown } | null = null;
      let after = 0;
      await move(
        fake((db, _step, row, before) => {
          seen = { held: heldNames(db).has(personLock(w.connectionId, PERSON.ann).name), status: row['status'], before: before?.['status'] };
          return Promise.resolve(() => {
            after += 1;
          });
        }),
        { status: 'approved' },
      );
      expect(seen).toEqual({ held: true, status: 'approved', before: 'pending' });
      expect(after).toBe(1);
      expect(await statusOf()).toBe('approved');
      await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'pending' WHERE id = ${String(id)}`);
    });

    it('takes the move back when its work is refused', async () => {
      const refusing = fake(() => Promise.reject(new AppError(409, 'LEAVE_MOVED', 'Refused after the UPDATE.')));
      await expect(move(refusing, { status: 'approved' })).rejects.toMatchObject({ code: 'LEAVE_MOVED' });
      expect(await statusOf()).toBe('pending');
    });

    it('holds the state machine: a move it does not list is refused', async () => {
      await expect(move(fake(() => Promise.resolve(() => undefined)), { status: 'recorded' })).rejects.toBeDefined();
      expect(await statusOf()).toBe('pending');
    });

    it('takes no quote of a move, and no write from any other door', async () => {
      const runtime = fake(() => Promise.resolve(() => undefined));
      await expect(move(runtime, { status: 'approved' }, {}, 'dry')).rejects.toBeDefined();
      for (const origin of ['dashboard', 'bulk', 'automation', 'action'] as const) await expect(move(runtime, { status: 'approved' }, { origin }), origin).rejects.toMatchObject({ code: 'LEAVE_DOOR_ONLY' });
      expect(await statusOf()).toBe('pending');
    });

    it('refuses the door\'s write on a service built without the rules', async () => {
      await expect(createWriteService().update({ target: await targetOf(), pk: { id }, values: { status: 'approved' }, context: context(), announce: async () => undefined } as never)).rejects.toMatchObject({ code: 'RULE_NOT_BUILT' });
      expect(await statusOf()).toBe('pending');
    });

    it('replays and records the event, with the real rules', async () => {
      const runtime = createLeaveSave({ accounts: () => Promise.resolve({ active: new Set(), hr: new Set() }), isSamplePerson: () => Promise.resolve(false), now: () => LEAVE_NOW });
      await move(runtime, { status: 'cancelled' }, { leave: { verb: 'cancel', by: w.ids['ann']! } });
      expect(await statusOf()).toBe('cancelled');
      const events = await w.rows(`SELECT kind, from_state, to_state, by_user_id FROM ${w.real('request_events')} ORDER BY id`);
      expect(events.at(-1)).toEqual({ kind: 'cancelled', from_state: 'pending', to_state: 'cancelled', by_user_id: w.ids['ann'] });
      const [lot] = await w.rows(`SELECT used FROM ${w.real('leave_lots')}`);
      expect(Number(lot!['used'])).toBe(0);
    });

    it('refuses a verb it does not know', async () => {
      const runtime = createLeaveSave({ accounts: () => Promise.resolve({ active: new Set(), hr: new Set() }), isSamplePerson: () => Promise.resolve(false), now: () => LEAVE_NOW });
      await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'pending' WHERE id = ${String(id)}`);
      await expect(move(runtime, { status: 'approved' }, { leave: { verb: 'no-such-verb', by: w.ids['ann']! } })).rejects.toMatchObject({ code: 'RULE_NOT_BUILT' });
      expect(await statusOf()).toBe('pending');
    });

    it('refuses the door\'s write with no act', async () => {
      const runtime = createLeaveSave({ accounts: () => Promise.resolve({ active: new Set(), hr: new Set() }), isSamplePerson: () => Promise.resolve(false), now: () => LEAVE_NOW });
      await expect(move(runtime, { status: 'cancelled' }, { leave: undefined })).rejects.toMatchObject({ code: 'LEAVE_DOOR_ONLY' });
      expect(await statusOf()).toBe('pending');
    });
  });
}
