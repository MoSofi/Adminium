// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE PEOPLE DOOR'S WORK, apart from its routes: reads a person's row as the
 * caller may read it, and says where their account stands.
 */
import { appTablesRepo, isNoMailbox, passwordResetsRepo, personLinksRepo, rolesRepo, signInNameOf, usersRepo, type MetaDb, type PersonLink, type User } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { ConnectionManager } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { fetchByPk } from '../crud/records.js';
import { fetchVisible, type RowLimitContext } from '../crud/row-limit.js';
import { ForbiddenError } from '../errors.js';
import { pkOfRowKey, rowKeyOf } from '../payments/payables.js';
import { ASK_ROLES_MANAGER, assertDoorTarget, type PeopleDoor } from './guard.js';

export interface PeopleDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  viewFor(connectionId: string): Promise<SnapshotView | null>;
}

/** The app's table of people, as this database has it. */
export interface PersonTable {
  connectionId: string;
  view: SnapshotView;
  table: ResolvedTable;
  db: Kysely<never>;
}

export async function personTableOf(deps: PeopleDeps, door: PeopleDoor): Promise<PersonTable | null> {
  const connectionId = door.install.row.connectionId;
  if (connectionId === null) return null;
  const view = await deps.viewFor(connectionId);
  if (view === null) return null;
  const real = (await appTablesRepo(deps.meta).realNames(connectionId, door.install.row.manifestKey))[door.block.table];
  if (real === undefined) return null;
  let table: ResolvedTable;
  try {
    table = view.table(real);
  } catch {
    return null;
  }
  const { db } = await deps.manager.data(connectionId);
  return { connectionId, view, table, db: db as never };
}

/** One person's row, when this caller reads it; a row they do not reach is a row that is not there. */
export async function readPerson(person: PersonTable, rows: RowLimitContext | null, rowKey: string): Promise<Row | null> {
  const pk = pkOfRowKey(person.table, rowKey);
  if (pk === null) return null;
  const db = person.db as never;
  const found = rows === null ? await fetchByPk(db, person.table, pk) : await fetchVisible(rows, db, person.table, pk, 'read');
  return found ?? null;
}

export type AccessState = 'none' | 'invited' | 'active' | 'suspended';

export interface PersonAccess {
  row: string;
  state: AccessState;
  /** The name a person with no mailbox signs in with; null for one with an address. */
  signInName: string | null;
  /** Whether a link somebody was given still works. */
  linkLive: boolean;
  linkExpiresAt: number | null;
  /** Whether this caller may issue them a sign-in link now. */
  mayIssue: boolean;
  why?: string;
}

const accountOfRow = (door: PeopleDoor, row: Row, link: PersonLink | undefined): string | null => {
  if (link?.liveUserId != null) return link.liveUserId;
  const held = row[door.block.identity];
  return typeof held === 'string' && held !== '' ? held : null;
};

function stateOf(user: User | null): AccessState {
  if (user === null || user.status === 'sample') return 'none';
  return user.status;
}

/** Where each row's account stands. Rows the caller does not read are left out, so a key they guessed says nothing. */
export async function accessStates(deps: PeopleDeps, door: PeopleDoor, person: PersonTable, rows: RowLimitContext | null, actorId: string, rowKeys: readonly string[], at: number = Date.now()): Promise<PersonAccess[]> {
  const found: { key: string; row: Row }[] = [];
  for (const rowKey of new Set(rowKeys)) {
    const row = await readPerson(person, rows, rowKey);
    if (row !== null) found.push({ key: rowKeyOf(person.table, row), row });
  }
  const links = new Map((await personLinksRepo(deps.meta).listForRows(door.install.row.id, person.table.id, found.map((one) => one.key))).map((link) => [link.rowKey, link]));
  const accounts = new Map(found.map((one) => [one.key, accountOfRow(door, one.row, links.get(one.key))]));
  const ids = [...new Set([...accounts.values()].filter((id): id is string => id !== null))];
  const held = await passwordResetsRepo(deps.meta).heldFor(ids, at);
  const users = usersRepo(deps.meta);
  const roles = rolesRepo(deps.meta);
  const out: PersonAccess[] = [];
  for (const { key } of found) {
    const userId = accounts.get(key) ?? null;
    const user = userId === null ? null : await users.findById(userId);
    const state = stateOf(user);
    const live = user === null ? [] : held.filter((one) => one.userId === user.id);
    const entry: PersonAccess = {
      row: key,
      state,
      signInName: user !== null && isNoMailbox(user.email) ? signInNameOf(user.email) : null,
      linkLive: live.length > 0,
      linkExpiresAt: live.length === 0 ? null : Math.max(...live.map((one) => one.expiresAt)),
      mayIssue: false,
    };
    if (user === null || state === 'none') entry.why = 'NO_ACCOUNT';
    else if (state === 'suspended') entry.why = 'SUSPENDED';
    else {
      try {
        assertDoorTarget(actorId, user, await roles.rolesForUser(user.id), door, 'link');
        entry.mayIssue = true;
      } catch (error) {
        if (!(error instanceof ForbiddenError)) throw error;
        entry.why = ASK_ROLES_MANAGER;
      }
    }
    out.push(entry);
  }
  return out;
}
