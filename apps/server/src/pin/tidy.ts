// SPDX-License-Identifier: MIT
/** Once an hour: notes past their fortnight, tablets that never took their code, and the PINs of people whose rows are gone. */
import { pinDoorsRepo } from '@adminium/meta';

import { allPinDoors, type PinDoorsDeps } from './doors.js';
import { PIN_KEEP_MS } from './door.js';

export const PIN_TIDY_NAME = 'pin-doors-tidy';
export const PIN_TIDY_CRON = '41 * * * *';
const BATCH = 200;

export async function tidyPinDoors(deps: PinDoorsDeps, warn: (error: unknown, connectionId: string) => void, now: number = Date.now()): Promise<{ notes: number; people: number }> {
  const pins = pinDoorsRepo(deps.meta);
  const { notes } = await pins.tidy(now - PIN_KEEP_MS, now);
  let people = 0;
  for (const live of await allPinDoors(deps)) {
    try {
      const { table: ref, who } = live.door.people;
      const { db } = await deps.data(live.connectionId);
      for (let after = ''; ; ) {
        const keys = await pins.whoAfter(live.key, after, BATCH);
        if (keys.length === 0) break;
        after = keys.at(-1)!;
        const there = new Set(((await db.selectFrom(live.table(ref).id).select(db.dynamic.ref(who) as never).where(db.dynamic.ref(who), 'in', keys as never).execute()) as Record<string, unknown>[]).map((row) => String(row[who])));
        for (const whoKey of keys) {
          if (there.has(whoKey)) continue;
          await pins.forget({ ...live.key, whoKey });
          people += 1;
        }
      }
    } catch (error) {
      warn(error, live.connectionId);
    }
  }
  return { notes, people };
}
