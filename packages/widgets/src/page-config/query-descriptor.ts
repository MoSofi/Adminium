// SPDX-License-Identifier: AGPL-3.0-only
import { z } from 'zod';

import { dataShapeSchema } from './data-shapes.js';

/**
 * Declarative query descriptor.
 *
 * Bindings are descriptors, never SQL strings: the client cannot express
 * arbitrary SQL; the server compiles descriptors against the active schema
 * snapshot with dynamic Kysely, binding every value as a parameter.
 */
/**
 * One figure of a descriptor. `median` is the middle value: of an even count of
 * numbers, the mean of the two middle ones; of a date or a time, the earlier of
 * the two (a day stays a day, never a half-day between two). `min`, `max` and
 * `median` of a date or a time answer a date (`YYYY-MM-DD`), an instant (ISO
 * 8601) or a time of day; `sum`, `avg` and `percentile` of one are refused.
 */
export const aggregationSchema = z.object({
  fn: z.enum(['count', 'sum', 'avg', 'min', 'max', 'median', 'count_distinct', 'percentile']),
  column: z.string().optional(), // absent ⇔ count(*)
  p: z.number().min(0).max(1).optional(), // percentile only
  alias: z.string(),
});

export const filterSchema = z.object({
  /**
   * A column of the source, or one of the row a foreign key points at,
   * `fkColumn.column` (`order_id.status`): one link, read-checked as a lookup
   * is — the reader must be able to read that table, and a masked column
   * only with personal data. A row whose key is empty matches no such filter.
   * `window.column` takes the same.
   */
  column: z.string(),
  op: z.enum([
    'eq',
    'neq',
    'gt',
    'gte',
    'lt',
    'lte',
    'in',
    'like',
    'ilike',
    'is_null',
    'not_null',
    'between',
  ]),
  value: z.unknown().optional(),
  param: z.string().optional(), // late-bound from page controls, e.g. 'dateRange.start'
  /**
   * A day on the venue's calendar in place of `value`, for a date or time
   * column: `today`, n days from it (`today+7`, `today-30`, at most ten
   * years) or `YYYY-MM-DD`, with `eq`, `gt`, `gte`, `lt` or `lte` — and `neq`
   * on a date column only. On a time column a day is its whole span where
   * the venue is (`lte` today ends at tomorrow's midnight there), as a link's
   * filter reads it.
   */
  day: z.string().regex(/^(today([+-]\d{1,4})?|\d{4}-\d{2}-\d{2})$/).optional(),
});

/**
 * `{ or: [...] }` / `{ and: [...] }` — filters joined some other way than the
 * list's plain "all of these": rooms out of service today or later are
 * `active` AND (`to_date` from today OR no `to_date`). The CRUD list's own
 * grammar: groups nest at most two deep, sixteen conditions in all (the
 * server counts them). A condition whose `param` is unset stands for "no
 * filter", so an `or` holding one keeps every row.
 */
const innerGroupSchema = z.union([
  z.object({ and: z.array(filterSchema).min(1).max(16) }).strict(),
  z.object({ or: z.array(filterSchema).min(1).max(16) }).strict(),
]);
const filterItemSchema = z.union([filterSchema, innerGroupSchema]);
export const filterGroupSchema = z.union([
  z.object({ and: z.array(filterItemSchema).min(1).max(16) }).strict(),
  z.object({ or: z.array(filterItemSchema).min(1).max(16) }).strict(),
]);
/** One entry of a descriptor's `filters`: a condition, or a group of them. */
export const filterNodeSchema = z.union([filterSchema, filterGroupSchema]);

/**
 * `hour-of-day` folds every day into its hours on the venue's clock: a week of
 * pickups between 11:00 and 20:00 is ten bars, one per hour, not seventy. A
 * `window` still picks the days folded; an hour with no rows has no bar, as
 * with every bucket (nothing is filled with zeros). Each point's `t` is that
 * hour on 1970-01-01 in UTC fields — a wall hour, not an instant. It is a
 * bucket only: a window counts whole periods, and is refused this one.
 */
export const bucketUnitSchema = z.enum(['hour', 'day', 'week', 'month', 'quarter', 'year', 'hour-of-day']);

/**
 * A page param's name, as the day control publishes one (`day`).
 */
const paramNameSchema = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_.]{0,63}$/);

