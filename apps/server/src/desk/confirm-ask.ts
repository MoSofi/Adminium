// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "ASK THEM TO CONFIRM": a person on the staff asks a ticket's customer to
 * prove the address on it, when nothing has proved it yet (a chat's typed
 * address, a mail's `From`, a guest who never pressed).
 *
 * It sends the desk's confirm mail (`mail/customer-mail.ts`), and only that:
 * the business's name and the link, never a word of the ticket, since the
 * address is still anybody's typing. The link works on the app's customer
 * side, under its newest live key, once, for 24 hours. Pressing it proves
 * the address; the ticket then joins its customer and their portal, and a
 * ticket that had no clock (a chat's) starts its clocks (the intake's
 * `confirmed`).
 *
 * Refused for an address proved already, a ticket with no address, one
 * merged away, marked as spam, closed, or whose links an erase stopped; while the desk can
 * send no mail or its customer side has no address or key; and within ten
 * minutes of the last ask, so a double press sends one mail: the gap is
 * checked and the ask written under the ticket's name, and an ask whose mail
 * could not go is taken back. Each ask is a line of the ticket's history.
 */
import { publicKeysRepo, type MetaDb } from '@adminium/meta';

import { withNamedLocks } from '../crud/capacity/locks.js';
import { instantOf } from '../crud/states.js';
import { NotFoundError } from '../errors.js';
import { appKeyOfTable } from '../leave/runtime.js';
import type { DeskConfirmMail } from './customer.js';
import { deskDoorRows, flagOf, textOf, type DeskDoorRows } from './door-rows.js';
import { ticketLock } from './locks.js';
import type { DeskLinks } from './mail/links.js';
import { notSpam } from './merge.js';
import { DeskRefusedError, type DeskPlace } from './staff.js';

/** How long after one ask the next is refused. */
export const DESK_CONFIRM_ASK_GAP_MS = 10 * 60_000;

export interface DeskConfirmAskDeps {
  meta: MetaDb;
  links: Pick<DeskLinks, 'startConfirm'>;
  /** The desk's confirm mail, and whether it can be sent now (a sender, and a customer side with an address). */
  mail: { ready(target: DeskPlace): Promise<boolean>; confirm: DeskConfirmMail };
  log?: { warn(fields: Record<string, unknown>, message: string): void } | undefined;
}

export interface DeskConfirmAsked {
  ticket: string;
  /** When the next ask is taken. */
  againAt: number;
}

export function createDeskConfirmAsk(deps: DeskConfirmAskDeps) {
  /** Every refusal of the ticket as it stands, and the ten-minute gap since the last ask. */
  async function refusal(rows: DeskDoorRows, ticketId: string, at: number): Promise<void> {
    const ticket = await rows.byId('tickets', ticketId);
    if (ticket === null) throw new NotFoundError('Ticket not found.');
    if (textOf(ticket['merged_into']) !== null) throw new DeskRefusedError(409, 'DESK_TICKET_MERGED', 'This ticket was merged into another: ask there.', { into: textOf(ticket['merged_into']) });
    notSpam(ticket);
    if (ticket['state'] === 'closed') throw new DeskRefusedError(409, 'DESK_TICKET_CLOSED', 'This request is closed.');
    if (flagOf(ticket['link_stopped'])) throw new DeskRefusedError(409, 'DESK_LINK_STOPPED', 'A customer of this request was erased: nothing is sent to it.');
    if (ticket['address_state'] === 'confirmed') throw new DeskRefusedError(409, 'DESK_ADDRESS_CONFIRMED', 'This address is confirmed already.');
    if (textOf(ticket['email']) === null) throw new DeskRefusedError(422, 'DESK_NO_ADDRESS', 'This request has no address to ask.');
    const asks = (await rows.where('events', { ticket_id: ticketId, kind: 'link' }, 500)).filter((event) => byOf(event['data']) === 'confirm-ask');
    const last = asks.reduce((newest, event) => Math.max(newest, instantOf(event['at']) ?? 0), 0);
    if (last > 0 && at - last < DESK_CONFIRM_ASK_GAP_MS) throw new DeskRefusedError(409, 'DESK_ASKED_JUST_NOW', 'They were asked a moment ago: give them a few minutes.', { againAt: last + DESK_CONFIRM_ASK_GAP_MS });
  }

  return {
    async ask(target: DeskPlace, actor: { userId: string }, ticketId: string, at: number): Promise<DeskConfirmAsked> {
      // Asked first outside the lock, so a refusal costs nothing.
      await refusal(deskDoorRows(target), ticketId, at);
      const keyId = await customerKeyOf(target);
      if (keyId === null || !(await deps.mail.ready(target))) throw new DeskRefusedError(409, 'DESK_MAIL_UNAVAILABLE', 'The confirm mail cannot be sent: the desk needs a working sender and a customer side with an address.');

      // The gap is checked and the ask written under the ticket's name: two presses at once make one ask, and one mail.
      const asked = await withNamedLocks(target, [ticketLock(target.connectionId, ticketId)], async (db) => {
        const rows = deskDoorRows({ ...target, db });
        await refusal(rows, ticketId, at);
        const event = await rows.insert('events', { ticket_id: ticketId, kind: 'link', by_user_id: actor.userId, data: { by: 'confirm-ask' }, at: rows.instant('events', 'at', at) });
        return String(event['id']);
      });
      try {
        const token = await deps.links.startConfirm(target, { keyId, ticketId, at });
        if (token === null) throw new DeskRefusedError(422, 'DESK_NO_ADDRESS', 'This request has no address to ask.');
        await deps.mail.confirm({ target, ticketId, token, keyId, at });
      } catch (error) {
        // No mail went: the ask is taken back, so the person may press again at once.
        await withNamedLocks(target, [ticketLock(target.connectionId, ticketId)], async (db) => deskDoorRows({ ...target, db }).remove('events', { id: asked })).catch((undo: unknown) =>
          deps.log?.warn({ err: undo, ticket: ticketId }, 'desk: an ask that sent nothing could not be taken back'),
        );
        throw error;
      }
      return { ticket: ticketId, againAt: at + DESK_CONFIRM_ASK_GAP_MS };
    },
  };

  /** The key the app's customer side is served under on the desk's database: the one its confirm page presses with. */
  async function customerKeyOf(target: DeskPlace): Promise<string | null> {
    const app = await appKeyOfTable(deps.meta, target.connectionId, target.tickets.id);
    if (app === null) return null;
    return (await publicKeysRepo(deps.meta).newestLiveByAppAndConnection(app, 'customer', target.connectionId))?.id ?? null;
  }
}

/** A history line's `data.by`, whether the engine handed it back parsed or as text. */
function byOf(data: unknown): unknown {
  if (typeof data === 'string') {
    try {
      return byOf(JSON.parse(data));
    } catch {
      return undefined;
    }
  }
  return data !== null && typeof data === 'object' ? (data as { by?: unknown }).by : undefined;
}

export type DeskConfirmAsk = ReturnType<typeof createDeskConfirmAsk>;
