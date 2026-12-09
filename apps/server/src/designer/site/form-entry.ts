// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SITE FORM'S ENTRY: the `forms` entry a site's form, or booking request,
 * writes a new row through, made for a table of the site's app the one way
 * a site form may use it (`sites/scope.ts` `siteFormUnfit`):
 *
 *   - a create and nothing else (`POST`), of the columns a visitor fills;
 *   - its own limits: so many an hour from one address, and so many a day
 *     for one name, mail address or phone number (`perValue`);
 *   - every other text column held to plain text: a few digits, no links.
 *     A column that checks for a mail address or a phone number
 *     (`validation.format`) is taken as one address or one number instead.
 *
 * Written by the Designer's `set_form_entry` and by the canvas's "Let the
 * form write here": the same entry, from the table's columns as they are.
 * The entry reads nothing back: a stranger never sees a row through it.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PLAIN_TEXT_LONGEST, PLAIN_TEXT_MAX } from '@adminium/manifest';

import { appDir } from '../../project/apps/read-app.js';

/** How many a visitor may send from one address in an hour, and for one name, address or number in a day. */
export const SITE_FORM_LIMITS = { perIpHour: 20, perValue: 3 } as const;

type Column = Record<string, unknown>;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What a column checks for: a mail address, a phone number, or nothing. */
function formatOf(column: Column): string | null {
  const rules = isRecord(column['rules']) ? column['rules'] : {};
  if (rules['staff'] === true) return null;
  const validation = isRecord(rules['validation']) ? rules['validation'] : {};
  return typeof validation['format'] === 'string' ? validation['format'] : null;
}

export type SiteFormEntryResult = { ok: true; entry: Record<string, unknown> } | { ok: false; problem: string };

/**
 * The forms entry for `table` (its file's columns), writing `writable` and
 * asking for `requires`; a problem in plain words when the columns don't let
 * one be made.
 */
export function siteFormEntry(table: { ref: string; columns: readonly Column[] }, writable: readonly string[], requires: readonly string[]): SiteFormEntryResult {
  const byRef = new Map(table.columns.flatMap((column) => (typeof column['ref'] === 'string' ? [[column['ref'], column] as const] : [])));
  const columns = [...new Set(writable)];
  if (columns.length === 0) return { ok: false, problem: 'Give the columns a visitor fills.' };
  for (const ref of columns) {
    const column = byRef.get(ref);
    if (column === undefined) return { ok: false, problem: `"${table.ref}" has no column "${ref.slice(0, 40)}".` };
    if (column['role'] === 'pk') return { ok: false, problem: `"${ref}" is the table's key: Adminium gives each row its own.` };
    const rules = isRecord(column['rules']) ? column['rules'] : {};
    if (rules['staff'] === true || rules['code'] !== undefined || rules['secret'] === true) return { ok: false, problem: `"${ref}" is kept for staff: a visitor never fills it.` };
  }
  const asked = [...new Set(requires)].filter((ref) => columns.includes(ref));
  const text = columns.filter((ref) => byRef.get(ref)?.['type'] === 'text');
  const ways = text.filter((ref) => ['email', 'phone'].includes(formatOf(byRef.get(ref)!) ?? ''));
  // Counted per value: each way back to the visitor, and their name; else the first thing they type.
  const counted = [...new Set([...text.filter((ref) => ref === 'name'), ...ways])];
  const perValue = counted.length > 0 ? counted : [text[0] ?? columns[0]!];
  const plainText = text
    .filter((ref) => !ways.includes(ref))
    .map((ref) => {
      const most = Number(byRef.get(ref)?.['maxLength'] ?? PLAIN_TEXT_LONGEST);
      const max = Math.min(Number.isFinite(most) ? most : PLAIN_TEXT_LONGEST, PLAIN_TEXT_LONGEST);
      return max <= PLAIN_TEXT_MAX ? ref : { column: ref, max };
    });
  if (plainText.length > 8) return { ok: false, problem: 'A site form takes at most eight text columns besides a mail address and a phone number.' };
  return {
    ok: true,
    entry: {
      table: table.ref,
      key: 'forms',
      methods: ['POST'],
      writable: columns,
      ...(asked.length === 0 ? {} : { requires: asked }),
      anonymous: { perIpHour: SITE_FORM_LIMITS.perIpHour, perValue: { columns: perValue, n: SITE_FORM_LIMITS.perValue }, ...(plainText.length === 0 ? {} : { plainText }) },
    },
  };
}

/** A table of the site's app as its file holds it, or null. */
export function siteTableFile(root: string, appKey: string, ref: string): { ref: string; columns: Column[] } | null {
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(ref)) return null;
  const path = join(appDir(root, appKey), 'manifest', 'tables', `${ref}.json`);
  if (!existsSync(path)) return null;
  try {
    const table = JSON.parse(readFileSync(path, 'utf8')) as unknown;
    return isRecord(table) && Array.isArray(table['columns']) ? { ref, columns: table['columns'].filter(isRecord) } : null;
  } catch {
    return null;
  }
}

/** access.json with the table's forms entry put in place of the one it had, or added. */
export function withFormEntry(access: unknown, entry: Record<string, unknown>): Record<string, unknown> {
  const file = isRecord(access) ? access : {};
  const entries = Array.isArray(file['publicAccess']) ? file['publicAccess'].filter(isRecord) : [];
  const at = entries.findIndex((one) => one['key'] === 'forms' && one['table'] === entry['table']);
  return { ...file, publicAccess: at < 0 ? [...entries, entry] : entries.map((one, i) => (i === at ? entry : one)) };
}
