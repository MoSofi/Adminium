// SPDX-License-Identifier: MIT
/**
 * WHAT ONE READER OF A MAIL MAY READ, asked when the mail goes: an app names a
 * public entry of its customer key (`readsAs` on a producer, `from.entry` in a
 * list), and this reads that entry as the person the mail is for would read it
 * signed in. The parts are the ones the public list route is made of: the
 * entry's own filters, the claim, the parent's row and gate, what they hold,
 * what is withheld from them, and the same `runList`. So a page and a mail
 * agree on every row and every column.
 *
 * The reader is the person whose own row holds the address the mail goes to,
 * read through the sign-in entry: somebody banned there is nobody here either.
 *
 * No answer is ever "probably". An entry that is gone, or asks for more than
 * who signed in, says so and no mail goes; a database that cannot be asked
 * throws, and the caller waits.
 */
import type { Dialect } from '@adminium/engine';
import type { AppManifest, Except } from '@adminium/manifest';
import { CUSTOMER_KEY_PURPOSE, type MetaDb } from '@adminium/meta';
import { sql, type Expression, type Kysely, type SqlBool } from 'kysely';

import { publicEntryRefs, servedPublicEntries } from '../apps/manifest-public.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { RecordFilter } from '../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { wallTimesAsInstants } from '../crud/instants.js';
import { runList } from '../crud/list.js';
import type { Row } from '../crud/mask.js';
import { rowKeyOf } from '../payments/payables.js';
import { claimPredicateFor, combinePredicates, type PublicSessionContext } from '../public-api/claim.js';
import { gatedReadOf } from '../public-api/gated-read.js';
import { holdingOf, type HoldsAnswer } from '../public-api/holds.js';
import { linkIdentityOf, personByKey } from '../public-api/link-identity.js';
import { mandatoryAt } from '../public-api/relative-filters.js';
import type { ResolvedKey } from '../public-api/resolve.js';
import type { CompiledResource } from '../public-api/scope.js';
import { readerFor, visibilityHeld, type HoldsOf } from '../public-api/visible-with.js';
import { withholding, type TableWithholds } from '../public-api/withhold.js';
import { withOpenDoors } from '../rbac/app-parts.js';

/** One list of a reader's own rows. */
export interface ReaderList {
  /** The entry, by its `name` in the manifest. */
  entry: string;
  under?: { column: string; value: unknown } | undefined;
  since?: { column: string; days: number } | undefined;
  orderBy?: string | undefined;
  limit?: number | undefined;
  /** Rows about people this reader left out; its tables the database's own. */
  except?: readonly Except[] | undefined;
}

export interface ReaderContext {
  meta: MetaDb;
  /** The app's customer key as it stands, or null when it has none. */
  key: ResolvedKey | null;
  /** The app as installed, and the names its tables have in the database. */
  manifest: AppManifest | null;
  names: Readonly<Record<string, string>>;
  db: Kysely<SourceDatabase>;
  view: SnapshotView;
  dialect: Dialect;
  /** Every `withhold` the app's public entries declare, by table. */
  withholds: TableWithholds;
  now: number;
}

/** The people a mail can be judged for: the key's sign-in table, one person at a time. */
export interface MailReaders {
  /** The person of this row of `table`, or null when they could not sign in now. */
  readerOf(table: string, person: Row, opts?: { rehearsing?: boolean }): Promise<MailReader | null>;
}

export interface MailReader {
  /** The person's own row and key. */
  person: Row;
  value: unknown;
  /** The row as the entry shows it to them: every column it does not show is null. Null when they may not read it. */
  row(entry: string, table: ResolvedTable, record: Row): Promise<Row | null>;
  /** A page of the entry's rows for them, in the same words; empty when they may read none. */
  list(list: ReaderList): Promise<{ table: ResolvedTable | null; rows: Row[] }>;
}

