// SPDX-License-Identifier: AGPL-3.0-only
/**
 * HELD MAIL, decided by a person who holds the desk's release right.
 *
 *   list     what waits, newest first, counted on the server: a mail held on
 *            a ticket only when the person reaches that ticket, and one held
 *            on none only when they reach its inbox
 *   release  on its ticket as the customer's message, as an internal note, or
 *            as a new ticket (the intake writes it, with its files). A mail
 *            whose address is not the ticket's own (nor a confirmed address
 *            of its customer) becomes a note unless the person says, in so
 *            many words, that it is the customer's (`confirm`): whatever it
 *            was held for, and whichever ticket it is put on. Its words are
 *            shown to nobody outside until then, and they keep their sender
 *   block    it goes no further: its files are let go, and its row says who
 *            decided and when
 *
 * A spam hold (`spam.ts`) is released the same way, and may be released with
 * `always`: its sender is always let through on this desk from then on. No
 * other hold takes `always`, since an address proves nothing of who wrote. A
 * ticket marked as spam is listed here too (`marked`); releasing it is "Not
 * spam", and puts the ticket back in the queue.
 *
 * A mail that is held moves no state and no clock. Who is told it waits: the
 * ticket's assignee, and the people who may release it and reach its
 * ticket; the desk's settings holders when nobody may release it.
 */
import type { MetaDb } from '@adminium/meta';

import { withNamedLocks } from '../crud/capacity/locks.js';
import type { Row } from '../crud/mask.js';
import { instantOf } from '../crud/states.js';
import { holdersOf, answerReaders } from '../forms/mail.js';
import { translatorFor } from '../i18n/server-i18n.js';
import { grantKeyOn } from '../installs/resolve.js';
import { appKeyOfTable } from '../leave/runtime.js';
import { notify, type NotificationPublisher } from '../notifications/notify.js';
import { appDeskPermission } from '../rbac/permissions.js';
import type { EmailLogger } from '../email/send.js';
import type { MailFiles } from '../email/inbound/attachments/index.js';
import { NotFoundError } from '../errors.js';
import { deskDoorRows, flagOf, textOf, type DeskDoorPlace } from './door-rows.js';
import { DeskHeldDecidedError, isTicketSender, type DeskHeldNotice, type DeskIntakeVerb, type DeskReleaseAs, type DeskReleased } from './intake.js';
import type { DeskMailKeys } from './mail/keys.js';
import { senderLock, ticketLock } from './locks.js';
import { isMarkedTicket, type DeskSpam } from './spam.js';
import { DeskRefusedError, type DeskActor, type DeskDone, type DeskPlace } from './staff.js';

/** The notice's kind: its own row in each person's notification settings. */
export const DESK_HELD_NOTICE = 'desk.mail-held';

export interface DeskHeldLine {
  id: string;
  reason: string;
  ticket: string | null;
  subject: string | null;
  address: string | null;
  body: string;
  senderTrust: string | null;
  receivedAt: string | null;
  /** A ticket a person marked as spam, rather than a mail held at the door: releasing it is "Not spam". */
  marked: boolean;
}

export interface DeskHeldDeps {
  meta: MetaDb;
  /** The digest an address is kept under, to find a customer's other confirmed addresses; without it only the ticket's own address is its customer's. */
  keys?: Pick<DeskMailKeys, 'addressKey'> | undefined;
  intake: () => Pick<DeskIntakeVerb, 'release'>;
  /** "Not spam" for a ticket marked as spam. */
  spam?: (() => Pick<DeskSpam, 'unmark'>) | undefined;
  files?: Pick<MailFiles, 'eraseEvents'> | undefined;
  hub?: NotificationPublisher | undefined;
  logger?: EmailLogger | undefined;
}

const placeOf = (target: DeskPlace): DeskDoorPlace => ({ connectionId: target.connectionId, view: target.view, tickets: target.tickets, rule: target.rule, db: target.db, dialect: target.dialect });

/**
 * What a person reaches of held mail: a ticket, and an inbox, for a mail held
 * on no ticket yet (null: the inbox it came in at is not known). Without
 * `inbox`, no mail held on no ticket is theirs.
 */
export interface DeskHeldReach {
  ticket: (ticketId: string) => Promise<boolean>;
  inbox?: ((inboxId: string | null) => Promise<boolean>) | undefined;
}

/** A plain ticket check reaches no mail held on no ticket. */
const reachOf = (reach: DeskHeldReach | ((ticketId: string) => Promise<boolean>)): DeskHeldReach => (typeof reach === 'function' ? { ticket: reach } : reach);

