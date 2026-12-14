// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHEN A CUSTOMER MAY ANSWER "DID WE HELP?". A desk's ratings table is a
 * setup table, so the public door writes it through an app's own entry: the
 * entry proves the request is the reader's, and this guard proves the rest,
 * on the write's own transaction, which a page can never be trusted with:
 *
 *  - the request is done: Solved or Closed. One still being worked is not
 *    rated (`DESK_RATING_NOT_SOLVED`);
 *  - it has no answer yet (`DESK_RATING_ANSWERED`). The table's unique ticket
 *    still refuses a second answer two presses race to write.
 *
 * Only the public side is asked: staff and an app's own rows write ratings
 * under their grants, as any setup table.
 */
import type { Row } from '../crud/mask.js';
import type { BeforeWriteEvent, HookTiming, RecordHooks, WriteAction, WriteContext, WriteTarget } from '../crud/write-service.js';
import { AppError } from '../errors.js';
import { deskDoorRows, textOf } from './door-rows.js';
import { DESK_DONE_STATES } from './queue.js';

export type DeskRatingReason = 'DESK_RATING_NOT_SOLVED' | 'DESK_RATING_ANSWERED';

/** A rating the public side may not write, and why: the public door tells the reason. */
export class DeskRatingRefused extends AppError {
  override readonly name = 'DeskRatingRefused';
  constructor(readonly reason: DeskRatingReason) {
    super(409, 'DESK_RATING_REFUSED', reason === 'DESK_RATING_ANSWERED' ? 'This request has been rated already.' : 'A request is rated once it is solved.', { reason });
  }
}

/** The ticket table of the desk whose ratings this table is, with its word. */
function deskOfRatings(target: Pick<WriteTarget, 'view' | 'table'>) {
  for (const table of target.view?.model?.tables ?? []) if (table.desk !== undefined && table.desk.tables.ratings === target.table.id) return { id: table.id, rule: table.desk };
  return null;
}

const asked = (action: WriteAction, target: WriteTarget, context: WriteContext): boolean => action === 'create' && context.origin === 'public' && deskOfRatings(target) !== null;

/** Refuses a public rating of a request not done, or one already rated. */
export async function judgeDeskRating(target: WriteTarget, values: Row): Promise<void> {
  const desk = deskOfRatings(target);
  if (desk === null) return;
  const rows = deskDoorRows({ connectionId: target.connectionId, view: target.view, tickets: target.view.table(desk.id), rule: desk.rule, db: target.db, dialect: target.dialect });
  const ticketId = textOf(values['ticket_id']);
  // No request named: the entry's own checks refuse it.
  if (ticketId === null) return;
  const ticket = await rows.byId('tickets', ticketId);
  if (ticket === null) return;
  if (!(DESK_DONE_STATES as readonly string[]).includes(textOf(ticket['state']) ?? '')) throw new DeskRatingRefused('DESK_RATING_NOT_SOLVED');
  if ((await rows.where('ratings', { ticket_id: ticketId }, 1)).length > 0) throw new DeskRatingRefused('DESK_RATING_ANSWERED');
}

export function withDeskRatingGuard(inner: RecordHooks): RecordHooks {
  return {
    async wants(timing: HookTiming, action: WriteAction, target: WriteTarget, context: WriteContext): Promise<boolean> {
      if (await inner.wants(timing, action, target, context)) return true;
      return timing === 'before' && asked(action, target, context);
    },
    async before(event: BeforeWriteEvent): Promise<void> {
      if (await inner.wants('before', event.action, event.target, event.context)) await inner.before(event);
      if (asked(event.action, event.target, event.context)) await judgeDeskRating(event.target, event.values);
    },
    after: (event) => inner.after(event),
  };
}
