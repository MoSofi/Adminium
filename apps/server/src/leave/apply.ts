// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What a replay's answer does to the kept rows, inside the save's transaction
 * under the person's lock: only the rows that differ are written, each post is
 * read first by its key, and the totals are settled with the cap as a backstop.
 */
import { leaveCore as core, type LeaveKeptKey } from '@adminium/manifest';

import type { TableLeaveRule } from '../connections/effective-schema.js';
import { AppError } from '../errors.js';
import type { ClimbStart } from '../crud/climb.js';
import { tableRulesFor } from '../crud/column-rules.js';
import type { WriteTarget } from '../crud/write-context.js';
import { countFactsOf, lotsToOpen, presetFor, type LeavePolicy, type LeaveSetup, type LeaveTypeFacts } from './facts.js';
import type { KeptRows } from './rows.js';
import { replayDays, replayLots } from './replay-input.js';
import type { LeaveSettle } from './types.js';

export interface ApplyContext {
  target: WriteTarget;
  rule: TableLeaveRule;
  kept: KeptRows;
  setup: LeaveSetup;
  personId: string;
  userId: string | null;
  type: LeaveTypeFacts;
  policy: LeavePolicy | null;
  today: string;
  /** The write's moment, as stored on what it posts. */
  at: string;
  settle: LeaveSettle;
}

const BALANCE_FIGURES = ['granted', 'carried', 'lapsed', 'pending', 'left'] as const;

/** The year's summary row, made once. */
async function balanceOf(ctx: ApplyContext, year: number): Promise<string> {
  const held = await ctx.kept.balance(ctx.personId, ctx.type.id, year);
  if (held !== null) return String(held['id']);
  const made = await ctx.kept.insert('balances', { employee_id: ctx.personId, person_user_id: ctx.userId, leave_type_id: ctx.type.id, year, granted: 0, carried: 0, lapsed: 0, pending: 0, left: 0 });
  return String(made['id']);
}

export async function postLot(ctx: ApplyContext, lot: { postKey: string; tier: string | null; year: number; from: string; date: string | null; amount: number; earn?: unknown; reason: string; balanceYear?: number | undefined; runLineId?: string | undefined }): Promise<string> {
  const held = await ctx.kept.byPostKey('lots', lot.postKey);
  if (held !== null) return String(held['id']);
  const balanceId = await balanceOf(ctx, lot.balanceYear ?? lot.year);
  const made = await ctx.kept.insert('lots', {
    employee_id: ctx.personId,
    person_user_id: ctx.userId,
    leave_type_id: ctx.type.id,
    balance_id: balanceId,
    tier: lot.tier,
    source_year: lot.year,
    usable_from: lot.from,
    expires_on: lot.date,
    state: 'open',
    amount: lot.amount,
    used: 0,
    moved: 0,
    left: lot.amount,
    earn: lot.earn ?? null,
    post_key: lot.postKey,
  });
  const id = String(made['id']);
  await postEntry(ctx, { lotId: id, kind: lot.postKey.split(':')[0] ?? 'grant', inUnits: lot.amount, outUnits: 0, reason: lot.reason, postKey: `in:${lot.postKey}`, runLineId: lot.runLineId });
  return id;
}

export async function postEntry(ctx: ApplyContext, entry: { lotId: string; kind: string; inUnits: number; outUnits: number; reason: string; postKey: string; runLineId?: string | undefined }): Promise<void> {
  if ((await ctx.kept.byPostKey('entries', entry.postKey)) !== null) return;
  await ctx.kept.insert('entries', { lot_id: entry.lotId, employee_id: ctx.personId, person_user_id: ctx.userId, kind: entry.kind, in_units: entry.inUnits, out_units: entry.outUnits, reason: entry.reason, post_key: entry.postKey, ...(entry.runLineId === undefined ? {} : { run_line_id: entry.runLineId }), at: ctx.at });
}

/** A year's lots, posted the first time a save needs them. Only a save opens a year. */
export async function openYears(ctx: ApplyContext, years: readonly number[]): Promise<void> {
  if (!ctx.type.isBalance) return;
  const held = await ctx.kept.lots(ctx.personId, ctx.type.id);
  for (const year of years) {
    if (held.some((lot) => (lot.sourceYear || core.yearOf(lot.from)) === year && lot.postKey.startsWith('grant:'))) continue;
    for (const lot of lotsToOpen(ctx.setup, ctx.personId, ctx.type, year)) {
      await postLot(ctx, { postKey: lot.postKey, tier: lot.tier, year, from: lot.usableFrom, date: lot.expiresOn, amount: lot.amount, earn: lot.earn ?? null, reason: lot.rule });
    }
    await writeHolidayRows(ctx, year);
  }
}