/**
 * `kind: 'capacity-counts'` — what a table's limit has taken, the desk's
 * counts (`GET /data/:conn/:table/capacity-counts`) as a widget reads them,
 * under exactly that route's read rules. `source` is the limited table.
 *
 * - A slot limit counts one day, slot by slot: the day the page's day control
 *   names (`param`, `day` unless said otherwise), else `date`, else today on
 *   the venue's clock. The control's `week` is the week from Monday, day by day.
 * - A parent limit counts the pools' rows by `ids`, or those sharing `value`
 *   in their column `under`, and a day where the limit counts by day.
 *
 * Answered as `categorical` (one item per slot, day or pool, valued by what is
 * taken), `record-list` (one row per slot, day or pool, as the route
 * answers it, a pool's row with its `label`), or a KPI — `single-metric` /
 * `metric+delta` — of one figure over them all (`metric`).
 */
export const capacityCountsSchema = z.object({
  /** Which of the table's limits: its index in the table's rules. */
  rule: z.number().int().min(0).max(2).default(0),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  param: paramNameSchema.default('day'),
  under: z.string().min(1).max(128).optional(),
  value: z.string().min(1).max(200).optional(),
  ids: z.array(z.string().min(1).max(200)).min(1).max(200).optional(),
  /** A column of the pools' rows a pool is called by; its display column otherwise. */
  label: z.string().min(1).max(128).optional(),
  /**
   * A KPI's figure (`single-metric` / `metric+delta`), over every pool and
   * day or night counted: what is `taken` (holds included), `held`, `left`,
   * the `size` there is to take, `occupancy` (taken ÷ size, 0.66 for 66 %;
   * none when there is nothing to take) or, for a night limit on a table
   * priced by the night, the `earnings` of the rows sold (holds still running
   * earn nothing yet) at each night's own rate. `metric+delta` compares the
   * span just before (yesterday, last week). `taken` unless said.
   */
  metric: z.enum(['taken', 'held', 'left', 'size', 'occupancy', 'earnings']).optional(),
});

/**
 * `counts` on a `record-list` table query: each row it lists with what a
 * table's limit has taken from it, under `as` — `{ taken, held, size, left }`
 * — as the desk's counts count them. The rows are the limit's pools (the
 * ticket types) or the pools it also takes from (the events of `also`):
 * "coming shows, sold and held of what they can sell", listed, filtered and
 * put in order like any other rows. The day counted is the page's day
 * control, else `date`, else today on the venue's clock, where the limit
 * counts by day.
 */
export const countsJoinSchema = z.object({
  /** The limited table (`tickets`): `name`, or `schema.name`. */
  table: z.string().min(1).max(200),
  rule: z.number().int().min(0).max(2).default(0),
  as: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,62}$/).default('counts'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  param: paramNameSchema.default('day'),
});

/**
 * `kind: 'booking-occupancy'` — how much of each person's working time was
 * booked, on a table with a booking rule. `source` is that table.
 *
 * The days: `days` of them, ending `offset` days before today on the venue's
 * clock (28 ending yesterday unless said). `states`: the row states that count
 * as time used, the rule's counted states unless said (a past window may want
 * `done` and `no_show`). Buffers are not booked time; working time is the
 * person's hours less breaks, time off and closures.
 *
 * Answered only to a reader no row limit holds on any table it reads
 * (`403 TEAM_FIGURE_WHOLE_ONLY`), as `categorical` (a share per person, 0.45
 * for 45 %), `record-list` (`name`, `booked`, `working`, `occupancy`, with the
 * team's line under `totals`), or a `single-metric` of the team (`metric`).
 */
export const bookingOccupancySchema = z
  .object({
    days: z.number().int().min(1).max(92).default(28),
    offset: z.number().int().min(0).max(366).default(1),
    states: z.array(z.string().min(1).max(64)).min(1).max(16).optional(),
    metric: z.enum(['occupancy', 'booked', 'working']).optional(),
  })
  .strict();

