// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A NUMBER THE SERVER MEASURES (`publicAccess[].measured`): time on a lesson
 * is what passed on the server's clock between a learner's saves, never the
 * number the browser sends. Through the entry:
 *
 *   - a create counts none of it: the number is written 0, and the moment it
 *     counts from (`at`) now;
 *   - a change that writes the number keeps at most what the row held plus
 *     the whole seconds since `at`, and moves `at` to now. A lower number is
 *     kept as sent: it takes nothing from anyone but the learner. A change
 *     that does not write the number leaves both alone, so the time between
 *     two counted saves is counted at the second;
 *   - a row with no `at` (made by staff, or before the entry measured it)
 *     counts nothing on its first change, which starts the clock.
 *
 * A save is clamped, not refused: a player sends its place in the video, and a
 * seek forward would otherwise refuse every save after it. Two tabs save
 * against the one moment, each an absolute number, so together they count no
 * more than the clock did. It is wall-clock time, not attention: a tab left
 * open counts. Staff writes are a person's act and are not measured.
 */
import type { LogicalType } from '@adminium/engine';
import { z } from 'zod';

import { instantFor, renderNow } from '../crud/instants.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';

const column = z.string().min(1).max(128);

/** The wire's spelling of `measured`. */
export const measuredWireSchema = z.object({ column, at: column }).strict();
export type Measured = z.infer<typeof measuredWireSchema>;

/** `now`, as a column of the table takes it (an instant into a `timestamptz`). */
function nowFor(columns: ReadonlyMap<string, { readonly logicalType: LogicalType }> | undefined, name: string, now: Date): string {
  const shape = columns?.get(name);
  return (shape === undefined ? null : renderNow(shape, now)) ?? instantFor(now);
}

/** A create's values through a measured entry: none of the number counted yet, the clock started. */
export function measureCreate(spec: Measured, values: Row, now: Date, columns?: ReadonlyMap<string, { readonly logicalType: LogicalType }>): Row {
  return { ...values, [spec.column]: 0, [spec.at]: nowFor(columns, spec.at, now) };
}

/**
 * A change's values through a measured entry, against the row as stored (null: none this caller reaches, and the
 * change will match nothing). The number sent is kept only as far as the clock since the last counted save allows.
 */
export function measureChange(spec: Measured, values: Row, stored: Row | null, now: Date, columns?: ReadonlyMap<string, { readonly logicalType: LogicalType }>): Row {
  const out: Row = { ...values };
  // The moment is Adminium's: whatever a caller sent for it is not theirs to say.
  delete out[spec.at];
  if (!Object.prototype.hasOwnProperty.call(values, spec.column)) return out;
  const sent = values[spec.column];
  // Not a number: left as sent, for the column's own check to refuse.
  const asked = typeof sent === 'number' ? sent : typeof sent === 'string' && sent.trim() !== '' ? Number(sent) : Number.NaN;
  if (!Number.isFinite(asked)) return out;
  const held = Number(stored?.[spec.column] ?? 0);
  const since = readInstant(stored?.[spec.at]);
  const elapsed = since === null ? 0 : Math.max(0, Math.floor((now.getTime() - since.getTime()) / 1000));
  out[spec.column] = Math.min(asked, (Number.isFinite(held) ? held : 0) + elapsed);
  out[spec.at] = nowFor(columns, spec.at, now);
  return out;
}
