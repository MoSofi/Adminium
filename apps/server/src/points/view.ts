// SPDX-License-Identifier: MIT
/**
 * AN INSTALL'S POINTS TO CHECK, as one person reads them.
 *
 * An app or an add-on names the choices the law of a country may see
 * differently (`points` in its manifest). Here they are put in the reader's
 * language, held against the country the business is in, and joined with
 * their marks: a mark counts for the rev it was made on, so a point whose
 * wording changed since is open again and says who checked it before.
 *
 * Where a point's text or setting is, is worked out for this reader: a link
 * only to what they may open, the name alone to anyone else.
 *
 * The country: the app's own setting first, read live from the install's
 * database. While it names none, the server's own (the pay page's shop
 * country), for the install that owns the bare addresses alone: a later
 * install is another business, and never borrows it. With none known every
 * point counts.
 */
import { pointConcerns, pointPlaceOf, type AppManifest, type Point, type Points } from '@adminium/manifest';
import { BARE_SLUG, emailTemplatesRepo, pagesRepo, pointMarksRepo, usersRepo, type InstalledManifest, type MetaDb, type PointMark } from '@adminium/meta';

import { pageForTable } from '../designer/next-steps.js';
import { bcp47, pickLabel } from '../i18n/bcp47.js';
import { englishOf, labelEdits, labelFor, NO_EDITS, packageScope, type LabelEdits } from '../i18n/label-for.js';
import { grantKeyOf, installTemplateKey } from '../installs/resolve.js';
import { settingsOf, type IdentityDeps } from '../legal/identity.js';
import { legalInstallOf } from '../legal/store.js';
import { businessCountry } from '../privacy/business.js';
import { PERMISSIONS } from '../rbac/permissions.js';
import { pointsOf } from './places.js';

/** An install with points, and its manifest's block. */
export interface PointInstall {
  install: InstalledManifest;
  points: Points;
}

/** An install's points; null when it has none. */
export function pointInstallOf(install: InstalledManifest): PointInstall | null {
  const points = pointsOf(install.document);
  return points === null ? null : { install, points };
}

export interface BusinessCountry {
  /** Two letters; null while nobody set one. */
  code: string | null;
  /** `app`: the app's own setting; `server`: the pay page's shop country. */
  source: 'app' | 'server' | null;
}

const countryCode = (value: unknown): string | null => (typeof value === 'string' && /^[A-Za-z]{2}$/.test(value.trim()) ? value.trim().toUpperCase() : null);

/** Where the business of an install is. */
export async function countryOf(deps: IdentityDeps, one: PointInstall): Promise<BusinessCountry> {
  const named = one.points.country;
  if (named !== undefined) {
    const own = countryCode((await settingsOf(deps, legalInstallOf(one.install), named.table, [named.column]))?.[named.column]);
    if (own !== null) return { code: own, source: 'app' };
  }
  if (one.install.row.instanceSlug !== BARE_SLUG) return { code: null, source: null };
  const server = await businessCountry(deps.meta);
  return server === null ? { code: null, source: null } : { code: server, source: 'server' };
}

/** The points of a business's country that nobody checked at the rev they are at. */
export function openPoints(points: Points, country: string | null, marks: readonly PointMark[]): number {
  return points.list.filter((point) => pointConcerns(point, country) && !marks.some((mark) => mark.point === point.key && mark.rev === point.rev)).length;
}

export type PlaceView =
  | { kind: 'legal'; text: string }
  | { kind: 'words'; scope: string; tag: string; part: string; key: string; mayOpen: boolean }
  /** `id`: the e-mail to open; null when this person may not, or it was deleted here. */
  | { kind: 'email'; name: string; id: string | null }
  /** `page`: the address of the page over the setting (`/p/<page>`); null when there is none this person may open. */
  | { kind: 'setting'; name: string; page: string | null };

export interface MarkView {
  rev: number;
  by: string;
  on: string;
  note: string | null;
  markedAt: number;
  markedByName: string | null;
}

export interface PointView {
  key: string;
  rev: number;
  ask: Point['ask'];
  /** Null: every country. */
  countries: string[] | null;
  /** Whether it is about the business's own country (every point is while none is known). */
  concerns: boolean;
  title: string;
  does: string;
  why: string;
  choice: string;
  where: PlaceView[];
  checked: MarkView | null;
  /** The newest check of another wording, while this one is open. */
  earlier: MarkView | null;
}

export interface InstallPointsView {
  installId: string;
  kind: 'app' | 'add-on';
  key: string;
  address: string;
  name: string;
  version: string;
  repository: string | null;
  country: BusinessCountry;
  /** The app's own setting that says the country, when it has one. */
  countrySetting: PlaceView | null;
  points: PointView[];
}

/** Who is reading: their language, and what they may open. */
export interface PointReader {
  locale: string;
  can(permission: string): Promise<boolean>;
}

type LabelledTable = { ref: string; label?: string | Record<string, string>; labelPlural?: string | Record<string, string>; columns: { ref: string; label?: string | Record<string, string> }[] };

