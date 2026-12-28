// SPDX-License-Identifier: MIT
/**
 * CrudApi implementation — the typed client for
 * `/api/v1/data/:connectionId/:table` (exact shapes from
 * apps/server/src/routes/data/schema.ts) implementing the `CrudApi` adapter
 * contract the `page-crud` template defines
 * (packages/widgets/src/templates/page-crud/crud-api.ts): list (filter tree +
 * `q` + keyset/offset), get (+ inbound counts), references preflight,
 * create/update/delete (+ cascade dry-run preview), bulk, single-use undo
 * tokens, FK combobox lookup via the referenced table's list endpoint with
 * `q=`, and related-record tabs via a `where column = value` list.
 *
 * TanStack Query binding lives here too (`crudListQuery`, cache discipline) —
 * the template itself stays fetch- and query-free.
 */
import { wordsReady } from '@adminium/i18n';
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type {
  CrudApi,
  CrudBulkResult,
  CrudDeletePreview,
  CrudGetResult,
  CrudListParams,
  CrudListResult,
  CrudLookupOption,
  CrudMutationResult,
  CrudReferenceCount,
  CrudRow,
} from '@adminium/widgets';

import { PageSettingsChangedError } from '@adminium/widgets';

import { ApiError, api, type ApiOptions } from '../app/api.js';
import { namesMintedFile } from '../files/minted.js';
import { getI18nInstance } from '../i18n/t.js';

export type {
  CrudApi,
  CrudBulkResult,
  CrudDeletePreview,
  CrudGetResult,
  CrudListParams,
  CrudListResult,
  CrudLookupOption,
  CrudMutationResult,
  CrudReferenceCount,
  CrudRow,
} from '@adminium/widgets';

/**
 * WHAT A REFUSED WRITE LOOKS LIKE TO THE FORM.
 *
 * A 422 whose envelope carries `details.fields` names the columns the server
 * refused and why (`{ status: { code: 'not-allowed' } }`). The error is
 * rethrown with those issues attached, because that is the shape the template
 * has always looked for and nothing ever produced — until now every failed
 * save was a toast with the server's generic English and no marked field.
 *
 * The CODE travels, never a sentence: the wording is chosen in the template,
 * in the reader's language (`field-issues.ts`).
 */
export interface FieldIssues {
  [column: string]: { code: string; n?: number; reason?: string; words?: Record<string, string> };
}

/** How many rows one row-by-row call carries. */
const ONE_BY_ONE_CHUNK = 100;

/** A bulk change refused because its rows post into an add-on's ledger: each must be its own save. */
function isOneAtATime(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409 && error.code === 'POSTING_REFUSED' && (error.details as { reason?: unknown } | undefined)?.reason === 'one-at-a-time';
}

/**
 * An ApiError carrying the columns a write was refused for.
 *
 * It keeps `ApiError`'s own `name`, deliberately: everything that already
 * routes on `error.name` — the offline mapper, the toast fallbacks — must keep
 * treating this as the 422 it is. `instanceof` and `fieldIssues` are how a
 * caller tells the difference.
 */
export class FieldRefusedError extends ApiError {
  readonly fieldIssues: FieldIssues;

  constructor(source: ApiError, fieldIssues: FieldIssues) {
    super(source.status, source.code, source.message, source.requestId, source.details);
    this.fieldIssues = fieldIssues;
  }
}

function fieldIssuesIn(error: unknown): FieldIssues | null {
  if (!(error instanceof ApiError) || error.code !== 'VALIDATION_FAILED') return null;
  const details = error.details;
  if (typeof details !== 'object' || details === null) return null;
  const fields = (details as { fields?: unknown }).fields;
  if (typeof fields !== 'object' || fields === null || Array.isArray(fields)) return null;
  const out: FieldIssues = {};
  for (const [column, issue] of Object.entries(fields as Record<string, unknown>)) {
    if (typeof issue !== 'object' || issue === null) continue;
    const { code, n, reason, words } = issue as { code?: unknown; n?: unknown; reason?: unknown; words?: unknown };
    if (typeof code !== 'string' || code === '') continue;
    out[column] = { code, ...(typeof n === 'number' ? { n } : {}), ...(typeof reason === 'string' ? { reason } : {}), ...(typeof words === 'object' && words !== null ? { words: words as Record<string, string> } : {}) };
  }
  return Object.keys(out).length === 0 ? null : out;
}

