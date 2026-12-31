// SPDX-License-Identifier: MIT
/**
 * The installed apps, and the add-ons that sell, that say what they have for the books, each with its
 * tables as they stand in its database. Asked before every single create, so
 * a manifest is read once for as long as it stays the same one.
 */
import { createHash } from 'node:crypto';

import { booksPayable, booksSchema, shapeBooksSchema, type BooksCards, type BooksTakings, type SavedPayable, type ShapeBooks } from '@adminium/manifest';
import { appTablesRepo, connectionTenantConfig, manifestsRepo, realTableOf, type AppTableRecord, type CredentialCrypto, type MetaDb } from '@adminium/meta';
import type { Dialect } from '@adminium/engine';
import type { Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../../connections/manager.js';
import { keptView } from '../../connections/kept-schema.js';
import type { ResolvedTable, SnapshotView } from '../../crud/identifiers.js';
import { loadAppParts, partIsOn } from '../../rbac/app-parts.js';

const NO_SECRETS: CredentialCrypto = {
  encrypt: () => {
    throw new Error('the books read no licence key');
  },
  decrypt: () => {
    throw new Error('the books read no licence key');
  },
};

export interface PlacesDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
}

/** One kind of takings, on the app's real tables. */
export interface TakingsEntry {
  word: BooksTakings;
  orders: ResolvedTable;
  payments: ResolvedTable;
  /** `links`: every column by which a payment of this table names what it is for, also what is no takings. */
  pay: { link: string; links: readonly string[]; amount: string; minor: boolean; at: string; method: string; online: ReadonlySet<string>; provider: string | null; reference: string; currency: string | null };
  refunds: {
    table: ResolvedTable;
    payment: string;
    amount: string;
    state: string;
    at: string;
    /** When the money of one that was only asked for went. */
    done: string | null;
    way: string | null;
    /** The refund's own link to its order, where it has exactly one. */
    order: string | null;
    via: { column: string; table: ResolvedTable; parts: Readonly<Record<string, string>> } | null;
  } | null;
  currency: SavedPayable['currency'];
}

/** The invoices of an app, by its own tables. */
export interface InvoicesEntry {
  word: ShapeBooks;
  document: ResolvedTable;
  parts: ReadonlyMap<string, { table: ResolvedTable; link: string }>;
  /** Who an invoice is for: columns of the document or of a row it links to. Null: what the app says of it names no column that is there. */
  party: Readonly<Record<string, { via: string | null; table: ResolvedTable; column: string }>> | null;
}

/** Gift cards an add-on sells on a page of its own. */
export interface CardsEntry {
  ledger: ResolvedTable;
  amount: string;
  at: string;
  /** The table a row came from, as `<app>:<table>`. */
  source: string | null;
  /** Null: this version of the add-on does not say how its rows go to the books, so none does. */
  way: BooksCards['way'] | null;
  /** The ledger's link to its card. */
  card: string;
  cards: ResolvedTable;
  balance: string;
}

export interface AppPlace {
  /** The app (or an add-on that sells) and its database, in at most 40 signs: the same one for ever. */
  place: string;
  appKey: string;
  appName: string;
  connectionId: string;
  timezone: string;
  /** The currency of its database. */
  currency: string | null;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  takings: readonly TakingsEntry[];
  drawers: readonly { id: string; table: ResolvedTable; amount: string; at: string }[];
  cards: CardsEntry | null;
  invoices: InvoicesEntry | null;
  /** A table of the app by its name in the manifest. */
  tableOf(ref: string): ResolvedTable | null;
}

type SaidCards = Omit<BooksCards, 'way'> & { way: BooksCards['way'] | null };
/** Offers sold gift cards before it could say so to the books. What it sold is told to the owner, and never booked. */
const EARLIER_CARDS: Readonly<Record<string, SaidCards>> = { offers: { table: 'card_ledger', amount: 'amount', at: 'at', source: 'source_table', way: null, balances: { table: 'gift_cards', amount: 'balance' } } };

