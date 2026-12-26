// SPDX-License-Identifier: MIT
/**
 * WHAT REALLY HAPPENED TO A REPLY. One function moves a desk message's
 * `delivery`, whoever learnt it: the mail queue handing it on, the relay
 * taking it, a give-up after the last try, a service's signed notice, a send
 * stopped because the address is on the stop list, or a delivery report that
 * came back into the mailbox.
 *
 * A reply that did not get through ({@link deskCore.isUndelivered}) and was
 * the ticket's latest puts the ticket back to Open and tells its assignee, so
 * nobody waits on a customer who never got the answer. An older one is only
 * marked: a newer reply went since, and carries its own result.
 *
 * What this never does: write the stop list. A delivery report can be forged
 * by anyone who has seen one of our Message-IDs, so it may move a ticket in
 * front of a person, and no further. Only a signed notice or a refusal at send
 * time stops an address, and that is the mail layer's.
 *
 * Under the ticket's lock, re-read inside it: a reply and the bounce of the
 * one before it can't cross.
 */
import { DESK_MOVES, DESK_STATES, deskCore, type DeskState } from '@adminium/manifest';
import type { MetaDb } from '@adminium/meta';

import { withNamedLocks } from '../../crud/capacity/locks.js';
import { translatorFor } from '../../i18n/server-i18n.js';
import { notify, type NotificationPublisher } from '../../notifications/notify.js';
import type { EmailLogger } from '../../email/send.js';
import { ticketLock } from '../locks.js';
import { byItself } from '../own-hand.js';
import { moveTicketState } from '../state.js';
import { deskMailRows, type DeskMessageRow, type DeskTarget, type DeskTicketRow } from './rows.js';

/** The notice's kind: its own row in each person's notification settings. */
export const DESK_UNDELIVERED_NOTICE = 'desk.reply-undelivered';

/** Who learnt it. */
export type DeskDeliverySource = 'queue' | 'relay' | 'send' | 'notice' | 'report' | 'stop-list';

export interface DeskDeliveryInput {
  /** The message, by its row id, or by the digests of the Message-ID it left with. */
  message: { id: string } | { keys: readonly string[] };
  event: deskCore.DeskDeliveryEvent;
  source: DeskDeliverySource;
  /** A stable word for the log and the ticket's history (`5.1.1`, `gave-up`); never a body or an address. */
  reason: string;
  at: number;
}

export type DeskDeliveryOutcome = 'moved' | 'unchanged' | 'unknown';

export interface DeskDeliveryDeps {
  meta: MetaDb;
  hub?: NotificationPublisher | undefined;
  logger?: EmailLogger | undefined;
  /**
   * After an undelivered latest reply: its round of the first- or next-reply
   * clock is void, and the clocks are planned again from the ticket's new
   * state. The door's clock writer joins here.
   */
  replan?: ((input: { target: DeskTarget; ticket: DeskTicketRow; message: DeskMessageRow; at: number }) => Promise<void>) | undefined;
  /**
   * What a reply's new delivery does beyond this file: its clocks, and the
   * state it was sent with. Run in the same transaction, under the ticket's
   * lock, after the move to Open of an undelivered latest reply; answers what
   * to announce once it has committed. The staff verbs join here.
   */
  changed?: (() => DeskDeliveryChanged | null) | undefined;
}

/** One reply's delivery moved: told to {@link DeskDeliveryDeps.changed}. */
export type DeskDeliveryChanged = (input: {
  target: DeskTarget;
  message: DeskMessageRow;
  delivery: deskCore.DeskDelivery;
  /** Whether it is the ticket's newest agent reply. */
  latest: boolean;
  at: number;
}) => Promise<(() => Promise<void>) | null>;

export interface DeskDelivery {
  moved(target: DeskTarget, input: DeskDeliveryInput): Promise<DeskDeliveryOutcome>;
}

/** The user an agents row signs in as, while that agent is active. */
async function agentUser(target: DeskTarget, agentId: string): Promise<string | null> {
  const agents = target.view.table(target.rule.tables.agents);
  const column = agents.columns.get('id');
  const key = column !== undefined && ['integer', 'bigint'].includes(column.logicalType) ? (/^\d{1,18}$/.test(agentId) ? Number(agentId) : null) : agentId;
  if (key === null) return null;
  const row = (await target.db
    .selectFrom(agents.id as never)
    .select(['user_id', 'active'] as never)
    .where(target.db.dynamic.ref('id'), '=', key as never)
    .limit(1)
    .executeTakeFirst()) as { user_id?: unknown; active?: unknown } | undefined;
  if (row === undefined || row.user_id === null || row.user_id === undefined || String(row.user_id) === '') return null;
  // An agent marked inactive is told nothing: the ticket is back in the open queue for whoever works it.
  if (row.active !== undefined && row.active !== null && [0, false, '0', 'false'].includes(row.active as never)) return null;
  return String(row.user_id);
}