/**
 * The words for a ledger's refusal, fetched when a save is refused and never
 * with the page: most sessions never see one. Where they cannot be fetched
 * (the connection just dropped) the refusal is told as the server said it.
 */
async function refusalWords(): Promise<typeof import('./ledgerRefusal.js') | null> {
  const i18n = getI18nInstance();
  // The reasons' words are a chunk of their own too: an owner's rewording is in either way.
  const [module] = await Promise.all([import('./ledgerRefusal.js').catch(() => null), i18n === null ? undefined : wordsReady(i18n, 'errors')]);
  return module;
}

/** A failed save as the reader is told it: a ledger's refusal in their own language, anything else as it is. */
async function inReadersWords(error: unknown): Promise<unknown> {
  return (await refusalWords())?.inReadersWords(error) ?? error;
}

/** Run a write, rethrowing a per-field refusal in the shape the form reads. */
async function withFieldIssues<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const issues = fieldIssuesIn(error);
    // A ledger's refusal is told in the reader's own language, whichever screen shows it.
    if (issues === null) throw await inReadersWords(error);
    throw new FieldRefusedError(error as ApiError, issues);
  }
}

/** A CrudApi bound to its connection + table (query keys, invalidation). */
export interface BoundCrudApi extends CrudApi {
  readonly connectionId: string;
  /** Qualified table name, e.g. `public.customers`. */
  readonly table: string;
}

/** The most rows `GET /data/<connection>/<table>` answers in one call. */
const LIST_PAGE_MAX = 200;

function listSearch(params: CrudListParams): string {
  const search = new URLSearchParams();
  if (params.select !== undefined && params.select.length > 0) search.set('select', params.select.join(','));
  if (params.where !== undefined) search.set('where', JSON.stringify(params.where));
  if (params.q !== undefined && params.q !== '') search.set('q', params.q);
  if (params.order !== undefined && params.order.length > 0) {
    search.set('order', params.order.map((sort) => `${sort.column}.${sort.dir}`).join(','));
  }
  // Repeatable — one `lookup=` per cross-table alias, one
  // `agg=` per reverse-link aggregate alias.
  for (const lookup of params.lookup ?? []) search.append('lookup', lookup);
  for (const agg of params.agg ?? []) search.append('agg', agg);
  // NOT repeatable: the server refuses a second `compute=` by name.
  if (params.compute !== undefined) search.set('compute', params.compute);
  for (const name of params.presentOnly ?? []) search.append('presentOnly', name);
  if (params.limit !== undefined) search.set('limit', String(params.limit));
  if (params.offset !== undefined) search.set('offset', String(params.offset));
  if (params.cursor !== undefined) search.set('cursor', params.cursor);
  if (params.count !== undefined) search.set('count', params.count);
  const encoded = search.toString();
  return encoded === '' ? '' : `?${encoded}`;
}

/** Standalone so undo toasts can fire after the issuing page unmounts. */
export async function undoMutation(token: string): Promise<{ restoredIds: unknown[] }> {
  return api.post<{ restoredIds: unknown[] }>(`/api/v1/data/undo/${encodeURIComponent(token)}`);
}

/**
 * The label for one row of a referenced table.
 *
 * IT IS NO LONGER A GUESS. The spec carries `fk.display` — the referenced
 * table's own display column, picked by the classifier at generation time and
 * stamped by `buildColumnDef` — and that column is what the picker shows.
 *
 * What it replaces: a fixed list of hoped-for key names (`name`, `title`,
 * `label`, `display_name`, `full_name`, `email`) followed by "the first
 * non-empty string in the row". A `companies` table whose display column is
 * `company` showed raw ids; a table whose first text column happened to be a
 * postcode showed postcodes. The server knew the right answer all along and
 * the client was never told it.
 *
 * ONE fallback survives, and it is not a name list: a spec with no `display`
 * (an FK whose target generation could not resolve — an excluded table, a page
 * made before the stamp) shows the row's first non-empty text, then the key
 * itself. A degraded label beats a picker of raw ids; a list of hoped-for
 * names just made the wrong guess look deliberate.
 */
