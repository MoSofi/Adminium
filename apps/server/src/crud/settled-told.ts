// SPDX-License-Identifier: MIT
/**
 * A FIGURE A SAVE MOVED UNDER A ROW, TOLD ONCE THE SAVE HAS COMMITTED.
 *
 * A course's completion is a formula over a total of its lessons done: a
 * learner's progress row is what the save wrote, and the enrolment's
 * `complete` moved because of it. A column marked `announce` is told as a
 * change of its row that nobody made by hand — to the screens, the rules and
 * the app's emails — with the row as it was before the save and as the save
 * left it, and `cause: 'settled'`. As a posting's moved figures are
 * (`ledgers/announce.ts`). A figure that stands where it stood is told to
 * nobody. Telling never fails the save.
 *
 * Two saves tell less. A FILE brought in is history: its rows set off no rule
 * and no email, and neither do the figures they move; open screens read the
 * tables again. An UNDO is no new event for a rule: the screens hear it, and
 * the emails of "these columns changed", as they hear the undone row itself.
 */
import type { FastifyInstance } from 'fastify';

import type { ConnectionManager } from '../connections/manager.js';
import { sameFigure } from '../ledgers/announce.js';
import { emitRecordEvent, heardOrigin, publishChildWrite, publishTablesMoved, type RecordWriteEvent } from './after-record-write.js';
import type { Row } from './mask.js';
import { pkLabel } from './records.js';
import { movedRowsNow, savedRowId, type SettledMove } from './settled-moves.js';
import type { WriteContext } from './write-context.js';

/** How many moved rows one read names. */
const AT_ONCE = 400;

export async function tellSettledMoves(
  app: FastifyInstance,
  input: { manager: Pick<ConnectionManager, 'data'>; connectionId: string; moves: readonly SettledMove[]; context: WriteContext },
): Promise<void> {
  const { connectionId, context, moves } = input;
  if (moves.length === 0) return;
  if (context.origin === 'import') {
    try {
      publishTablesMoved(app, { connectionId, tables: [...new Map(moves.map((move) => [move.table.id, move.table])).values()] });
    } catch (error) {
      app.log.warn({ err: error, connectionId }, 'the figures a file moved were not shown');
    }
    return;
  }
  const origin = heardOrigin(context.origin);
  for (let from = 0; from < moves.length; from += AT_ONCE) {
    const some = moves.slice(from, from + AT_ONCE);
    const rows = await leftRows(input.manager, connectionId, some).catch((error: unknown) => {
      app.log.warn({ err: error, connectionId }, 'settled figures were not told');
      return null;
    });
    if (rows === null) continue;
    for (const [i, move] of some.entries()) {
      try {
        const after = rows[i];
        if (after === undefined || !move.changed.some((column) => !sameFigure(move.was[column], after[column]))) continue;
        const event: RecordWriteEvent = {
          connectionId,
          origin,
          hops: context.hops,
          table: move.table,
          action: 'update',
          entity: { connectionId, table: move.table.id, pk: move.pk, label: pkLabel(move.table, move.pk) },
          before: { ...after, ...move.was },
          after,
          cause: 'settled',
          ...(move.made === true ? { made: true } : {}),
          ...(context.quiet === true ? { quiet: true } : {}),
        };
        if (move.shown !== true) publishChildWrite(app, { connectionId, table: move.table, action: 'update', pk: move.pk, row: after });
        if (context.origin !== 'undo') await emitRecordEvent(app, event);
        else if (app.hasDecorator('outbox')) await app.outbox.onRecordEvent({ ...event, cause: 'undo' });
      } catch (error) {
        app.log.warn({ err: error, connectionId, table: move.table.id }, 'a settled figure was not told');
      }
    }
  }
}

/** Each moved row as its save left it, in the order given; one the save did not read is read as it stands. */
async function leftRows(manager: Pick<ConnectionManager, 'data'>, connectionId: string, moves: readonly SettledMove[]): Promise<(Row | undefined)[]> {
  const unread = moves.filter((move) => move.now === undefined);
  const rows = unread.length === 0 ? new Map<string, Row>() : await movedRowsNow((await manager.data(connectionId)).db, unread);
  return moves.map((move) => move.now ?? rows.get(savedRowId(move)));
}
