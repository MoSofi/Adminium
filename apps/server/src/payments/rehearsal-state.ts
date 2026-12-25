// SPDX-License-Identifier: MIT
/**
 * A person's REHEARSAL switch, kept in meta (`rehearsal.ts` says what a
 * rehearsal does). Apart from the rest so the customer side's config can read
 * it without reaching the sample-data and write machinery.
 */
import { createHash } from 'node:crypto';

import { keptRead, paymentSettingsRepo, type MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

/** How long a rehearsal stays on once switched on. */
export const REHEARSAL_MS = 4 * 3_600_000;

const docOf = (userId: string): string => `rehearsal:${userId}`;
const stateSchema = z.object({ until: z.number() }).strict();

/** Until when this person's rehearsal is on, or null when it is off. */
export async function rehearsalUntil(meta: MetaDb, userId: string, at: number = Date.now()): Promise<number | null> {
  const state = await keptRead(meta, ['adminium_payment_settings'], `rehearsal:${userId}`, () => paymentSettingsRepo(meta).get(docOf(userId), stateSchema)).catch(() => null);
  return state !== null && state.until > at ? state.until : null;
}

/** Switches this person's rehearsal on (for {@link REHEARSAL_MS}) or off. Answers until when it is on. */
export async function setRehearsal(meta: MetaDb, userId: string, on: boolean, at: number = Date.now()): Promise<number | null> {
  const docs = paymentSettingsRepo(meta);
  if (!on) {
    await docs.remove(docOf(userId)).catch(() => undefined);
    return null;
  }
  const until = at + REHEARSAL_MS;
  await docs.set(docOf(userId), stateSchema, { until }, at);
  return until;
}

/**
 * What the customer side's config adds for a person rehearsing on it: until
 * when the rehearsal runs (for its TEST band) and the CSRF token their writes
 * through the public API carry (they are held to the staff cookie's rules,
 * and the customer side otherwise hands out no token). A person who may
 * manage payments, signed in, with rehearsal on; anyone else gets nothing.
 */
export async function rehearsalConfig(
  meta: MetaDb,
  request: FastifyRequest,
): Promise<{ rehearsal?: { until: string; csrfToken: string } }> {
  const user = (request as unknown as { user?: { id?: string } | null }).user;
  const session = (request as unknown as { session?: { id: string } | null }).session;
  if (user?.id === undefined || session == null || !request.server.hasDecorator('csrfTokenFor') || typeof request.can !== 'function') return {};
  const until = await rehearsalUntil(meta, user.id);
  if (until === null) return {};
  if (!(await request.can('system:payments:manage').catch(() => false))) return {};
  return { rehearsal: { until: new Date(until).toISOString(), csrfToken: request.server.csrfTokenFor(session.id) } };
}


/** The subject mark every mail about a rehearsal's row carries: never taken for a real customer's. */
export const TEST_MARK = '[TEST] ';

/** How long a rehearsal row stays its rehearsing person's, for the mail it makes: as long as a rehearsal lasts, and a day more. */
const REHEARSAL_ROW_MS = 28 * 3_600_000;
/** Rows by table id and key: what a row was made out of. */
const fromSchema = z.array(z.tuple([z.string(), z.string()]));
const rowSchema = z.object({ userId: z.string().min(1), at: z.number(), made: z.enum(['door', 'staff']).optional(), from: fromSchema.optional() }).strict();
/** Who wrote a rehearsal's row: a door a rehearsal goes through, or the person themselves, on a staff screen. */
export type RehearsalMaker = 'door' | 'staff';
/** A rehearsal's row: whose it is, who wrote it (null: noted before that was kept), and the rows Adminium made it out of. */
export interface RehearsalNote {
  userId: string;
  made: RehearsalMaker | null;
  from: readonly (readonly [table: string, key: string])[];
}
const rowDocOf = (connectionId: string, table: string, pk: Record<string, unknown>): string =>
  `rehearsal-row:${createHash('sha256').update(JSON.stringify([connectionId, table, Object.keys(pk).sort().map((key) => [key, String(pk[key])])]), 'utf8').digest('base64url')}`;

/**
 * Notes a row as a rehearsing person's (a rehearsal's order, or a message the
 * app queued about one): its mail goes to them, marked TEST, never to the
 * address the row carries.
 */
export async function noteRehearsalRow(meta: MetaDb, connectionId: string, table: string, pk: Record<string, unknown>, userId: string, at: number = Date.now(), made: RehearsalMaker = 'door', from: RehearsalNote['from'] = []): Promise<void> {
  await paymentSettingsRepo(meta).set(rowDocOf(connectionId, table, pk), rowSchema, { userId, at, made, ...(from.length === 0 ? {} : { from: from.map(([of, key]) => [of, key] as [string, string]) }) }, at);
}

const noteOf = (meta: MetaDb, connectionId: string, table: string, pk: Record<string, unknown>) => paymentSettingsRepo(meta).get(rowDocOf(connectionId, table, pk), rowSchema).catch(() => null);

/** The person whose rehearsal made this row, or null: for the mail it makes, so not for ever. */
export async function rehearsalRowOwner(meta: MetaDb, connectionId: string, table: string, pk: Record<string, unknown>, at: number = Date.now()): Promise<string | null> {
  const noted = await noteOf(meta, connectionId, table, pk);
  return noted !== null && at - noted.at < REHEARSAL_ROW_MS ? noted.userId : null;
}

/** The person whose rehearsal made this row, however long ago: a turn on a waiting list may come weeks after. */
export async function rehearsalRowMaker(meta: MetaDb, connectionId: string, table: string, pk: Record<string, unknown>): Promise<string | null> {
  return (await noteOf(meta, connectionId, table, pk))?.userId ?? null;
}

/** The whole note of a row, however old, or null. */
export async function rehearsalNoteOf(meta: MetaDb, connectionId: string, table: string, pk: Record<string, unknown>): Promise<RehearsalNote | null> {
  const noted = await noteOf(meta, connectionId, table, pk);
  return noted === null ? null : { userId: noted.userId, made: noted.made ?? null, from: noted.from ?? [] };
}

/**
 * Adminium itself moves such a row on, however long after (a place on a
 * waiting list offered, a booking missed, a test membership ended): what is
 * said of the move goes to whoever rehearsed, as the rehearsal's other mail did.
 */
export async function renewRehearsalRow(meta: MetaDb, connectionId: string, table: string, pk: Record<string, unknown>): Promise<void> {
  const noted = await noteOf(meta, connectionId, table, pk);
  const at = Date.now();
  if (noted !== null) await paymentSettingsRepo(meta).set(rowDocOf(connectionId, table, pk), rowSchema, { ...noted, at }, at);
}

/** The row is written anew outside a rehearsal: it is nobody's rehearsal any more. */
export async function forgetRehearsalRow(meta: MetaDb, connectionId: string, table: string, pk: Record<string, unknown>): Promise<void> {
  await paymentSettingsRepo(meta).remove(rowDocOf(connectionId, table, pk));
}

/**
 * Of many rows, those a rehearsal made, however long ago, by their place in
 * the list asked, each with its note.
 */
export async function rehearsalRowsAmong(meta: MetaDb, connectionId: string, rows: readonly { table: string; pk: Record<string, unknown> }[]): Promise<Map<number, RehearsalNote>> {
  const docs = paymentSettingsRepo(meta);
  const names = rows.map((row) => rowDocOf(connectionId, row.table, row.pk));
  const there = await docs.existing(names);
  const out = new Map<number, RehearsalNote>();
  for (const [index, name] of names.entries()) {
    if (!there.has(name)) continue;
    const noted = await docs.get(name, rowSchema);
    out.set(index, { userId: noted?.userId ?? '', made: noted?.made ?? null, from: noted?.from ?? [] });
  }
  return out;
}
