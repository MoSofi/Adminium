// SPDX-License-Identifier: MIT
/**
 * WHERE HEALTH QUESTIONS COME FROM: an app's `health` word, as installed, and
 * the tables it names, as this database has them.
 *
 * The word is read from the app's installed manifest by the app's key, never
 * from anything a browser sends. The answers are in the forms add-on it
 * names, in the table that add-on's block calls `health`; both that table and
 * the app's own table of consents must carry the special mark HERE, in the
 * schema as it stands, or there are no health questions: an add-on or an app
 * put on by hand, or a mark taken off, never makes a door that keeps such
 * answers in an ordinary table.
 *
 * `asks` is whether questions are asked now: the add-on installed, attached
 * to the app and switched on for it, its package vouched for. Answers already
 * given are read, withdrawn and swept whether it is or not.
 */
import { isAddOnManifest, validateManifest, type Health } from '@adminium/manifest';
import { appTablesRepo, manifestsRepo, realTableOf, type MetaDb } from '@adminium/meta';
import { parseForm, type Form } from '@adminium/add-on-contracts/forms';
import { sql, type Kysely } from 'kysely';

import type { AddOnInstalls } from '../apps/table-ref.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { GuardiansSpec } from '../public-api/guardians.js';
import type { Row } from '../crud/mask.js';
import { settingsColumn } from '../crud/settings-row.js';
import { isHealthRow, jsonOf } from '../forms/catalog.js';
import { formsAddOnsOn, storedFormsAddOns } from '../forms/installed.js';

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error("reading an app's health word never stores a credential");
  },
  decrypt: (): string => {
    throw new Error("reading an app's health word never reads a credential");
  },
};

/** One app's health questions, with every table as this database has it. */
export interface HealthSetup {
  connectionId: string;
  app: string;
  /** The app's install here (`adminium_manifests.id`): whose privacy notice counts. */
  installId: string;
  /** The app's own name, for a mail of a business that has set none. */
  name: string;
  word: Health;
  /** The app's people, its consents, and the answers in the forms add-on. */
  people: ResolvedTable;
  consents: ResolvedTable;
  answers: ResolvedTable;
  forms: ResolvedTable;
  /** The app's people table as the answers name it (`fitness:people`). */
  peopleRef: string;
  /** A table of the app, by its ref; null when it is not here. */
  table: (ref: string) => ResolvedTable | null;
  /** The table a link of one of them points at; null when it links nowhere. */
  linked: (table: ResolvedTable, column: string) => ResolvedTable | null;
  /** How a person of it is written to: the address they sign in with, and the links that make somebody a child's guardian. */
  reach: { email: string | null; guardians: GuardiansSpec | null };
  /** Whether questions are asked now. */
  asks: boolean;
}

export type HealthOf = { state: 'here'; setup: HealthSetup } | { state: 'none' } /** The app says it, and a table of it is not there or not marked; `alone`: its consents, where the add-on that kept the answers is not installed here at all. */ | { state: 'broken'; alone?: ResolvedTable | undefined };

/**
 * An app's health questions on one database. `none` is said only of an app
 * that is not installed there, or that says nothing of health: the sweep
 * deletes answers on that word, so anything unsure is `broken` instead.
 */
