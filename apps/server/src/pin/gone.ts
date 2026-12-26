// SPDX-License-Identifier: MIT
/**
 * PEOPLE WHO ARE GONE from a PIN door: erased, or their row deleted. Their
 * PIN opens nothing any more, and what is noted of them goes with it.
 *
 * An erasure empties a row in place and keeps it, so the hourly tidying
 * (`tidy.ts`) would never see it. A deleted row's key may be given to the
 * next person at once (SQLite does), so it is not left to the hour either.
 */
import { pinDoorsRepo } from '@adminium/meta';
import { sql, type RawBuilder } from 'kysely';

import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { pkOfRowKey, rowKeyOf } from '../payments/payables.js';
import type { Others } from '../privacy/others.js';
import type { ErasedRow } from '../status/erased.js';
import { allPinDoors, type LivePinDoor, type PinDoorsDeps } from './doors.js';

const AT_ONCE = 400;

/** Who somebody is beside their rows: an add-on's own list of its people names the account, or an address. */
export interface GonePerson {
  user?: string | undefined;
  address?: string | undefined;
  /** Rows of other people the same address stands on: theirs stays. */
  others?: Pick<Others, 'has'> | undefined;
}
/** How many people a PIN or a noted press is kept of, among these rows; and the forgetting of them. */
export interface PinErasure {
  count(rows: readonly ErasedRow[], person?: GonePerson): Promise<number>;
  end(rows: readonly ErasedRow[], person?: GonePerson): Promise<number>;
}

export interface PinRows {
  /** A row was made or deleted, by whichever door. */
  onRow(event: { connectionId: string; table: ResolvedTable; action: 'create' | 'delete'; key: string; before: Row | null }): Promise<void>;
}

export function createPinGone(deps: PinDoorsDeps & { warn: (error: unknown, connectionId: string) => void }): PinErasure & PinRows {
  const pins = pinDoorsRepo(deps.meta);

  /** The table whose rows are the persons themselves: what the people's `who` column points at, or the people's own table. */
  async function personsOf(live: LivePinDoor): Promise<string | null> {
    const { people } = live.door;
    const table = live.table(people.table);
    if (table.primaryKey[0] === people.who) return table.id;
    const view = await deps.viewFor(live.connectionId);
    return view?.model.relations.find((one) => one.through === null && one.from.tableId === table.id && one.from.columns.length === 1 && one.from.columns[0] === people.who)?.to.tableId ?? null;
  }

  /** Whose rows these are, at every door of their databases; also at one that is switched off or being updated. */
  async function theirs(rows: readonly ErasedRow[], { user, address, others }: GonePerson = {}): Promise<{ live: LivePinDoor; whoKey: string }[]> {
    const out: { live: LivePinDoor; whoKey: string }[] = [];
    if ((rows.length === 0 && !user && !address) || !(await pins.any())) return out;
    for (const live of await allPinDoors(deps, { closed: true })) {
      const { people } = live.door;
      const table = live.table(people.table);
      const persons = await personsOf(live);
      const keysIn = (id: string): string[] => rows.filter((row) => row.connectionId === live.connectionId && row.table === id).map((row) => row.key);
      const who = new Set(persons === null ? [] : keysIn(persons));
      const { db } = await deps.data(live.connectionId);
      const ask = async (is: RawBuilder<boolean>): Promise<void> => {
        const found = (await db.selectFrom(table.id).select([...new Set([...table.primaryKey, people.who])] as never).where(is).execute()) as Row[];
        for (const row of found) {
          if (row[people.who] == null || others?.has(live.connectionId, table.id, rowKeyOf(table, row)) === true || others?.has(live.connectionId, persons, row[people.who]) === true) continue;
          who.add(String(row[people.who]));
        }
      };
      const keys = keysIn(table.id).flatMap((key) => Object.values(pkOfRowKey(table, key) ?? {}));
      for (let i = 0; i < keys.length; i += AT_ONCE) await ask(sql<boolean>`${sql.ref(table.primaryKey[0]!)} in (${sql.join(keys.slice(i, i + AT_ONCE))})`);
      if (user && people.user !== undefined) await ask(sql<boolean>`${sql.ref(people.user)} = ${user}`);
      if (address && people.email !== undefined) await ask(sql<boolean>`lower(${sql.ref(people.email)}) = ${address.toLowerCase()}`);
      for (const whoKey of who) if (await pins.keeps({ ...live.key, whoKey })) out.push({ live, whoKey });
    }
    return out;
  }

  return {
    count: async (rows, person) => (await theirs(rows, person)).length,
    async end(rows, person) {
      const found = await theirs(rows, person);
      for (const { live, whoKey } of found) await pins.forget({ ...live.key, whoKey });
      return found.length;
    },

    async onRow({ connectionId, table, action, key, before }) {
      try {
        if (!(await pins.any())) return;
        for (const live of await allPinDoors(deps, { closed: true })) {
          if (live.connectionId !== connectionId) continue;
          // A person deleted, or somebody new under a key that was another's: no PIN is theirs.
          if ((await personsOf(live)) === table.id) await pins.forget({ ...live.key, whoKey: key });
          const people = live.table(live.door.people.table);
          const who = before?.[live.door.people.who];
          if (action !== 'delete' || people.id !== table.id || who == null) continue;
          // The last row a person had at any place.
          const { db } = await deps.data(connectionId);
          const left = await db.selectFrom(people.id).select(db.dynamic.ref(live.door.people.who) as never).where(db.dynamic.ref(live.door.people.who), '=', who as never).limit(1).executeTakeFirst();
          if (left === undefined) await pins.forget({ ...live.key, whoKey: String(who) });
        }
      } catch (error) {
        deps.warn(error, connectionId);
      }
    },
  };
}

declare module 'fastify' {
  interface FastifyInstance {
    /** Lets go of the PIN of somebody whose row went. */
    pinRows: PinRows;
  }
}
