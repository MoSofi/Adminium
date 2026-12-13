// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A TICKET'S CC'S, AS STAFF SET THEM: people added, a Cc waiting for a click
 * kept, people taken off. One transaction under the ticket's name.
 *
 * A Cc gets the ticket's new mail from now on, each copy to them alone
 * (`mail/send.ts`): never its history, never its personal link or reply token,
 * never a portal. So adding or taking off a Cc changes nobody's links: the
 * ticket's own address is not touched here, and a Cc held no secret to take
 * back. Their answer to a copy is held as "From a Cc on this ticket".
 *
 * Refused: an address that does not read as one, one of the desk's own (in any
 * `+tag` spelling: mail to it would come back into a ticket), the ticket's own
 * address, more than the ticket's room for Cc's, a ticket merged away or marked
 * as spam.
 */
import { deskCore } from '@adminium/manifest';

import { withNamedLocks } from '../crud/capacity/locks.js';
import type { Row } from '../crud/mask.js';
import { NotFoundError, ValidationFailedError } from '../errors.js';
import { normaliseAddress } from '../public-api/claim-code.js';
import { deskDoorRows, textOf, type DeskDoorPlace, type DeskDoorRows } from './door-rows.js';
import { ticketLock } from './locks.js';
import type { DeskMailKeys } from './mail/keys.js';
import type { DeskTarget } from './mail/rows.js';
import { DeskRefusedError, workable, type DeskActor, type DeskDone, type DeskPlace, type DeskStaffChange } from './staff.js';

export interface DeskCcDeps {
  keys: Pick<DeskMailKeys, 'addressKey'>;
  /** Whether an address is one of the desk's own. */
  ownAddress(address: string): Promise<boolean>;
}

export interface DeskCcInput {
  add: readonly { address: string; name: string | null }[];
  /** People waiting for a click (`pending`), kept from now. */
  keep: readonly string[];
  /** People taken off, by their row. */
  remove: readonly string[];
}

export interface DeskCcLine {
  id: string;
  address: string | null;
  name: string | null;
  state: string;
}

/** One plain address: a local part, an `@`, a domain with a dot, nothing a header would read as two. */
const PLAIN_ADDRESS = /^[^\s@<>()[\],;:"\\]{1,64}@[^\s@<>()[\],;:"\\]{1,253}\.[^\s@<>()[\],;:"\\]{1,63}$/;

const placeOf = (target: DeskTarget, db = target.db): DeskDoorPlace => ({ connectionId: target.connectionId, view: target.view, tickets: target.tickets, rule: target.rule, db, dialect: target.dialect });

function capped(rows: DeskDoorRows, column: string, value: string | null): string | null {
  if (value === null) return null;
  const max = rows.table('people').table.columns.find((one) => one.name === column)?.maxLength ?? null;
  return max !== null && value.length > max ? value.slice(0, max) : value;
}

const lineOf = (row: Row): DeskCcLine => ({ id: String(row['id']), address: textOf(row['address']), name: textOf(row['name']), state: String(row['state'] ?? 'kept') });

export function createDeskCc(deps: DeskCcDeps) {
  async function cc(target: DeskPlace, actor: DeskActor, ticketId: string, input: DeskCcInput, at: number): Promise<DeskDone<{ people: DeskCcLine[] }>> {
    // Every address read, checked and keyed before the ticket's name is taken.
    const adding: { address: string; key: string; name: string | null }[] = [];
    for (const [index, one] of input.add.entries()) {
      const address = normaliseAddress(one.address.trim());
      if (!PLAIN_ADDRESS.test(address)) throw new ValidationFailedError('That is not an e-mail address.', { reason: 'DESK_CC_ADDRESS', fields: { [`add.${String(index)}.address`]: { code: 'invalid' } } });
      if (await deps.ownAddress(address)) throw new DeskRefusedError(422, 'DESK_CC_OWN_ADDRESS', 'That address is one of the desk’s own: mail to it would come back into a ticket.', { index });
      if (adding.some((other) => other.address === address)) continue;
      const name = one.name?.trim() ?? '';
      adding.push({ address, key: await deps.keys.addressKey(address), name: name === '' ? null : name });
    }
    const changes: DeskStaffChange[] = [];
    const result = await withNamedLocks(target, [ticketLock(target.connectionId, ticketId)], async (db) => {
      const rows = deskDoorRows(placeOf(target, db));
      const before = await workable(rows, ticketId);
      const own = textOf(before['email']);
      const ownForm = own === null ? null : normaliseAddress(own);
      const added: string[] = [];
      const kept: string[] = [];
      const removed: string[] = [];
      for (const id of new Set(input.remove)) {
        const row = await rows.byId('people', id);
        if (row === null || textOf(row['ticket_id']) !== ticketId) throw new NotFoundError('That person is not a Cc on this ticket.');
        await rows.remove('people', { id: row['id'], ticket_id: row['ticket_id'] });
        removed.push(id);
      }
      for (const id of new Set(input.keep)) {
        const row = await rows.byId('people', id);
        if (row === null || textOf(row['ticket_id']) !== ticketId) throw new NotFoundError('That person is not a Cc on this ticket.');
        if (row['state'] === 'kept') continue;
        await rows.update('people', id, { state: 'kept' });
        kept.push(id);
      }
      for (const one of adding) {
        if (ownForm !== null && one.address === ownForm) throw new DeskRefusedError(422, 'DESK_CC_TICKET_ADDRESS', 'That is the ticket’s own address: it gets every reply already.');
        const [there] = await rows.where('people', { ticket_id: ticketId, address_key: one.key }, 1);
        if (there !== undefined) {
          // Added by a person: a Cc waiting for a click is that click.
          if (there['state'] !== 'kept') {
            await rows.update('people', String(there['id']), { state: 'kept' });
            kept.push(String(there['id']));
          }
          continue;
        }
        const row = await rows.insert('people', { ticket_id: ticketId, address: capped(rows, 'address', one.address), address_key: one.key, name: capped(rows, 'name', one.name), state: 'kept', added_at: rows.instant('people', 'added_at', at) });
        added.push(String(row['id']));
      }
      const people = await rows.where('people', { ticket_id: ticketId }, 200);
      if (people.length > deskCore.DESK_CC_MAX) throw new DeskRefusedError(422, 'DESK_CC_FULL', `A ticket has at most ${String(deskCore.DESK_CC_MAX)} Cc’s.`, { max: deskCore.DESK_CC_MAX });
      if (added.length + kept.length + removed.length > 0) {
        await rows.insert('events', { ticket_id: ticketId, kind: 'cc', by_user_id: actor.userId, data: { added: added.length, kept: kept.length, removed: removed.length, by: 'agent' }, at: rows.instant('events', 'at', at) });
        await rows.update('tickets', ticketId, { updated_at: rows.instant('tickets', 'updated_at', at) });
        changes.push({ target, before, after: (await rows.byId('tickets', ticketId)) ?? before, verb: 'cc' });
      }
      return { people: people.map(lineOf) };
    });
    return { result, changes, after: null };
  }

  return { cc };
}

export type DeskCc = ReturnType<typeof createDeskCc>;