function lookupLabelOf(row: CrudRow, keyColumn: string, display?: string): string {
  if (display !== undefined) {
    const named = row[display];
    if (typeof named === 'string' && named !== '') return named;
    if (typeof named === 'number' || typeof named === 'boolean') return String(named);
  }
  for (const [key, value] of Object.entries(row)) {
    if (key !== keyColumn && typeof value === 'string' && value !== '') return value;
  }
  return String(row[keyColumn] ?? '');
}

/**
 * THE STATE A SAVE SAW. A table that keeps states refuses a move the app
 * lists as an undo unless the change names the state it takes the row back
 * from (`from`), and refuses any move of a row another screen has moved on
 * since. So a save that changes the state column names the state the form
 * loaded — never one read again now, which would hide exactly that.
 *
 * The state column comes from the connection's schema, read once a minute
 * per connection and only when a save could need it.
 */
const STATE_COLUMNS_TTL_MS = 60_000;
const stateColumnsByConnection = new Map<string, { at: number; columns: Promise<ReadonlyMap<string, string>> }>();

function stateColumnsOf(connectionId: string): Promise<ReadonlyMap<string, string>> {
  const held = stateColumnsByConnection.get(connectionId);
  if (held !== undefined && Date.now() - held.at < STATE_COLUMNS_TTL_MS) return held.columns;
  const columns = api
    .get<{ model: { tables: { id: string; name: string; states?: { column: string } }[] } }>(
      `/api/v1/connections/${encodeURIComponent(connectionId)}/schema`,
    )
    .then((reply) => {
      const out = new Map<string, string>();
      for (const table of reply.model.tables) {
        if (table.states === undefined) continue;
        out.set(table.id, table.states.column);
        out.set(table.name, table.states.column);
      }
      return out as ReadonlyMap<string, string>;
    })
    .catch(() => {
      // Unread, the save names nothing and the server judges it as before; asked again next time.
      stateColumnsByConnection.delete(connectionId);
      return new Map<string, string>() as ReadonlyMap<string, string>;
    });
  stateColumnsByConnection.set(connectionId, { at: Date.now(), columns });
  return columns;
}

/** The state the form loaded, when this save moves the row out of it; else undefined. */
async function seenStateOf(connectionId: string, table: string, patch: CrudRow, seen: CrudRow | undefined): Promise<string | undefined> {
  if (seen === undefined) return undefined;
  const column = (await stateColumnsOf(connectionId)).get(table);
  if (column === undefined || !Object.prototype.hasOwnProperty.call(patch, column)) return undefined;
  const was = seen[column];
  if (was === null || was === undefined || was === '' || String(patch[column]) === String(was)) return undefined;
  return String(was);
}

/** Forget the state columns read so far (tests; a schema change the page knows of). */
export function forgetStateColumns(): void {
  stateColumnsByConnection.clear();
}

/** The page a form is drawn from, as it was read: a save naming a file this tab minted carries it. */
export interface CrudPageStamp {
  id: string;
  revision: number;
}

export interface CrudApiOptions {
  page?: CrudPageStamp | undefined;
  /** Told when the server refused a save because the page's settings moved on: the host reads the page again. */
  onPageChanged?: (() => void) | undefined;
  /** What each read carries: an add-on's page that keeps rows says whose they are. */
  read?: ApiOptions | undefined;
}

