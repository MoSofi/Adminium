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
import { fetchByPk, pkLabel } from './records.js';
import type { SettledMove } from './settled-moves.js';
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
    const rows = await rowsNow(input.manager, connectionId, some).catch((error: unknown) => {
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

/** Each moved row as it now stands, in the order given: the rows of one table in one read. */
async function rowsNow(manager: Pick<ConnectionManager, 'data'>, connectionId: string, moves: readonly SettledMove[]): Promise<(Row | undefined)[]> {
  const { db } = await manager.data(connectionId);
  const tables = new Map<string, { keyColumn: string; keys: unknown[] }>();
  for (const { table, pk } of moves) {
    const [keyColumn, ...more] = Object.keys(pk);
    if (keyColumn === undefined || more.length > 0) continue;
    const of = tables.get(table.id) ?? { keyColumn, keys: [] };
    of.keys.push(pk[keyColumn]);
    tables.set(table.id, of);
  }
  const found = new Map<string, Row>();
  for (const [table, { keyColumn, keys }] of tables) {
    if (keys.length < 2) continue;
    const rows = (await db.selectFrom(table).selectAll().where((eb) => eb(db.dynamic.ref(keyColumn), 'in', keys as never)).execute()) as Row[];
    for (const row of rows) found.set(`${table}\u0000${String(row[keyColumn])}`, row);
  }
  const out: (Row | undefined)[] = [];
  // One alone, or one whose key reads back spelled otherwise, is read by itself.
  for (const { table, pk } of moves) out.push(found.get(`${table.id}\u0000${String(Object.values(pk)[0])}`) ?? (await fetchByPk(db, table, pk)));
  return out;
}