export async function healthOf(meta: MetaDb, installs: AddOnInstalls, view: SnapshotView, appKey: string, vouched?: (pkg: { key: string; version: string }) => boolean | Promise<boolean>): Promise<HealthOf> {
  const { connectionId } = view;
  const entry = (await manifestsRepo(meta, NO_SECRETS).list('app')).find((one) => one.row.manifestKey === appKey && (one.row.connectionId === connectionId || one.row.connectionId === null));
  if (entry === undefined) return { state: 'none' };
  const read = validateManifest(entry.document);
  if (!read.ok) return { state: 'broken' };
  if (isAddOnManifest(read.manifest) || read.manifest.health === undefined) return { state: 'none' };
  const word = read.manifest.health;
  const records = (await appTablesRepo(meta).forConnection(connectionId)).filter((record) => record.appKey === appKey && record.state !== 'dropped');
  const table = (ref: string): ResolvedTable | null => {
    const record = records.find((one) => one.ref === ref);
    if (record === undefined) return null;
    try {
      return view.table(realTableOf(record));
    } catch {
      return view.linkTable(realTableOf(record));
    }
  };
  const consents = table(word.consents.table);
  const declared = read.manifest.requiredSchema?.tables.find((one) => one.ref === word.consents.table);
  const peopleRef = declared?.columns.find((column) => column.ref === word.consents.person)?.references;
  const people = peopleRef === undefined ? null : table(peopleRef);
  const stored = await storedFormsAddOns(meta);
  const forms = (await formsAddOnsOn(meta, connectionId, view, stored)).find((one) => one.key === word.addOn);
  if (consents?.table.special !== undefined && !(await manifestsRepo(meta, NO_SECRETS).list('add-on')).some((one) => one.row.manifestKey === word.addOn && one.row.connectionId === connectionId)) return { state: 'broken', alone: consents };
  if (consents === null || people === null || forms === undefined || forms.health === null || forms.forms === null) return { state: 'broken' };
  if (consents.table.special === undefined || forms.health.table.special === undefined || people.primaryKey.length !== 1 || forms.health.primaryKey.length !== 1) return { state: 'broken' };
  const installed = installs.installed(connectionId, word.addOn);
  const on = installed !== null && installed.status === 'installed' && installed.hosts.get(appKey) === true && entry.row.status === 'installed';
  // The entry people sign in through: a mail goes to the address that opens the page it leads to.
  const entries = (read.manifest.publicAccess ?? []).filter((one) => one.table === peopleRef);
  const signIn = entries.find((one) => typeof one.claim === 'object' && 'email' in one.claim && typeof one.claim.email === 'string')?.claim as { email?: string } | undefined;
  const named = entries.find((one) => one.guardians !== undefined)?.guardians;
  const links = named === undefined ? null : table(named.table);
  return {
    state: 'here',
    setup: {
      connectionId,
      app: appKey,
      installId: entry.row.id,
      name: read.manifest.name,
      word,
      people,
      consents,
      answers: forms.health,
      forms: forms.forms,
      peopleRef: installs.refOf(connectionId, people.id),
      table,
      linked: (from, column) => {
        const relation = view.model.relations.find((one) => one.through === null && one.from.tableId === from.id && one.from.columns.length === 1 && one.from.columns[0] === column);
        return relation === undefined ? null : view.linkTable(relation.to.tableId);
      },
      reach: { email: signIn?.email !== undefined && people.columns.has(signIn.email) ? signIn.email : null, guardians: named === undefined || links === null ? null : { ...named, table: links.id } },
      asks: on && (vouched === undefined || (await vouched({ key: word.addOn, version: installed.version }))),
    },
  };
}

/** The live health form of an app, and its key: the one published last, where an owner has two. */
export async function healthFormOf(db: Kysely<SourceDatabase>, setup: HealthSetup): Promise<{ id: string; form: Form } | null> {
  if (!setup.asks) return null;
  const key = setup.forms.primaryKey[0]!;
  const rows = (await db
    .selectFrom(setup.forms.id as never)
    .select([sql.ref(key).as('key'), sql.ref('kind').as('kind'), sql.ref('published').as('published')] as never)
    .where(sql.ref('kind'), '=', 'health')
    .where(sql.ref('state'), '=', 'live')
    .orderBy(sql.ref('published_at'), 'desc')
    .orderBy(sql.ref(key), 'desc')
    .limit(50)
    .execute()) as Row[];
  for (const row of rows) {
    const published = jsonOf(row['published']);
    if (!isHealthRow(row) || published === null || typeof published !== 'object' || Array.isArray(published)) continue;
    const parsed = parseForm((published as { definition?: unknown }).definition, (published as { settings?: unknown }).settings);
    if (parsed.ok && parsed.form.definition.kind === 'health' && parsed.form.definition.health?.app === setup.app) return { id: String(row['key']), form: parsed.form };
  }
  return null;
}

/** From which age a person has a say of their own: the word's number, or the app's setting; never above the age they decide alone. */
export async function ownAge(db: Kysely<SourceDatabase>, setup: HealthSetup): Promise<number> {
  const { own, alone } = setup.word.age;
  if (typeof own === 'number') return Math.min(own, alone);
  const settings = setup.table(own.table);
  const value = settings === null || !settings.columns.has(own.column) ? null : await settingsColumn(db, settings.id, own.column);
  const years = Number(value);
  // A setting nobody filled is no permission: the guardian answers until they decide alone.
  return value === null || value === undefined || !Number.isInteger(years) || years < 0 ? alone : Math.min(years, alone);
}