export function createCrudApi(connectionId: string, table: string, opts: CrudApiOptions = {}): BoundCrudApi {
  const conn = encodeURIComponent(connectionId);
  /**
   * A save that names a file this tab just uploaded or copied for a column
   * says which page settings the form was drawn from (`page`): when they moved
   * on since (a picture column made text), the server refuses it and the
   * person saves again, instead of the file being left to the sweep.
   */
  const stamped = (values: CrudRow): { page?: CrudPageStamp } =>
    opts.page !== undefined && Object.values(values).some((value) => namesMintedFile(value)) ? { page: opts.page } : {};
  const pageChanged = async <T>(run: () => Promise<T>): Promise<T> => {
    try {
      return await run();
    } catch (error) {
      if (error instanceof FieldRefusedError || !(error instanceof Error) || (error as { code?: unknown }).code !== 'PAGE_CHANGED') throw error;
      opts.onPageChanged?.();
      throw new PageSettingsChangedError(error.message);
    }
  };
  const baseFor = (tableName: string): string => `/api/v1/data/${conn}/${encodeURIComponent(tableName)}`;
  const base = baseFor(table);

  return {
    connectionId,
    table,

    async list(params: CrudListParams = {}): Promise<CrudListResult> {
      return api.get<CrudListResult>(`${base}${listSearch(params)}`, opts.read);
    },

    async get(recordId, options = {}): Promise<CrudGetResult> {
      const search = new URLSearchParams();
      if (options.include === 'inboundCounts') search.set('include', 'inboundCounts');
      for (const lookup of options.lookup ?? []) search.append('lookup', lookup);
      for (const agg of options.agg ?? []) search.append('agg', agg);
      if (options.compute !== undefined) search.set('compute', options.compute);
      const suffix = search.size === 0 ? '' : `?${search.toString()}`;
      return api.get<CrudGetResult>(`${base}/${encodeURIComponent(recordId)}${suffix}`, opts.read);
    },

    async create(
      values,
      links,
      children,
      repeat,
    ): Promise<CrudMutationResult> {
      // `links` and `children` are omitted entirely when the form has no such
      // field: an empty object would ask the server to replace nothing, and
      // every write would carry a key that means something.
      return pageChanged(() =>
        withFieldIssues(() =>
          api.post<CrudMutationResult>(base, {
            values,
            ...(links === undefined ? {} : { links }),
            ...(children === undefined ? {} : { children }),
            ...(repeat === undefined ? {} : { repeat }),
            ...stamped(values),
          }),
        ),
      );
    },

    async update(recordId, patch, links, children, seen): Promise<CrudMutationResult> {
      const from = await seenStateOf(connectionId, table, patch, seen);
      return pageChanged(() =>
        withFieldIssues(() =>
          api.patch<CrudMutationResult>(`${base}/${encodeURIComponent(recordId)}`, {
            values: patch,
            ...(links === undefined ? {} : { links }),
            ...(children === undefined ? {} : { children }),
            ...(from === undefined ? {} : { from }),
            ...stamped(patch),
          }),
        ),
      );
    },

    async links(recordId, relationId) {
      const reply = await api.get<{
        data: { key: string | number; name: string; detail?: string }[];
      }>(
        `${base}/${encodeURIComponent(recordId)}/links/${encodeURIComponent(relationId)}`,
      );
      return reply.data.map((row) => ({
        key: String(row.key),
        name: row.name,
        ...(row.detail === undefined ? {} : { detail: row.detail }),
      }));
    },

    async remove(recordId, options = {}): Promise<CrudMutationResult | CrudDeletePreview> {
      const search = new URLSearchParams();
      if (options.dryRun === true) search.set('dryRun', 'true');
      if (options.confirm === true) search.set('confirm', 'true');
      const suffix = search.size === 0 ? '' : `?${search.toString()}`;
      try {
        // Why the row goes, for a table that asks: in the body, never in the address a log keeps.
        return await api.delete<CrudMutationResult | CrudDeletePreview>(`${base}/${encodeURIComponent(recordId)}${suffix}`, options.reason === undefined ? undefined : { reason: options.reason });
      } catch (error) {
        // A row that still holds something under a ledger is not deleted: said in the reader's words.
        throw await inReadersWords(error);
      }
    },

    async references(recordId): Promise<CrudReferenceCount[]> {
      const reply = await api.get<{ references: CrudReferenceCount[] }>(
        `${base}/${encodeURIComponent(recordId)}/references`,
      );
      return reply.references;
    },

    undo: undoMutation,

    async bulk(action, ids, values, options): Promise<CrudBulkResult> {
      try {
        return await api.post<CrudBulkResult>(`${base}/bulk`, {
          action,
          ids: [...ids],
          ...(values === undefined ? {} : { values }),
          // Why the rows go, for a table that asks: one reason for the batch.
          ...(action === 'delete' && options?.reason !== undefined ? { reason: options.reason } : {}),
        });
      } catch (error) {
        // Rows that hand something to an add-on are saved one at a time: the
        // same change is sent again that way, and each row answers for itself.
        if (action !== 'update' || values === undefined || !isOneAtATime(error)) throw error;
        const results: CrudBulkResult['results'] = [];
        for (let start = 0; start < ids.length; start += ONE_BY_ONE_CHUNK) {
          const reply = await api.post<{ results: { id?: unknown; ok: boolean; error?: { code: string; reason?: string } }[] }>(`${base}/one-by-one`, {
            ids: ids.slice(start, start + ONE_BY_ONE_CHUNK),
            values,
          });
          const words = reply.results.every((row) => row.ok) ? null : await refusalWords();
          for (const [i, row] of reply.results.entries()) {
            results.push({ id: row.id ?? ids[start + i], ok: row.ok, ...(row.ok ? {} : { error: words?.ledgerRefusalText(row.error?.reason) ?? row.error?.reason ?? row.error?.code ?? 'REFUSED' }) });
          }
        }
        // Nothing saved this way is undone as one.
        return { results, undoToken: null };
      }
    },

    /**
     * Which instants this table's temporal column already holds in a window.
     * `exclude` carries the record being EDITED, so a booking's own slot is
     * not struck out from under it.
     */
    async availability(query): Promise<{ taken: string[]; capped: boolean }> {
      const search = new URLSearchParams();
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) search.set(key, String(value));
      }
      return await api.get<{ taken: string[]; capped: boolean }>(
        `${base}/availability?${search.toString()}`,
      );
    },
    async lookup(fk, query, fields): Promise<CrudLookupOption[]> {
      /*
       * The columns the FIELD asks for, and no others.
       *
       * Without a `select` this call returns whole rows — every column of
       * twenty records of the target, masked ones included — to render one
       * label. The narrowing is the privacy fix as much as the payload one.
       * With no reference settings the shape is the one this always sent: the
       * key and the display column, which `lookupLabelOf` reads.
       */
      const name = fields?.name ?? fk.display;
      const detail = [...(fields?.detail ?? [])];
      const select = [...new Set([fk.column, ...(name === undefined ? [] : [name]), ...detail])];
      // Narrowed to the rows a `where` names: a picker scoped by another field, or the one row a record's value is.
      const where = fields?.where === undefined ? {} : { where: { column: fields.where.column, op: 'eq' as const, value: fields.where.value } };
      const reply = await api.get<CrudListResult>(
        `${baseFor(fk.table)}${listSearch({ q: query, limit: 20, select, ...where })}`,
      );
      return reply.data.map((row) => {
        // " · " joins what is actually there: a row missing one detail reads as
        // one detail, never as "Pro · " with a dangling separator.
        const line = detail
          .map((column) => row[column])
          .filter((value) => value !== null && value !== undefined && value !== '')
          .map((value) => String(value))
          .join(' · ');
        return {
          value: String(row[fk.column] ?? ''),
          label: lookupLabelOf(row, fk.column, name),
          ...(line === '' ? {} : { detail: line }),
        };
      });
    },

    async listRelated(ref): Promise<CrudRow[]> {
      // The list route answers at most LIST_PAGE_MAX rows a call: a longer read (a form's lines) goes a page at a time.
      const wanted = ref.limit ?? 50;
      const rows: CrudRow[] = [];
      while (rows.length < wanted) {
        const take = Math.min(LIST_PAGE_MAX, wanted - rows.length);
        const reply = await api.get<CrudListResult>(
          `${baseFor(ref.table)}${listSearch({
            where: { column: ref.column, op: 'eq', value: ref.value },
            limit: take,
            ...(rows.length === 0 ? {} : { offset: rows.length }),
          })}`,
        );
        rows.push(...reply.data);
        if (reply.data.length < take) break;
      }
      return rows;
    },
  };
}

/**
 * List binding (cache discipline): key `['data', connectionId, table,
 * params]`, staleTime 0, previous page held while the next one loads.
 */
export function crudListQuery(crud: BoundCrudApi, params: CrudListParams = {}) {
  return queryOptions({
    queryKey: ['data', crud.connectionId, crud.table, params] as const,
    staleTime: 0,
    placeholderData: keepPreviousData,
    queryFn: () => crud.list(params),
  });
}
