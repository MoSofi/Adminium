// SPDX-License-Identifier: MIT
/**
 * `table.book` — BOOKING A PLACE BY WHAT A PERSON HOLDS.
 *
 * On the table of bookings (a person's place in a class): which column is
 * what, and what a place may be paid with. One rule, read alike by every way
 * a place is booked: the person's own door (`publicAccess[].book`), the desk's
 * door, and Adminium itself. A place is booked in ONE save with what pays for
 * it, or not at all:
 *
 *  - `membership`: a membership whose MEMBER is the person, current, still
 *    there on the class's day, whose plan covers the class in every way listed
 *    (`covers`: the kind of class, the location), within its classes a week
 *    or a month;
 *  - `pack`: a pack kept by the add-on the table's `adjust` names, held by
 *    whoever books, or sold for this person (`sold.for`), good on the class's
 *    day. It is typed on the booking as `held:<key>` and spent by the table's
 *    own `uses` posting;
 *  - `single`: a price of its own, for somebody of age: held until it is paid
 *    online, booked with something to pay at the desk;
 *  - `free`: a class said to be free. An empty price is never one.
 *
 * WHAT STANDS. A booking stands until it has given back everything it took
 * (`returned`). One standing booking a person and class: `stands`, a formula
 * that is 1 while it stands and empty after, unique with the two links. A
 * cancel in time gives all back, so booking again is a new row; a late cancel
 * keeps what paid, stands, and may be taken back on its own row.
 *
 * WHO. `person` is whose place it is; `by` who booked it (the person, or a
 * guardian); `payer` whose membership or pack pays, the customer the price
 * rule asks about.
 *
 * Where a booking may take a place is not said again: it is the table's own
 * `parent` limit, whose link is `session.column`.
 *
 * With the rule, NO OTHER WAY puts a booking in a place: a create, or a change
 * of who, what or how it pays, is refused by name to the dashboard, a bulk
 * edit, a file, an undo, a rule and a key (`BOOK_DOOR_ONLY`).
 *
 * THE WAITING LIST (`list`). A full class may be waited for, one row a person.
 * When a place frees, Adminium books the next person who holds something that
 * pays, as themself, through the same judge and the same save; who holds
 * nothing that pays, and may buy the class singly, is offered the place for so
 * many minutes, once. At night nobody is booked who could not still say no
 * after they are told, and nothing is offered: the place is open to everybody.
 *
 * Every table sits under a key called `table`, so the installer maps it to
 * the real one. Pure, and nothing imported from the manifest's schema file.
 */
import { z } from 'zod';