/** An entry a mail cannot be judged by: gone, renamed, or asking for more than who signed in. */
export class ReaderEntryGone extends Error {
  constructor() {
    super('The page this email is judged by is not there any more');
    this.name = 'ReaderEntryGone';
  }
}

const DAY_MS = 86_400_000;
/** A row nobody's: a filter that keeps nothing. */
const nothing = (table: ResolvedTable): RecordFilter => ({ column: table.primaryKey[0]!, op: 'is_null' });

export async function mailReaders(ctx: ReaderContext): Promise<MailReaders> {
  const { meta, db, view, dialect, now } = ctx;
  // An entry of a part of the app that is off is not there, as on every door.
  const key = ctx.key === null ? null : await withOpenDoors(meta, ctx.key);
  const identity = key === null ? null : linkIdentityOf(key.scope);
  const people = identity === null ? null : view.table(identity.resource.table);
  // The address of each entry of the customer key that has a name, as the install gave it.
  const refs = new Map<string, string>();
  if (ctx.manifest !== null) {
    const entries = servedPublicEntries(ctx.manifest);
    publicEntryRefs(entries, ctx.names).forEach((ref, i) => {
      const entry = entries[i]!;
      if (entry.name !== undefined && (entry.key ?? CUSTOMER_KEY_PURPOSE) === CUSTOMER_KEY_PURPOSE) refs.set(entry.name, ref);
    });
  }

  return {
    async readerOf(table, person, opts = {}) {
      if (key === null || identity === null || people === null) throw new ReaderEntryGone();
      if (view.table(table).id !== people.id) throw new ReaderEntryGone();
      const value = person[identity.column];
      if (typeof value !== 'string' && typeof value !== 'number') return null;
      const scope = key.scope;
      const found = await personByKey({ db, view, table: people, identity, timezone: scope.timezone, dialect, value });
      if (found === null) return null;
      const session: PublicSessionContext = { id: 'mail', keyId: key.keyId, grant: { ref: identity.ref, column: identity.column, value }, level: 'verified', kind: 'link' };
      const customerKey = rowKeyOf(people, found);
      const answers = new Map<string, Promise<HoldsAnswer>>();
      const holdsOf: HoldsOf = (resource) => {
        const known =
          answers.get(resource.ref) ??
          (resource.holds === undefined
            ? Promise.resolve<HoldsAnswer>({ kind: 'none' })
            : holdingOf(resource.holds, { meta, db: db as never, view, dialect, connectionId: key.connectionId, appKey: key.managedBy, customerKey, rehearsing: opts.rehearsing === true, now, timezone: scope.timezone, target: gatedReadOf(scope, view, now) }));
        answers.set(resource.ref, known);
        return known;
      };

      /** The entry's read for this person: null when nothing of it is theirs. */
      const readOf = async (entry: string) => {
        const ref = refs.get(entry);
        const resource: CompiledResource | undefined = ref === undefined ? undefined : scope.byRef.get(ref);
        if (resource === undefined || resource.kind !== 'records' || !resource.actions.has('read')) throw new ReaderEntryGone();
        // More than who signed in: a code, a staff member's screen, a family link, an address.
        if (resource.ofStaff === true || resource.family === true || (resource.unlockBy ?? null) !== null || resource.heldBy !== undefined) throw new ReaderEntryGone();
        const own = view.table(resource.table);
        const claim = claimPredicateFor(resource, session);
        if (!claim.reachable) return null;
        const visibility = await visibilityHeld({ scope, resource, session, view, now: new Date(now) }, holdsOf);
        if (!visibility.reachable) return null;
        const held = resource.holds === undefined ? null : await holdsOf(resource);
        if (held?.kind === 'none') return null;
        return {
          resource,
          table: own,
          reader: readerFor({ db, dialect, view }, own, visibility),
          predicate: combinePredicates(combinePredicates(mandatoryAt(resource.where, own, scope.timezone, new Date(now)), claim.predicate), held?.kind === 'only' ? held.filter : null),
          withheld: withholding(resource, scope, session, view, own, ctx.withholds, key.purpose),
        };
      };
      const read = async (at: NonNullable<Awaited<ReturnType<typeof readOf>>>, more: RecordFilter | null, params: { limit: number; order?: string }, through?: (outer: string) => Expression<SqlBool>): Promise<Row[]> => {
        const mandatory = combinePredicates(at.predicate, more);
        const page = await runList({
          db: at.reader,
          view,
          table: at.table,
          params: { ...params, count: 'none' },
          canReadPii: false,
          dialect,
          ...(mandatory === null ? {} : { mandatory }),
          ...(through === undefined ? {} : { through }),
          exposeColumns: at.withheld.expose,
          searchColumns: [],
        });
        await at.withheld.prepare(db, page.data);
        // A masked column arrives as null: a mail prints it empty.
        return page.data.map((row) => wallTimesAsInstants(at.withheld.apply(row), at.table.columns, dialect));
      };
      /** Not themself, and nobody they have a row about. */
      const exceptOn = (rules: readonly Except[]) => (outer: string): Expression<SqlBool> =>
        sql<SqlBool>`(${sql.join(
          rules.map((rule) => {
            const said = sql.ref(`${outer}.${rule.is}`);
            if (!('table' in rule)) return sql`(${said} is null or ${said} <> ${value})`;
            return sql`not exists (select 1 from ${sql.table(view.table(rule.table).id)} as adm_except where ${sql.ref(`adm_except.${rule.person}`)} = ${value} and ${sql.ref(`adm_except.${rule.other}`)} = ${said})`;
          }),
          sql` and `,
        )})`;

      return {
        person: found,
        value,
        async row(entry, table, record) {
          const at = await readOf(entry);
          if (at === null) return null;
          if (at.table.id !== table.id) throw new ReaderEntryGone();
          const pk = table.primaryKey.map((column): RecordFilter => ({ column, op: 'eq', value: record[column] as never }));
          if (pk.length === 0) throw new ReaderEntryGone();
          const [shown] = await read(at, pk.length === 1 ? pk[0]! : { and: pk }, { limit: 1 });
          if (shown === undefined) return null;
          const out: Row = {};
          for (const column of table.columns.keys()) out[column] = shown[column] ?? null;
          for (const column of table.primaryKey) out[column] = record[column];
          return out;
        },
        async list(list) {
          const at = await readOf(list.entry);
          if (at === null) return { table: null, rows: [] };
          const { table: own } = at;
          const hides = (column: string) => !own.columns.has(column) || !at.resource.expose.includes(column) || at.withheld.columns.has(column);
          const wanted: RecordFilter[] = [];
          if (list.under !== undefined) {
            if (!own.columns.has(list.under.column)) throw new ReaderEntryGone();
            wanted.push(list.under.value === null || list.under.value === undefined ? nothing(own) : { column: list.under.column, op: 'eq', value: list.under.value as never });
          }
          // Ordered or bounded by a column this person is not shown: the order would tell what it holds.
          const order = list.orderBy?.split('.');
          if ((order !== undefined && hides(order[0]!)) || (list.since !== undefined && hides(list.since.column))) throw new ReaderEntryGone();
          if (list.since !== undefined) {
            const from = new Date(now - list.since.days * DAY_MS).toISOString();
            wanted.push({ column: list.since.column, op: 'gte', value: own.columns.get(list.since.column)!.logicalType === 'date' ? from.slice(0, 10) : from });
          }
          const more = wanted.length === 0 ? null : wanted.length === 1 ? wanted[0]! : { and: wanted };
          const rows = await read(at, more, { limit: Math.min(50, Math.max(1, list.limit ?? 50)), ...(list.orderBy === undefined ? {} : { order: list.orderBy }) }, list.except === undefined || list.except.length === 0 ? undefined : exceptOn(list.except));
          return { table: own, rows };
        },
      };
    },
  };
}
