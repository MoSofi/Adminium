// SPDX-License-Identifier: AGPL-3.0-only
/**
 * HELD MAIL, decided by a person who holds the desk's release right.
 *
 *   list     what waits, newest first, counted on the server: a mail held on
 *            a ticket only when the person reaches that ticket
 *   release  on its ticket as the customer's message, as an internal note, or
 *            as a new ticket (the intake writes it, with its files). A mail
 *            from somebody other than the ticket's customer becomes a note
 *            unless the person says, in so many words, that it is the
 *            customer's (`confirm`): its words are shown to nobody outside
 *            until then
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
import { DeskHeldDecidedError, type DeskHeldNotice, type DeskIntakeVerb, type DeskReleaseAs, type DeskReleased } from './intake.js';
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
  intake: () => Pick<DeskIntakeVerb, 'release'>;
  /** "Not spam" for a ticket marked as spam. */
  spam?: (() => Pick<DeskSpam, 'unmark'>) | undefined;
  files?: Pick<MailFiles, 'eraseEvents'> | undefined;
  hub?: NotificationPublisher | undefined;
  logger?: EmailLogger | undefined;
}

const placeOf = (target: DeskPlace): DeskDoorPlace => ({ connectionId: target.connectionId, view: target.view, tickets: target.tickets, rule: target.rule, db: target.db, dialect: target.dialect });

export function createDeskHeld(deps: DeskHeldDeps) {
  /** What waits, as a person who reaches `reaches` sees it; at most `limit`, with how many in all. */
  async function list(target: DeskPlace, reaches: (ticketId: string) => Promise<boolean>, limit: number): Promise<{ lines: DeskHeldLine[]; count: number }> {
    const rows = await deskDoorRows(placeOf(target)).where('held', { state: 'held' }, 2000);
    const seen: Row[] = [];
    for (const row of rows) {
      const ticket = textOf(row['ticket_id']);
      if (ticket === null || (await reaches(ticket))) seen.push(row);
    }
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

  /** A held mail still to decide; one on a ticket out of the person's reach answers exactly as one that is not there. */
  async function heldRow(target: DeskPlace, heldId: string, reaches: (ticketId: string) => Promise<boolean>): Promise<Row> {
    const row = await deskDoorRows(placeOf(target)).byId('held', heldId);
    const ticket = row === null ? null : textOf(row['ticket_id']);
    if (row === null || (ticket !== null && !(await reaches(ticket)))) throw new NotFoundError('That held mail is not there.');
    if (row['state'] !== 'held') throw new DeskHeldDecidedError(String(row['state']));
    return row;
  }

  async function release(
    target: DeskPlace,
    actor: DeskActor & { authorId: string | null },
    heldId: string,
    input: { as: DeskReleaseAs | null; ticketId: string | null; confirm: boolean; always?: boolean | undefined },
    reaches: (ticketId: string) => Promise<boolean>,
    at: number,
  ): Promise<DeskReleased & { as: DeskReleaseAs | 'ticket'; allowed: boolean; done: DeskDone<unknown> | null }> {
    const row = await heldRow(target, heldId, reaches);
    const always = input.always === true;
    // Only a spam hold is lifted by an address: every other reason is about who wrote, which no list proves.
    if (always && row['reason'] !== 'spam') throw new DeskRefusedError(422, 'DESK_ALLOW_SPAM_ONLY', 'Only mail held as spam can be always allowed: this one is held because nothing proves who sent it.', { reason: row['reason'] });
    if (isMarkedTicket(row)) {
      const spam = deps.spam?.();
      if (spam === undefined) throw new NotFoundError('That held mail is not there.');
      const done = await spam.unmark(target, actor, String(row['ticket_id']), { always, heldId }, at);
      return { ticketId: done.result.ticketId, messageId: null, noteId: null, created: false, as: 'ticket', allowed: always, done };
    }
    const different = row['reason'] === 'different-sender' || row['reason'] === 'from-cc';
    // Another sender's words become a note by default: on the customer's thread only when the person says they are the customer's.
    const as: DeskReleaseAs = input.as ?? (textOf(row['ticket_id']) === null && input.ticketId === null ? 'new' : different ? 'note' : 'message');
    if (as === 'message' && different && !input.confirm) throw new DeskRefusedError(409, 'DESK_HELD_CONFIRM', 'This mail came from somebody other than the customer. Say that it is theirs, or add it as a note.', { reason: row['reason'] });
    const released = await deps.intake().release(target, { heldId, as, ticketId: input.ticketId, by: actor.userId, authorId: actor.authorId, at, allow: always });
    return { ...released, as, allowed: always, done: null };
  }

  async function block(target: DeskPlace, actor: DeskActor, heldId: string, reaches: (ticketId: string) => Promise<boolean>, at: number): Promise<void> {
    const row = await heldRow(target, heldId, reaches);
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