import { enrolConditionSchema } from './enrol.js';
import { numberOrSetting, quietSchema, refSchema, scalarSchema, valueFits, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';

const conditions = (most: number) => z.array(enrolConditionSchema).min(1).max(most);
const values = z.array(scalarSchema).min(1).max(8);
const among = z.object({ column: refSchema, in: values }).strict();

export const BOOK_WAYS = ['membership', 'pack', 'single', 'free'] as const;
export type BookWay = (typeof BOOK_WAYS)[number];

/** What the desk may set aside, with a reason. */
export const BOOK_OVERRIDES = ['block', 'owes', 'age', 'free'] as const;
export type BookOverride = (typeof BOOK_OVERRIDES)[number];

/** What a plan is good for: everything (`everything`, a column of the plan among some values; `session` narrows it), or what its link table names. */
const coverSchema = z
  .object({
    everything: z.object({ column: refSchema, in: values, session: conditions(4).optional() }).strict().optional(),
    table: refSchema,
    /** The link table's links: to the plan, and to what the class's `session` column names too. */
    plan: refSchema,
    column: refSchema,
    session: refSchema,
  })
  .strict();

export const bookSchema = z
  .object({
    session: z
      .object({
        /** This table's link to the class: its limit's own link. */
        column: refSchema,
        starts: refSchema,
        ends: refSchema,
        /** Bookable at all (planned), and online (not a private). */
        where: conditions(4),
        public: conditions(4).optional(),
        /** Called off: its bookings are closed, everything given back. */
        closed: among.optional(),
        /** From when it is booked online; for members, earlier. Empty: now, and as `opens`. */
        opens: refSchema.optional(),
        membersOpen: refSchema.optional(),
        /** How many places are booked online. Empty: as many as there are. */
        online: refSchema.optional(),
        /** Free to cancel until. Empty: until it starts. */
        cancelUntil: refSchema.optional(),
        ages: z.object({ from: refSchema, to: refSchema }).strict().optional(),
        /** The flat fee of a membership's late cancel: whether this class has one, and how much. Told before the cancel; the app asks for it. */
        fee: z.object({ on: refSchema, amount: refSchema }).strict().optional(),
      })
      .strict(),
    /** `name`: said, by its first word, to somebody a guardian bought for; and to the desk, whole. */
    person: z.object({ column: refSchema, where: conditions(4).optional(), born: refSchema.optional(), name: refSchema.optional() }).strict(),
    by: refSchema,
    payer: refSchema,
    stands: refSchema,
    returned: among,
    /** The retry key, kept hashed. */
    key: refSchema,
    /** The late cancel this booking took the place of, and the yes on that one once it is certain. */
    fills: refSchema,
    refilled: refSchema,
    /** Free to cancel until, for this booking alone: somebody moved up late. */
    freeUntil: refSchema.optional(),
    /** Excused by staff; `asked`: when the person said they have a reason they can show. */
    excused: z.object({ column: refSchema, asked: refSchema }).strict().optional(),
    state: z
      .object({
        column: refSchema,
        /** Waiting for its payment. */
        held: refSchema.optional(),
        booked: refSchema,
        /** There: a walk-in booked at the desk once the class has begun. */
        came: refSchema.optional(),
        cancelled: refSchema,
        late: refSchema,
        closed: refSchema.optional(),
        lapsed: refSchema.optional(),
      })
      .strict(),
    way: z.object({ column: refSchema, values: z.partialRecord(z.enum(BOOK_WAYS), refSchema) }).strict(),
    channel: z.object({ column: refSchema, online: refSchema, desk: refSchema, list: refSchema }).strict(),
    membership: z
      .object({
        /** This table's link to the member table. */
        column: refSchema,
        plan: z
          .object({
            table: refSchema,
            name: refSchema,
            /** Classes a week (Monday to Sunday) and a month (from the day the membership began). Empty: no limit. */
            perWeek: refSchema.optional(),
            perMonth: refSchema.optional(),
            /** Booked so many days ahead with this plan. */
            aheadDays: refSchema.optional(),
          })
          .strict(),
        covers: z.array(coverSchema).min(1).max(3),
      })
      .strict()
      .optional(),
    pack: z
      .object({
        /** The sale's line a pack came from: for whom alone it was bought, and its order. */
        sold: z
          .object({
            table: refSchema,
            for: refSchema,
            order: z
              .object({
                column: refSchema,
                table: refSchema,
                buyer: refSchema,
                /** Given back or withdrawn: what was booked ahead with its packs is cancelled. */
                gone: among,
                /** The classes its packs were used for that have begun: Adminium keeps it. */
                used: refSchema.optional(),
              })
              .strict(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    single: z
      .object({
        where: conditions(4),
        /** The class's price; and what is asked of the person once an add-on has taken its reduction off, a figure of the booking. */
        price: refSchema,
        total: refSchema,
        /** A figure of the booking: what the studio itself has to give back. */
        toGiveBack: refSchema.optional(),
      })
      .strict()
      .optional(),
    free: z.object({ where: conditions(4) }).strict().optional(),
    spot: z
      .object({
        column: refSchema,
        table: refSchema,
        room: refSchema,
        number: refSchema,
        where: conditions(4).optional(),
        /** The class's room, and that room's yes/no "a spot is picked". */
        session: refSchema,
        asked: z.object({ table: refSchema, column: refSchema }).strict(),
        out: z.object({ table: refSchema, spot: refSchema, from: refSchema, until: refSchema }).strict().optional(),
        /** The class's own figure of how many spots of its room can be used that day; empty: no spot is picked there. Adminium keeps it. */
        usable: refSchema.optional(),
      })
      .strict()
      .optional(),
    /** The text everybody signs once: the signatures, and which text is asked for (`where`, on the texts). */
    signed: z.object({ table: refSchema, person: refSchema, of: refSchema, where: conditions(2) }).strict().optional(),
    owes: z.object({ table: refSchema, person: refSchema, where: conditions(2) }).strict().optional(),
    /** So many marks in so many days stop booking for so many days; `until`: the person's column that says it. */
    marks: z
      .object({
        table: refSchema,
        person: refSchema,
        booking: refSchema,
        at: refSchema,
        where: conditions(2),
        most: numberOrSetting,
        days: numberOrSetting,
        block: numberOrSetting,
        until: refSchema,
      })
      .strict()
      .optional(),
    /** An offer for newcomers: lines of a sale sold once, to somebody who has bought nothing and never been. */
    newcomer: z
      .object({
        /** The sale's lines: for whom one is (empty: the buyer), its order, and that order's buyer. */
        table: refSchema,
        for: refSchema,
        order: z.object({ column: refSchema, table: refSchema, buyer: refSchema }).strict(),
        /** Which lines (`intro`), and the column a refusal is told on (what is bought). */
        when: among,
        column: refSchema,
        /** The orders that count as bought, and which of their lines do. */
        counts: among,
        lines: conditions(4).optional(),
        /** A row of these for the person: no newcomer (a booking that stood, a membership). */
        before: z.array(z.object({ table: refSchema, person: refSchema, where: conditions(4).optional() }).strict()).min(1).max(4),
        /** A text of the line: why staff sold it all the same. No page writes it. */
        reason: refSchema,
      })
      .strict()
      .optional(),
    desk: z.object({ reason: refSchema, may: z.array(z.enum(BOOK_OVERRIDES)).min(1).max(BOOK_OVERRIDES.length) }).strict().optional(),
    list: z
      .object({
        table: refSchema,
        /** The list's links: to the class, the person, who put them there, and the booking they were given. */
        session: refSchema,
        person: refSchema,
        by: refSchema,
        booking: refSchema,
        /** Higher goes first; the business sets it. Then who waits longest. */
        priority: refSchema.optional(),
        joined: refSchema,
        state: z.object({ column: refSchema, waiting: refSchema, offered: refSchema, booked: refSchema, left: refSchema, closed: refSchema }).strict(),
        /** When a place was offered (once a row, for ever), until when, and which spot. */
        offered: refSchema,
        until: refSchema,
        spot: refSchema.optional(),
        /** When an offer was let go by, and when they were first passed over, with why: they go on waiting. */
        lapsed: refSchema,
        passed: z.object({ at: refSchema, why: refSchema }).strict(),
        /** The class's yes/no, and until when its list moves on. */
        on: refSchema.optional(),
        cutoff: refSchema.optional(),
        /** How long an offer stands, in minutes; how many classes one person waits for at once. */
        minutes: numberOrSetting,
        most: numberOrSetting,
        /** So many offers let go by in so many days: last on every list for so many days. */
        lapse: z.object({ most: numberOrSetting, days: numberOrSetting, back: numberOrSetting }).strict(),
        /** Nobody is told anything between these times of day (`22:00`). */
        quiet: quietSchema.optional(),
        /** The booking's yes "from the list", and until how long before the class it can be given back for nothing. */
        promoted: z.object({ column: refSchema, minutes: numberOrSetting }).strict(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine((book) => Object.keys(book.way.values).length > 0, { message: 'a place is paid with something: name one way at least', path: ['way', 'values'] });
export type Book = z.infer<typeof bookSchema>;

/** On a person's own read of their bookings: they book, cancel and see what they hold through Adminium's door. `guardian`: a guardian does so for a child too. */
export const bookEntrySchema = z.object({ guardian: z.literal(true).optional() }).strict();
export type BookEntry = z.infer<typeof bookEntrySchema>;

interface BookTable {
  ref: string;
  columns: readonly (ColumnShape & { unique?: true | undefined; rules?: Readonly<Record<string, unknown>> | undefined })[];
  unique?: readonly (readonly string[])[] | undefined;
  capacity?: unknown;
  states?: { column: string } | undefined;
  adjust?: { order: { customer?: { link: string } | undefined }; codes?: unknown; uses?: string | undefined; frozen?: unknown } | undefined;
}

const MOMENTS = ['timestamptz'];
const WHOLE = ['int', 'bigint'];

/** The columns of the table that only the booking door and Adminium's own jobs write. */
export function bookDecidedColumns(book: Book): string[] {
  return [
    book.by,
    book.payer,
    book.key,
    book.fills,
    book.refilled,
    book.way.column,
    book.channel.column,
    ...(book.membership === undefined ? [] : [book.membership.column]),
    ...(book.freeUntil === undefined ? [] : [book.freeUntil]),
    ...(book.excused === undefined ? [] : [book.excused.asked]),
    ...(book.desk === undefined ? [] : [book.desk.reason]),
    ...(book.list === undefined ? [] : [book.list.promoted.column]),
  ];
}

/** The columns of the waiting list only Adminium writes: every one the rule names but the business's own priority. */
export function bookListColumns(list: NonNullable<Book['list']>): string[] {
  return [list.session, list.person, list.by, list.booking, list.joined, list.state.column, list.offered, list.until, ...(list.spot === undefined ? [] : [list.spot]), list.lapsed, list.passed.at, list.passed.why];
}

/** The table's one `parent` limit whose link is the class: how many places there are, and which states take one. */
export function bookLimit(capacity: unknown, session: string): { size: string; takes: string[]; state: string } | null {
  const rules = (Array.isArray(capacity) ? capacity : capacity === undefined ? [] : [capacity]) as Record<string, unknown>[];
  const rule = rules.find((one) => one['kind'] === 'parent' && one['via'] === session);
  if (rule === undefined || rule['lockBy'] !== session) return null;
  const size = rule['size'] as { column?: unknown; onDay?: unknown } | number;
  const counted = rule['countWhere'] as { column?: unknown; values?: unknown; via?: unknown } | undefined;
  if (typeof size !== 'object' || typeof size.column !== 'string' || size.onDay !== undefined) return null;
  if (counted === undefined || Array.isArray(counted) || counted.via !== undefined || typeof counted.column !== 'string' || !Array.isArray(counted.values)) return null;
  return { size: size.column, takes: counted.values.map(String), state: counted.column };
}

/** Everything wrong with a table's booking rule that the manifest can see. */
export function bookIssues(
  table: BookTable,
  book: Book,
  ctx: { index: TableIndex; plansOf: ReadonlyMap<string, string>; at: (...rest: (string | number)[]) => (string | number)[] },
): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const at = (...rest: (string | number)[]) => ctx.at('book', ...rest);
  const issue = (path: (string | number)[], message: string) => out.push({ path: at(...path), message });
  const column = (of: string | undefined, ref: string, path: (string | number)[], ok?: (c: ColumnShape) => boolean, what?: string): ColumnShape | undefined => {
    if (of === undefined) return undefined;
    if (ctx.index.table(of) === undefined) {
      issue(path, `"${of}" is not a table of this app`);
      return undefined;
    }
    const found = ctx.index.column(of, ref);
    if (found === undefined) issue(path, `"${of}" has no column "${ref}"`);
    else if (ok !== undefined && !ok(found)) issue(path, `"${of}.${ref}" is not ${what ?? 'of the kind it needs'}`);
    return found;
  };
  const link = (of: string | undefined, ref: string, to: string | undefined, path: (string | number)[]) =>
    column(of, ref, path, (c) => c.type === 'fk' && (to === undefined || c.references === to), to === undefined ? 'a link' : `a link to "${to}"`);
  const holds = (of: string | undefined, one: { column: string; in?: readonly unknown[] | undefined }, path: (string | number)[]) => {
    const found = column(of, one.column, [...path, 'column']);
    if (found === undefined) return;
    for (const value of one.in ?? []) if (!valueFits(found, value)) issue([...path, 'in'], `${JSON.stringify(value)} is not a value of "${String(of)}.${one.column}"`);
  };
  const where = (of: string | undefined, list: readonly { column: string; in?: readonly unknown[] | undefined }[] | undefined, path: (string | number)[]) =>
    (list ?? []).forEach((one, i) => holds(of, one, [...path, i]));
  const own = table.ref;
  const moment = (c: ColumnShape) => MOMENTS.includes(c.type);
  const whole = (c: ColumnShape) => WHOLE.includes(c.type);
  const yes = (c: ColumnShape) => c.type === 'bool';

  // ── the class ──
  const sessions = link(own, book.session.column, undefined, ['session', 'column'])?.references;
  column(sessions, book.session.starts, ['session', 'starts'], moment, 'a moment');
  column(sessions, book.session.ends, ['session', 'ends'], moment, 'a moment');
  where(sessions, book.session.where, ['session', 'where']);
  where(sessions, book.session.public, ['session', 'public']);
  if (book.session.closed !== undefined) {
    holds(sessions, book.session.closed, ['session', 'closed']);
    if (book.state.closed === undefined) issue(['state', 'closed'], 'a class can be called off (`session.closed`), so its bookings need a state of their own for it');
  }
  for (const name of ['opens', 'membersOpen', 'cancelUntil'] as const) if (book.session[name] !== undefined) column(sessions, book.session[name], ['session', name], moment, 'a moment');
  if (book.session.online !== undefined) column(sessions, book.session.online, ['session', 'online'], whole, 'a whole number');
  if (book.session.ages !== undefined) {
    column(sessions, book.session.ages.from, ['session', 'ages', 'from'], whole, 'a whole number of years');
    column(sessions, book.session.ages.to, ['session', 'ages', 'to'], whole, 'a whole number of years');
    if (book.person.born === undefined) issue(['person', 'born'], 'a class has an age range (`session.ages`), so the person\'s date of birth is named');
  }
  if (book.session.fee !== undefined) {
    column(sessions, book.session.fee.on, ['session', 'fee', 'on'], (c) => yes(c) || whole(c), 'a yes or no');
    column(sessions, book.session.fee.amount, ['session', 'fee', 'amount'], (c) => c.type === 'money' || c.type === 'decimal', 'an amount of money');
  }
  const limit = bookLimit(table.capacity, book.session.column);
  if (limit === null) issue(['session', 'column'], `places are counted by the table's own limit: "capacity" of kind "parent" via "${book.session.column}", locked by it, its size a column of the class, counting one column of this table`);
  else {
    if (limit.state !== book.state.column) issue(['state', 'column'], `the table's limit counts by "${limit.state}", so that is the booking's state`);
    for (const [name, value] of Object.entries(book.state)) {
      if (name === 'column') continue;
      const takes = name === 'held' || name === 'booked' || name === 'came';
      if (limit.takes.includes(String(value)) !== takes) issue(['state', name], takes ? `"${String(value)}" takes a place, so the table's limit counts it` : `"${String(value)}" takes no place, so the table's limit does not count it`);
    }
  }

  // ── who ──
  const people = link(own, book.person.column, undefined, ['person', 'column'])?.references;
  where(people, book.person.where, ['person', 'where']);
  if (book.person.born !== undefined) column(people, book.person.born, ['person', 'born'], (c) => c.type === 'date', 'a date');
  if (book.person.name !== undefined) column(people, book.person.name, ['person', 'name'], (c) => c.type === 'text', 'a text');
  link(own, book.by, people, ['by']);
  link(own, book.payer, people, ['payer']);
  if (new Set([book.person.column, book.by, book.payer]).size !== 3) issue(['payer'], 'whose place it is, who booked it and who pays are three columns');

  // ── its life ──
  const state = column(own, book.state.column, ['state', 'column'], (c) => c.type === 'enum', 'a choice of states');
  for (const [name, value] of Object.entries(book.state)) if (name !== 'column' && state !== undefined && !valueFits(state, value)) issue(['state', name], `"${String(value)}" is not a value of "${own}.${book.state.column}"`);
  const raw = (ref: string) => table.columns.find((c) => c.ref === ref);
  const formula = (ref: string) => raw(ref)?.rules?.['formula'] !== undefined;
  if (table.states?.column !== book.state.column) issue(['state', 'column'], `a booking's moves are kept by the table's own "states", on "${book.state.column}"`);
  column(own, book.stands, ['stands'], (c) => whole(c) && formula(c.ref), 'a whole number a formula works out: 1 while the booking stands, empty after');
  holds(own, book.returned, ['returned']);
  if (!formula(book.returned.column)) issue(['returned', 'column'], `"${own}.${book.returned.column}" is worked out by a formula: a booking that gave everything back is not somebody's to say`);
  const unique = (table.unique ?? []).map((set) => [...set].sort().join(' '));
  if (!unique.includes([book.session.column, book.person.column, book.stands].sort().join(' '))) {
    issue(['stands'], `"${book.session.column}", "${book.person.column}" and "${book.stands}" are unique together, so a person has one standing booking a class`);
  }
  column(own, book.key, ['key'], (c) => c.type === 'text' && raw(c.ref)?.unique === true && (c.maxLength === undefined || c.maxLength >= 64), 'a unique text of 64 characters');
  link(own, book.fills, own, ['fills']);
  column(own, book.refilled, ['refilled'], yes, 'a yes or no');
  if (book.freeUntil !== undefined) column(own, book.freeUntil, ['freeUntil'], moment, 'a moment');
  if (book.excused !== undefined) {
    column(own, book.excused.column, ['excused', 'column'], yes, 'a yes or no');
    column(own, book.excused.asked, ['excused', 'asked'], moment, 'a moment');
  }
  const way = column(own, book.way.column, ['way', 'column'], (c) => c.type === 'enum', 'a choice');
  for (const [name, value] of Object.entries(book.way.values)) {
    if (way !== undefined && !valueFits(way, value)) issue(['way', 'values', name], `"${String(value)}" is not a value of "${own}.${book.way.column}"`);
    if (book[name as BookWay] === undefined) issue(['way', 'values', name], `the way "${name}" says what it needs under "${name}"`);
  }
  for (const name of BOOK_WAYS) if (book[name] !== undefined && book.way.values[name] === undefined) issue([name], `the way "${name}" has a value of "${own}.${book.way.column}" (way.values.${name})`);
  const channel = column(own, book.channel.column, ['channel', 'column'], (c) => c.type === 'enum', 'a choice');
  for (const name of ['online', 'desk', 'list'] as const) if (channel !== undefined && !valueFits(channel, book.channel[name])) issue(['channel', name], `"${book.channel[name]}" is not a value of "${own}.${book.channel.column}"`);

  // ── what pays ──
  const member = book.membership;
  if (member !== undefined) {
    const members = link(own, member.column, undefined, ['membership', 'column'])?.references;
    const plans = members === undefined ? undefined : ctx.plansOf.get(members);
    if (members !== undefined && plans === undefined) issue(['membership', 'column'], `"${members}" is not a member table of the app's memberships`);
    if (plans !== undefined && plans !== member.plan.table) issue(['membership', 'plan', 'table'], `"${String(members)}" sells the plans of "${plans}"`);
    column(member.plan.table, member.plan.name, ['membership', 'plan', 'name'], (c) => c.type === 'text', 'a text');
    for (const name of ['perWeek', 'perMonth', 'aheadDays'] as const) if (member.plan[name] !== undefined) column(member.plan.table, member.plan[name], ['membership', 'plan', name], whole, 'a whole number');
    member.covers.forEach((cover, i) => {
      const path = ['membership', 'covers', i];
      if (cover.everything !== undefined) {
        holds(member.plan.table, cover.everything, [...path, 'everything']);
        where(sessions, cover.everything.session, [...path, 'everything', 'session']);
      }
      link(cover.table, cover.plan, member.plan.table, [...path, 'plan']);
      const what = link(cover.table, cover.column, undefined, [...path, 'column'])?.references;
      if (what !== undefined) link(sessions, cover.session, what, [...path, 'session']);
    });
  }
  if (book.pack !== undefined) {
    const adjust = table.adjust;
    if (adjust === undefined || adjust.codes === undefined || adjust.uses === undefined) issue(['pack'], 'a pack is typed on the booking and spent by its price rule: the table has "adjust" with "codes" and "uses"');
    else {
      if (adjust.order.customer?.link !== book.payer) issue(['payer'], `the price rule asks about whoever pays: "adjust.order.customer.link" is "${book.payer}"`);
      const frozen = adjust.frozen as { to?: readonly string[] } | undefined;
      if (frozen?.to?.includes(book.state.late) !== true) issue(['state', 'late'], `a late cancel taken back is not priced again: "adjust.frozen.to" has "${book.state.late}"`);
    }
    const sold = book.pack.sold;
    if (sold !== undefined) {
      link(sold.table, sold.for, people, ['pack', 'sold', 'for']);
      link(sold.table, sold.order.column, sold.order.table, ['pack', 'sold', 'order', 'column']);
      link(sold.order.table, sold.order.buyer, people, ['pack', 'sold', 'order', 'buyer']);
      holds(sold.order.table, sold.order.gone, ['pack', 'sold', 'order', 'gone']);
      if (sold.order.used !== undefined) column(sold.order.table, sold.order.used, ['pack', 'sold', 'order', 'used'], whole, 'a whole number');
    }
  }
  if (book.single !== undefined) {
    where(sessions, book.single.where, ['single', 'where']);
    column(sessions, book.single.price, ['single', 'price'], (c) => c.type === 'money' || c.type === 'decimal', 'an amount of money');
    column(own, book.single.total, ['single', 'total'], (c) => c.type === 'money' || c.type === 'decimal', 'an amount of money');
    if (book.single.toGiveBack !== undefined) column(own, book.single.toGiveBack, ['single', 'toGiveBack'], (c) => c.type === 'money' || c.type === 'decimal', 'an amount of money');
    if (book.state.held === undefined || book.state.lapsed === undefined) issue(['single'], 'a price paid online holds the place first: name the states "held" and "lapsed"');
  }
  if (book.free !== undefined) where(sessions, book.free.where, ['free', 'where']);

  // ── the spot, and what stops somebody ──
  const spot = book.spot;
  if (spot !== undefined) {
    link(own, spot.column, spot.table, ['spot', 'column']);
    link(spot.table, spot.room, spot.asked.table, ['spot', 'room']);
    link(sessions, spot.session, spot.asked.table, ['spot', 'session']);
    column(spot.table, spot.number, ['spot', 'number'], whole, 'a whole number');
    column(spot.asked.table, spot.asked.column, ['spot', 'asked', 'column'], yes, 'a yes or no');
    where(spot.table, spot.where, ['spot', 'where']);
    if (spot.usable !== undefined) column(sessions, spot.usable, ['spot', 'usable'], (c) => whole(c) && c.nullable === true, 'a whole number that may be empty');
    if (spot.out !== undefined) {
      link(spot.out.table, spot.out.spot, spot.table, ['spot', 'out', 'spot']);
      column(spot.out.table, spot.out.from, ['spot', 'out', 'from'], (c) => c.type === 'date', 'a date');
      column(spot.out.table, spot.out.until, ['spot', 'out', 'until'], (c) => c.type === 'date', 'a date');
    }
    const taken = (table.unique ?? []).some((set) => set.length === 2 && set.includes(book.session.column) && set.some((ref) => ref !== book.session.column && formula(ref)));
    if (!taken) issue(['spot'], `a spot is one booking's a class: "${book.session.column}" and a formula that is the spot's number while a place is taken are unique together`);
  }
  if (book.signed !== undefined) {
    link(book.signed.table, book.signed.person, people, ['signed', 'person']);
    where(link(book.signed.table, book.signed.of, undefined, ['signed', 'of'])?.references, book.signed.where, ['signed', 'where']);
  }
  if (book.owes !== undefined) {
    link(book.owes.table, book.owes.person, people, ['owes', 'person']);
    where(book.owes.table, book.owes.where, ['owes', 'where']);
  }
  const marks = book.marks;
  if (marks !== undefined) {
    link(marks.table, marks.person, people, ['marks', 'person']);
    link(marks.table, marks.booking, own, ['marks', 'booking']);
    column(marks.table, marks.at, ['marks', 'at'], moment, 'a moment');
    where(marks.table, marks.where, ['marks', 'where']);
    column(people, marks.until, ['marks', 'until'], moment, 'a moment');
    for (const name of ['most', 'days', 'block'] as const) {
      const value = marks[name];
      if (typeof value === 'object') column(value.table, value.column, ['marks', name], whole, 'a whole number');
    }
  }
  const first = book.newcomer;
  if (first !== undefined) {
    const at = (...rest: (string | number)[]) => ['newcomer', ...rest];
    link(first.table, first.for, people, at('for'));
    link(first.table, first.order.column, first.order.table, at('order', 'column'));
    link(first.order.table, first.order.buyer, people, at('order', 'buyer'));
    holds(first.table, first.when, at('when'));
    column(first.table, first.column, at('column'));
    holds(first.order.table, first.counts, at('counts'));
    where(first.table, first.lines, at('lines'));
    first.before.forEach((one, i) => {
      link(one.table, one.person, people, at('before', i, 'person'));
      where(one.table, one.where, at('before', i, 'where'));
    });
    column(first.table, first.reason, at('reason'), (c) => c.type === 'text' && c.nullable === true, 'a text that may be empty');
  }
  if (book.desk !== undefined) column(own, book.desk.reason, ['desk', 'reason'], (c) => c.type === 'text', 'a text');
  const list = book.list;
  if (list !== undefined) {
    const at = (...rest: (string | number)[]) => ['list', ...rest];
    const of = ctx.index.table(list.table);
    link(list.table, list.session, sessions, at('session'));
    link(list.table, list.person, people, at('person'));
    link(list.table, list.by, people, at('by'));
    link(list.table, list.booking, own, at('booking'));
    if (list.spot !== undefined) link(list.table, list.spot, book.spot?.table, at('spot'));
    if (book.spot !== undefined && list.spot === undefined) issue(at('spot'), 'an offer keeps the spot it is for: name the list\'s link to the spots');
    if (list.priority !== undefined) column(list.table, list.priority, at('priority'), whole, 'a whole number');
    for (const name of ['joined', 'offered', 'until', 'lapsed'] as const) column(list.table, list[name], at(name), moment, 'a moment');
    column(list.table, list.passed.at, at('passed', 'at'), moment, 'a moment');
    column(list.table, list.passed.why, at('passed', 'why'), (c) => c.type === 'text' && (c.maxLength === undefined || c.maxLength >= 20), 'a text of 20 characters');
    const listState = column(list.table, list.state.column, at('state', 'column'), (c) => c.type === 'enum', 'a choice of states');
    for (const [name, value] of Object.entries(list.state)) if (name !== 'column' && listState !== undefined && !valueFits(listState, value)) issue(at('state', name), `"${String(value)}" is not a value of "${list.table}.${list.state.column}"`);
    if (of !== undefined && (of as { states?: { column: string } }).states?.column !== list.state.column) issue(at('state', 'column'), `the list's moves are kept by "${list.table}"'s own "states", on "${list.state.column}"`);
    if (list.on !== undefined) column(sessions, list.on, at('on'), yes, 'a yes or no');
    if (list.cutoff !== undefined) column(sessions, list.cutoff, at('cutoff'), moment, 'a moment');
    if (book.freeUntil === undefined) issue(at('promoted'), 'somebody moved up late can still say no for a while: name the booking\'s own moment ("freeUntil")');
    column(own, list.promoted.column, at('promoted', 'column'), yes, 'a yes or no');
    for (const [path, value] of [[['minutes'], list.minutes], [['most'], list.most], [['lapse', 'most'], list.lapse.most], [['lapse', 'days'], list.lapse.days], [['lapse', 'back'], list.lapse.back], [['promoted', 'minutes'], list.promoted.minutes]] as const) {
      if (typeof value === 'object') column(value.table, value.column, at(...path), whole, 'a whole number');
    }
    for (const side of ['from', 'to'] as const) {
      const value = list.quiet?.[side];
      if (typeof value === 'object') column(value.table, value.column, at('quiet', side), (c) => c.type === 'text', 'a time of day, as text');
    }
    const sets = ((of as { unique?: readonly (readonly string[])[] } | undefined)?.unique ?? []).map((set) => [...set].sort().join(' '));
    if (of !== undefined && !sets.includes([list.session, list.person].sort().join(' '))) issue(at('table'), `one row a person and class: "${list.session}" and "${list.person}" are unique together on "${list.table}"`);
    for (const ref of bookListColumns(list)) {
      const rules = (of?.columns.find((c) => c.ref === ref) as { rules?: Record<string, unknown> } | undefined)?.rules ?? {};
      const decided = ['copy', 'formula', 'rollup', 'stamp', 'code', 'sequence'].find((rule) => rules[rule] !== undefined);
      if (decided !== undefined) issue(at('table'), `"${list.table}.${ref}" is written by Adminium as the list moves, so it carries no "${decided}" rule`);
    }
  }
  for (const ref of bookDecidedColumns(book)) {
    const rules = raw(ref)?.rules ?? {};
    const decided = ['copy', 'formula', 'rollup', 'stamp', 'code', 'sequence'].find((rule) => rules[rule] !== undefined);
    if (decided !== undefined) issue([], `"${ref}" is written by the booking door, so it carries no "${decided}" rule`);
  }
  return out;
}

interface BookEntryShape {
  table: string;
  writable?: readonly string[] | undefined;
  defaults?: Readonly<Record<string, unknown>> | undefined;
  children?: Readonly<Record<string, Omit<BookEntryShape, 'table' | 'methods'>>> | undefined;
  methods: readonly string[];
  level?: string | undefined;
  claimedBy?: { table: string; column: string; optional?: true | undefined } | undefined;
  guardian?: unknown;
  book?: BookEntry | undefined;
}

/** Everything wrong with the entries over a table with a booking rule: the door is on the person's own read, and nothing else writes the table. */
export function bookEntryIssues(entries: readonly BookEntryShape[], books: ReadonlyMap<string, Book>): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  // Why staff sold an intro offer to somebody known: never a page's to say.
  const reasons = new Map([...books.values()].flatMap((book) => (book.newcomer === undefined ? [] : [[book.newcomer.table, book.newcomer.reason] as const])));
  const said = (table: string, entry: Pick<BookEntryShape, 'writable' | 'defaults' | 'children'>, path: (string | number)[]): void => {
    const reason = reasons.get(table);
    if (reason !== undefined && ((entry.writable ?? []).includes(reason) || entry.defaults?.[reason] !== undefined)) out.push({ path: [...path, 'writable'], message: `"${table}.${reason}" is why staff sold an intro offer to somebody known: no public entry writes it` });
    for (const [child, below] of Object.entries(entry.children ?? {})) said(child, below, [...path, 'children', child]);
  };
  entries.forEach((entry, i) => {
    const at = (...rest: (string | number)[]) => ['publicAccess', i, ...rest];
    said(entry.table, entry, at());
    const book = books.get(entry.table);
    if (book !== undefined && entry.methods.some((method) => method !== 'GET')) {
      out.push({ path: at('methods'), message: `"${entry.table}" is booked through Adminium's door ("book"): no public entry writes it` });
    }
    if (entry.book === undefined) return;
    if (book === undefined) out.push({ path: at('book'), message: `"${entry.table}" has no booking rule: say it on the table ("book")` });
    if (!entry.methods.includes('GET')) out.push({ path: at('book'), message: 'the door answers a booking as the entry shows it: the entry reads (GET)' });
    if (entry.claimedBy === undefined || entry.claimedBy.optional === true || entry.level !== 'verified') out.push({ path: at('book'), message: 'a person books for themself: the entry is their own (claimedBy), read at level "verified"' });
    else if (book !== undefined && entry.claimedBy.column !== book.person.column) out.push({ path: at('book'), message: `the entry is claimed by whose place it is: "${book.person.column}"` });
    if (entry.book.guardian === true && entry.guardian === undefined) out.push({ path: at('book', 'guardian'), message: 'a guardian who books for a child reads the child\'s bookings too: say "guardian" on the entry' });
  });
  return out;
}