/**
 * `kind: 'leave-figures'` — the leave figures of a WHOLE company, worked out
 * on the server from its leave rows. `source` is the table carrying the leave
 * word (its requests). Whole or refused: answered only to a reader whose roles
 * show that table's personal columns and whom no row limit holds on any leave
 * table (`403 TEAM_FIGURE_WHOLE_ONLY`). A figure never names a leave type, a
 * team of fewer than five people gets none, and nobody is ranked.
 *
 * `figure` picks one, each answered in one shape:
 *
 * - `tiles` — `record` (people, active, joining, leaving, awayToday, waiting,
 *   waitingManager, waitingHr, waitingChange, taken, booked, pending; days are
 *   days, not units), or one of them as a `single-metric` named by `metric`;
 * - `away-today` — `single-metric`: people away today, public holidays aside;
 * - `weeks` — `multi-timeseries`: `approved` and `waiting`, people a week, for
 *   the six weeks from next Monday; a person counts once a week;
 * - `months` — `timeseries`: annual leave taken a month of `year`, so far;
 * - `by-team` — `categorical`: annual leave taken a team, in a fixed order,
 *   with the teams too small to show under `withheld`;
 * - `closing` — `categorical`: how many people `year`'s close would carry,
 *   lapse or hold (no notice, away), with nothing written;
 * - `needs-you` — `record-list`: what waits for HR, with `badge`; `confidential`
 *   adds a bare count of that table's rows whose date column falls in the next
 *   `days`, only for a reader who holds that table's read;
 * - `setup` — `record`: Get started's checks. HR's alone.
 */
export const leaveFiguresSchema = z
  .object({
    figure: z.enum(['tiles', 'away-today', 'weeks', 'months', 'by-team', 'closing', 'needs-you', 'setup']),
    year: z.number().int().min(1970).max(9999).optional(),
    metric: z.enum(['people', 'active', 'joining', 'leaving', 'awayToday', 'waiting', 'waitingManager', 'waitingHr', 'waitingChange', 'taken', 'booked', 'pending']).optional(),
    confidential: z
      .object({
        table: z.string().min(1).max(200),
        column: z.string().min(1).max(128),
        days: z.number().int().min(1).max(366).default(90),
      })
      .strict()
      .optional(),
  })
  .strict();

/**
 * `kind: 'desk-figures'` — a help desk's figures, worked out on the server by
 * the same function as its Reports. `source` is the table carrying the desk
 * word (its tickets). Whole or refused: answered only to a holder of the
 * desk's reports right who reaches every ticket (`403 TEAM_FIGURE_WHOLE_ONLY`),
 * never the part they reach under the desk's heading. No figure names or
 * ranks a person.
 *
 * `figure` picks one, each answered in one shape:
 *
 * - `tiles` — `record` (open, atRisk, missed, created, solved,
 *   firstReplyMedian in minutes, targetsMet in percent, rating in percent or
 *   null under ten answers) over the last `days`, or one of them as a
 *   `single-metric` named by `metric`;
 * - `weeks` — `multi-timeseries`: `created` and `solved`, the eight weeks
 *   ending now;
 * - `topics` — `categorical`: the tickets made in the last `days` by topic,
 *   every topic, ties by name;
 * - `needs-you` — `record-list`: the two at-risk tickets due soonest, every
 *   at-risk data-protection request, each stopped mailbox, and the mail held
 *   for a person when there is any; by when each is due, then the rest.
 */
export const deskFiguresSchema = z
  .object({
    figure: z.enum(['tiles', 'weeks', 'topics', 'needs-you']),
    days: z.union([z.literal(7), z.literal(30), z.literal(90)]).optional(),
    metric: z.enum(['open', 'atRisk', 'missed', 'created', 'solved', 'firstReplyMedian', 'targetsMet', 'rating']).optional(),
  })
  .strict();

/**
 * `kind: 'calendar-connections'` — how many people of a table have a connected
 * calendar, by state; `source` is the table whose rows may connect. Answered
 * only to a reader no row limit holds on it (`403 TEAM_FIGURE_WHOLE_ONLY`), as
 * `categorical` (`connected`, `reconnect`, `connecting`, `partial`,
 * `not-connected`) or as a `single-metric` of those connected.
 */
/**
 * The newest descriptor this build reads. A descriptor that asks for more
 * (`v` above it) is one a newer server wrote: the card says "Update to see
 * this figure" instead of reading it wrongly.
 *
 * - 1 (or no `v`): everything before the Visitors figures;
 * - 2: `window.compare: 'year'`, `window.compareParam`, and the periods `7d`,
 *   `30d`, `month`, `last-month` and a custom range; `kind: 'visitor-figures'`,
 *   `kind: 'cohort'`, `kind: 'funnel'`, `kind: 'insights'`.
 */
