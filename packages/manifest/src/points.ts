// SPDX-License-Identifier: MIT
/**
 * `points` — WHAT THE LAW ASKS OF WHOEVER RUNS THE APP, AND WE COULD ONLY DECIDE FOR OURSELVES.
 *
 * ```json
 * "points": {
 *   "repository": "https://github.com/adminiumjs/studio",
 *   "country": { "table": "settings", "column": "country" },
 *   "list": [
 *     {
 *       "key": "early-start", "rev": 1, "ask": "lawyer", "countries": ["DE"],
 *       "where": ["words:customer:early.ask", "email:studio-welcome", "legal:terms", "setting:settings.fee_on"],
 *       "title": { "en-US": "Starting before the 14 days are over" },
 *       "does": { "en-US": "…" }, "why": { "en-US": "…" }, "choice": { "en-US": "…" }
 *     }
 *   ]
 * }
 * ```
 *
 * An app words a contract, sets a period, leaves a tax out. Its publisher made
 * a choice; whether it is right for a business depends on its country and on
 * what it sells. Each such choice is a point: what the app does or says, why
 * it may be different for this business, what was chosen and why, and whom to
 * ask. Studio lists them per install ("Points to check"), and whoever writes
 * the install's legal texts marks them as checked. Nothing waits for that.
 *
 * - `key`: the point's own name, never given to another matter later: a mark
 *   is kept under it.
 * - `rev`: raised when the text or the choice changes. A mark holds for the
 *   rev it was made on, so another one opens the point again.
 * - `countries`: the countries it is about, `EU` for the member states;
 *   left out, every country.
 * - `where`: where the text or the setting is, so that Studio can open it.
 *   A word's key is not looked up here: an app's words are files beside its
 *   manifest.
 * - `repository`: where a better wording is suggested to the publisher, as a
 *   public issue the person sends from their own browser.
 * - `country`: the app's own setting that says where the business is.
 *
 * Pure.
 */
import { z } from 'zod';

