// SPDX-License-Identifier: MIT
/**
 * WHAT ACTUALLY GETS WRITTEN — caller values, the scope's defaults, and the
 * claim, resolved into one row.
 *
 * ── WHY IT IS A MODULE AND NOT A CLOSURE ────────────────────────────────────
 *
 * It lived inside the route plugin, which meant the one function in the public
 * surface that decides what a stranger may put in an operator's database could
 * only be exercised by standing up a server, a meta store, a connection and a
 * key. Nothing did, so it had no direct test at all — and the review that
 * found it was explicit: this is "security-critical new code [that] needs
 * property tests".
 *
 * It captured nothing from the closure. Moving it out cost one import and
 * bought a test file; the behaviour is unchanged, line for line.
 */
import type { Dialect, LogicalType } from '@adminium/engine';

import { sameValue } from '../crud/write-values.js';

import type { PublicSessionContext } from './claim.js';
import { readGenerator, resolveDefaults } from './generate.js';
import { keptForGuardian } from './guardians.js';
import { measureCreate } from './measured.js';
import type { CompiledResource } from './scope.js';

/**
 * Caller values → the row that will actually be written.
 *
 * Two rules, and the second is the one that is easy to get wrong. Only
 * `writable` columns survive — anything else is a refusal, not a silent drop,
 * because silently ignoring a field the caller sent produces a row that is
 * not what they asked for and no way to tell. And `defaults` are applied
 * AFTER, overwriting whatever arrived, which is what makes them immutable
 * rather than merely suggested.
 */
/**
 * A resource's literal defaults, with every `$generate` sentinel removed.
 *
 * The update path's half of the rule below. It walks rather than caching
 * because a resource's `defaults` is a handful of keys and a cache keyed by
 * resource would outlive a scope edit.
 */
const dropGeneratedDefaults = (
  defaults: Readonly<Record<string, unknown>>,
): Record<string, unknown> =>
  Object.fromEntries(Object.entries(defaults).filter(([, v]) => readGenerator(v) === null));

const blank = (value: unknown): boolean => value === null || value === undefined || (typeof value === 'string' && value.trim() === '');

/** Whether a write sets the column that asks for `column` to one of the values that ask for it (`requiresWhen`). */
export function askedFor(resource: Pick<CompiledResource, 'requiresWhen'>, column: string, values: Readonly<Record<string, unknown>>): boolean {
  return Object.entries(resource.requiresWhen?.[column] ?? {}).some(
    ([other, asking]) => Object.prototype.hasOwnProperty.call(values, other) && asking.some((value) => sameValue(value, values[other])),
  );
}

