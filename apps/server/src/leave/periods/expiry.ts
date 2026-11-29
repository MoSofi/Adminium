// SPDX-License-Identifier: AGPL-3.0-only
/**
 * EXPIRY NOTICES: the yearly one, with its two figures, and a fresh one for
 * held days. Each is written in one transaction under the person's lock: read
 * first by its key, the row kept with the words as sent, the mail queued with
 * those words, and the outbox row's id stored. Whether it reached the person is
 * read from that outbox row each time the gate asks, never kept here.
 */
import { leaveCore as core } from '@adminium/manifest';

import type { Row } from '../../crud/mask.js';
import { instantOf } from '../../crud/states.js';
import { expiryWordsFor, type ExpiryWords } from '../expiry-words.js';
import { policyOn, presetFor, type LeaveTypeFacts } from '../facts.js';
import { closeLotsOf } from './lots.js';
import type { RunPerson } from './types.js';

/** One notice row per person, type, year, kind and generation. */
export const expiryPostKey = (personId: string, typeId: string, year: number, kind: string, generation: number): string => `expiry:${personId}:${typeId}:${String(year)}:${kind}:${String(generation)}`;

export interface WrittenNotice {
  row: Row;
  /** What to run once the transaction commits. */
  after: (() => void)[];
  /** Whether this call made it; false is the one already there. */
  made: boolean;
}

/** The person's words, in their language. */
export async function wordsOf(ctx: Pick<RunPerson, 'deps' | 'person'>): Promise<ExpiryWords> {
  return (await ctx.deps.wordsFor?.(ctx.person.userId)) ?? expiryWordsFor('en_US');
}

type NoticeCtx = Pick<RunPerson, 'db' | 'target' | 'kept' | 'person' | 'deps' | 'at'>;

/** Writes one notice and queues its mail, on the caller's transaction under the person's lock. */
export async function writeExpiryNotice(ctx: NoticeCtx, notice: { typeId: string; year: number; kind: 'yearly' | 'fresh'; generation: number; atRisk: number; carryUnits: number; carryUntil: string | null; text: string; language: string }): Promise<WrittenNotice> {
  const postKey = expiryPostKey(ctx.person.id, notice.typeId, notice.year, notice.kind, notice.generation);
  const held = await ctx.kept.byPostKey('expiry', postKey);
  if (held !== null) return { row: held, after: [], made: false };
  const row = await ctx.kept.insert('expiry', {
    employee_id: ctx.person.id,
    person_user_id: ctx.person.userId,
    leave_type_id: notice.typeId,
    source_year: notice.year,
    kind: notice.kind,
    generation: notice.generation,
    at_risk: notice.atRisk,
    carry_units: notice.carryUnits,
    carry_until: notice.carryUntil,
    text: notice.text,
    language: notice.language,
    post_key: postKey,
  });
  const connectionId = ctx.target.connectionId;
  const appKey = ctx.deps.queueIn === undefined ? null : ((await ctx.deps.appKeyOf?.(connectionId, ctx.target.table.id)) ?? null);
  // With no mail to send it as, the notice is kept unsent: HR sends it again once mail is set up, and only then does it count.
  if (appKey === null || ctx.deps.queueIn === undefined) return { row, after: [], made: true };
  const person = /^\d+$/.test(ctx.person.id) ? Number(ctx.person.id) : ctx.person.id;
  const queued = await ctx.deps.queueIn(ctx.db, { connectionId, appKey, kind: 'leave-expiry', table: ctx.kept.table('expiry'), row, repeatBy: 'id', person, override: { body: notice.text } });
  if (queued === null) return { row, after: [], made: true };
  const id = String(row['id']);
  await ctx.kept.update('expiry', id, { outbox_id: queued.id, sent_at: ctx.at });
  return { row: { ...row, outbox_id: queued.id, sent_at: ctx.at }, after: [queued.settle], made: true };
}

const minNoticeOf = (ctx: RunPerson, day: string): number => policyOn(ctx.setup, ctx.person.id, day)?.minNoticeDays ?? presetFor(ctx.setup, ctx.person.id)?.minNoticeDays ?? 90;

/** How long before the last day a timely notice could go that the daily job sends the yearly one: time to send a second while it is still timely. */
export const YEARLY_NOTICE_LEAD_DAYS = 30;