/** What a manifest says of the books, without the rest of it. */
interface Said {
  name: string;
  books: { takings: readonly BooksTakings[]; drawers: readonly { table: string; amount: string; at: string }[]; cards: SaidCards | null } | null;
  payables: { payables: readonly SavedPayable[] };
  tables: readonly { ref: string; module?: string; columns: readonly { ref: string; type: string; references?: string }[] }[];
  parties: readonly { table: string; mapping: Record<string, unknown> }[];
}
/** The shapes an add-on says how to book, by `invoice@3`. */
type Shapes = ReadonlyMap<string, ShapeBooks>;

const hash = (text: string, length: number): string => createHash('sha256').update(text).digest('hex').slice(0, length);

/** The name of an app on a database. */
export const placeOfApp = (appKey: string, connectionId: string): string => `${appKey.length <= 24 ? appKey : `${appKey.slice(0, 15)}-${hash(appKey, 8)}`}.${hash(connectionId, 8)}`;

/** Whether an app's days go to the books: those of its orders, or of the gift cards an add-on sells. */
export const hasDays = (place: Pick<AppPlace, 'takings' | 'cards'>): boolean => place.takings.length > 0 || (place.cards !== null && place.cards.way !== null);

interface Doc {
  name?: unknown;
  books?: unknown;
  payments?: { payables?: readonly unknown[] };
  requiredSchema?: { tables?: Said['tables'] };
  documents?: readonly { addOn?: string; kind?: string; table?: string; mapping?: Record<string, unknown> }[];
  addOn?: { shapes?: readonly { name?: string; version?: number; books?: unknown }[] };
}

function saidBy(document: unknown): Said | null {
  const doc = (document ?? {}) as Doc;
  const books = booksSchema.safeParse(doc.books);
  const tables = doc.requiredSchema?.tables ?? [];
  const parties = (doc.documents ?? []).flatMap((one) => (one.addOn === 'invoices' && one.kind === 'invoice' && typeof one.table === 'string' && one.mapping !== undefined ? [{ table: one.table, mapping: one.mapping }] : []));
  return {
    name: typeof doc.name === 'string' ? doc.name : '',
    // `invoices` alone says nothing the export reads yet: such an app has no takings here.
    books: books.success && books.data.takings !== undefined ? { takings: books.data.takings, drawers: books.data.drawers ?? [], cards: null } : null,
    payables: { payables: (doc.payments?.payables ?? []) as readonly SavedPayable[] },
    tables: tables.map((table) => ({ ref: table.ref, ...(table.module === undefined ? {} : { module: table.module }), columns: table.columns.map((column) => ({ ref: column.ref, type: column.type, ...(column.references === undefined ? {} : { references: column.references }) })) })),
    parties,
  };
}

/** The same of an add-on: only the gift cards it sells itself. Null: it sells none. */
function soldBy(key: string, document: unknown): Said | null {
  const books = booksSchema.safeParse(((document ?? {}) as Doc).books);
  const cards = (books.success ? books.data.cards : undefined) ?? EARLIER_CARDS[key];
  const said = cards === undefined ? null : saidBy(document);
  if (said === null || [cards!.table, cards!.balances.table].some((ref) => !said.tables.some((table) => table.ref === ref))) return null;
  return { ...said, books: { takings: [], drawers: [], cards: cards! }, payables: { payables: [] }, parties: [] };
}

function shapesOf(document: unknown): Shapes {
  const out = new Map<string, ShapeBooks>();
  for (const shape of ((document ?? {}) as Doc).addOn?.shapes ?? []) {
    const books = shapeBooksSchema.safeParse(shape.books);
    if (books.success) out.set(`${String(shape.name)}@${String(shape.version)}`, books.data);
  }
  return out;
}

const LIVE_TABLES: ReadonlySet<string> = new Set(['created', 'adopted', 'shared']);
const BUILT_ON = /^invoices\/(invoice@\d+)#([a-z][a-z0-9_]*)$/;

