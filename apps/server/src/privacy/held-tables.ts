// SPDX-License-Identifier: MIT
/**
 * THE ADD-ON TABLES THAT SAY WHO HOLDS A ROW (`holders`: a pack of visits, a
 * gift card, a membership in a program), and what a person is told of such a
 * row when their data is looked up. What an erasure does to it is
 * `held-values.ts`.
 *
 * WHICH ROWS. By the address in one of the columns `holders.people` names, as
 * the staff erasure finds them, so nothing is erased that was not shown. One
 * row counts once, though two of its columns name the same person. The database
 * finds them and the code compares each again: MySQL reads `jose@` and `josé@`
 * as one. Every row is counted; the file holds the first 2,000, and
 * says how many are left out (`export.ts`).
 *
 * WHICH ADD-ONS. The whole workspace: every one. A request narrowed to some
 * apps: only an add-on whose every host is one of them. An add-on two shops
 * share does not say whose a voucher is, so neither shop's owner is shown it;
 * whoever manages privacy for the workspace is.
 *
 * WHAT OF A ROW. A row may name two people (who paid for a card, who it is
 * for), and the one must never read the other in their copy:
 *  - somebody else's address, name and key are left out. Two entries that
 *    share one `forgotten` mark are one person, so a mobile kept beside the
 *    address is theirs;
 *  - while somebody else is on the row, every word on it is left out too: a
 *    note could be about either. Amounts, dates and states stay;
 *  - on a row of their own, the rest is theirs, but for what is never handed
 *    out: a code (whoever has it can spend it), a keyed hash, a secret, words
 *    a stranger typed (who sent the card), and which member of staff did it.
 */