import { LEGAL_TEXT_KINDS } from './legal.js';
import { bcp47TagSchema, isRef, settingRefSchema, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';

/** The first Adminium that lists an app's points to check. If the release number moves, this line moves. */
export const POINTS_FLOOR = '0.4.13';

/** Whom a point is asked. */
export const POINT_ASKS = ['lawyer', 'tax'] as const;
export type PointAsk = (typeof POINT_ASKS)[number];

/** The member states of the European Union, which `EU` stands for in a point's countries. */
export const EU_MEMBER_STATES = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'] as const;

export const POINTS_MAX = 100;
export const POINT_KEY_MAX = 64;
export const POINT_TITLE_MAX = 120;
export const POINT_TEXT_MAX = 1000;
export const POINT_WHERE_MAX = 6;
export const POINT_REV_MAX = 10_000;

/** The parts of an app's words a point may name, as Translations names them. */
export const POINT_WORD_PARTS = ['staff', 'customer', 'shared', 'manifest'] as const;

const EMAIL_KEY = /^[a-z][a-z0-9-]{1,79}$/;

/** Where a point's text or setting is, taken apart. */
export type PointPlace =
  | { kind: 'legal'; text: (typeof LEGAL_TEXT_KINDS)[number] }
  | { kind: 'words'; part: (typeof POINT_WORD_PARTS)[number]; key: string }
  | { kind: 'email'; template: string }
  | { kind: 'setting'; table: string; column: string };

/** `legal:terms`, `words:customer:early.ask`, `email:studio-welcome` or `setting:settings.fee_on`; null for anything else. */
export function pointPlaceOf(where: string): PointPlace | null {
  const colon = where.indexOf(':');
  if (colon === -1) return null;
  const kind = where.slice(0, colon);
  const rest = where.slice(colon + 1);
  if (kind === 'legal') {
    const text = LEGAL_TEXT_KINDS.find((one) => one === rest);
    return text === undefined ? null : { kind, text };
  }
  if (kind === 'words') {
    const next = rest.indexOf(':');
    const part = POINT_WORD_PARTS.find((one) => one === rest.slice(0, next));
    const key = rest.slice(next + 1);
    return next === -1 || part === undefined || key.trim() === '' ? null : { kind, part, key };
  }
  if (kind === 'email') return EMAIL_KEY.test(rest) ? { kind, template: rest } : null;
  if (kind === 'setting') {
    const dot = rest.indexOf('.');
    const table = rest.slice(0, dot);
    const column = rest.slice(dot + 1);
    return dot === -1 || !isRef(table) || !isRef(column) ? null : { kind, table, column };
  }
  return null;
}

/** One text of a point, by language; US English always among them. */
const pointText = (max: number) =>
  z.record(bcp47TagSchema, z.string().trim().min(1).max(max)).refine((texts) => texts['en-US'] !== undefined, { message: 'a point is written in en-US, and in every other language the app is in' });

export const pointSchema = z
  .object({
    key: z.string().max(POINT_KEY_MAX).regex(/^[a-z][a-z0-9-]*$/, 'a point key is kebab-case'),
    rev: z.number().int().min(1).max(POINT_REV_MAX),
    ask: z.enum(POINT_ASKS),
    countries: z.array(z.string().regex(/^[A-Z]{2}$/, 'a country is its two-letter code (DE), or EU')).min(1).max(60).optional(),
    where: z
      .array(z.string().max(300).refine((one) => pointPlaceOf(one) !== null, { message: 'a place is legal:<kind>, words:<part>:<key>, email:<template key> or setting:<table>.<column>' }))
      .min(1)
      .max(POINT_WHERE_MAX)
      .optional(),
    title: pointText(POINT_TITLE_MAX),
    /** What the app does or says. */
    does: pointText(POINT_TEXT_MAX),
    /** Why it may be different for this business. */
    why: pointText(POINT_TEXT_MAX),
    /** What was chosen, and why. */
    choice: pointText(POINT_TEXT_MAX),
  })
  .strict();
export type Point = z.infer<typeof pointSchema>;

/** A public repository on GitHub, and nothing after its name: an issue's address is built on it. */
export const POINTS_REPOSITORY = /^https:\/\/github\.com\/[A-Za-z0-9][A-Za-z0-9-]{0,38}\/(?!\.+$)[A-Za-z0-9._-]{1,100}$/;

export const pointsSchema = z
  .object({
    repository: z.string().regex(POINTS_REPOSITORY, 'https://github.com/<owner>/<repository>').optional(),
    country: settingRefSchema.optional(),
    list: z.array(pointSchema).min(1).max(POINTS_MAX),
  })
  .strict();
export type Points = z.infer<typeof pointsSchema>;

/** Whether a point is about a business in this country; with no country known, every point is. */
export function pointConcerns(point: Pick<Point, 'countries'>, country: string | null): boolean {
  if (point.countries === undefined || country === null) return true;
  return point.countries.includes(country) || (point.countries.includes('EU') && (EU_MEMBER_STATES as readonly string[]).includes(country));
}

interface PointsManifest {
  kind?: string | undefined;
  points?: Points | undefined;
  legal?: { kinds: readonly string[] } | undefined;
  emailTemplates?: readonly { key: string }[] | undefined;
}

/** Everything wrong with a manifest's `points`, against its own tables, templates and legal texts. */
export function pointsIssues<C extends ColumnShape>(m: PointsManifest, index: TableIndex<C>): ReferenceIssue[] {
  const points = m.points;
  if (points === undefined) return [];
  const out: ReferenceIssue[] = [];
  const at = (...rest: (string | number)[]): (string | number)[] => ['points', ...rest];
  const columnOf = (table: string, column: string, path: (string | number)[]): C | undefined => {
    if (index.table(table) === undefined) {
      out.push({ path, message: `"${table}" is not a table of this manifest` });
      return undefined;
    }
    const found = index.column(table, column);
    if (found === undefined) out.push({ path, message: `"${table}" has no column "${column}"` });
    return found;
  };
  if (points.country !== undefined) {
    const found = columnOf(points.country.table, points.country.column, at('country', 'column'));
    if (found !== undefined && found.type !== 'text' && found.type !== 'enum') out.push({ path: at('country', 'column'), message: `"${points.country.table}.${points.country.column}" is a ${found.type} column, which holds no two-letter country` });
  }
  const seen = new Set<string>();
  points.list.forEach((point, p) => {
    if (seen.has(point.key)) out.push({ path: at('list', p, 'key'), message: `"${point.key}" is named twice` });
    seen.add(point.key);
    (point.countries ?? []).forEach((country, c) => {
      if (point.countries!.indexOf(country) !== c) out.push({ path: at('list', p, 'countries', c), message: `"${country}" is named twice` });
    });
    // A point half in German would be read half in English: the four texts are in the same languages.
    const languages = new Set([point.title, point.does, point.why, point.choice].flatMap((text) => Object.keys(text)));
    for (const field of ['title', 'does', 'why', 'choice'] as const) {
      for (const language of languages) if (point[field][language] === undefined) out.push({ path: at('list', p, field), message: `"${point.key}" is written in ${language}, but its "${field}" is not` });
    }
    (point.where ?? []).forEach((where, w) => {
      const path = at('list', p, 'where', w);
      if (point.where!.indexOf(where) !== w) out.push({ path, message: `"${where}" is named twice` });
      const place = pointPlaceOf(where);
      if (place === null) return;
      if (place.kind === 'legal' && m.legal?.kinds.includes(place.text) !== true) out.push({ path, message: `"${place.text}" is not one of the legal texts this manifest shows` });
      if (place.kind === 'email' && !(m.emailTemplates ?? []).some((template) => template.key === place.template)) out.push({ path, message: `"${place.template}" is not an e-mail of this manifest` });
      if (place.kind === 'setting') columnOf(place.table, place.column, path);
    });
  });
  return out;
}