/** Whether the daily job sends this year's yearly notice today: from the lead before the notice period, to the year's end. */
export function yearlyNoticeDue(ctx: RunPerson, year: number): boolean {
  const end = core.yearEnd(year);
  return ctx.today <= end && ctx.today >= core.addDays(end, -(minNoticeOf(ctx, end) + YEARLY_NOTICE_LEAD_DAYS));
}
const nextGeneration = (rows: readonly Row[]): number => rows.reduce((top, row) => Math.max(top, Number(row['generation'] ?? 0)), 0) + 1;

/**
 * The yearly notice of one type: what may lapse at year end and what carries,
 * both from the person's days as they stand. A second notice goes only when
 * the figures have grown, and only while it would still be in good time: a
 * late one would take the place of the timely one before it.
 */
export async function yearlyNotice(ctx: RunPerson, type: LeaveTypeFacts, year: number): Promise<WrittenNotice | null> {
  const end = core.yearEnd(year);
  const lots = await closeLotsOf(ctx, type, await ctx.kept.days(ctx.person.id), year);
  const own = lots.filter((lot) => lot.state === 'open' && lot.kind !== 'carry' && lot.kind !== 'overdraft' && lot.date !== null && core.yearOf(lot.date) === year);
  const left = own.reduce((sum, lot) => sum + Math.max(lot.left, 0), 0);
  if (left <= 0) return null;
  const rule = presetFor(ctx.setup, ctx.person.id)?.carry ?? null;
  const carry = rule === null ? 0 : rule.units === null ? left : Math.min(left, rule.units);
  const carryUntil = carry > 0 && rule !== null ? `${String(year + 1)}-${rule.until}` : null;
  const atRisk = left - carry;
  const rows = await ctx.kept.expiryOf(ctx.person.id, type.id, year);
  const last = rows.filter((row) => row['kind'] === 'yearly').at(-1);
  if (last !== undefined) {
    const covered = Number(last['at_risk'] ?? 0) >= atRisk && Number(last['carry_units'] ?? 0) >= carry;
    if (covered || ctx.today > core.addDays(end, -minNoticeOf(ctx, end))) return null;
  }
  const words = await wordsOf(ctx);
  const text = words.yearly({ year, left, carry, atRisk, carryUntil, yearEnd: end });
  return writeExpiryNotice(ctx, { typeId: type.id, year, kind: 'yearly', generation: nextGeneration(rows), atRisk, carryUnits: carry, carryUntil, text, language: words.language });
}

/**
 * The year whose close holds a lot, and so whose notices it is read with: a
 * carried lot's own year (the carry date is that close's second stage), any
 * other by the day it expires. A leave year from June or September posts its
 * first lot in one calendar year and expires with the next one's close.
 */
export const closeYearOf = (lot: { kind: string; sourceYear: number; date: string | null }): number => (lot.kind === 'carry' || lot.date === null ? lot.sourceYear : core.yearOf(lot.date));

/**
 * A fresh notice for days the gate held: they may lapse only once it has had
 * the policy's notice period, and for no more than it says. One a day: asking
 * again the same day answers the one already sent.
 */
export async function freshNotice(ctx: RunPerson, type: LeaveTypeFacts, year: number): Promise<{ notice: WrittenNotice; takeBy: string } | null> {
  const lots = await closeLotsOf(ctx, type, await ctx.kept.days(ctx.person.id));
  const held = lots.filter((lot) => lot.state === 'held' && lot.left > 0 && closeYearOf(lot) === year);
  const left = held.reduce((sum, lot) => sum + lot.left, 0);
  if (left <= 0) return null;
  const takeBy = core.addDays(ctx.today, minNoticeOf(ctx, ctx.today));
  const rows = await ctx.kept.expiryOf(ctx.person.id, type.id, year);
  const last = rows.filter((row) => row['kind'] === 'fresh').at(-1);
  const zone = (ctx.person.locationId === null ? undefined : ctx.setup.zones.get(ctx.person.locationId)) ?? 'UTC';
  const written = instantOf(last?.['sent_at']);
  if (last !== undefined && written !== null && core.dayInZone(written, zone) === ctx.today) return { notice: { row: last, after: [], made: false }, takeBy };
  const words = await wordsOf(ctx);
  const text = words.fresh({ year, left, takeBy });
  return { notice: await writeExpiryNotice(ctx, { typeId: type.id, year, kind: 'fresh', generation: nextGeneration(rows), atRisk: left, carryUnits: 0, carryUntil: null, text, language: words.language }), takeBy };
}