export const prepareValues = (
  resource: CompiledResource,
  values: Record<string, unknown>,
  session: PublicSessionContext | null,
  action: 'create' | 'update',
  dialect: Dialect,
  /** The table's columns: a generated `now` is spelled for the column it fills. */
  columns?: ReadonlyMap<string, { readonly logicalType: LogicalType }>,
  /** The address this session proved by reading mail: what a create through an entry with `heldBy` is written for. */
  proved?: string | null,
): Record<string, unknown> | null => {
  // Held to a proved address: a create with none makes nothing, on whatever door asks, and nothing is ever changed.
  if (resource.heldBy !== undefined && (action !== 'create' || (proved ?? null) === null || Object.hasOwn(values, resource.heldBy))) return null;
  for (const column of Object.keys(values)) {
    if (!resource.writable.has(column)) return null;
    // A column the endpoint pins takes only its listed values: a cancellation
    // is not a licence to mark a visit seen.
    const allowed = resource.writableValues[column];
    if (allowed !== undefined && !allowed.some((value) => sameValue(value, values[column]))) return null;
  }
  /*
   * A COLUMN ASKED FOR ONLY WITH SOME VALUES OF ANOTHER IS WRITTEN ONLY THEN
   * (`requiresWhen`): a name typed to accept a quote goes in with the accept,
   * and with nothing else — not with a decline, not on its own. Sent at any
   * other time it refuses the write; sent empty it is left out, so it never
   * empties what the row holds either. Whether it is FILLED when asked for is
   * the route's question, with `requires`.
   */
  let kept = values;
  for (const column of Object.keys(resource.requiresWhen ?? {})) {
    if (!Object.prototype.hasOwnProperty.call(values, column) || askedFor(resource, column, values)) continue;
    if (!blank(values[column])) return null;
    if (kept === values) kept = { ...values };
    delete kept[column];
  }
  values = kept;
  /*
   * `$generate` SENTINELS RESOLVE ON CREATE AND ARE DROPPED ON
   * UPDATE.
   *
   * `defaults` have always been applied on both paths, and for a literal that
   * is harmless — it rewrites the same constant. A MINTED default is not: run
   * on update it would hand the row a fresh `id` and a fresh `created_at` on
   * every patch a visitor makes, which is a data-loss bug wearing the costume
   * of a default. So the sentinels are resolved for a create and skipped
   * entirely for an update — skipped, not resolved-and-discarded, so nothing
   * mints a uuid nobody will read.
   *
   * `updated_at` on update is deliberately NOT bought here. It is the records
   * path's concern (09), it wants the same treatment on the dashboard's own
   * writes, and doing half of it through a public scope's `defaults` would
   * leave two mechanisms disagreeing about the same column.
   */
  const defaults =
    action === 'create'
      ? resolveDefaults(resource.defaults, dialect, new Date(), columns)
      : dropGeneratedDefaults(resource.defaults);
  const out: Record<string, unknown> = { ...values, ...defaults };

  /*
   * THE CLAIM WRITES ITSELF IN.
   *
   * A claim-gated resource almost always owns its rows through a NOT NULL
   * column — `enquiries.patient_id`, `orders.customer_id`. Without this, a
   * claimed create can never satisfy that column: the caller must not be
   * allowed to set it (they would write rows as somebody else) and `defaults`
   * cannot carry it (it differs per session). So the grant supplies it,
   * LAST, after `defaults`, and therefore unoverridable by either.
   *
   * Found by a live probe: the write failed on a not-null violation and the
   * only honest fix was for the session to provide the value it already
   * proves.
   */
  if (session !== null && resource.claim?.column !== undefined) {
    // A signed-in create is the claimed person's: what a stranger would have
    // typed about themselves (a first visit's name, a to-check flag) is emptied.
    for (const column of resource.onClaim?.clear ?? []) out[column] = null;
    out[resource.claim.column] = session.grant.value;
  }
  // The same for a claim through another table's column: the row is the claimed person's, never a value they chose.
  if (session !== null && resource.claim?.via !== undefined) out[resource.claim.via.localColumn] = session.grant.value;
  /*
   * A GUARDIAN WRITING FOR A STUDENT: the row is the student's (the grant above carries their key), and the guardian's
   * own key goes in the entry's stamp column, last, so nothing a browser sends can name another guardian. An entry
   * that lets no guardian write takes nothing from one.
   */
  // A write the entry keeps for the guardian: never made by the student the row is about, on any path a row takes.
  if (session?.guardian === undefined && keptForGuardian(resource.guardian, action)) return null;
  if (session?.guardian !== undefined) {
    const reach = resource.guardian;
    if (reach === undefined || reach === true || !reach.writes.includes(action === 'create' ? 'POST' : 'PATCH')) return null;
    out[reach.stamp] = session.guardian;
  }
  // THE PROVED ADDRESS WRITES ITSELF IN, as the claim does: last, over anything a default or a stamp left there.
  if (resource.heldBy !== undefined) out[resource.heldBy] = proved;
  // A number the server measures: a new row has counted none of it yet, and its clock starts now. A change is measured
  // against the stored row, by the route that reads it.
  if (resource.measured !== undefined && action === 'create') return measureCreate(resource.measured, out, new Date(), columns);
  return out;
};
