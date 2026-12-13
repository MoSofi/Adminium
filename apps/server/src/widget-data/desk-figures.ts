// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A `desk-figures` binding: the Support Overview's cards, answered from a
 * desk's rows by the same functions as its Reports (`desk/figures.ts`).
 *
 * WHOLE OR REFUSED, decided before a figure is worked out: the reader must
 * hold the desk's reports right and reach every ticket (a lead who holds
 * every team does). Anybody else is refused (`403 TEAM_FIGURE_WHOLE_ONLY`),
 * never told the part they reach under the desk's heading. No figure names
 * or ranks a person: the per-person split is Reports' alone.
 *
 * Every label the answer carries is a word in the reader's language
 * (`email:deskFigures`).
 */
import type { Dialect } from '@adminium/engine';
import type { QueryDescriptor } from '@adminium/engine/config';
import { deskCore } from '@adminium/manifest';
import type { MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { TableDeskRule } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { RowLimitContext } from '../crud/row-limit.js';
import { rowTestOf } from '../crud/row-limit-context.js';
import { deskFacts, deskTopicNames, reachesEveryTicket, type DeskFactsPlace } from '../desk/figures.js';
import { calendarOf, readRounds, type DeskClockPlace } from '../desk/clocks.js';
import { DESK_DONE_STATES, readDeskQueue } from '../desk/queue.js';
import { readInstant } from '../crud/moments.js';
import { createMailboxStore } from '../email/mailbox/store.js';
import { mailboxView } from '../email/mailbox/service.js';
import { ValidationFailedError } from '../errors.js';
import type { ColumnMeta } from './shapers.js';
import { WholeOnlyError } from './team-figures.js';

type Figure = NonNullable<QueryDescriptor['desk']>['figure'];

/** The shape each figure is answered in; `tiles` may also be one tile. */
const SHAPES: Readonly<Record<Figure, readonly QueryDescriptor['shape'][]>> = {
  tiles: ['record', 'single-metric'],
  weeks: ['multi-timeseries'],
  topics: ['categorical'],
  'needs-you': ['record-list'],
};

const TILES = ['open', 'atRisk', 'missed', 'created', 'solved', 'firstReplyMedian', 'targetsMet', 'rating'] as const;
type Tile = (typeof TILES)[number];

const DAY = 86_400_000;

/** The key a desk's mailboxes are read under: a mailbox whose reader is this feeds the desk. */
export const deskReaderKey = (connectionId: string, ticketTable: string): string => `desk:${connectionId}:${ticketTable}`;

/** A mailbox that is not bringing mail in, as Needs you lists it. */
const STOPPED = new Set(['off', 'needs-person', 'failing', 'held-back']);

export type DeskNeedsYouLine =
  | { kind: 'at-risk'; id: string; code: string | null; subject: string | null; dueAt: string | null }
  | { kind: 'privacy'; id: string; code: string | null; subject: string | null; dueAt: string | null }
  | { kind: 'mailbox'; id: string; address: string; health: string }
  | { kind: 'held'; count: number }
  | { kind: 'unstarted'; count: number };

/** A confirmed request nobody has started this long after it came in is listed: before that, the desk's routing may still take it. */
export const DESK_UNSTARTED_AFTER_MS = 10 * 60 * 1000;

export type ShapedDeskFigures =
  | { shape: 'single-metric'; value: number | null; asOf: string }
  | { shape: 'record'; row: Record<Tile, number | null>; columns: ColumnMeta[]; asOf: string; days: number }
  | { shape: 'multi-timeseries'; series: { key: 'created' | 'solved'; label: string; points: { t: string; v: number }[] }[]; asOf: string }
  | { shape: 'categorical'; items: { key: string; label: string; value: number }[]; total: number; asOf: string; days: number }
  | { shape: 'record-list'; rows: DeskNeedsYouLine[]; columns: ColumnMeta[]; total: number; badge: number; asOf: string };

/** Each Needs you line's word. */
const NEEDS_YOU_WORDS: Readonly<Record<DeskNeedsYouLine['kind'], string>> = { 'at-risk': 'atRisk', privacy: 'privacy', mailbox: 'mailbox', held: 'held', unstarted: 'unstarted' };

const number = (name: string): ColumnMeta => ({ name, logicalType: 'decimal', nullable: true, isPrimaryKey: false });

export interface DeskFiguresInput {
  descriptor: QueryDescriptor;
  meta: MetaDb;
  connectionId: string;
  view: SnapshotView;
  table: ResolvedTable;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  reach: RowLimitContext | null;
  /** Whether the reader holds the desk's reports right. */
  holdsReports: boolean;
  now: number;
  word: (key: string) => string;
}

/** The figure a desk-figures binding asks for, answered whole or refused. */
export async function answerDeskFigures(input: DeskFiguresInput): Promise<ShapedDeskFigures> {
  const { descriptor, table } = input;
  const ask = descriptor.desk;
  const rule: TableDeskRule | undefined = table.table?.desk;
  if (ask === undefined) throw new ValidationFailedError('A `desk-figures` binding names its figure (`desk.figure`).', { kind: descriptor.kind });
  if (rule === undefined) throw new ValidationFailedError('A `desk-figures` binding reads a table carrying the desk word.', { table: table.id });
  if (!SHAPES[ask.figure].includes(descriptor.shape)) throw new ValidationFailedError(`The ${ask.figure} figure is answered as ${SHAPES[ask.figure].join(' or ')}.`, { figure: ask.figure, shape: descriptor.shape });
  if (descriptor.shape === 'single-metric' && ask.metric === undefined) throw new ValidationFailedError('One tile names its `desk.metric`.', { figure: ask.figure });

  const place: DeskFactsPlace = { db: input.db, dialect: input.dialect, table, rule, rowTest: rowTestOf(input.reach, table.id, 'read') };
  // Whole or refused, before anything is worked out.
  if (!input.holdsReports || !(await reachesEveryTicket(place))) throw new WholeOnlyError();

  const asOf = new Date(input.now).toISOString();
  const word = (key: string): string => input.word(`email:deskFigures.${key}`);
  const days = ask.days ?? 7;
  const window = { from: input.now - days * DAY, to: input.now };
  const queue = (view: string, limit: number) => readDeskQueue({ db: input.db, dialect: input.dialect, table, rule, rowTest: null, unmasked: false, userId: '', view, limit, now: input.now });

  switch (ask.figure) {
    case 'tiles': {
      const part = deskCore.reportPart(await deskFacts(place, window), window);
      const { counts } = await queue('all', 1);
      const row: Record<Tile, number | null> = {
        open: counts.all,
        atRisk: counts.at_risk,
        missed: counts.missed,
        created: part.created,
        solved: part.solved,
        firstReplyMedian: part.firstReply.medianMinutes,
        targetsMet: part.targetsMet.pct,
        rating: part.rating.pct,
      };
      if (descriptor.shape === 'single-metric') return { shape: 'single-metric', value: row[ask.metric!], asOf };
      return { shape: 'record', row, columns: TILES.map((name) => ({ ...number(name), label: word(`tiles.${name}`) })), asOf, days };
    }
    case 'weeks': {
      const weeks = deskCore.windowsBack(input.now, 8, 7);
      const facts = await deskFacts(place, { from: weeks[0]!.from, to: input.now });
      const counted = deskCore.createdAndSolved(facts, weeks);
      return {
        shape: 'multi-timeseries',
        series: (['created', 'solved'] as const).map((key) => ({ key, label: word(`weeks.${key}`), points: counted.map((week) => ({ t: new Date(week.to).toISOString(), v: week[key] })) })),
        asOf,
      };
    }
    case 'topics': {
      const names = await deskTopicNames(place);
      const facts = await deskFacts(place, window);
      const items = deskCore.byTopic(facts.tickets, window, (topic) => names.get(topic) ?? topic).map((one) => ({ key: one.topic, label: names.get(one.topic) ?? one.topic, value: one.count }));
      return { shape: 'categorical', items, total: items.reduce((sum, one) => sum + one.value, 0), asOf, days };
    }
    case 'needs-you': {
      const rows = await needsYou(input, place, rule, await queue('at_risk', 100));
      const enumLabels = Object.fromEntries(Object.entries(NEEDS_YOU_WORDS).map(([kind, key]) => [kind, word(`needsYou.${key}`)]));
      const columns: ColumnMeta[] = [{ name: 'kind', label: word('needsYou.what'), logicalType: 'varchar', nullable: false, isPrimaryKey: false, enumLabels }];
      return { shape: 'record-list', rows, columns, total: rows.length, badge: rows.length, asOf };
    }
  }
}

/**
 * What waits for the desk: the two at-risk tickets due soonest, every
 * at-risk data-protection request, each mailbox that stopped bringing mail
 * in, the mail held for a person when there is any, and the confirmed
 * requests nobody has started: no clock, nobody on them, in for more than
 * ten minutes (a guest who confirmed their address after the desk's routing
 * ran). Opening one and replying or assigning starts it as usual. By when
 * each is due, then the rest.
 */
async function needsYou(input: DeskFiguresInput, place: DeskFactsPlace, rule: TableDeskRule, atRisk: Awaited<ReturnType<typeof readDeskQueue>>): Promise<DeskNeedsYouLine[]> {
  const clockPlace: DeskClockPlace = { view: input.view, rule, db: input.db, dialect: input.dialect };
  const lines: DeskNeedsYouLine[] = [];
  const privacy: DeskNeedsYouLine[] = [];
  const calendar = (await calendarOf(clockPlace, null)).calendar;
  for (const line of atRisk.lines) {
    const id = String(line.row['id']);
    const rounds = await readRounds(clockPlace, id);
    // A data-protection request runs on the clock's own days, so no hours change its reading.
    const asked = rounds.some((round) => round.name === 'resolution' && round.state.basis === 'calendar' && deskCore.readRound(calendar, round.state, input.now).band === 'at_risk');
    const shown = { id, code: (line.row['code'] as string | null | undefined) ?? null, subject: (line.row['subject'] as string | null | undefined) ?? null, dueAt: line.dueAt };
    if (asked) privacy.push({ kind: 'privacy', ...shown });
    else if (lines.length < 2) lines.push({ kind: 'at-risk', ...shown });
  }
  const dated = [...lines, ...privacy].sort((a, b) => {
    const due = (line: DeskNeedsYouLine) => ('dueAt' in line && line.dueAt !== null ? Date.parse(line.dueAt) : Number.POSITIVE_INFINITY);
    return due(a) - due(b);
  });
  const reader = deskReaderKey(input.connectionId, place.table.id);
  const mailboxes = (await createMailboxStore(input.meta).list())
    .filter((row) => row.reader === reader)
    .map((row) => ({ row, health: mailboxView(row, true, input.now).health }))
    .filter((one) => STOPPED.has(one.health))
    .sort((a, b) => a.row.address.localeCompare(b.row.address))
    .map((one): DeskNeedsYouLine => ({ kind: 'mailbox', id: one.row.id, address: one.row.address, health: one.health }));
  const held = ((await input.db.selectFrom(rule.tables.held as never).select((eb) => eb.fn.countAll().as('n') as never).where('decided_at' as never, 'is', null as never).execute()) as Row[])[0]?.['n'];
  const count = Number(typeof held === 'bigint' ? Number(held) : (held ?? 0));
  const unstarted = await unstartedCount(input, place, rule);
  return [...dated, ...mailboxes, ...(count > 0 ? [{ kind: 'held' as const, count }] : []), ...(unstarted > 0 ? [{ kind: 'unstarted' as const, count: unstarted }] : [])];
}

/** The confirmed requests nobody has started (see {@link needsYou}). */
async function unstartedCount(input: DeskFiguresInput, place: DeskFactsPlace, rule: TableDeskRule): Promise<number> {
  const { db, dialect } = input;
  const text = (ref: string) => (dialect === 'mysql' ? sql`cast(${sql.ref(ref)} as char)` : sql`cast(${sql.ref(ref)} as text)`);
  const rows = (await db
    .selectFrom(`${place.table.id} as t` as never)
    .select(['t.created_at as created'] as never)
    .where(
      sql`t.address_state = 'confirmed' and t.assignee_id is null and t.merged_into is null and t.spam_at is null and t.unconfirmed_until is null and (t.state is null or t.state not in (${sql.join([...DESK_DONE_STATES])}))` as never,
    )
    .where(({ not, exists, selectFrom }) => not(exists(selectFrom(`${rule.tables.clocks} as c` as never).select(sql`1`.as('one') as never).where(sql`${text('c.ticket_id')} = ${text('t.id')}` as never))) as never)
    .limit(10_000)
    .execute()) as Row[];
  const before = input.now - DESK_UNSTARTED_AFTER_MS;
  return rows.filter((row) => {
    const at = readInstant(row['created']);
    return at !== null && at.getTime() <= before;
  }).length;
}

/** When a figure's answer is no longer right: a write to the tickets, their clocks, ratings or held mail. */
export function deskFigureTables(rule: TableDeskRule, ticketTable: string): string[] {
  return [ticketTable, rule.tables.clocks, rule.tables.ratings, rule.tables.held, rule.tables.topics, rule.tables.agents, rule.tables.teams, rule.tables.teamMembers];
}