import { KEPT_BY_LAW_REASONS, type AddOnManifest, type Holders, type KeptByLawReason, type Outbox } from '@adminium/manifest';
import { appTablesRepo, manifestsRepo, realTableOf, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { tableOfReal } from '../installs/table-id.js';
import { rowKeyOf } from '../payments/payables.js';
import { isWordless, keptBack, type DeclaredColumn } from './held-columns.js';
import { findTrail, type HeldKeys, type TrailCandidate } from './held-trail.js';
import { addFound, type FoundRow } from './meta-sources.js';
import { addressIs, exported, NO_SECRETS, PRESENT } from './reading.js';
import type { AppScope } from './scope.js';
import type { FoundSource } from './types.js';
import { isAddress } from './values.js';

type HolderPerson = Holders['people'][number];

/** How many keys one `in` list carries, and how many rows are read at a time. */
const CHUNK = 500;

/** The add-on's mail about a row: its address goes when the row's does. */
interface HeldMail {
  table: ResolvedTable;
  link: string;
  to: string;
  status: string;
  error: string | undefined;
  skipReason: string | undefined;
}

export interface HolderTable {
  addOn: string;
  ref: string;
  table: ResolvedTable;
  holders: Holders;
  columns: readonly DeclaredColumn[];
  mail: HeldMail[];
  /** Every table of the add-on's there is: what happened to a row hangs off it on some of them. */
  all: readonly TrailCandidate[];
}

/** Whether an add-on's rows are within a request narrowed to some apps: every app it is attached to is one of them. */
const withinApps = (apps: AppScope, attachments: readonly { hostInstall: string }[]): boolean => apps === null || (attachments.length > 0 && attachments.every((one) => apps.has(one.hostInstall)));

/** The tables of the add-ons on this database that declare holders, within `apps` (none: every add-on's). */
export async function holderTablesOn(meta: MetaDb, connectionId: string, view: SnapshotView, apps: AppScope = null): Promise<HolderTable[]> {
  const addOns = (await manifestsRepo(meta, NO_SECRETS).list('add-on')).filter((entry) => entry.row.connectionId === connectionId && PRESENT.has(entry.row.status) && withinApps(apps, entry.attachments));
  const out: HolderTable[] = [];
  for (const entry of addOns) {
    const manifest = entry.document as AddOnManifest | null;
    const declared = (manifest?.requiredSchema?.tables ?? []).filter((table) => table.holders !== undefined && table.keep === undefined);
    if (declared.length === 0) continue;
    const addOn = entry.row.manifestKey;
    const records = (await appTablesRepo(meta).forInstall(connectionId, addOn)).filter((record) => record.state === 'created' || record.state === 'adopted');
    const tableOfRef = (ref: string): ResolvedTable | null => {
      const record = records.find((one) => one.ref === ref);
      const model = record === undefined ? undefined : tableOfReal(view.model, realTableOf(record));
      return model === undefined ? null : view.table(model.id);
    };
    const outbox = (manifest as { outbox?: Outbox } | null)?.outbox;
    const all = (manifest?.requiredSchema?.tables ?? []).flatMap((one): TrailCandidate[] => {
      const table = tableOfRef(one.ref);
      if (table === null) return [];
      const law = (one.keep as { law?: unknown } | undefined)?.law;
      return [{ ref: one.ref, table, columns: one.columns as readonly DeclaredColumn[], apart: one.holders !== undefined || one.ref === outbox?.table, law: (KEPT_BY_LAW_REASONS as readonly unknown[]).includes(law) ? (law as KeptByLawReason) : null }];
    });
    for (const one of declared) {
      const table = tableOfRef(one.ref);
      if (table === null || table.primaryKey.length !== 1) continue;
      const mail: HeldMail[] = [];
      const box = outbox === undefined ? null : tableOfRef(outbox.table);
      if (outbox !== undefined && box !== null && box.primaryKey.length > 0) {
        const boxColumns = manifest?.requiredSchema?.tables.find((candidate) => candidate.ref === outbox.table)?.columns ?? [];
        for (const link of Object.values(outbox.links ?? {})) {
          const column = boxColumns.find((candidate) => candidate.ref === link) as { references?: unknown } | undefined;
          if (column?.references !== one.ref) continue;
          mail.push({ table: box, link, to: outbox.columns.to, status: outbox.columns.status, error: outbox.columns.error, skipReason: outbox.columns.skipReason });
        }
      }
      out.push({ addOn, ref: one.ref, table, holders: one.holders!, columns: one.columns as readonly DeclaredColumn[], mail, all });
    }
  }
  return out;
}

/** Every database with such a table, and its tables. */
export async function heldDatabases(deps: { meta: MetaDb }, apps: AppScope = null): Promise<{ connectionId: string; view: SnapshotView; tables: HolderTable[] }[]> {
  const addOns = (await manifestsRepo(deps.meta, NO_SECRETS).list('add-on')).filter((entry) => entry.row.connectionId !== null && PRESENT.has(entry.row.status));
  const connections = [...new Set(addOns.filter((entry) => ((entry.document as AddOnManifest | null)?.requiredSchema?.tables ?? []).some((table) => table.holders !== undefined)).map((entry) => entry.row.connectionId as string))];
  const out: { connectionId: string; view: SnapshotView; tables: HolderTable[] }[] = [];
  for (const connectionId of connections) {
    let view: SnapshotView;
    try {
      view = await loadSnapshotView(deps.meta, connectionId, { forPrivacy: true });
    } catch {
      continue;
    }
    const tables = await holderTablesOn(deps.meta, connectionId, view, apps);
    if (tables.length > 0) out.push({ connectionId, view, tables });
  }
  return out;
}

const filled = (value: unknown): boolean => value !== null && value !== undefined && value !== '';

/** What of a held row is this person's to read, and whether somebody else is on it. */
export function theirPartOf(held: Pick<HolderTable, 'holders' | 'columns' | 'table'>, row: Row, address: string): { columns: Set<string>; someoneElse: boolean } {
  const { people } = held.holders;
  const byAddress = people.filter((one) => isAddress(row[one.email], address));
  const marks = new Set(byAddress.map((one) => one.forgotten));
  // The same mark is the same person; an address of its own that is another one is read as somebody else's all the same.
  const isTheirs = (one: HolderPerson): boolean => byAddress.includes(one) || (marks.has(one.forgotten) && !filled(row[one.email]));
  const theirs = people.filter(isTheirs);
  const others = people.filter((one) => !isTheirs(one));
  const someoneElse = others.some((one) => filled(row[one.email]) || (one.name !== undefined && filled(row[one.name])));
  const named = (list: readonly HolderPerson[]): string[] => list.flatMap((one) => [one.email, ...(one.name === undefined ? [] : [one.name])]);
  const own = new Set(named(theirs));
  const notTheirs = new Set(named(others).filter((column) => !own.has(column)));
  const columns = new Set<string>();
  for (const column of held.columns) {
    if (keptBack(column) || notTheirs.has(column.ref)) continue;
    if (!own.has(column.ref)) {
      const words = !isWordless(column);
      if (words && someoneElse && column.rules?.['codeLast4'] === undefined) continue;
      if (words && (column.rules?.['plainText'] !== undefined || column.rules?.['personal'] === true || held.table.columns.get(column.ref)?.masked === true)) continue;
    }
    columns.add(column.ref);
  }
  return { columns, someoneElse };
}

export interface HeldFound {
  sources: FoundSource[];
  /** Rows that name nobody but them: what Adminium keeps about such a row is theirs too. */
  rows: FoundRow[];
  /** Rows of read-logged tables among them. */
  logged: { connectionId: string; tableRef: string; rowKey: string; subjectKey: string | null }[];
  /** The name on the first row that has one. */
  name: string | null;
}

/** What a person holds on the add-ons' tables, by their address, and the add-on's mail to them about it. */
export async function findHeld(deps: { meta: MetaDb; manager: Pick<ConnectionManager, 'data'> }, address: string, apps: AppScope): Promise<HeldFound> {
  const out: HeldFound = { sources: [], rows: [], logged: [], name: null };
  const note = (connectionId: string, table: ResolvedTable, key: string, row: Row): void => {
    const subject = table.table.readLog?.subject;
    if (subject !== undefined) out.logged.push({ connectionId, tableRef: table.id, rowKey: key, subjectKey: filled(row[subject]) ? String(row[subject]) : null });
  };
  for (const one of await heldDatabases(deps, apps)) {
    const { db } = await deps.manager.data(one.connectionId);
    /** The mail of each add-on, one message once: a voucher's mail may name its owner too. */
    const mails = new Map<string, FoundSource>();
    const told = new Map<string, Set<string>>();
    /** What is theirs on each add-on's tables: what happened to it hangs off these. */
    const holding = new Map<string, { all: readonly TrailCandidate[]; keys: Map<string, HeldKeys> }>();
    for (const held of one.tables) {
      const rows = await rowsOfAddress(db, held, address);
      if (rows.length === 0) continue;
      const source = sourceOf('copy', `held-${held.addOn}-${held.ref}`, one.connectionId, held.table, held.addOn, held.ref);
      const theirs: HeldKeys = { keys: new Map(), shared: new Set() };
      const ofAddOn = holding.get(held.addOn) ?? { all: held.all, keys: new Map<string, HeldKeys>() };
      holding.set(held.addOn, ofAddOn);
      ofAddOn.keys.set(held.ref, theirs);
      for (const row of rows) {
        const key = rowKeyOf(held.table, row);
        const { columns, someoneElse } = theirPartOf(held, row, address);
        addFound(source, key, () => exported(held.table, row, columns));
        const own = row[held.table.primaryKey[0]!];
        theirs.keys.set(String(own), own);
        if (someoneElse) theirs.shared.add(String(own));
        if (!someoneElse) out.rows.push({ connectionId: one.connectionId, table: held.table.id, tableName: held.table.name, key, copy: true });
        note(one.connectionId, held.table, key, row);
        for (const holder of held.holders.people) {
          const name = holder.name === undefined || !isAddress(row[holder.email], address) ? null : row[holder.name];
          // A number kept in the place of a name is no name.
          if (out.name === null && typeof name === 'string' && /\p{L}/u.test(name)) out.name = name.trim();
        }
      }
      out.sources.push(source);
      const pk = held.table.primaryKey[0]!;
      for (const mail of held.mail) {
        const box = mails.get(mail.table.id) ?? sourceOf('outbox', `held-${held.addOn}-mail`, one.connectionId, mail.table, held.addOn, 'outbox');
        for (const message of await mailAbout(db, mail, rows.map((row) => row[pk]), address)) {
          const key = rowKeyOf(mail.table, message);
          const seen = told.get(mail.table.id) ?? new Set<string>();
          if (seen.has(key)) continue;
          told.set(mail.table.id, seen.add(key));
          addFound(box, key, () => exported(mail.table, message));
        }
        if (box.count > 0) mails.set(mail.table.id, box);
      }
    }
    for (const [addOn, { all, keys }] of holding) {
      const trail = await findTrail(
        db,
        all,
        keys,
        address,
        (table) => ({ ...sourceOf('copy', `held-${addOn}-${table.ref}`, one.connectionId, table.table, addOn, table.ref), held: 'trail', keptByLaw: table.law }),
        (table, key, row) => note(one.connectionId, table.table, key, row),
      );
      out.sources.push(...trail);
    }
    out.sources.push(...mails.values());
  }
  return out;
}

const sourceOf = (kind: 'copy' | 'outbox', id: string, connectionId: string, table: ResolvedTable, addOn: string, ref: string): FoundSource => ({
  id,
  kind,
  group: 'held',
  // A card or a pass is theirs, and no copy of their details.
  ...(kind === 'copy' ? { held: 'row' as const } : {}),
  connectionId,
  table: table.id,
  app: addOn,
  ref,
  label: table.table.label ?? table.name,
  keptByLaw: null,
  count: 0,
  keys: [],
  rows: [],
});

/** The rows with the address in any of the columns that name a person, each once: all of them, read a part at a time. */
export async function rowsOfAddress(db: Kysely<SourceDatabase>, held: Pick<HolderTable, 'holders' | 'table'>, address: string): Promise<Row[]> {
  const naming = held.holders.people.map((one) => one.email).filter((column) => held.table.columns.has(column));
  if (naming.length === 0 || address === '') return [];
  const pk = held.table.primaryKey[0]!;
  const out: Row[] = [];
  let last: Row | undefined;
  for (;;) {
    let query = db
      .selectFrom(held.table.id as never)
      .selectAll()
      .where(sql<boolean>`(${sql.join(naming.map((column) => addressIs(column, address)), sql` or `)})`);
    if (last !== undefined) query = query.where(sql.ref(pk), '>', last[pk] as never);
    const rows = (await query.orderBy(sql.ref(pk) as never).limit(CHUNK).execute()) as Row[];
    out.push(...rows.filter((row) => naming.some((column) => isAddress(row[column], address))));
    if (rows.length < CHUNK) return out;
    last = rows[rows.length - 1]!;
  }
}

/** The add-on's mail to the address about these rows. */
async function mailAbout(db: Kysely<SourceDatabase>, mail: HeldMail, keys: readonly unknown[], address: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let at = 0; at < keys.length; at += CHUNK) {
    const part = keys.slice(at, at + CHUNK);
    const rows = (await db.selectFrom(mail.table.id as never).selectAll().where(sql.ref(mail.link), 'in', part as never).where(addressIs(mail.to, address)).execute()) as Row[];
    out.push(...rows.filter((row) => isAddress(row[mail.to], address)));
  }
  return out;
}
