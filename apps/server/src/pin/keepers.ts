// SPDX-License-Identifier: MIT
/**
 * Who looks after the tablets and start codes of a place: the people the
 * add-on names for it, now. Where they are rows of the people who stand at
 * the tablet, one who does not work there any more looks after nothing.
 */
import type { Row } from '../crud/mask.js';
import { booleanOf } from '../crud/write-values.js';
import type { LivePinDoor, PinDoorsDeps } from './doors.js';
import { holdsWhere } from './people.js';

export function pinKeepers(deps: Pick<PinDoorsDeps, 'data'>) {
  async function rows(live: LivePinDoor, column: string, value: string): Promise<Row[]> {
    const { keepers, people } = live.door;
    const table = live.table(keepers.table);
    const { db } = await deps.data(live.connectionId);
    const found = (await db.selectFrom(table.id).selectAll().where(db.dynamic.ref(column), '=', value as never).limit(500).execute()) as Row[];
    return found.filter((row) => keepers.while === undefined || booleanOf(row[keepers.while]) === true).filter((row) => keepers.table !== people.table || holdsWhere(live.door, row));
  }
  return {
    /** The places somebody looks after. */
    placesOf: async (live: LivePinDoor, userId: string): Promise<Set<string>> => new Set((await rows(live, live.door.keepers.user, userId)).flatMap((row) => (row[live.door.keepers.place] == null ? [] : [String(row[live.door.keepers.place])]))),
    /** The accounts that look after a place. */
    usersOf: async (live: LivePinDoor, placeKey: string): Promise<string[]> => [...new Set((await rows(live, live.door.keepers.place, placeKey)).flatMap((row) => (typeof row[live.door.keepers.user] === 'string' && row[live.door.keepers.user] !== '' ? [String(row[live.door.keepers.user])] : [])))],
  };
}
