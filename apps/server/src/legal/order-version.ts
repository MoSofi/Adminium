// SPDX-License-Identifier: MIT
/**
 * THE LEGAL TEXTS AN ORDER WAS PLACED UNDER (`rules.legalVersion`).
 *
 * An app puts the rule on a nullable text column of a table its customers
 * create rows of (an order, a booking). The column keeps the id of one of the
 * install's own published versions (`legal/store.ts`): the contract record of
 * what the customer was shown when they placed it. Meta and the app's
 * database are two databases, so no foreign key can hold it: it is judged
 * here, as the row is written, by a before hook every door reaches (the
 * public batch, a staff form, a rule, an import, an add-on's write).
 *
 * ─── WHAT A WRITE MAY SAY ──────────────────────────────────────────────────
 *  - The browser writes the version NUMBER it showed (the public legal read's
 *    `version`), or the version's id. Taken: the install's newest version, or
 *    the one it replaced while the newest was published less than
 *    {@link LEGAL_VERSION_GRACE_MS} ago (a tab left open through a publish).
 *    Anything else — another install's, an old one, a number never
 *    published — is refused, 409 `LEGAL_VERSION_MOVED` with the newest
 *    number, and the page reads the texts again. The column then holds the
 *    version's own id as Adminium spells it, never the browser's string.
 *  - A customer's create that sends none (a tab opened before the update, a
 *    customer build that does not know the column yet) takes the newest
 *    version and is marked as assumed. {@link MISSING_LEGAL_VERSION} says so;
 *    the next release turns it to `refuse` in that one line.
 *  - A create by staff, a rule, an add-on or a file of new rows that names
 *    none takes the newest version. Staff never accept for a customer: the
 *    moment is stamped only for a customer's own write.
 *  - Nothing is published yet: the column stays empty, and the order is
 *    taken (the owner is told the texts are missing, never anything paused).
 *  - A change that repeats the version a row holds, by its id or by its
 *    number in the row's own install, is dropped. A customer's own such
 *    change still stamps the moment, once, on a row with none yet (a quote
 *    staff made, accepted under the texts it was made under).
 *  - A customer's own change may name a NEWER version (a change of dates
 *    that makes a new duty to pay is accepted under the texts the page
 *    showed): taken as on a create (the newest, or the one it replaced while
 *    recent; else 409 `LEGAL_VERSION_MOVED`), and stamped again. A version
 *    older than the one the row holds is refused, 409 `LEGAL_VERSION_FIXED`,
 *    and so is any other writer's change: staff never accept for a customer.
 *  - The moment (`acceptedAt`) and the mark (`assumed`) are Adminium's: a
 *    value any writer sends for them is dropped.
 *  - History (an app's sample rows, an undo) keeps what it carries.
 */
import { appTablesRepo, keptRead, legalTextsRepo, type LegalSource, type LegalVersion, type MetaDb } from '@adminium/meta';

import type { EffectiveTable } from '../connections/effective-schema.js';
import type { BeforeWriteEvent, HookTiming, RecordHooks, WriteAction, WriteContext, WriteTarget } from '../crud/write-service.js';
import { AppError } from '../errors.js';
import { installOnConnection, installsOf } from '../installs/resolve.js';

/** How long the version a publish replaced is still taken from a page that showed it. */
export const LEGAL_VERSION_GRACE_MS = 2 * 60 * 60 * 1_000;

/**
 * A customer's create that sends no version: `assume` the newest (marked so),
 * or `refuse` it. `assume` for one release, while customer builds and open
 * tabs from before the rule catch up; then this line turns to `refuse`.
 */
export const MISSING_LEGAL_VERSION: 'assume' | 'refuse' = 'assume';

/** The order-version column of a table, with the two columns Adminium writes beside it; null when it has none. */
export interface LegalVersionColumn {
  column: string;
  acceptedAt?: string | undefined;
  assumed?: string | undefined;
}

export function legalVersionColumnOf(table: Pick<EffectiveTable, 'columns'>): LegalVersionColumn | null {
  const found = table.columns.find((column) => column.legalVersion !== undefined);
  if (found?.legalVersion === undefined) return null;
  return { column: found.name, acceptedAt: found.legalVersion.acceptedAt, assumed: found.legalVersion.assumed };
}

