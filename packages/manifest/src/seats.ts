// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SEATS — ONE PERSON BUYS, OTHERS HOLD.
 *
 * A company buys a number of seats on a course; its buyer hands them out by
 * address. The holders' table is read through the buyer's purchase
 * (`visibleWith`), and the entry says how its rows are seats:
 *
 * ```json
 * "seats": {
 *   "count": "count",
 *   "open": [{ "column": "state", "in": ["open"] }],
 *   "email": "email", "person": "person_id",
 *   "invited": "invited_at", "accepted": "accepted_at", "removed": "removed_at",
 *   "invitesPerDay": 20,
 *   "movesWithinDays": 30
 * }
 * ```
 *
 *  - an invite (a create here, by the buyer) needs the purchase open, a
 *    free seat (holders not removed fewer than `count`), and the day's
 *    invites for that purchase under `invitesPerDay`; Adminium stamps
 *    `invited`, and nobody else's address is held twice;
 *  - the holder takes the seat through Adminium's take door, signed in with
 *    the address it went to: Adminium writes `person` and `accepted`;
 *  - the buyer removes a holder through the remove door; a seat that was
 *    taken moves at most once a period: in any `movesWithinDays` days, at most
 *    `count` taken seats are freed. An invite nobody took is withdrawn freely;
 *  - the buyer sees the holders' status only: the entry shows nothing but the
 *    address and the three moments.
 *
 * The seats themselves are opened by the app (a paid invoice's rule, D41),
 * and a holder's course by the app's gate (a `holds` source over the holders,
 * through the purchase).
 */
import { z } from 'zod';

import { refSchema, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';

const scalar = z.union([z.string().max(256), z.number(), z.boolean()]);

export const seatsSchema = z
  .object({
    /** The purchase's whole-number column: how many seats were bought. */
    count: refSchema,
    /** Conditions on the purchase: seats are handed out only while each holds. */
    open: z
      .array(z.union([z.object({ column: refSchema, in: z.array(scalar).min(1).max(8) }).strict(), z.object({ column: refSchema, empty: z.boolean() }).strict()]))
      .min(1)
      .max(4),
    /** The holder's address (the buyer types it), the person who took it, and three moments Adminium stamps. */
    email: refSchema,
    person: refSchema,
    invited: refSchema,
    accepted: refSchema,
    removed: refSchema,
    /** Invites for one purchase in a day. */
    invitesPerDay: z.number().int().min(1).max(200),
    /** The window in which a purchase frees at most `count` taken seats. */
    movesWithinDays: z.number().int().min(1).max(366),
  })
  .strict();
export type Seats = z.infer<typeof seatsSchema>;

interface SeatsEntryShape {
  table: string;
  key?: string | undefined;
  claim?: unknown;
  methods: readonly string[];
  select?: readonly string[] | undefined;
  writable?: readonly string[] | undefined;
  defaults?: Readonly<Record<string, unknown>> | undefined;
  writableValues?: Readonly<Record<string, unknown>> | undefined;
  visibleWith?: { table: string; via: string } | undefined;
  seats?: Seats | undefined;
  children?: unknown;
  identity?: unknown;
  clientKey?: unknown;
  dryRun?: unknown;
  expect?: unknown;
  guardian?: unknown;
}

const TIMESTAMPS = ['timestamptz', 'timestamp', 'datetime'];

export function seatsIssues(entries: readonly SeatsEntryShape[], index: TableIndex, identityOf: (entry: SeatsEntryShape) => string | undefined): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  entries.forEach((entry, i) => {
    const seats = entry.seats;
    if (seats === undefined) return;
    const at = (...rest: (string | number)[]) => ['publicAccess', i, 'seats', ...rest];
    const parent = entry.visibleWith?.table;
    if (parent === undefined) {
      out.push({ path: at(), message: 'seats are read through the buyer\'s purchase: the entry is seen with it (visibleWith)' });
      return;
    }
    if (!entry.methods.includes('POST')) out.push({ path: at(), message: 'seats are handed out by a create here: the entry takes POST' });
    // An invite is judged where it is made (the purchase open, a seat free); a change would move a holder into a full or closed purchase.
    for (const method of entry.methods) {
      if (method !== 'GET' && method !== 'POST') out.push({ path: ['publicAccess', i, 'methods'], message: `a seats entry reads and invites alone: it takes GET and POST, never ${method}` });
    }
    for (const word of ['children', 'identity', 'clientKey', 'dryRun', 'expect', 'guardian'] as const) {
      if (entry[word] !== undefined) out.push({ path: at(), message: `a seats entry has no "${word}"` });
    }
    const column = (table: string, ref: string, path: (string | number)[], ok: (c: ColumnShape) => boolean, what: string) => {
      const found = index.column(table, ref);
      if (found === undefined) out.push({ path: at(...path), message: `"${table}.${ref}" is not a column` });
      else if (!ok(found)) out.push({ path: at(...path), message: `"${table}.${ref}" is ${what}` });
    };
    column(parent, seats.count, ['count'], (c) => c.type === 'int' || c.type === 'bigint', 'a whole number');
    seats.open.forEach((condition, c) => column(parent, condition.column, ['open', c, 'column'], () => true, ''));
    column(entry.table, seats.email, ['email'], (c) => c.type === 'text', 'text holding an address');
    const identity = identityOf(entry);
    column(entry.table, seats.person, ['person'], (c) => c.nullable === true && (c.references === undefined || c.references === identity), `a link to the people who sign in${identity === undefined ? '' : ` ("${identity}")`} that may be empty`);
    for (const name of ['invited', 'accepted', 'removed'] as const) {
      column(entry.table, seats[name], [name], (c) => TIMESTAMPS.includes(c.type) && (name === 'invited' || c.nullable === true), name === 'invited' ? 'a moment' : 'a moment that may be empty');
    }
    const own = new Set([seats.email, seats.person, seats.invited, seats.accepted, seats.removed]);
    if (own.size !== 5) out.push({ path: at(), message: 'the address, the person and the three moments are five columns' });
    const writes = [...(entry.writable ?? []), ...Object.keys(entry.defaults ?? {}), ...Object.keys(entry.writableValues ?? {})];
    for (const written of writes) {
      if (written !== seats.email && written !== entry.visibleWith?.via) out.push({ path: at(), message: `the buyer writes the address alone: "${written}" is Adminium's (or not a seat's)` });
    }
    if (!writes.includes(seats.email)) out.push({ path: at('email'), message: `"${seats.email}" is what the buyer types: it is writable` });
    // Status only: the address and the moments, never who took it or anything else of theirs.
    const key = index.pk(entry.table)?.ref;
    for (const shown of entry.select ?? []) {
      if (shown !== key && shown !== entry.visibleWith?.via && shown !== seats.email && shown !== seats.invited && shown !== seats.accepted && shown !== seats.removed) {
        out.push({ path: at(), message: `the buyer sees a holder's status only: "${shown}" is not shown` });
      }
    }
    if (entry.select === undefined) out.push({ path: at(), message: 'the buyer sees a holder\'s status only: the entry names what it shows (select)' });
  });
  return out;
}
