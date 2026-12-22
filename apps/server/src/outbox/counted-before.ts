// SPDX-License-Identifier: MIT
/**
 * A REMINDER COUNTED BEFORE A DATE, ONCE THAT DATE HAS COME.
 *
 * "See you tomorrow" goes by a time counted before a show (`moment … minus`:
 * the evening before its doors). When the show is brought forward, or a
 * ticket is bought on its day, that evening is already over, and the message
 * would go at once and name the wrong day. It is no longer needed instead.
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
import { momentOf, momentSettings, momentVias } from '../crud/moments.js';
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