/** Whether a public holiday on this day comes out of this person's allowance of this type, as their holiday rows say. */
export function holidayInAllowance(setup: LeaveSetup, personId: string, type: LeaveTypeFacts, day: string): boolean {
  if (type.code !== 'annual') return false;
  const preset = presetFor(setup, personId);
  if (preset === null) return false;
  const facts = countFactsOf(setup, personId);
  const term = core.termOn(facts.terms, day);
  if (term === undefined || facts.holidays[day]?.kind !== 'holiday') return false;
  const share = (setup.terms.get(personId) ?? []).find((one) => one.from === term.from)?.share ?? 1000;
  return preset.holidaysWithin(share);
}

/**
 * The person's public-holiday rows for a year, made to say what the calendar
 * and their terms say now. Level-based, so running it again changes nothing. A
 * holiday landing on booked leave takes the slot and hands that day back; it
 * never lands on a sick day, which stays what it is. Answers whether anything
 * changed; the caller replays.
 */
async function writeHolidayRows(ctx: ApplyContext, year: number, lastDay: string | null = null): Promise<boolean> {
  if (ctx.type.code !== 'annual') return false;
  const preset = presetFor(ctx.setup, ctx.personId);
  if (preset === null) return false;
  const shares = ctx.setup.terms.get(ctx.personId) ?? [];
  const wanted = core.holidaysWithin(countFactsOf(ctx.setup, ctx.personId), year, (term) => preset.holidaysWithin(shares.find((one) => one.from === term.from)?.share ?? 1000), lastDay);
  if (wanted === null) return false;
  const slot = (day: string, part: string): string => `${day}\u0000${part}`;
  const stored = await ctx.kept.days(ctx.personId);
  const standing = stored.filter((row) => row.kind === 'holiday' && row.live && core.yearOf(row.day) === year);
  const want = new Map(wanted.map((one) => [slot(one.day, one.part), one]));
  let changed = false;
  for (const row of standing) {
    const next = want.get(slot(row.day, row.part));
    if (next === undefined) {
      await ctx.kept.update('leaveDays', row.id, { live: null, state: 'released' });
      changed = true;
    } else if (next.units !== row.units) {
      await ctx.kept.update('leaveDays', row.id, { units: next.units });
      changed = true;
    }
  }
  const have = new Set(standing.map((row) => slot(row.day, row.part)));
  const live = ctx.kept.table('leaveDays').columns.get('live')?.logicalType === 'boolean' ? true : 1;
  for (const one of wanted) {
    if (have.has(slot(one.day, one.part))) continue;
    const held = stored.find((row) => row.live && row.kind !== 'holiday' && row.day === one.day && row.part === one.part);
    if (held !== undefined) {
      if (ctx.setup.types.get(held.typeId)?.code === 'sick') continue;
      // The slot goes first, in its own statement: Postgres checks the key per statement.
      await ctx.kept.update('leaveDays', held.id, { live: null, state: 'displaced', returned_at: ctx.at });
    }
    await ctx.kept.insert('leaveDays', { request_id: null, employee_id: ctx.personId, person_user_id: ctx.userId, leave_type_id: ctx.type.id, day: one.day, part: one.part, units: one.units, live, state: 'approved', returned_at: null, kind: 'holiday' });
    changed = true;
  }
  return changed;
}

/** The holiday rows of a year brought up to date, and what they charge with them. */
export async function syncHolidayRows(ctx: ApplyContext, year: number, lastDay: string | null = null): Promise<boolean> {
  const changed = await writeHolidayRows(ctx, year, lastDay);
  if (changed) await applyReplay(ctx, { mode: 'absorb' });
  return changed;
}

/** Where days handed back after their date go: the end of this leave year, or the next if that leaves too little time to take them. */
function restoredUntil(ctx: ApplyContext): string {
  const end = core.yearEnd(core.yearOf(ctx.today));
  return core.daysBetween(ctx.today, end) >= (ctx.policy?.minNoticeDays ?? 90) ? end : core.yearEnd(core.yearOf(ctx.today) + 1);
}

