// SPDX-License-Identifier: MIT
/**
 * THE WAYS STAFF MAY RECORD MONEY BY HAND, one answer for the whole install:
 * the desk payment of a membership, a payment recorded on a record or an
 * invoice, and a refund written down as given outside.
 *
 * ── WHO SAYS ───────────────────────────────────────────────────────────────
 * An app may say which ways its business has (`payments.handWays`): a studio
 * that keeps its cash at a till of its own records none here, because a
 * system that records cash is a cash register in the eyes of some tax offices.
 * One business has one answer, so a way counts only when every installed app
 * that says anything names it; an app that says nothing takes nothing away.
 * While no app says anything, everything is as it always was, and a till
 * receipt is off until somebody who manages payments switches it on.
 * They may also switch any way off that the apps leave, never the last one.
 *
 * ── WHAT A WAY ASKS ────────────────────────────────────────────────────────
 * A till receipt needs its number: it is what leads from this record back to
 * the till. A card on the business's own terminal asks for its slip where the
 * record's own dialog always did.
 *
 * Asked again on the server for every write: a page that was open when an app
 * was installed is refused like any other.
 */
import { HAND_WAYS, type HandWay } from '@adminium/manifest';
import { manifestsRepo, paymentSettingsRepo, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import { ValidationFailedError } from '../errors.js';
import { NO_SECRETS, PRESENT } from '../privacy/sources.js';

/** The ways a membership's desk payment knows; the others belong to a record's own dialog. */
export const DESK_HAND_WAYS = ['card', 'cash', 'bank-transfer', 'till-receipt'] as const satisfies readonly HandWay[];

const DOC = 'hand-ways';
/** What somebody who manages payments switched, by way; a way not named is as it comes. */
const docSchema = z.object({ on: z.partialRecord(z.enum(HAND_WAYS), z.boolean()) }).strict();

export interface HandWayState {
  way: HandWay;
  /** Offered and taken now. */
  on: boolean;
  /** The apps that say this business does not record it, by name: only taking them off lifts it. */
  lockedBy: string[];
}

export interface HandWaysState {
  ways: HandWayState[];
  /** The apps that say which ways there are, by name. */
  saidBy: string[];
}

/** The apps on this install that say which ways their business has. */
async function declared(meta: MetaDb): Promise<{ name: string; ways: ReadonlySet<string> }[]> {
  return (await manifestsRepo(meta, NO_SECRETS).list('app')).flatMap((entry) => {
    if (!PRESENT.has(entry.row.status)) return [];
    const document = entry.document as { name?: unknown; payments?: { handWays?: unknown } } | null;
    const ways = document?.payments?.handWays;
    return Array.isArray(ways) ? [{ name: typeof document?.name === 'string' ? document.name : entry.row.manifestKey, ways: new Set(ways.map(String)) }] : [];
  });
}

export async function handWaysState(meta: MetaDb): Promise<HandWaysState> {
  const apps = await declared(meta);
  const switched = (await paymentSettingsRepo(meta).get(DOC, docSchema))?.on ?? {};
  const states = HAND_WAYS.map((way): HandWayState => {
    const lockedBy = apps.filter((app) => !app.ways.has(way)).map((app) => app.name);
    // A till receipt is new: offered where an app names it, or once it is switched on.
    return { way, lockedBy, on: lockedBy.length === 0 && (switched[way] ?? (way !== 'till-receipt' || apps.length > 0)) };
  });
  return { ways: states, saidBy: apps.map((app) => app.name) };
}

/** The ways offered now. Never none: where apps agree on nothing, or all that is left was switched off, money still has to be recorded somehow, and what no app forbids stands. */
export async function handWaysNow(meta: MetaDb): Promise<HandWay[]> {
  const { ways } = await handWaysState(meta);
  const on = ways.filter((one) => one.on);
  return (on.length > 0 ? on : ways.filter((one) => one.lockedBy.length === 0)).map((one) => one.way);
}

/** Switches ways on or off. A way an app forbids stays off; the last one on cannot be switched off. */
export async function setHandWays(meta: MetaDb, change: Partial<Record<HandWay, boolean>>, at: number): Promise<HandWaysState> {
  const repo = paymentSettingsRepo(meta);
  const now = await handWaysState(meta);
  for (const [way, on] of Object.entries(change)) {
    const state = now.ways.find((one) => one.way === way)!;
    if (on && state.lockedBy.length > 0) throw new ValidationFailedError(`An installed app says this business does not record it: ${state.lockedBy.join(', ')}.`, { field: way, reason: 'LOCKED' });
  }
  if (!now.ways.some((one) => one.lockedBy.length === 0 && (change[one.way] ?? one.on))) throw new ValidationFailedError('At least one way stays on.', { reason: 'LAST_WAY' });
  const before = (await repo.get(DOC, docSchema))?.on ?? {};
  await repo.set(DOC, docSchema, { on: { ...before, ...change } }, at);
  return handWaysState(meta);
}

const NAMES: Record<HandWay, string> = { 'bank-transfer': 'a bank transfer', cash: 'cash', card: 'a card on your own terminal', cheque: 'a cheque', other: 'another way', 'till-receipt': 'a till receipt' };

/** Refuses a way this business does not record, whoever asks. */
export async function requireHandWay(meta: MetaDb, way: HandWay): Promise<void> {
  const open = await handWaysNow(meta);
  if (!open.includes(way)) throw new ValidationFailedError(`This business does not record ${NAMES[way]} here.`, { field: 'way', reason: 'HAND_WAY', ways: open });
}

/** A receipt number as typed: what a till prints, on one line. */
const RECEIPT = /^[\p{L}\p{N}][\p{L}\p{N} ./#_-]{0,63}$/u;

/** The number a till receipt needs, trimmed; for any other way, null. */
export function receiptOf(way: HandWay, typed: string | null | undefined, field: string): string | null {
  const text = typed?.trim() ?? '';
  if (way !== 'till-receipt') return null;
  // `hand_` begins a reference Adminium makes itself.
  if (!RECEIPT.test(text) || text.startsWith('hand_')) throw new ValidationFailedError('Enter the number on the till receipt.', { field, reason: 'RECEIPT' });
  return text;
}