export function createDeskDelivery(deps: DeskDeliveryDeps): DeskDelivery {
  async function tell(target: DeskTarget, ticket: DeskTicketRow, delivery: deskCore.DeskDelivery, reason: string, at: number): Promise<void> {
    if (ticket.assigneeId === null) return;
    try {
      const userId = await agentUser(target, ticket.assigneeId);
      if (userId === null) return;
      const i18n = await translatorFor(deps.meta, userId);
      const code = ticket.code ?? ticket.id;
      const title = i18n.t('email:desk.undeliveredTitle', { code, defaultValue: 'Your reply on {code} did not reach the customer' });
      const body =
        delivery === 'suppressed' && reason === 'hard-bounce'
          ? i18n.t('email:desk.hardBouncedBody', { defaultValue: 'It was not sent: earlier mail to this address bounced for good. The ticket is open again. Check the address with the customer another way.' })
          : delivery === 'suppressed'
          ? i18n.t('email:desk.suppressedBody', { defaultValue: 'It was not sent: the address is on the do-not-email list. The ticket is open again. Check the address with the customer another way.' })
          : delivery === 'bounced'
            ? i18n.t('email:desk.bouncedBody', { defaultValue: "The customer's mail server sent it back. The ticket is open again. Check the address, or reach them another way." })
            : i18n.t('email:desk.failedBody', { defaultValue: 'It could not be sent. The ticket is open again, and Retry sends the same reply.' });
      const pk = target.tickets.primaryKey[0] ?? 'id';
      await notify(
        deps.meta,
        { userId, kind: DESK_UNDELIVERED_NOTICE, title, body, entity: { connectionId: target.connectionId, table: target.tickets.id, pk: { [pk]: ticket.id }, label: code } },
        { at, ...(deps.hub === undefined ? {} : { hub: deps.hub }), ...(deps.logger === undefined ? {} : { logger: deps.logger }) },
      );
    } catch (error) {
      // Telling is never what fails the move: the ticket is already open again.
      deps.logger?.warn({ err: error, ticket: ticket.id }, 'an undelivered reply could not be told');
    }
  }

  return {
    async moved(target, input) {
      const outside = deskMailRows(target);
      const found = 'id' in input.message ? null : await outside.messageByKeys(input.message.keys);
      const ticketId = found?.ticketId ?? ('id' in input.message ? await ticketOfMessage(target, input.message.id) : null);
      if (ticketId === null) return 'unknown';
      const messageId = found?.id ?? (input.message as { id: string }).id;

      // What became of a mail is no person's doing; sending it again is.
      const place = { connectionId: target.connectionId, view: target.view, db: target.db, dialect: target.dialect, tickets: target.tickets, rule: target.rule };
      const locked = <T>(run: (db: DeskTarget['db']) => Promise<T>): Promise<T> =>
        input.event === 'queued-again' ? withNamedLocks(target, [ticketLock(target.connectionId, ticketId)], run) : byItself(deps.meta, place, ticketId, run);
      const after = await locked(async (db) => {
        const rows = deskMailRows({ ...target, db });
        const message = await rows.messageById(messageId);
        // Only a reply an agent sent has a fate to learn.
        if (message === null || message.side !== 'agent') return 'unknown' as const;
        const next = deskCore.deliveryAfter(message.delivery ?? 'sent', input.event);
        if (next === null) return 'unchanged' as const;
        await rows.setDelivery(message.id, next);
        const latest = (await rows.latestAgentReply(message.ticketId))?.id === message.id;
        const hook = deps.changed?.() ?? null;
        const told = async () => (hook === null ? null : hook({ target: { ...target, db }, message, delivery: next, latest, at: input.at }));
        if (!deskCore.isUndelivered(next)) return { message, next, ticket: null, effect: null, announce: await told() };
        const ticket = await rows.ticket(message.ticketId);
        if (ticket === null) return { message, next, ticket: null, effect: null, announce: null };
        const effect = deskCore.undeliveredEffect({ latest, state: ticket.state });
        // The move is the state verb's, with its history and its clocks.
        if (effect.moveTo !== null && effect.moveTo !== ticket.state && canMove(ticket.state, effect.moveTo)) {
          await moveTicketState({ ...target, db }, ticket.id, effect.moveTo, { by: null, why: 'reply-undelivered', at: input.at, data: { message: message.id } });
        }
        await rows.event({ ticketId: ticket.id, kind: 'bounced', data: { message: message.id, delivery: next, source: input.source, reason: input.reason, latest }, at: input.at });
        return { message, next, ticket, effect, announce: await told() };
      });
      if (typeof after === 'string') return after;
      if (after.announce !== null) await after.announce().catch((error: unknown) => deps.logger?.warn({ err: error, message: after.message.id }, 'a desk reply\'s delivery could not be announced'));
      if (after.ticket !== null && after.effect !== null) {
        if (after.effect.voidRound && deps.replan !== undefined) {
          await deps.replan({ target, ticket: after.ticket, message: after.message, at: input.at }).catch((error: unknown) => deps.logger?.warn({ err: error, ticket: after.ticket?.id }, 'the clocks could not be planned again after an undelivered reply'));
        }
        if (after.effect.tell) await tell(target, after.ticket, after.next, input.reason, input.at);
      }
      return 'moved';
    },
  };
}

/** Whether the desk makes this move: a ticket in a state it does not know is left where it is. */
function canMove(from: string, to: DeskState): boolean {
  return (DESK_STATES as readonly string[]).includes(from) && DESK_MOVES[from as DeskState].includes(to);
}

async function ticketOfMessage(target: DeskTarget, id: string): Promise<string | null> {
  return (await deskMailRows(target).messageById(id))?.ticketId ?? null;
}