/** Whether a held row is the person's to see: its ticket, or (on none) its inbox. */
async function reachesRow(reach: DeskHeldReach, row: Row): Promise<boolean> {
  const ticket = textOf(row['ticket_id']);
  if (ticket !== null) return reach.ticket(ticket);
  return reach.inbox === undefined ? false : reach.inbox(textOf(row['inbox_id']));
}

export function createDeskHeld(deps: DeskHeldDeps) {
  /** What waits, as a person who reaches `reach` sees it; at most `limit`, with how many in all. */
  async function list(target: DeskPlace, reach: DeskHeldReach | ((ticketId: string) => Promise<boolean>), limit: number): Promise<{ lines: DeskHeldLine[]; count: number }> {
    const rows = await deskDoorRows(placeOf(target)).where('held', { state: 'held' }, 2000);
    const seen: Row[] = [];
    for (const row of rows) if (await reachesRow(reachOf(reach), row)) seen.push(row);
    seen.sort((a, b) => (instantOf(b['received_at']) ?? 0) - (instantOf(a['received_at']) ?? 0));
    const lines = seen.slice(0, limit).map((row) => {
      const received = instantOf(row['received_at']);
      return {
        id: String(row['id']),
        reason: String(row['reason'] ?? ''),
        ticket: textOf(row['ticket_id']),
        subject: textOf(row['subject']),
        address: textOf(row['address']),
        body: String(row['body'] ?? ''),
        senderTrust: textOf(row['sender_trust']),
        receivedAt: received === null ? null : new Date(received).toISOString(),
        marked: isMarkedTicket(row),
      };
    });
    return { lines, count: seen.length };
  }

  /** A held mail still to decide; one out of the person's reach (its ticket, or its inbox) answers exactly as one that is not there. */
  async function heldRow(target: DeskPlace, heldId: string, reach: DeskHeldReach): Promise<Row> {
    const row = await deskDoorRows(placeOf(target)).byId('held', heldId);
    if (row === null || !(await reachesRow(reach, row))) throw new NotFoundError('That held mail is not there.');
    if (row['state'] !== 'held') throw new DeskHeldDecidedError(String(row['state']));
    return row;
  }

  async function release(
    target: DeskPlace,
    actor: DeskActor & { authorId: string | null },
    heldId: string,
    input: { as: DeskReleaseAs | null; ticketId: string | null; confirm: boolean; always?: boolean | undefined },
    reaches: DeskHeldReach | ((ticketId: string) => Promise<boolean>),
    at: number,
  ): Promise<DeskReleased & { as: DeskReleaseAs | 'ticket'; allowed: boolean; done: DeskDone<unknown> | null }> {
    const reach = reachOf(reaches);
    const row = await heldRow(target, heldId, reach);
    const always = input.always === true;
    // Only a spam hold is lifted by an address: every other reason is about who wrote, which no list proves.
    if (always && row['reason'] !== 'spam') throw new DeskRefusedError(422, 'DESK_ALLOW_SPAM_ONLY', 'Only mail held as spam can be always allowed: this one is held because nothing proves who sent it.', { reason: row['reason'] });
    if (isMarkedTicket(row)) {
      const spam = deps.spam?.();
      if (spam === undefined) throw new NotFoundError('That held mail is not there.');
      const done = await spam.unmark(target, actor, String(row['ticket_id']), { always, heldId }, at);
      return { ticketId: done.result.ticketId, messageId: null, noteId: null, created: false, as: 'ticket', allowed: always, done };
    }
    // The ticket it would join: the one named, else the one it was held on. Whose words they are is asked of that ticket, whatever the hold's reason.
    const onto = input.ticketId ?? textOf(row['ticket_id']);
    if (input.ticketId !== null && input.ticketId !== textOf(row['ticket_id']) && !(await reach.ticket(input.ticketId))) throw new NotFoundError('Ticket not found.');
    const ticket = onto === null ? null : await deskDoorRows(placeOf(target)).byId('tickets', onto);
    const address = textOf(row['address']);
    const different = ticket !== null && !(await isTicketSender(deskDoorRows(placeOf(target)), ticket, address, (one) => (deps.keys === undefined ? Promise.resolve('') : deps.keys.addressKey(one))));
    // Another sender's words become a note by default: on the customer's thread only when the person says they are the customer's.
    const as: DeskReleaseAs = input.as ?? (onto === null ? 'new' : different ? 'note' : 'message');
    if (as === 'message' && different && !input.confirm) throw new DeskRefusedError(409, 'DESK_HELD_CONFIRM', 'This mail came from somebody other than the customer. Say that it is theirs, or add it as a note.', { reason: row['reason'] });
    const released = await deps.intake().release(target, { heldId, as, ticketId: input.ticketId, by: actor.userId, authorId: actor.authorId, at, allow: always });
    return { ...released, as, allowed: always, done: null };
  }

  async function block(target: DeskPlace, actor: DeskActor, heldId: string, reaches: DeskHeldReach | ((ticketId: string) => Promise<boolean>), at: number): Promise<void> {
    const row = await heldRow(target, heldId, reachOf(reaches));
    const ticketId = textOf(row['ticket_id']);
    const lock = ticketId !== null ? ticketLock(target.connectionId, ticketId) : senderLock(target.connectionId, textOf(row['address_key']) ?? String(row['inbound_event']));
    await withNamedLocks(target, [lock], async (db) => {
      const rows = deskDoorRows({ ...placeOf(target), db });
      const again = await rows.byId('held', heldId);
      if (again === null || again['state'] !== 'held') throw new DeskHeldDecidedError(String(again?.['state'] ?? 'gone'));
      await rows.update('held', heldId, { state: 'blocked', decided_by: actor.userId, decided_at: rows.instant('held', 'decided_at', at) });
      if (ticketId !== null) await rows.insert('events', { ticket_id: ticketId, kind: 'released', by_user_id: actor.userId, data: { held: heldId, as: 'blocked', reason: textOf(row['reason']) }, at: rows.instant('events', 'at', at) });
    });
    // Its files go no further: nothing will ever hold them. A ticket marked as spam brought none of its own.
    if (textOf(row['inbound_event']) !== null) await deps.files?.eraseEvents([String(row['inbound_event'])]).catch((error: unknown) => deps.logger?.warn({ err: error, held: heldId }, 'desk: a blocked mail’s files could not be let go'));
  }

  /** The people told a mail waits (see the header). */
  async function toldOf(target: DeskPlace, ticketId: string | null): Promise<string[]> {
    const people = new Set<string>();
    const rows = deskDoorRows(placeOf(target));
    const ticket = ticketId === null ? null : await rows.byId('tickets', ticketId);
    const assignee = textOf(ticket?.['assignee_id']);
    if (assignee !== null) {
      const agent = await rows.byId('agents', assignee);
      const user = textOf(agent?.['user_id']);
      if (user !== null && (agent?.['active'] === undefined || agent['active'] === null || flagOf(agent['active']))) people.add(user);
    }
    const appKey = await appKeyOfTable(deps.meta, target.connectionId, target.tickets.id);
    if (appKey !== null) {
      const grant = await grantKeyOn(deps.meta, appKey, target.connectionId);
      const at = { connectionId: target.connectionId, table: target.tickets, model: target.view.model, db: target.db };
      const releasers = await answerReaders(deps.meta, await holdersOf(deps.meta, appDeskPermission(grant, 'release')), at as never, ticket === null ? undefined : { id: ticket['id'] });
      for (const one of releasers) people.add(one);
      if (releasers.length === 0) for (const one of await holdersOf(deps.meta, appDeskPermission(grant, 'settings'))) people.add(one);
    }
    return [...people];
  }

  const notice: DeskHeldNotice = async ({ target, heldId, ticketId, reason, at }) => {
    const rows = deskDoorRows(placeOf(target));
    const ticket = ticketId === null ? null : await rows.byId('tickets', ticketId);
    const code = textOf(ticket?.['code']) ?? ticketId;
    const pk = target.tickets.primaryKey[0] ?? 'id';
    for (const userId of await toldOf(target, ticketId)) {
      try {
        const i18n = await translatorFor(deps.meta, userId);
        const title = code === null ? i18n.t('email:desk.heldTitle', { defaultValue: 'A mail is waiting for a person' }) : i18n.t('email:desk.heldOnTitle', { code, defaultValue: 'A mail on {code} is waiting for a person' });
        const body = i18n.t('email:desk.heldBody', { defaultValue: 'It was held before it reached a ticket. Open held mail to read it, then release it or block it.' });
        await notify(
          deps.meta,
          { userId, kind: DESK_HELD_NOTICE, title, body, ...(ticket === null ? {} : { entity: { connectionId: target.connectionId, table: target.tickets.id, pk: { [pk]: String(ticket['id']) }, label: code ?? '' } }) },
          { at, ...(deps.hub === undefined ? {} : { hub: deps.hub }), ...(deps.logger === undefined ? {} : { logger: deps.logger }) },
        );
      } catch (error) {
        deps.logger?.warn({ err: error, held: heldId, reason }, 'desk: a held mail could not be told');
      }
    }
  };

  return { list, release, block, notice };
}

export type DeskHeld = ReturnType<typeof createDeskHeld>;
