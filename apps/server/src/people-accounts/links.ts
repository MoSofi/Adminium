// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHICH ACCOUNT IS WHICH PERSON'S ROW.
 *
 * The account is in the meta store and the row in the app's own database, so
 * no transaction holds both. `adminium_person_links` carries the intent: the
 * row's identity column is written through the write path as the system, so
 * whatever copies it follows, and `linked_at` is set only once it has landed.
 * A write that failed leaves it empty, and the person's next sign-in tries
 * again. Nothing here ever fails a sign-in.
 */
import { auditRepo, manifestsRepo, personLinksRepo, usersRepo, type PersonLink, type User } from '@adminium/meta';

import type { Row } from '../crud/mask.js';
import { fetchByPk } from '../crud/records.js';
import type { createWriteService } from '../crud/write-service.js';
import { pkOfRowKey } from '../payments/payables.js';
import { peopleDoorOf, type PeopleDoor } from './guard.js';
import { personTableOf, type PeopleDeps, type PersonTable } from './service.js';

export interface LinkDeps extends PeopleDeps {
  writes: Pick<ReturnType<typeof createWriteService>, 'update'>;
  log: { warn(fields: object, message: string): void };
}

const SYSTEM = { kind: 'system' as const, id: null, label: 'Adminium' };

/** The door and table a link stands on; null once its app or table has gone. */
async function placeOf(deps: LinkDeps, link: PersonLink): Promise<{ door: PeopleDoor; person: PersonTable; pk: Row } | null> {
  const install = await manifestsRepo(deps.meta, { encrypt: (value) => value, decrypt: (value) => value }).findById(link.installId);
  if (install === null) return null;
  const door = peopleDoorOf(install);
  if (door === null) return null;
  const person = await personTableOf(deps, door);
  if (person === null || person.table.id !== link.tableRef) return null;
  const pk = pkOfRowKey(person.table, link.rowKey);
  return pk === null ? null : { door, person, pk };
}

const writeIdentity = (deps: LinkDeps, place: { door: PeopleDoor; person: PersonTable; pk: Row }, value: string | null) =>
  deps.writes.update({
    target: { connectionId: place.person.connectionId, view: place.person.view, table: place.person.table, db: place.person.db, dialect: place.person.dialect },
    pk: place.pk,
    values: { [place.door.block.identity]: value },
    context: { origin: 'action', hops: 0, actor: SYSTEM, request: null },
    skipIfNone: true,
    // The link's own audit entry says it; nothing about a person's account is told to a rule or a mail.
    announce: async () => {},
  });

/** Puts the account on its row. False, with the link left open, when it could not. */
async function settleOne(deps: LinkDeps, link: PersonLink, userId: string, at: number): Promise<boolean> {
  const place = await placeOf(deps, link);
  if (place === null) return false;
  const row = await fetchByPk(place.person.db, place.person.table, place.pk);
  if (row === undefined) return false;
  const held = row[place.door.block.identity];
  if (held !== null && held !== undefined && held !== '' && String(held) !== userId) {
    deps.log.warn({ linkId: link.id }, 'a person link was not settled: its row holds another account');
    return false;
  }
  if (String(held ?? '') !== userId) await writeIdentity(deps, place, userId);
  const marked = await personLinksRepo(deps.meta).markLinked(link.id, at);
  if (marked) {
    await auditRepo(deps.meta).append(
      { category: 'rbac', action: 'user.person_link', changes: { after: { userId, installId: link.installId, table: link.tableRef, row: link.rowKey } }, actorKind: 'system', actorId: null, actorLabel: 'Adminium', ip: null, userAgent: null, requestId: null },
      at,
    );
  }
  return marked;
}

/** Settles every open link of this account. Never throws: a sign-in does not depend on it. */
export async function settlePersonLinks(deps: LinkDeps, userId: string, at: number = Date.now()): Promise<number> {
  let settled = 0;
  try {
    const open = await personLinksRepo(deps.meta).unsettledForUser(userId);
    if (open.length === 0) return 0;
    const user = await usersRepo(deps.meta).findById(userId);
    if (user?.status !== 'active') return 0;
    for (const link of open) {
      try {
        if (await settleOne(deps, link, userId, at)) settled += 1;
      } catch (error) {
        deps.log.warn({ err: error, linkId: link.id }, 'a person link could not be settled; the next sign-in tries again');
      }
    }
  } catch (error) {
    deps.log.warn({ err: error, userId }, 'person links could not be read at sign-in');
  }
  return settled;
}

/** The leaving run's step: the row no longer names them, and the link is over. Throws so the next run tries again. */
export async function endPersonLinks(deps: LinkDeps, user: User, at: number): Promise<void> {
  const links = personLinksRepo(deps.meta);
  for (const link of await links.liveForUser(user.id)) {
    const place = await placeOf(deps, link);
    if (place !== null) {
      const row = await fetchByPk(place.person.db, place.person.table, place.pk);
      if (row !== undefined && String(row[place.door.block.identity] ?? '') === user.id) await writeIdentity(deps, place, null);
    }
    await links.end(link.id, at);
  }
}
