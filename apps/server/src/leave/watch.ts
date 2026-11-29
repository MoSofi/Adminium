// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A person's manager changed: whoever decides their open requests now is told.
 * It runs after the write is in and never throws, because the change of manager
 * stands whether or not a notice could be written.
 */
import type { RecordWriteEvent } from '../crud/after-record-write.js';
import type { SnapshotView } from '../crud/identifiers.js';
import type { WriteTarget } from '../crud/write-context.js';
import type { LeaveRuntime } from './types.js';

export interface LeavePeopleWatchDeps {
  runtime: Pick<LeaveRuntime, 'door'>;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  data: (connectionId: string) => Promise<Pick<WriteTarget, 'db' | 'dialect'>>;
  warn: (fields: Record<string, unknown>, message: string) => void;
}

export function createLeavePeopleWatch(deps: LeavePeopleWatchDeps): { onRecordEvent(event: RecordWriteEvent): Promise<void> } {
  return {
    async onRecordEvent(event) {
      if (event.action !== 'update' || event.before === null || event.after === null) return;
      if (!('manager_id' in event.after) || String(event.before['manager_id'] ?? '') === String(event.after['manager_id'] ?? '')) return;
      try {
        const view = await deps.viewFor(event.connectionId);
        const owner = view?.model.tables.find((table) => table.leave?.tables.people === event.table.id);
        if (view === null || view === undefined || owner?.leave === undefined || deps.runtime.door === undefined) return;
        const { db, dialect } = await deps.data(event.connectionId);
        const target = { connectionId: event.connectionId, view, table: view.table(owner.id), db, dialect } as unknown as WriteTarget;
        await deps.runtime.door.retell(target, owner.leave, [String(event.after[event.table.primaryKey[0]!])]);
      } catch (error) {
        deps.warn({ err: error, connectionId: event.connectionId, table: event.table.id }, 'leave: could not tell the new decider of open requests');
      }
    },
  };
}