export async function installPointsView(deps: IdentityDeps, one: PointInstall, reader: PointReader): Promise<InstallPointsView> {
  const { install, points } = one;
  const { meta } = deps;
  const address = { key: install.row.manifestKey, slug: install.row.instanceSlug };
  const kind = install.row.kind === 'add-on' ? ('add-on' as const) : ('app' as const);
  const scope = packageScope(kind, address.key);
  const document = install.document as { name?: unknown; requiredSchema?: { tables?: LabelledTable[] } };
  const [country, marks, edits, mayWords, mayEmails] = await Promise.all([
    countryOf(deps, one),
    pointMarksRepo(meta).ofInstalls([install.row.id]),
    labelEdits(meta, scope, grantKeyOf(install.row), reader.locale),
    reader.can(PERMISSIONS.translationsManage),
    reader.can(PERMISSIONS.settingsManage),
  ]);
  const templates = points.list.some((point) => point.where?.some((where) => where.startsWith('email:'))) ? await emailTemplatesRepo(meta).listManagedBy(address.key, install.row.id) : [];
  const pages = await pagesRepo(meta).listByManifest(install.row.id);
  const names = await namesOf(meta, marks);

  const settingPlace = async (table: string, column: string): Promise<PlaceView> => {
    const declared = document.requiredSchema?.tables?.find((found) => found.ref === table);
    const declaredPage = pageForTable(install.document as AppManifest, table);
    const page = declaredPage === null ? undefined : pages.find((row) => row.slug === declaredPage.ref && row.isEnabled);
    const mayOpen = page !== undefined && ((await reader.can(`page:${page.id}:view`)) || (await reader.can('system:pages:manage')));
    const tableName = inWords(declared?.label ?? declared?.labelPlural, table, edits, reader.locale);
    const columnName = inWords(declared?.columns.find((found) => found.ref === column)?.label, column, edits, reader.locale);
    return { kind: 'setting', name: `${tableName} › ${columnName}`, page: mayOpen ? page.slug : null };
  };
  const placeOf = async (where: string): Promise<PlaceView | null> => {
    const place = pointPlaceOf(where);
    if (place === null) return null;
    switch (place.kind) {
      case 'legal':
        return { kind: 'legal', text: place.text };
      case 'words':
        return { kind: 'words', scope, tag: bcp47(reader.locale), part: place.part, key: place.key, mayOpen: mayWords };
      case 'email': {
        const key = installTemplateKey(place.template, address);
        const all = templates.filter((template) => template.key === key);
        const found = all.find((template) => bcp47(template.locale) === bcp47(reader.locale)) ?? all.find((template) => bcp47(template.locale) === 'en-US') ?? all[0];
        return { kind: 'email', name: found?.name ?? place.template, id: mayEmails ? (found?.id ?? null) : null };
      }
      case 'setting':
        return settingPlace(place.table, place.column);
    }
  };
  const text = (words: Readonly<Record<string, string>>): string => labelFor(NO_EDITS, words['en-US'], pickLabel(words, reader.locale)) ?? '';
  const markView = (mark: PointMark | undefined): MarkView | null =>
    mark === undefined ? null : { rev: mark.rev, by: mark.checkedBy, on: mark.checkedOn, note: mark.note, markedAt: mark.markedAt, markedByName: mark.markedBy === null ? null : (names.get(mark.markedBy) ?? null) };

  const views: PointView[] = [];
  for (const point of points.list) {
    const own = marks.filter((mark) => mark.point === point.key);
    const checked = markView(own.find((mark) => mark.rev === point.rev));
    const where: PlaceView[] = [];
    for (const place of point.where ?? []) {
      const seen = await placeOf(place);
      if (seen !== null) where.push(seen);
    }
    views.push({
      key: point.key,
      rev: point.rev,
      ask: point.ask,
      countries: point.countries ?? null,
      concerns: pointConcerns(point, country.code),
      title: text(point.title),
      does: text(point.does),
      why: text(point.why),
      choice: text(point.choice),
      where,
      checked,
      // The marks come highest rev first; one of a later version (an app put back) is no earlier check.
      earlier: checked === null ? markView(own.find((mark) => mark.rev < point.rev)) : null,
    });
  }
  return {
    installId: install.row.id,
    kind,
    key: address.key,
    address: grantKeyOf(install.row),
    name: typeof document.name === 'string' ? document.name : address.key,
    version: install.row.version,
    repository: points.repository ?? null,
    country,
    countrySetting: points.country === undefined ? null : await settingPlace(points.country.table, points.country.column),
    points: views,
  };
}

/** A label of the manifest for this reader, else its ref in words. */
function inWords(label: string | Record<string, string> | undefined, ref: string, edits: LabelEdits, locale: string): string {
  const plain = ref.replace(/[_-]+/g, ' ');
  if (label === undefined) return plain;
  if (typeof label === 'string') return labelFor(edits, label, label) ?? plain;
  return labelFor(edits, englishOf(label), pickLabel(label, locale)) ?? plain;
}

async function namesOf(meta: MetaDb, marks: readonly PointMark[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const id of new Set(marks.flatMap((mark) => (mark.markedBy === null ? [] : [mark.markedBy])))) {
    const user = await usersRepo(meta).findById(id);
    if (user !== null) out.set(id, user.name);
  }
  return out;
}