const empty = (value: unknown): boolean => value === null || value === undefined || value === '';

/** What a write named: a number, an id, or something that is neither. */
type Named = { number: number } | { id: string } | null;

function namedIn(value: unknown): Named {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? { number: value } : null;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (/^\d{1,9}$/.test(text)) return Number(text) > 0 ? { number: Number(text) } : null;
  if (/^lgv_[0-9a-z]{26}$/i.test(text)) return { id: text };
  return null;
}

/** The install whose table this is, on this database; null for a table no installed app made. Asked once for the rows of one save. */
const installOfTable = (meta: MetaDb, connectionId: string, tableId: string): Promise<string | null> =>
  keptRead(meta, ['adminium_app_tables', 'adminium_manifests', 'adminium_manifest_attachments'], `install-of-table:${connectionId}:${tableId}`, () => findInstallOfTable(meta, connectionId, tableId));

/** The scope whose texts an install's orders are placed under. */
const sourceOf = (meta: MetaDb, installId: string | null): Promise<LegalSource | null> =>
  installId === null ? Promise.resolve(null) : keptRead(meta, ['adminium_legal_sources'], `legal-source:${installId}`, () => legalTextsRepo(meta).sourceOfInstall(installId));

async function findInstallOfTable(meta: MetaDb, connectionId: string, tableId: string): Promise<string | null> {
  const name = tableId.slice(tableId.lastIndexOf('.') + 1);
  const record = (await appTablesRepo(meta).forConnection(connectionId)).find((one) => one.role === 'app' && one.state !== 'dropped' && one.tableName === name);
  if (record === undefined) return null;
  return (await installOnConnection(installsOf(meta), record.appKey, connectionId))?.row.id ?? null;
}

/** The versions a page may still have shown: the newest, and the one it replaced while it is recent. */
async function takenVersions(meta: MetaDb, scope: string, now: number): Promise<LegalVersion[]> {
  const two = await legalTextsRepo(meta).history(scope, 2);
  const [newest, before] = two;
  if (newest === undefined) return [];
  return before !== undefined && now - newest.publishedAt < LEGAL_VERSION_GRACE_MS ? [newest, before] : [newest];
}

/**
 * Whether an update names, by its number, the very version a row holds: the
 * browser sends the number it showed, the row keeps the id. The number is
 * read in the row's own install, so another install's version 3 is not ours.
 */
async function repeatsNumber(meta: MetaDb, event: Pick<BeforeWriteEvent, 'target'>, sent: unknown, stored: unknown): Promise<boolean> {
  const named = namedIn(sent);
  if (named === null || !('number' in named) || typeof stored !== 'string' || stored === '') return false;
  const installId = await installOfTable(meta, event.target.connectionId, event.target.table.id);
  const scope = await sourceOf(meta, installId);
  if (scope === null) return false;
  const version = await legalTextsRepo(meta).version(scope.scope, named.number);
  return version !== null && version.id.toLowerCase() === stored.toLowerCase();
}

/** A write refused for the legal texts version it named: what every door answers as it is, 409 with the newest number. */
export class LegalVersionRefused extends AppError {
  override readonly name = 'LegalVersionRefused';
}

const moved = (newest: number | null) =>
  new LegalVersionRefused(409, 'LEGAL_VERSION_MOVED', 'The legal texts changed while the page was open: read them again, then place the order.', { latest: newest });

const fixed = (column: string) =>
  new LegalVersionRefused(409, 'LEGAL_VERSION_FIXED', 'The legal texts an order was placed under are kept as they were: only the customer may accept newer ones, never older.', { column });

export interface LegalVersionDeps {
  meta: MetaDb;
  now?: (() => number) | undefined;
  /** Told of each customer's order that sent no version and was given the newest. */
  onAssumed?: ((fields: { installId: string; table: string; version: number }) => void) | undefined;
}

/** Whether a write brings history, which keeps what it carries. */
const bringsHistory = (context: WriteContext): boolean => context.origin === 'undo' || (context.origin === 'import' && context.stamps !== 'left-out');

/** Whether a write is a customer's own, through a public door. */
const customers = (context: WriteContext): boolean => context.origin === 'public' || context.publicKey !== undefined;