export const DESCRIPTOR_VERSION = 2;

/** Whether a stored binding was written for a newer build than this one. */
export function descriptorTooNew(binding: unknown): boolean {
  if (binding === null || typeof binding !== 'object') return false;
  const v = (binding as { v?: unknown }).v;
  return typeof v === 'number' && Number.isInteger(v) && v > DESCRIPTOR_VERSION;
}

export const queryDescriptorSchema = z.object({
  /**
   * The descriptor's version (`DESCRIPTOR_VERSION`): what a reader must know
   * to read it right. Absent is 1. A writer that uses a newer word stamps it,
   * so an older build shows "Update to see this figure" instead of a figure
   * read without the word it does not know.
   */
  v: z.number().int().min(1).max(99).optional(),
  kind: z.enum(['table-query', 'capacity-counts', 'team-figures', 'booking-occupancy', 'calendar-connections', 'leave-figures', 'desk-figures', 'visitor-figures', 'cohort', 'funnel', 'insights']).default('table-query'),
  connectionId: z.string(), // adminium_connections.id
  source: z.object({
    /**
     * `name` is a table of this add-on, one the app names (`addOns`), read as
     * the reader's own grants on it allow. Resolved when read, so a card works
     * from the moment the add-on is there, and says so while it is not.
     */
    addOn: z.string().regex(/^[a-z][a-z0-9-]{1,79}$/).optional(),
    schema: z.string().optional(), // pg schema; omitted for MySQL/SQLite
    name: z.string(),
    type: z.enum(['table', 'view']).default('table'),
  }),
  shape: dataShapeSchema, // requested output shape
  select: z.array(z.string()).optional(), // column names; record-list/record only
  /**
   * `alias:fkColumn[.fkColumn…].targetColumn` — one column of a table reached
   * through foreign keys, projected onto each row under `alias`. `record-list`
   * only. The same grammar, resolver, per-table read check and masking as the
   * CRUD read's `lookup=` param: a calendar can title an appointment with the
   * patient's name without the page authoring a join.
   */
  lookups: z.array(z.string()).max(4).optional(),
  /**
   * Staff columns of the rows listed (a deal's owner): the answer carries
   * `people`, each id those rows hold with the name its person goes by in
   * Adminium. `record-list` only. A name is answered to a signed-in person
   * and never to an API key, and only for somebody the people list would
   * name (here, or the sample's): any other id is left out of `people`.
   */
  people: z.array(z.string().min(1).max(128)).min(1).max(4).optional(),
  /**
   * `alias:column` — whole days from a date or time column to today, on the
   * venue's calendar and by the server's clock, put on each row under
   * `alias` ("days in the stage"). `record-list` only. A row with no date
   * has none; a date still to come counts 0.
   */
  daysSince: z.array(z.string().regex(/^[a-z][a-z0-9_]{0,62}:[A-Za-z_][A-Za-z0-9_]{0,127}$/)).min(1).max(2).optional(),
  aggregations: z.array(aggregationSchema).max(8).optional(),
  /**
   * A group keyed by a staff column is called by the person's name without
   * asking, on the rule `people` states; somebody that rule does not name is
   * called "Unnamed person" in the reader's language, never by their id.
   */
  groupBy: z.array(z.string()).max(2).optional(),
  /**
   * `fkColumn.labelColumn` — what a group keyed by a foreign key is called:
   * a column of the row it points at (`clinician_id.short_name`), read with
   * the same per-table read check and masking as `lookups`. A group keyed by
   * a choice column is called by its labels without asking.
   */
  groupLabel: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*$/).optional(),
  bucket: z
    .object({
      // time bucketing (mutually additive with groupBy)
      column: z.string(),
      unit: bucketUnitSchema,
    })
    .optional(),
  filters: z.array(filterNodeSchema).max(16).optional(),
  window: z
    .object({
      // rolling window + prior-period comparison
      column: z.string(),
      last: z.number().int().min(1),
      unit: bucketUnitSchema,
      compareToPrior: z.boolean().default(false), // fills MetricDelta.prior / Timeseries.compare
      /**
       * What the figure is held against: `prior`, the span just before (what
       * `compareToPrior` asks), or `year`, the same span a year back. Set, it
       * wins over `compareToPrior`. A `year` needs the descriptor's `v: 2`.
       */
      compare: z.enum(['prior', 'year']).optional(),
      /**
       * Follow the page's "compare with" control: a param holding `prior`,
       * `year` or `none` replaces `compare` (and `compareToPrior`). Needs `v: 2`.
       */
      compareParam: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_.]{0,63}$/).optional(),
      /**
       * Whole periods on the venue's clock instead of a span ending now:
       * `{ last: 1, unit: 'day', calendar: true }` is today from the venue's
       * midnight, and `offset: 1` moves it back one period — yesterday.
       */
      calendar: z.boolean().optional(),
      offset: z.number().int().min(0).max(400).optional(),
      /**
       * Follow the page's period control: a param holding a period replaces
       * `last`/`unit`/`offset` with that calendar window on the venue's clock,
       * and a period longer than a day turns hour buckets into days. The
       * periods: `today`, `yesterday`, `week` (from Monday), a `YYYY-MM-DD`
       * day, and, with `v: 2`, `7d` and `30d` (ending today), `month` (this
       * month to today), `last-month` and `YYYY-MM-DD..YYYY-MM-DD` (both days
       * in, at most 400). Never a day still to come.
       */
      param: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_.]{0,63}$/).optional(),
      /**
       * Reach forward instead of back: from the start of the current period on
       * the venue's clock, with NO end — `{ ahead: true, last: 1, unit: 'day' }`
       * is every row dated today or later (invoices not yet due, proposals
       * still in date). Always a calendar window. It has no end on purpose: a
       * bounded "next n periods" would silently drop a row dated past it, so
       * `last` must stay 1 and `offset`, `compareToPrior` and `param` are
       * refused rather than read one of two ways.
       */
      ahead: z.boolean().optional(),
    })
    .optional(),
  orderBy: z
    .array(z.object({ column: z.string(), dir: z.enum(['asc', 'desc']) }))
    .max(3)
    .optional(),
  limit: z.number().int().min(1).max(1000).optional(),
  cursor: z.string().optional(), // keyset pagination for record-list
  /** `kind: 'capacity-counts'` only (and required there): which limit, which pools. */
  capacity: capacityCountsSchema.optional(),
  /** A `record-list` only: what a table's limit has taken from each row listed. */
  counts: countsJoinSchema.optional(),
  /** `kind: 'booking-occupancy'` only: which days, and which states count. */
  occupancy: bookingOccupancySchema.optional(),
  /** `kind: 'leave-figures'` only (and required there): which figure. */
  leave: leaveFiguresSchema.optional(),
  /** `kind: 'desk-figures'` only (and required there): which figure. */
  desk: deskFiguresSchema.optional(),
  /**
   * `kind: 'team-figures'` — figures of a WHOLE team: what every person owns
   * of a table, added up, with a target from a second table and the cover of
   * it. `source` is the table of the rows (the deals); `owner` its staff
   * column that says whose a row is.
   *
   * EACH FIGURE IS WHOLE OR LEFT OUT. It is answered only to a person no row
   * limit holds on `source` and on the target's table, whose roles read both
   * and show every column named. Anybody else is refused
   * (`403 TEAM_FIGURE_WHOLE_ONLY`) and the card says the figure is the whole
   * team's and is not shown to them: never a figure of the rows they do reach
   * under the team's heading, and never a zero.
   *
   *
   * Its parts are checked by the server (`widget-data/team-figures.ts`), not here: a browser only passes it on.
   *
   * - `figures` (one to four): a count of the rows, or a sum of a number
   *   column, of the rows that pass its `where` (a column holds one of some
   *   values; three at most) and, with `thisYear`, whose date column falls in
   *   the year it is now on the venue's calendar;
   * - `target`: a table with a staff column, a number column and, when it
   *   keeps a target a year, its year column: this year's are read;
   * - `cover`: the figures added up and measured against the target
   *   (0.53 for 53 %); answered only where there is a target above zero.
   *
   * Answered as `single-metric` (one figure over the whole team: `metric` is a
   * figure's key, `target` or `cover`; `cover` when there is one, else the
   * first figure) or `record-list` (a line a person: `name`, each figure by
   * its key, `target` and `cover`, with the team's own line under `totals`).
   */
  team: z.record(z.string(), z.unknown()).optional(),
  /**
   * `kind: 'visitor-figures'` — what strangers saw, as a card: views, views a
   * day, the most seen things of one kind, where visitors came from, or the
   * four visitor tiles as one card. Answered from the visitor counts to a
   * holder of `system:analytics:view`, never compiled against a source:
   * `connectionId` names whose venue clock the period is read on, and
   * `source` is not read. Needs `v: 2`.
   *
   * Its parts are checked by the server (`widget-data/visitor-figures.ts`), not here: a browser only passes it on.
   *
   * - `figure`: `views` (`single-metric` or `metric+delta`), `series`
   *   (`timeseries`), `tops` (`categorical`, of one kind), `breakdown`
   *   (`categorical`, of one `dim`), `tiles` (`record`: `views`, `visitors`,
   *   `formsSent`, `productViews`);
   * - `kinds`, `installId`, `thing`, `place`: which counts (pages and site
   *   pages when no kind is named);
   * - `period` (a period of the page grammar; `30d` when absent) or `param`
   *   (the page's period control); `compare` or `compareParam`.
   */
  visitors: z.record(z.string(), z.unknown()).optional(),
  /**
   * `kind: 'cohort'` — who comes back: the rows of `source` (customers, say)
   * grouped by the week or month of their first date, and in each later
   * period the share of them (or how many) with a row in a return table
   * (orders) that links to them. Answered as a `matrix` (`rowKeys` the
   * cohorts' first days, `colKeys` `M0…`/`W0…`, `null` where a period has
   * not come yet). Needs `v: 2`.
   *
   * Its parts are checked by the server (`widget-data/cohorts.ts`), not here: a browser only passes it on.
   *
   * - `first`: the date column of `source` a row's cohort is read from;
   * - `returns`: `{ table, link, date }` — the return table, its column that
   *   links to `source`, and its date column;
   * - `unit`: `week` or `month` (`month` when absent); `periods`: 2–12 (12);
   * - `value`: `percent` (of the cohort, the default) or `count`.
   */
  cohort: z.record(z.string(), z.unknown()).optional(),
  /**
   * `kind: 'funnel'` — how far rows get: one step after another, each the
   * rows of `source` that reached it. Answered as `categorical` (an item a
   * step, `total` the first step's). Needs `v: 2`.
   *
   * Its parts are checked by the server (`widget-data/funnels.ts`), not here: a browser only passes it on.
   *
   * - `stages: { column, steps? }` — a choice column's values in order (the
   *   column's own order when `steps` is absent); a row at a later step counts
   *   at every one before it; or
   * - `dates` — 2–6 date columns in order; a row reached a step when that
   *   column and every one before it are filled;
   * - `period` (a period of the page grammar) or `param` (the page's period
   *   control), read on the date column `on` (in dates mode the first step's
   *   when absent).
   */
  funnel: z.record(z.string(), z.unknown()).optional(),
  /**
   * `kind: 'insights'` — the board's figures that moved most (the Insights
   * card): `{ page }`, the board's id. The nightly job picks the lines; each
   * is read again, as the person looking, when shown, and a figure they may
   * not read is left out. Answered as a `record-list` of `{ id, icon, tone,
   * tag, title, score }`; `connectionId` and `source` are not read.
   *
   * Its parts are checked by the server (`widget-data/insights.ts`), not here: a browser only passes it on.
   */
  insights: z.record(z.string(), z.unknown()).optional(),
});

export type QueryDescriptor = z.infer<typeof queryDescriptorSchema>;
export type Aggregation = z.infer<typeof aggregationSchema>;
export type QueryFilter = z.infer<typeof filterSchema>;
export type QueryFilterGroup = z.infer<typeof filterGroupSchema>;
export type QueryFilterNode = z.infer<typeof filterNodeSchema>;
export type BucketUnit = z.infer<typeof bucketUnitSchema>;
export type CapacityCountsAsk = z.infer<typeof capacityCountsSchema>;
export type CountsJoin = z.infer<typeof countsJoinSchema>;
export type LeaveFiguresAsk = z.infer<typeof leaveFiguresSchema>;
export type DeskFiguresAsk = z.infer<typeof deskFiguresSchema>;