export function createPlaces(deps: PlacesDeps) {
  const { meta } = deps;
  /** What each install says, by the state its row was read in. */
  const kept = new Map<string, { stamp: string; app: Said | null; shapes: Shapes }>();

  async function installs() {
    const rows = await meta.db.selectFrom('adminium_manifests').select(['id', 'manifestKey', 'version', 'status', 'kind', 'connectionId', 'updatedAt']).where('kind', 'in', ['app', 'add-on']).orderBy('id').execute();
    const repo = manifestsRepo(meta, NO_SECRETS);
    for (const id of [...kept.keys()]) if (!rows.some((row) => row.id === id)) kept.delete(id);
    const out = [];
    for (const row of rows) {
      const stamp = `${row.version} ${String(row.updatedAt)}`;
      let one = kept.get(row.id);
      if (one?.stamp !== stamp) {
        const document = (await repo.findById(row.id))?.document;
        one = { stamp, app: row.kind === 'app' ? saidBy(document) : soldBy(row.manifestKey, document), shapes: row.manifestKey === 'invoices' ? shapesOf(document) : new Map() };
        kept.set(row.id, one);
      }
      out.push({ ...row, ...one });
    }
    return out;
  }

  /** Every running app, and every add-on that sells, by what its manifest says: no database of an app is asked. */
  async function names(): Promise<{ place: string; appKey: string; appName: string; connectionId: string; installId: string; said: Said; shapes: Shapes }[]> {
    const all = await installs();
    const shapes: Shapes = new Map(all.filter((one) => one.kind !== 'app' && one.status === 'installed').flatMap((one) => [...one.shapes]));
    return all.flatMap((one) => {
      if (one.status !== 'installed' || one.connectionId === null || one.app === null) return [];
      return [{ place: placeOfApp(one.manifestKey, one.connectionId), appKey: one.manifestKey, appName: one.app.name === '' ? one.manifestKey : one.app.name, connectionId: one.connectionId, installId: one.id, said: one.app, shapes: one.kind === 'app' ? shapes : new Map() }];
    });
  }

  async function open(one: Awaited<ReturnType<typeof names>>[number]): Promise<AppPlace | null> {
    const { said, connectionId, installId } = one;
    const records = (await appTablesRepo(meta).forConnection(connectionId)).filter((record) => record.manifestId === installId && record.appKey === one.appKey && LIVE_TABLES.has(record.state));
    const invoiced = records.find((record) => BUILT_ON.exec(record.builtOn ?? '')?.[2] === 'document');
    const shape = invoiced === undefined ? undefined : one.shapes.get(BUILT_ON.exec(invoiced.builtOn!)![1]!);
    if (said.books === null && shape === undefined) return null;
    const view = await keptView(meta, connectionId, {});
    // The schema is being read anew: a moment, not an app without tables.
    if (view === null) throw new Error(`The schema of connection ${connectionId} is not ready.`);
    const parts = (await loadAppParts(meta, [one.appKey])).get(installId);
    const wordOf = (ref: string) => said.tables.find((table) => table.ref === ref);
    const resolved = (record: AppTableRecord | undefined): ResolvedTable | null => (record === undefined || !partIsOn(parts, wordOf(record.ref)?.module) ? null : tableIn(view, realTableOf(record)));
    const tableOf = (ref: string): ResolvedTable | null => resolved(records.find((record) => record.ref === ref));
    const links = (from: string, to: string): string[] => (wordOf(from)?.columns ?? []).filter((column) => column.type === 'fk' && column.references === to).map((column) => column.ref);
    const { db, dialect } = await deps.manager.data(connectionId);
    const tenant = await connectionTenantConfig(meta, connectionId);

    const takings = (said.books?.takings ?? []).flatMap((word): TakingsEntry[] => {
      const payable = booksPayable({ payments: said.payables }, word.table);
      if (payable === null || payable.payments.kind !== 'table') return [];
      const paid = payable.payments;
      const [orders, payments] = [tableOf(word.table), tableOf(paid.table)];
      const at = paid.paidAt ?? paid.date;
      if (orders === null || payments === null || at === undefined || orders.primaryKey.length !== 1 || payments.primaryKey.length !== 1) return [];
      const rows = payable.refunds?.model === 'rows' ? payable.refunds : null;
      const table = rows === null ? null : tableOf(rows.table);
      const back = word.refunds;
      const own = rows === null ? [] : links(rows.table, word.table);
      const to = back?.via === undefined || rows === null ? undefined : wordOf(rows.table)?.columns.find((column) => column.ref === back.via)?.references;
      const via = to === undefined ? null : tableOf(to);
      return [
        {
          word,
          orders,
          payments,
          pay: { link: paid.link, links: [...new Set(said.payables.payables.flatMap((other) => (other.payments.kind === 'table' && other.payments.table === paid.table && payments.columns.has(other.payments.link) ? [other.payments.link] : [])))], amount: word.money?.amount ?? paid.amount, minor: word.money?.amount === undefined && paid.amountUnit === 'minor', at, method: paid.method.column, online: new Set(Object.values(paid.method.values)), provider: paid.provider ?? null, reference: paid.reference, currency: paid.currency ?? null },
          refunds:
            rows === null || table === null || back?.at === undefined
              ? null
              : { table, payment: rows.payment, amount: rows.amount, state: rows.state, at: back.at, done: back.done !== undefined && table.columns.has(back.done) ? back.done : null, way: back.way ?? null, order: own.length === 1 ? own[0]! : null, via: via === null ? null : { column: back.via!, table: via, parts: back.parts ?? {} } },
          currency: payable.currency,
        },
      ];
    });
    const drawers = (said.books?.drawers ?? []).flatMap((drawer) => {
      const table = tableOf(drawer.table);
      return table === null ? [] : [{ id: drawer.table, table, amount: drawer.amount, at: drawer.at }];
    });

    const sold = said.books?.cards ?? null;
    const [ledger, cardsLeft] = sold === null ? [null, null] : [tableOf(sold.table), tableOf(sold.balances.table)];
    const card = sold === null ? undefined : links(sold.table, sold.balances.table)[0];
    const cards: CardsEntry | null =
      sold === null || ledger === null || cardsLeft === null || card === undefined || ledger.primaryKey.length !== 1 || cardsLeft.primaryKey.length !== 1
        ? null
        : { ledger, amount: sold.amount, at: sold.at, source: sold.source ?? null, way: sold.way, card, cards: cardsLeft, balance: sold.balances.amount };

    let invoices: InvoicesEntry | null = null;
    const document = resolved(invoiced);
    // An app that says nobody an invoice is for has no switch for them, so nothing of them stands anywhere else either.
    if (shape !== undefined && document !== null && said.parties.length > 0) {
      const siblings = new Map<string, { table: ResolvedTable; link: string }>();
      for (const record of records) {
        const part = BUILT_ON.exec(record.builtOn ?? '')?.[2];
        const table = part === undefined || part === 'document' ? null : resolved(record);
        const link = table === null ? undefined : links(record.ref, invoiced!.ref)[0];
        if (table !== null) siblings.set(part!, { table, link: link ?? 'document_id' });
      }
      const mapping = said.parties.find((entry) => entry.table === invoiced!.ref)?.mapping;
      const party: Record<string, { via: string | null; table: ResolvedTable; column: string }> = {};
      for (const [key, at] of Object.entries(mapping ?? {})) {
        const from = typeof at === 'string' ? { via: null, column: at } : typeof at === 'object' && at !== null && 'column' in at ? { via: 'via' in at && typeof at.via === 'string' ? at.via : null, column: String(at.column) } : null;
        if (from === null) continue;
        const to = from.via === null ? undefined : wordOf(invoiced!.ref)?.columns.find((column) => column.ref === from.via)?.references;
        const table = from.via === null ? document : to === undefined ? null : tableOf(to);
        if (table !== null && table.columns.has(from.column)) party[key] = { via: from.via, table, column: from.column };
      }
      invoices = { word: shape, document, parts: siblings, party: party['customerName'] === undefined ? null : party };
    }
    return { place: one.place, appKey: one.appKey, appName: one.appName, connectionId, timezone: tenant?.timezone ?? 'UTC', currency: tenant?.currency ?? null, db: db as Kysely<SourceDatabase>, dialect, takings, drawers, cards, invoices, tableOf };
  }

  return { names, open, currencyOf: async (connectionId: string): Promise<string | null> => (await connectionTenantConfig(meta, connectionId))?.currency ?? null, timezoneOf: async (connectionId: string): Promise<string> => (await connectionTenantConfig(meta, connectionId))?.timezone ?? 'UTC' };
}
export type Places = ReturnType<typeof createPlaces>;

function tableIn(view: SnapshotView, real: string): ResolvedTable | null {
  try {
    return view.table(real);
  } catch {
    return null;
  }
}