/** Judge one write of a table with an order-version column: the values are made what is kept, or the write is refused. */
export async function judgeLegalVersion(deps: LegalVersionDeps, event: Pick<BeforeWriteEvent, 'action' | 'target' | 'values' | 'record' | 'context'>): Promise<void> {
  const found = legalVersionColumnOf(event.target.table.table);
  if (found === null || event.action === 'delete' || bringsHistory(event.context)) return;
  const { values, record } = event;
  const has = (column: string): boolean => Object.prototype.hasOwnProperty.call(values, column);
  // The moment and the mark are Adminium's alone.
  for (const side of [found.acceptedAt, found.assumed]) if (side !== undefined && has(side)) delete values[side];

  if (event.action === 'update') {
    if (!has(found.column)) return;
    const stored = record?.[found.column];
    if ((empty(values[found.column]) && empty(stored)) || String(values[found.column] ?? '').toLowerCase() === String(stored ?? '').toLowerCase() || (await repeatsNumber(deps.meta, event, values[found.column], stored))) {
      // The customer's first acceptance of the version the row already holds (a quote staff made, accepted under the
      // same texts): the moment is stamped. The version stays as it is, and an acceptance already stamped never moves.
      if (customers(event.context) && !empty(values[found.column]) && found.acceptedAt !== undefined && empty(record?.[found.acceptedAt])) {
        values[found.acceptedAt] = new Date(deps.now?.() ?? Date.now()).toISOString();
        if (found.assumed !== undefined) values[found.assumed] = false;
      }
      delete values[found.column];
      return;
    }
    if (!customers(event.context) || empty(values[found.column])) throw fixed(found.column);
  }

  const now = deps.now?.() ?? Date.now();
  const installId = await installOfTable(deps.meta, event.target.connectionId, event.target.table.id);
  const scope = await sourceOf(deps.meta, installId);
  const taken = scope === null ? [] : await takenVersions(deps.meta, scope.scope, now);
  const newest = taken[0] ?? null;
  const customer = customers(event.context);
  const sent = has(found.column) && !empty(values[found.column]) ? values[found.column] : undefined;
  const stamp = (assumed: boolean): void => {
    if (!customer) return;
    if (found.acceptedAt !== undefined) values[found.acceptedAt] = new Date(now).toISOString();
    if (found.assumed !== undefined) values[found.assumed] = assumed;
  };

  if (sent !== undefined) {
    const named = namedIn(sent);
    const version = named === null ? undefined : taken.find((one) => ('number' in named ? one.number === named.number : one.id.toLowerCase() === named.id.toLowerCase()));
    if (version === undefined) throw moved(newest?.number ?? null);
    if (event.action === 'update') {
      // A customer accepts a change under newer texts, never under older ones than the row keeps.
      const stored = record?.[found.column];
      const kept = typeof stored === 'string' && stored !== '' ? await legalTextsRepo(deps.meta).versionById(stored) : null;
      if (kept !== null && kept.number > version.number) throw fixed(found.column);
    }
    values[found.column] = version.id;
    stamp(false);
    return;
  }
  // Nothing published yet: nothing to keep, and the order is taken.
  if (newest === null) {
    if (has(found.column)) values[found.column] = null;
    return;
  }
  if (customer && MISSING_LEGAL_VERSION === 'refuse') throw moved(newest.number);
  values[found.column] = newest.id;
  stamp(customer);
  if (customer && installId !== null) deps.onAssumed?.({ installId, table: event.target.table.id, version: newest.number });
}

/**
 * The write service's hooks with the order-version judge added: the
 * project's hooks run first, so nothing they set survives the judge.
 */
export function withLegalVersions(inner: RecordHooks, deps: LegalVersionDeps): RecordHooks {
  const judged = (target: WriteTarget, action: WriteAction): boolean => action !== 'delete' && legalVersionColumnOf(target.table.table) !== null;
  return {
    async wants(timing: HookTiming, action: WriteAction, target: WriteTarget, context: WriteContext): Promise<boolean> {
      if (await inner.wants(timing, action, target, context)) return true;
      return timing === 'before' && judged(target, action);
    },
    async before(event: BeforeWriteEvent): Promise<void> {
      if (await inner.wants('before', event.action, event.target, event.context)) await inner.before(event);
      if (judged(event.target, event.action)) await judgeLegalVersion(deps, event);
    },
    after: (event) => inner.after(event),
  };
}
