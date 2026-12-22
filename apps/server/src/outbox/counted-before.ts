// SPDX-License-Identifier: MIT
/**
 * A REMINDER COUNTED BEFORE A DATE, ONCE THAT DATE HAS COME.
 *
 * "See you tomorrow" goes by a time counted before a show (`moment … minus`:
 * the evening before its doors). When the show is brought forward, or a
 * ticket is bought on its day, that evening is already over, and the message
 * would go at once and name the wrong day. It is held back instead, and let go
 * of when the day it was to remind of is over.
 *
 * Held back, not dropped at once: a date typed wrong reads just the same, and
 * is put right a minute later. The message then still stands, and is timed by
 * the right day. So one still waiting for its evening keeps that evening while
 * the date reads as come; and when it comes, it waits a day and a night more.
 *
 * Only such a message: one that comes due some days after a date, or asks for
 * a payment, still goes late rather than not at all. And only from the day
 * it was counted before: later on the evening itself it is still right, and
 * so is a notice of thirty days sent on the twentieth.
 */
import type { Moment, OutboxProducer, PlainMoment } from '@adminium/manifest';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { tableRulesFor } from '../crud/column-rules.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { dayPlus, momentOf, momentSettings, momentVias, wallOn } from '../crud/moments.js';
import { venueClock } from '../crud/venue-time.js';
import { asksForPayment } from '../payments/reminder-hold.js';
import { referenced, rowOf } from './recipient.js';

/** The date a moment is counted before, or null when it is not counted before one. */
function dateItself(moment: Moment | PlainMoment): Moment | null {
  const { or, latest, ...first } = moment as Moment;
  const bare: PlainMoment[] = [];
  for (const { minus, ...rest } of [first, ...(or ?? [])]) {
    if (minus === undefined) return null;
    bare.push(rest);
  }
  const [head, ...others] = bare;
  return { ...head!, ...(others.length === 0 ? {} : { or: others }), ...(latest === undefined ? {} : { latest }) } as Moment;
}

/** Whether a message of this producer, due at `due`, is a reminder of a day that has come by now. */
export async function dayHasCome(ctx: { db: Kysely<SourceDatabase>; view: SnapshotView; zone: string; now: number }, producer: OutboxProducer, about: { table: ResolvedTable; row: Row }, due: number): Promise<boolean> {
  if (producer.due === undefined || asksForPayment(producer)) return false;
  const { db, view, zone } = ctx;
  const { table, row } = about;
  const today = venueClock(new Date(ctx.now), zone).day;
  if (venueClock(new Date(due), zone).day >= today) return false;
  const set = tableRulesFor({ view, table })?.stamps?.find((stamp) => stamp.column === producer.due!.date)?.set;
  const date = typeof set === 'object' && 'moment' in set ? dateItself(set.moment) : null;
  if (date === null) return false;
  const linked = new Map<string, Row | null>();
  for (const via of momentVias(date)) linked.set(via, await rowOf(db, view, referenced(view, table.id, via), row[via]));
  const day = await momentOf(date, { table, row, linked, zone, settings: momentSettings(db), db });
  return day !== null && venueClock(day, zone).day <= today;
}

/**
 * Until when a message about to go is held back whose day reads as come: the
 * end of the day after it was to go, the day it reminds of. Null once that is
 * over (it then waits for a midnight): it is let go of.
 */
export function heldUntil(waitsFor: number | null, now: number, zone: string): number | null {
  const clock = waitsFor === null ? null : venueClock(new Date(waitsFor), zone);
  if (clock !== null && clock.minute === 0 && clock.second === 0) return null;
  // A clock that skips midnight that night: a day's length later will do.
  return wallOn(dayPlus(venueClock(new Date(now), zone).day, 2), '00:00', zone)?.getTime() ?? now + 2 * 86_400_000;
}