/** Replay the person's days against their lots, and write what differs. */
export async function applyReplay(ctx: ApplyContext, opts: { mode: core.ReplayMode; fresh?: ReadonlySet<string> | undefined; touched?: Iterable<string> | undefined }): Promise<core.ReplayResult> {
  const { kept } = ctx;
  const lotRows = await kept.lots(ctx.personId, ctx.type.id);
  const entries = await kept.entries(lotRows.map((lot) => lot.id));
  const dayRows = (await kept.days(ctx.personId)).filter((row) => row.typeId === ctx.type.id);
  const result = core.replayLeave({ lots: replayLots(lotRows, entries), days: replayDays(dayRows), mode: opts.mode, fresh: opts.fresh });
  if (!result.ok) throw new AppError(422, 'LEAVE_SHORT', 'You do not have enough days left for this.', { shortBy: result.shortBy });

  // What nobody could refuse sits on its year's overdraft lot, whose amount is exactly what it lends: `cap` stays a true backstop.
  const real = new Map<string, string>();
  for (const use of result.overdraft) {
    if (use.lotId.startsWith('overdraft:')) {
      const id = await postLot(ctx, { postKey: `overdraft:${ctx.personId}:${ctx.type.id}:${String(use.year)}`, tier: 'overdraft', year: use.year, from: core.yearStart(use.year), date: core.yearEnd(use.year), amount: use.units, reason: 'Short of days' });
      real.set(use.lotId, id);
      await kept.update('lots', id, { amount: use.units });
    } else {
      await kept.update('lots', use.lotId, { amount: use.units });
    }
  }
  const lending = new Set(result.overdraft.map((use) => real.get(use.lotId) ?? use.lotId));
  for (const lot of lotRows) if (lot.postKey.startsWith('overdraft:') && !lending.has(lot.id) && lot.amount !== 0) await kept.update('lots', lot.id, { amount: 0 });

  // The charges, by day and lot.
  const stored = await kept.charges(dayRows.map((row) => row.id));
  const next = result.charges.map((charge) => ({ ...charge, lotId: real.get(charge.lotId) ?? charge.lotId }));
  const diff = core.diffCharges(stored, next);
  await kept.remove('charges', diff.remove);
  for (const change of diff.change) await kept.update('charges', change.id, { units: change.units });
  for (const add of diff.add) await kept.insert('charges', { day_id: add.dayId, lot_id: add.lotId, person_user_id: ctx.userId, units: add.units });

  // What a sealed lot gives back or takes back, once each.
  // Lots a run posted to before this replay have totals to add up too.
  const touched = new Set([...stored.map((one) => one.lotId), ...next.map((one) => one.lotId), ...(opts.touched ?? [])]);
  for (const post of result.corrections) {
    await postEntry(ctx, { lotId: post.lotId, kind: 'lapse-fix', inUnits: 0, outUnits: -post.units, reason: 'A day recorded late took back what had lapsed', postKey: post.postKey });
    touched.add(post.lotId);
  }
  for (const post of result.restores) {
    await postEntry(ctx, { lotId: post.lotId, kind: 'restore-out', inUnits: 0, outUnits: post.units, reason: 'Days handed back after their date', postKey: `out:${post.postKey}` });
    touched.add(post.lotId);
    touched.add(await postLot(ctx, { postKey: post.postKey, tier: null, year: core.yearOf(ctx.today), from: ctx.today, date: restoredUntil(ctx), amount: post.units, reason: 'Days handed back after their date' }));
  }

  const startsOf = (key: LeaveKeptKey, keys: readonly string[]): ClimbStart[] => {
    const table = kept.table(key);
    return (tableRulesFor({ view: ctx.target.view, table })?.rollupsInto ?? []).map((rollup) => ({ rollup, keys }));
  };
  const lotIds = [...touched].filter((id) => !id.startsWith('overdraft:'));
  if (lotIds.length > 0) await ctx.settle([...startsOf('charges', lotIds), ...startsOf('entries', lotIds)]);
  await writeBalances(ctx);
  return result;
}

/** The year summaries, from the same one read everybody else gets. A column the app keeps as a total is the settle's. */
async function writeBalances(ctx: ApplyContext): Promise<void> {
  const { kept } = ctx;
  const lots = await kept.lots(ctx.personId, ctx.type.id);
  const entries = await kept.entries(lots.map((lot) => lot.id));
  const days = (await kept.days(ctx.personId)).filter((row) => row.typeId === ctx.type.id);
  const state = core.leaveState({ lots: replayLots(lots, entries), days: replayDays(days), today: ctx.today });
  const table = kept.table('balances');
  const ours = BALANCE_FIGURES.filter((name) => table.table.columns.find((column) => column.name === name)?.rollup === undefined);
  for (const year of state.years) {
    const id = await balanceOf(ctx, year.year);
    const figures: Record<string, number> = { granted: year.granted + year.restored, carried: year.carried, lapsed: year.lapsed, pending: year.pending, left: year.left };
    await kept.update('balances', id, Object.fromEntries(ours.map((name) => [name, figures[name]])));
  }
}
