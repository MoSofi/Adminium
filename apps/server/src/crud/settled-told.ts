// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A FIGURE A SAVE MOVED UNDER A ROW, TOLD ONCE THE SAVE HAS COMMITTED.
 *
 * A course's completion is a formula over a total of its lessons done: a
 * learner's progress row is what the save wrote, and the enrolment's
 * `complete` moved because of it. A column marked `announce` is told as a
 * change of its row that nobody made by hand — to the screens, the rules and
 * the app's emails — with the row as it was before the save and as the save
 * left it, and `cause: 'settled'`. As a posting's moved figures are
 * (`ledgers/announce.ts`). Telling never fails the save.
 */
import type { FastifyInstance } from 'fastify';

import type { ConnectionManager } from '../connections/manager.js';
import { emitRecordEvent, heardOrigin, invalidateWidgetData, publishChildWrite } from './after-record-write.js';
import { fetchByPk, pkLabel } from './records.js';
import type { WriteContext } from './write-context.js';
import type { SettledMove } from './write-service.js';

export async function tellSettledMoves(
  app: FastifyInstance,
  input: { manager: Pick<ConnectionManager, 'data'>; connectionId: string; moves: readonly SettledMove[]; context: WriteContext },
): Promise<void> {
  const { connectionId, context } = input;
  const origin = heardOrigin(context.origin);
  for (const move of input.moves) {
    try {
      const { db } = await input.manager.data(connectionId);
      const after = (await fetchByPk(db, move.table, move.pk)) ?? null;
      if (after === null) continue;
      invalidateWidgetData(app, connectionId, move.table.id);
      publishChildWrite(app, { connectionId, table: move.table, action: 'update', pk: move.pk, row: after });
      await emitRecordEvent(app, {
        connectionId,
        origin,
        hops: context.hops,
        table: move.table,
        action: 'update',
        entity: { connectionId, table: move.table.id, pk: move.pk, label: pkLabel(move.table, move.pk) },
        before: { ...after, ...move.was },
        after,
        cause: 'settled',
      });
    } catch (error) {
      app.log.warn({ err: error, connectionId, table: move.table.id }, 'a settled figure was not told');
    }
  }
}
