// SPDX-License-Identifier: AGPL-3.0-only
/**
 * MONTHLY TOTALS KEPT FOREVER (plan 89 V6, Q6 B; WD-5, FP-10, PL-5).
 *
 * {@link rollMonths} rolls each day not rolled yet into its month
 * (`viewMonthsRepo.rollDay`, one transaction a day with the mark), oldest
 * first, up to {@link ROLL_DAYS_MAX} a run. A day is rolled only once it is
 * {@link ROLL_AFTER_DAYS} days behind today in UTC: every zone's day has ended
 * and every process has flushed it, so a month closes three days after its
 * end. Run daily by every process: the mark lets one of them roll each day.
 *
 * {@link deleteDoorHistory} is "Delete this door's history": its months, and
 * its days, breakdowns and visitors still held, so nothing rolls back in.
 */
import { manifestsRepo, viewMonthsRepo, dayAfter, type DoorOfThing, type MetaDb } from '@adminium/meta';

import { appDoor, doorOfKind, kindsOfDoor, siteDoor, type ViewKind, VIEW_KINDS } from './counter.js';

/** A day is rolled this many days after it, in UTC. */
export const ROLL_AFTER_DAYS = 3;
/** The most days one run rolls (a server off for a year catches up in a few days). */
export const ROLL_DAYS_MAX = 400;

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('rolling visitor counts never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('rolling visitor counts never reads a credential');
  },
};

const KINDS: ReadonlySet<string> = new Set(VIEW_KINDS);

/** Where a thing of an install and kind is counted: the kind's door, or its app's; `''` for an install removed since. */
export function doorOfThing(meta: MetaDb): DoorOfThing {
  return async (installId, kind) => {
    if (!KINDS.has(kind)) return '';
    const own = doorOfKind(kind as ViewKind);
    if (own !== null) return own;
    const found = await manifestsRepo(meta, NO_SECRETS).findById(installId);
    if (found === null) return '';
    return kind === 'site-page' ? siteDoor(found.row.manifestKey) : appDoor(found.row.manifestKey);
  };
}

/** What a run rolled. */
export interface MonthsRolled {
  days: number;
  through: string | null;
}

/** Rolls every day due (see the header). */
export async function rollMonths(meta: MetaDb, at: number, doorOf: DoorOfThing = doorOfThing(meta)): Promise<MonthsRolled> {
  const months = viewMonthsRepo(meta);
  const last = dayAfter(new Date(at).toISOString().slice(0, 10), -ROLL_AFTER_DAYS);
  let through = await months.rolledThrough();
  if (through === null) {
    const first = await months.firstDay();
    if (first === null || first > last) return { days: 0, through: null };
    through = await months.startAt(dayAfter(first, -1));
  }
  let days = 0;
  while (days < ROLL_DAYS_MAX && through < last) {
    const day = dayAfter(through);
    if (await months.rollDay(day, doorOf)) days += 1;
    // Rolled here or by another process: go on from where the mark is now.
    const now = await months.rolledThrough();
    if (now === null || now <= through) break;
    through = now;
  }
  return { days, through };
}

/** What "Delete this door's history" deleted. */
export interface DoorHistoryDeleted {
  months: number;
  days: number;
  breakdowns: number;
  visitors: number;
}

/**
 * Deletes everything counted at one door (WD-5): its months, and its days (through its kinds, or for a site's or an
 * app's door, its install's), breakdowns and visitors still held.
 */
export async function deleteDoorHistory(meta: MetaDb, door: string): Promise<DoorHistoryDeleted> {
  const { db } = meta;
  const months = await viewMonthsRepo(meta).deleteDoor(door);
  const breakdowns = Number((await db.deleteFrom('adminium_view_facets').where('door', '=', door).executeTakeFirst()).numDeletedRows ?? 0n);
  const visitors = Number((await db.deleteFrom('adminium_view_visitors').where('door', '=', door).executeTakeFirst()).numDeletedRows ?? 0n);
  let days = 0;
  if (door === 'pages' || door === 'forms') {
    days = Number((await db.deleteFrom('adminium_view_days').where('kind', 'in', kindsOfDoor(door)).executeTakeFirst()).numDeletedRows ?? 0n);
  } else {
    const [shape, key] = [door.slice(0, door.indexOf(':')), door.slice(door.indexOf(':') + 1)];
    const kinds = shape === 'site' ? ['site-page'] : shape === 'app' ? ['row-view', 'app-screen'] : [];
    if (kinds.length > 0 && key !== '') {
      const installs = (await manifestsRepo(meta, NO_SECRETS).listByKey(key)).map((one) => one.row.id);
      if (installs.length > 0) days = Number((await db.deleteFrom('adminium_view_days').where('kind', 'in', kinds).where('installId', 'in', installs).executeTakeFirst()).numDeletedRows ?? 0n);
    }
  }
  return { months, days, breakdowns, visitors };
}
