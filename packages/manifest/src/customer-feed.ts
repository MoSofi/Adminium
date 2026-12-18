// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A PERSON'S OWN CALENDAR FEED — the third kind, beside a team member's
 * bookings and their leave: the sessions a student attends, for their own
 * calendar app to subscribe to.
 *
 * The key's sign-in entry names what the feed holds:
 *
 * ```json
 * "calendar": {
 *   "table": "sessions",
 *   "through": [
 *     { "table": "class_members", "from": "person_id", "to": "class_id", "where": [{ "column": "left_on", "empty": true }] },
 *     { "table": "sessions", "from": "class_id", "to": "id" }
 *   ],
 *   "title": "title", "starts": "starts_at", "ends": "ends_at", "location": "room",
 *   "name": { "table": "settings", "column": "school_name" }
 * }
 * ```
 *
 *  - which rows: from the person's own key through one to three link tables
 *    to the keys of `table`, each hop with conditions of its own, read on every
 *    fetch (a student who leaves a class loses its sessions at once);
 *  - what each entry says: a title, its times and a place, and nothing else.
 *    Never a column marked personal, so no other student's name; never a
 *    meeting link or a note, because a calendar entry is copied and forwarded
 *    with every field;
 *  - the link is the person's own: a signed-in person who proved their mailbox
 *    gets it, renews it (the old one stops at once) or stops it. A row that
 *    comes to hold another address opens nothing.
 */
import { z } from 'zod';

import { refSchema, settingRefSchema, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';

const conditionSchema = z.union([
  z.object({ column: refSchema, in: z.array(z.union([z.string().max(256), z.number(), z.boolean()])).min(1).max(8) }).strict(),
  z.object({ column: refSchema, empty: z.boolean() }).strict(),
  z.object({ column: refSchema, notAfter: z.enum(['now', 'today']), orEmpty: z.literal(true).optional() }).strict(),
  z.object({ column: refSchema, notBefore: z.enum(['now', 'today']), orEmpty: z.literal(true).optional() }).strict(),
]);

export const customerFeedSchema = z
  .object({
    table: refSchema,
    through: z.array(z.object({ table: refSchema, from: refSchema, to: refSchema, where: z.array(conditionSchema).min(1).max(6).optional() }).strict()).min(1).max(3),
    title: refSchema,
    starts: refSchema,
    ends: refSchema,
    location: refSchema.optional(),
    /** The calendar's name, from the settings row (the school's name); absent or empty: "Calendar". */
    name: settingRefSchema.optional(),
  })
  .strict();
export type CustomerFeed = z.infer<typeof customerFeedSchema>;

interface FeedEntryShape {
  table: string;
  claim?: unknown;
  calendar?: CustomerFeed | undefined;
}

const TIMESTAMPS = ['timestamptz', 'timestamp', 'datetime'];

export function customerFeedIssues(entries: readonly FeedEntryShape[], index: TableIndex, personal: (table: string, column: string) => boolean): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  entries.forEach((entry, i) => {
    const feed = entry.calendar;
    if (feed === undefined) return;
    const at = (...rest: (string | number)[]) => ['publicAccess', i, 'calendar', ...rest];
    const claim = entry.claim as { by?: unknown } | undefined;
    if (claim === undefined || claim.by === 'token') {
      out.push({ path: at(), message: 'a person\'s calendar is named on the entry they sign in through (a claim by details or by an emailed link)' });
      return;
    }
    if (index.table(feed.table) === undefined) {
      out.push({ path: at('table'), message: `"${feed.table}" is not a table of the app` });
      return;
    }
    const column = (table: string, ref: string, path: (string | number)[], ok: (c: ColumnShape) => boolean, what: string) => {
      const found = index.column(table, ref);
      if (found === undefined) out.push({ path: at(...path), message: `"${table}.${ref}" is not a column` });
      else if (!ok(found)) out.push({ path: at(...path), message: `"${table}.${ref}" is ${what}` });
    };
    feed.through.forEach((hop, h) => {
      if (index.table(hop.table) === undefined) out.push({ path: at('through', h, 'table'), message: `"${hop.table}" is not a table of the app` });
      else for (const ref of [hop.from, hop.to, ...(hop.where ?? []).map((condition) => condition.column)]) column(hop.table, ref, ['through', h], () => true, '');
    });
    // The first hop starts from the person: its column names rows of the sign-in table.
    const first = index.column(feed.through[0]!.table, feed.through[0]!.from);
    if (first !== undefined && first.type === 'fk' && first.references !== entry.table) out.push({ path: at('through', 0, 'from'), message: `"${feed.through[0]!.table}.${feed.through[0]!.from}" names rows of "${String(first.references)}", not the people who sign in ("${entry.table}")` });
    // The last gives keys of the feed's table.
    const last = feed.through.at(-1)!;
    const to = index.column(last.table, last.to);
    const keyOfTable = index.pk(feed.table)?.ref;
    if (to !== undefined && !(last.table === feed.table && last.to === keyOfTable) && !(to.type === 'fk' && to.references === feed.table)) {
      out.push({ path: at('through', feed.through.length - 1, 'to'), message: `"${last.table}.${last.to}" gives no rows of "${feed.table}": its key, or a link to it` });
    }
    const text = (ref: string, name: string) => {
      column(feed.table, ref, [name], (c) => c.type === 'text' || c.type === 'enum', 'text');
      if (index.has(feed.table, ref) && personal(feed.table, ref)) out.push({ path: at(name), message: `"${feed.table}.${ref}" is personal data: a calendar entry is copied and forwarded with every field, so it never carries one` });
    };
    text(feed.title, 'title');
    if (feed.location !== undefined) text(feed.location, 'location');
    for (const name of ['starts', 'ends'] as const) column(feed.table, feed[name], [name], (c) => TIMESTAMPS.includes(c.type), 'a moment');
  });
  return out;
}
