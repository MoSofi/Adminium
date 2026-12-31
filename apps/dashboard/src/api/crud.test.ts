// SPDX-License-Identifier: MIT
/**
 * CrudApi client ↔ `/api/v1/data/:connectionId/:table`
 * (apps/server/src/routes/data): URL/param serialization, reply mapping, and
 * a list → create → undo round-trip against a mocked in-memory server.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { EN_US_RESOURCES, ERRORS_DEFERRED_GROUPS } from '@adminium/i18n/resources';
import { isDeletePreview } from '@adminium/widgets';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '../test/fixtures.js';
import { ApiError } from '../app/api.js';
import { createCrudApi, crudListQuery, forgetStateColumns } from './crud.js';
import { adjustRefusalText, inReadersWords, ledgerRefusalText } from './ledgerRefusal.js';

describe('a bulk change of rows that post', () => {
  const refused = () => jsonResponse(409, { error: { code: 'POSTING_REFUSED', message: 'one at a time', requestId: 'r', details: { reason: 'one-at-a-time', posting: 'visit' } } });

  it('is sent again row by row, a hundred at a time, and answers each row — with no undo token', async () => {
    const ids = Array.from({ length: 150 }, (_, i) => i + 1);
    const fetchMock = captureFetch((url, init) => {
      if (url.endsWith('/bulk')) return refused();
      const sent = JSON.parse(String(init?.body)) as { ids: number[]; values: unknown };
      return jsonResponse(200, { results: sent.ids.map((id) => (id === 7 ? { id, ok: false, error: { code: 'POSTING_REFUSED', reason: 'out-of-stock' } } : { id, ok: true })), done: sent.ids.length, notRun: 0 });
    });
    const result = await bulk('update', ids, { status: 'seen' });
    const calls = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(calls).toEqual(['/api/v1/data/conn_1/public.customers/bulk', '/api/v1/data/conn_1/public.customers/one-by-one', '/api/v1/data/conn_1/public.customers/one-by-one']);
    expect(JSON.parse(String((fetchMock.mock.calls[1]?.[1] as RequestInit).body))).toEqual({ ids: ids.slice(0, 100), values: { status: 'seen' } });
    expect((JSON.parse(String((fetchMock.mock.calls[2]?.[1] as RequestInit).body)) as { ids: number[] }).ids).toHaveLength(50);
    expect(result.undoToken).toBeNull();
    expect(result.results).toHaveLength(150);
    // A row's refusal is told as a sentence, not as the server's word for it.
    expect(result.results.filter((row) => !row.ok)).toEqual([{ id: 7, ok: false, error: 'There is not enough of this left.' }]);
  });

  it('any other refusal, and a refused bulk delete, stay refusals', async () => {
    captureFetch(() => jsonResponse(409, { error: { code: 'POSTING_REFUSED', message: 'no', requestId: 'r', details: { reason: 'receipt-open' } } }));
    await expect(bulk('update', ['a'], { status: 'x' })).rejects.toMatchObject({ code: 'POSTING_REFUSED' });
    const fetchMock = captureFetch(() => refused());
    await expect(bulk('delete', ['a'])).rejects.toMatchObject({ code: 'POSTING_REFUSED' });
    expect(fetchMock.mock.calls).toHaveLength(1);
  });

  it("sends a bulk removal's reason in the body, once for the batch, and never a change's", async () => {
    const fetchMock = captureFetch(() => jsonResponse(200, { results: [{ id: 'a', ok: true }], undoToken: 'u' }));
    await bulk('delete', ['a', 'b'], undefined, { reason: 'Duplicates' });
    expect(JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body))).toEqual({ action: 'delete', ids: ['a', 'b'], reason: 'Duplicates' });
    await bulk('update', ['a'], { status: 'x' }, { reason: 'ignored' });
    expect(JSON.parse(String((fetchMock.mock.calls[1]?.[1] as RequestInit).body))).toEqual({ action: 'update', ids: ['a'], values: { status: 'x' } });
  });
});

describe('a save a ledger refused', () => {
  const refusal = (details: Record<string, unknown>) => jsonResponse(409, { error: { code: 'POSTING_REFUSED', message: 'The add-on refused this.', requestId: 'req_1', details } });

  it('is told in a sentence of the reason, with its code and details kept for whatever reads them', async () => {
    captureFetch(() => refusal({ reason: 'out-of-stock', posting: 'stock', line: 2, left: '3', item: 'Tote' }));
    const error = await crud.create({ name: 'x' }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'POSTING_REFUSED', message: 'There is not enough of this left.', requestId: 'req_1', details: { reason: 'out-of-stock', line: 2, left: '3', item: 'Tote' } });
    captureFetch(() => refusal({ reason: 'mapped-changed', column: 'quantity' }));
    await expect(crud.update('7', { quantity: 5 })).rejects.toMatchObject({ code: 'POSTING_REFUSED', message: 'This row still holds something: put it back first, then change it.' });
    captureFetch(() => refusal({ reason: 'receipt-open' }));
    await expect(crud.remove('7')).rejects.toMatchObject({ code: 'POSTING_REFUSED', message: 'This still holds something: put it back first.' });
  });

  it('a reason this build does not know is told in the general sentence, and any other error is left as it came', async () => {
    captureFetch(() => refusal({ reason: 'a-word-from-a-newer-add-on' }));
    await expect(crud.create({ name: 'x' })).rejects.toMatchObject({ message: 'This could not be saved: the add-on that keeps its records refused it.' });
    captureFetch(() => jsonResponse(409, { error: { code: 'BALANCE_EXCEEDED', message: 'That is more than the balance.', requestId: 'r' } }));
    await expect(crud.create({ name: 'x' })).rejects.toMatchObject({ code: 'BALANCE_EXCEEDED', message: 'That is more than the balance.' });
  });

  it('says the catalogue’s own words before they are in: each sentence beside its key is the same text', () => {
    // The reasons’ words come in their own chunk (`ERRORS_DEFERRED_GROUPS`): a different text here would be seen until then.
    const source = readFileSync(join(import.meta.dirname, 'ledgerRefusal.ts'), 'utf8');
    const written = [...source.matchAll(/t\('errors:([A-Z_]+)\.([\w-]+)', '((?:[^'\\]|\\.)*)'/g)];
    const words = EN_US_RESOURCES.errors as Record<string, Record<string, string>>;
    for (const [, group, key, text] of written) expect(words[group!]?.[key!], `${group!}.${key!}`).toBe(text);
    const reasons = ERRORS_DEFERRED_GROUPS.filter((group) => group.endsWith('_REASON'));
    expect(written).toHaveLength(reasons.reduce((sum, group) => sum + Object.keys(words[group]!).length, 0));
  });

  it('has a sentence for every reason a ledger or Adminium gives', () => {
    const reasons = ['out-of-stock', 'expired', 'needs-batch', 'not-valid', 'inactive', 'void', 'empty', 'used-up', 'over-limit', 'needs-customer', 'refund-over', 'not-allowed', 'blocked', 'number-known', 'number-unknown', 'not-ours', 'mapped-changed', 'receipt-open', 'one-at-a-time', 'add-on-unavailable', 'add-on-off', 'add-on-keeps', 'planner-failed', 'too-large', 'too-much', 'rows-waiting', 'hooked', 'guarded', 'card-pays-card', 'too-many-tries', 'add-on-holds'];
    const said = reasons.map((reason) => ledgerRefusalText(reason));
    expect(said.every((text) => typeof text === 'string' && text.length > 0)).toBe(true);
    expect(new Set(said).size).toBe(reasons.length);
    expect(ledgerRefusalText('nothing-known')).toBeNull();
    expect(ledgerRefusalText(undefined)).toBeNull();
  });

  it('names the add-on that has something on a row, and says what to do about it', () => {
    const said = ['off', 'away', 'unread'].map((cause) => ledgerRefusalText('add-on-holds', { name: 'Parcels', cause }));
    expect(said).toEqual([
      'The add-on “Parcels” has something of its own on this row and is switched off here. Switch it on first, then save this again.',
      expect.stringMatching(/^The add-on “Parcels” has something .* cannot be asked right now\. Add-ons in Studio says what it needs\./),
      expect.stringMatching(/^Nobody can tell right now whether the add-on “Parcels” has something/),
    ]);
    expect((inReadersWords(new ApiError(409, 'POSTING_REFUSED', 'x', 'r', { reason: 'add-on-holds', name: 'Parcels', cause: 'off' })) as ApiError).message).toBe(said[0]);
  });

  it('has a sentence for every reason a price is refused with, naming the figure the server gave', () => {
    const reasons = ['unknown', 'used-up', 'needs-minimum', 'not-for-these-items', 'needs-sign-in', 'needs-customer', 'over-ceiling', 'expired', 'inactive', 'void', 'not-yet', 'over-limit', 'frozen', 'not-allowed', 'refund-over'];
    const said = reasons.map((reason) => adjustRefusalText(reason, { amount: '30.00', max: '10' }));
    expect(said.every((text) => typeof text === 'string' && text.length > 0)).toBe(true);
    expect(new Set(said).size).toBe(reasons.length);
    expect(adjustRefusalText('needs-minimum', { amount: '30.00' })).toContain('30.00');
    expect(adjustRefusalText('over-ceiling', { max: '10' })).toContain('10');
    expect(adjustRefusalText('nothing-known')).toBeNull();
    // A refused price is told in the reader's words, its code and details kept for whoever routes on them.
    const told = inReadersWords(new ApiError(409, 'ADJUST_REFUSED', 'This code has expired.', 'r', { reason: 'expired', column: 'typed' })) as ApiError;
    expect(told).toBeInstanceOf(ApiError);
    expect([told.code, told.status, told.details]).toEqual(['ADJUST_REFUSED', 409, { reason: 'expired', column: 'typed' }]);
    expect(told.message).toBe(adjustRefusalText('expired'));
    expect((inReadersWords(new ApiError(409, 'ADJUST_REFUSED', 'x', 'r', { reason: 'new-word' })) as ApiError).message).toBe('This could not be applied to the price.');
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function captureFetch(reply: (url: string, init?: RequestInit) => Response) {
  const fetchMock = vi.fn().mockImplementation((input: unknown, init?: RequestInit) =>
    Promise.resolve(reply(String(input), init)),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const crud = createCrudApi('conn_1', 'public.customers');

describe('createCrudApi serialization', () => {
  it('serializes list params: q, order, where JSON, cursor, count', async () => {
    const fetchMock = captureFetch(() => jsonResponse(200, { data: [] }));
    await crud.list({
      q: 'ava',
      order: [{ column: 'name', dir: 'asc' }, { column: 'id', dir: 'desc' }],
      where: { and: [{ column: 'status', op: 'eq', value: 'active' }] },
      limit: 50,
      cursor: '',
      count: 'exact',
    });
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]), 'http://localhost');
    expect(url.pathname).toBe('/api/v1/data/conn_1/public.customers');
    expect(url.searchParams.get('q')).toBe('ava');
    expect(url.searchParams.get('order')).toBe('name.asc,id.desc');
    expect(url.searchParams.get('limit')).toBe('50');
    expect(url.searchParams.get('cursor')).toBe('');
    expect(url.searchParams.get('count')).toBe('exact');
    expect(JSON.parse(url.searchParams.get('where') ?? '')).toEqual({
      and: [{ column: 'status', op: 'eq', value: 'active' }],
    });
  });

  it('FK lookup hits the referenced table’s list endpoint with q=', async () => {
    const fetchMock = captureFetch(() =>
      jsonResponse(200, { data: [{ id: 7, name: 'Ava Reyes' }] }),
    );
    const options = await crud.lookup?.({ table: 'public.team_members', column: 'id' }, 'ava');
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]), 'http://localhost');
    expect(url.pathname).toBe('/api/v1/data/conn_1/public.team_members');
    expect(url.searchParams.get('q')).toBe('ava');
    expect(url.searchParams.get('limit')).toBe('20');
    expect(options).toEqual([{ value: '7', label: 'Ava Reyes' }]);
  });

  it('lists related records for detail tabs via a where filter', async () => {
    const fetchMock = captureFetch(() => jsonResponse(200, { data: [{ id: 4 }] }));
    const rows = await crud.listRelated?.({ table: 'public.orders', column: 'customer_id', value: 5 });
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]), 'http://localhost');
    expect(url.pathname).toBe('/api/v1/data/conn_1/public.orders');
    expect(JSON.parse(url.searchParams.get('where') ?? '')).toEqual({
      column: 'customer_id',
      op: 'eq',
      value: 5,
    });
    expect(rows).toEqual([{ id: 4 }]);
  });

  it('reads a long list of related records a page at a time, never past the route’s own limit', async () => {
    const asked: { limit: string | null; offset: string | null }[] = [];
    captureFetch((url) => {
      const search = new URL(String(url), 'http://localhost').searchParams;
      asked.push({ limit: search.get('limit'), offset: search.get('offset') });
      const from = Number(search.get('offset') ?? 0);
      const count = Math.max(0, Math.min(Number(search.get('limit')), 450 - from));
      return jsonResponse(200, { data: Array.from({ length: count }, (_, i) => ({ id: from + i + 1 })) });
    });
    const rows = await crud.listRelated?.({ table: 'public.messages', column: 'proof_id', value: 4, limit: 1000 });
    expect(asked).toEqual([
      { limit: '200', offset: null },
      { limit: '200', offset: '200' },
      { limit: '200', offset: '400' },
    ]);
    expect(rows?.map((row) => row['id'])).toEqual(Array.from({ length: 450 }, (_, i) => i + 1));
  });

  it('returns the delete cascade preview (dry run) untouched', async () => {
    captureFetch((url) => {
      expect(url).toContain('/5?dryRun=true');
      return jsonResponse(200, {
        references: [{ relationId: 'r1', table: 'public.orders', column: 'customer_id', count: 3 }],
        requiresConfirm: true,
      });
    });
    const result = await crud.remove('5', { dryRun: true });
    expect(isDeletePreview(result)).toBe(true);
    if (!isDeletePreview(result)) return;
    expect(result.requiresConfirm).toBe(true);
    expect(result.references[0]?.count).toBe(3);
  });

  it('sends a removal\'s reason in the body, never in the address, and no body without one', async () => {
    const fetchMock = captureFetch(() => jsonResponse(200, { data: { id: 5 }, undoToken: null }));
    await crud.remove('5', { confirm: true, reason: 'Customer cancelled' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v1/data/conn_1/public.customers/5?confirm=true');
    expect(init.method).toBe('DELETE');
    expect(JSON.parse(String(init.body))).toEqual({ reason: 'Customer cancelled' });
    await crud.remove('6', { confirm: true });
    expect((fetchMock.mock.calls[1] as [string, RequestInit])[1].body).toBeUndefined();
  });

  it('fetches inbound reference counts for the cascade modal', async () => {
    const fetchMock = captureFetch(() => jsonResponse(200, { references: [] }));
    await crud.references('5');
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      '/api/v1/data/conn_1/public.customers/5/references',
    );
  });
});

describe('list → create → undo round-trip (mocked server)', () => {
  it('creates with { values }, returns the undo token, and undo restores the list', async () => {
    let rows: Array<Record<string, unknown>> = [{ id: 1, name: 'Northwind' }];
    const fetchMock = captureFetch((url, init) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET') return jsonResponse(200, { data: rows });
      if (method === 'POST' && url === '/api/v1/data/conn_1/public.customers') {
        const body = JSON.parse(String(init?.body)) as { values: Record<string, unknown> };
        const inserted = { id: 2, ...body.values };
        rows = [...rows, inserted];
        return jsonResponse(201, { data: inserted, undoToken: 'tok_undo_1' });
      }
      if (method === 'POST' && url === '/api/v1/data/undo/tok_undo_1') {
        rows = rows.filter((row) => row['id'] !== 2);
        return jsonResponse(200, { restoredIds: [2] });
      }
      return jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'nope', requestId: 'req_x' } });
    });

    expect((await crud.list({})).data).toHaveLength(1);

    const created = await crud.create({ name: 'Acme' });
    expect(created.data).toEqual({ id: 2, name: 'Acme' });
    expect(created.undoToken).toBe('tok_undo_1');
    expect((await crud.list({})).data).toHaveLength(2);

    const undone = await crud.undo('tok_undo_1');
    expect(undone.restoredIds).toEqual([2]);
    expect((await crud.list({})).data).toHaveLength(1);

    // Body shape sanity: create sent `{ values }` per recordCreateBody.
    const createCall = fetchMock.mock.calls.find(
      (call) => (call[1] as RequestInit | undefined)?.method === 'POST' && !String(call[0]).includes('undo'),
    );
    expect(JSON.parse(String((createCall?.[1] as RequestInit).body))).toEqual({
      values: { name: 'Acme' },
    });
  });
});

describe('crudListQuery cache discipline', () => {
  it('keys on [data, conn, table, params] with staleTime 0 + keepPreviousData', () => {
    const options = crudListQuery(crud, { q: 'a', limit: 25 });
    expect(options.queryKey).toEqual(['data', 'conn_1', 'public.customers', { q: 'a', limit: 25 }]);
    expect(options.staleTime).toBe(0);
    expect(options.placeholderData).toBeTypeOf('function'); // keepPreviousData
  });
});

/**
 * `bulk`, `lookup` and `listRelated` are OPTIONAL on `CrudApi` — the templates
 * degrade without them (a plain input instead of an FK combobox, counts instead
 * of related rows). The bound client implements all three; these aliases pin
 * that and keep the calls below readable.
 */
describe('the optional half of CrudApi', () => {
  it('is implemented by the bound client, so nothing degrades', () => {
    expect(crud.bulk).toBeTypeOf('function');
    expect(crud.lookup).toBeTypeOf('function');
    expect(crud.listRelated).toBeTypeOf('function');
  });
});

const bulk = crud.bulk!;
const lookup = crud.lookup!;
const listRelated = crud.listRelated!;

describe('the relation reads', () => {
  it('counts inbound references under the record path', async () => {
    const fetchMock = captureFetch(() =>
      jsonResponse(200, { references: [{ table: 'public.orders', column: 'customer_id', count: 3 }] }),
    );
    expect(await crud.references('cus 1')).toEqual([
      { table: 'public.orders', column: 'customer_id', count: 3 },
    ]);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      '/api/v1/data/conn_1/public.customers/cus%201/references',
    );
  });

  it('asks for inbound counts on a record read only when the caller wants them', async () => {
    const fetchMock = captureFetch(() => jsonResponse(200, { data: {} }));
    await crud.get('cus_1');
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('/api/v1/data/conn_1/public.customers/cus_1');
    await crud.get('cus_1', { include: 'inboundCounts' });
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe(
      '/api/v1/data/conn_1/public.customers/cus_1?include=inboundCounts',
    );
  });

  it('reads a child list off the RELATED table, not the bound one', async () => {
    const fetchMock = captureFetch(() => jsonResponse(200, { data: [{ id: 1 }] }));
    expect(await listRelated({ table: 'public.orders', column: 'customer_id', value: 'cus_1' })).toEqual(
      [{ id: 1 }],
    );
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]), 'http://localhost');
    expect(url.pathname).toBe('/api/v1/data/conn_1/public.orders');
    expect(JSON.parse(String(url.searchParams.get('where')))).toEqual({
      column: 'customer_id',
      op: 'eq',
      value: 'cus_1',
    });
    // A drawer's related list is capped so one hot record cannot pull a table.
    expect(url.searchParams.get('limit')).toBe('50');
  });

  it('honours an explicit related-list cap', async () => {
    const fetchMock = captureFetch(() => jsonResponse(200, { data: [] }));
    await listRelated({ table: 'public.orders', column: 'customer_id', value: 'cus_1', limit: 5 });
    expect(new URL(String(fetchMock.mock.calls[0]?.[0]), 'http://localhost').searchParams.get('limit')).toBe(
      '5',
    );
  });
});

describe('bulk', () => {
  it('sends the action and a plain id array', async () => {
    const fetchMock = captureFetch(() => jsonResponse(200, { updated: 2 }));
    await bulk('delete', ['a', 'b']);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('/api/v1/data/conn_1/public.customers/bulk');
    expect(JSON.parse(String(init.body))).toEqual({ action: 'delete', ids: ['a', 'b'] });
  });

  it('carries values only for the actions that patch', async () => {
    const fetchMock = captureFetch(() => jsonResponse(200, { updated: 2 }));
    await bulk('update', ['a'], { status: 'archived' });
    expect(JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body))).toEqual({
      action: 'update',
      ids: ['a'],
      values: { status: 'archived' },
    });
  });
});

describe('a save that moves a row’s state', () => {
  /** The connection's schema (orders keep states in `status`; customers keep none), and every PATCH answered. */
  function server() {
    forgetStateColumns();
    return captureFetch((url) =>
      url.endsWith('/schema')
        ? jsonResponse(200, {
            model: {
              tables: [
                { id: 'public.orders', name: 'orders', states: { column: 'status', initial: 'placed' } },
                { id: 'public.customers', name: 'customers' },
              ],
            },
          })
        : jsonResponse(200, { data: { id: 7 }, undoToken: null }),
    );
  }
  const patchBody = (fetchMock: ReturnType<typeof server>) => {
    const call = fetchMock.mock.calls.find((c) => (c[1] as RequestInit | undefined)?.method === 'PATCH');
    return JSON.parse(String((call?.[1] as RequestInit).body)) as Record<string, unknown>;
  };
  const orders = createCrudApi('conn_1', 'public.orders');

  it('names the state the form loaded, so a move the app lists as an undo is made', async () => {
    const fetchMock = server();
    await orders.update('7', { status: 'preparing' }, undefined, undefined, { id: 7, status: 'ready' });
    expect(patchBody(fetchMock)).toEqual({ values: { status: 'preparing' }, from: 'ready' });
  });

  it('names nothing when the save leaves the state as it was, or the form says nothing of it', async () => {
    const fetchMock = server();
    await orders.update('7', { status: 'ready', note: 'x' }, undefined, undefined, { id: 7, status: 'ready' });
    expect(patchBody(fetchMock)).toEqual({ values: { status: 'ready', note: 'x' } });
    const again = server();
    await orders.update('7', { note: 'y' }, undefined, undefined, { id: 7, status: 'ready' });
    expect(patchBody(again)).toEqual({ values: { note: 'y' } });
    const unseen = server();
    await orders.update('7', { status: 'preparing' });
    expect(patchBody(unseen)).toEqual({ values: { status: 'preparing' } });
    // Nothing to name: the schema is not even read.
    expect(unseen.mock.calls.some((c) => String(c[0]).endsWith('/schema'))).toBe(false);
  });

  it('names nothing on a table that keeps no states', async () => {
    const fetchMock = server();
    await createCrudApi('conn_1', 'public.customers').update('7', { status: 'gold' }, undefined, undefined, { id: 7, status: 'silver' });
    expect(patchBody(fetchMock)).toEqual({ values: { status: 'gold' } });
  });

  it('reads the schema once for several saves', async () => {
    const fetchMock = server();
    await orders.update('7', { status: 'preparing' }, undefined, undefined, { id: 7, status: 'ready' });
    await orders.update('8', { status: 'ready' }, { tags: [] }, undefined, { id: 8, status: 'preparing' });
    expect(fetchMock.mock.calls.filter((c) => String(c[0]).endsWith('/schema'))).toHaveLength(1);
    const last = fetchMock.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === 'PATCH').at(-1);
    expect(JSON.parse(String((last?.[1] as RequestInit).body))).toEqual({ values: { status: 'ready' }, links: { tags: [] }, from: 'preparing' });
  });
});

describe('lookup labels', () => {
  /** The FK picker's options, from one page of the referenced table. */
  async function optionsFor(rows: Record<string, unknown>[], display?: string) {
    captureFetch(() => jsonResponse(200, { data: rows }));
    return lookup(
      { table: 'public.customers', column: 'id', ...(display === undefined ? {} : { display }) },
      'av',
    );
  }

  it('searches the referenced table with a capped page', async () => {
    const fetchMock = captureFetch(() => jsonResponse(200, { data: [] }));
    await lookup({ table: 'public.orders', column: 'id' }, 'av');
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]), 'http://localhost');
    expect(url.pathname).toBe('/api/v1/data/conn_1/public.orders');
    expect(url.searchParams.get('q')).toBe('av');
    expect(url.searchParams.get('limit')).toBe('20');
  });

  it('asks for the key, the name and the details — and nothing else', async () => {
    /*
     * Without a `select` this call returns whole rows: every column of twenty
     * records of the target, masked ones included, to render one label. The
     * narrowing is the privacy fix as much as the payload one.
     */
    const fetchMock = captureFetch(() => jsonResponse(200, { data: [] }));
    await lookup({ table: 'public.providers', column: 'id', display: 'full_name' }, 'am', {
      name: 'full_name',
      detail: ['speciality', 'building'],
    });
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]), 'http://localhost');
    expect(url.searchParams.get('select')).toBe('id,full_name,speciality,building');
  });

  it('asks for the key and the display column when the field says nothing', async () => {
    const fetchMock = captureFetch(() => jsonResponse(200, { data: [] }));
    await lookup({ table: 'public.providers', column: 'id', display: 'full_name' }, 'am');
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]), 'http://localhost');
    expect(url.searchParams.get('select')).toBe('id,full_name');
  });

  it('joins the details with " · ", skipping the ones this row has not got', async () => {
    captureFetch(() =>
      jsonResponse(200, {
        data: [
          { id: 1, full_name: 'Amara Osei', speciality: 'Internal medicine', building: 'Bldg 2' },
          { id: 2, full_name: 'Ben Halloran', speciality: 'Family practice', building: null },
        ],
      }),
    );
    const options = await lookup({ table: 'public.providers', column: 'id' }, '', {
      name: 'full_name',
      detail: ['speciality', 'building'],
    });
    // A row missing one detail reads as one detail, never as "Family practice · "
    // with a dangling separator.
    expect(options).toEqual([
      { value: '1', label: 'Amara Osei', detail: 'Internal medicine · Bldg 2' },
      { value: '2', label: 'Ben Halloran', detail: 'Family practice' },
    ]);
  });

  it('shows the display column the spec names, whatever it is called', async () => {
    /*
     * The whole point of `fk.display`. Before it, the label came off a fixed
     * list of hoped-for key names — so a `companies` table keyed by `company`
     * showed raw ids, and this row would have shown the email.
     */
    expect(
      await optionsFor([{ id: 1, email: 'ava@x.io', company: 'Drift & Fern' }], 'company'),
    ).toEqual([{ value: '1', label: 'Drift & Fern' }]);
  });

  it('prefers the named column over one the old guess list would have picked', async () => {
    expect(
      await optionsFor([{ id: 1, name: 'Ava Reyes', code: 'AC-9' }], 'code'),
    ).toEqual([{ value: '1', label: 'AC-9' }]);
  });

  it('shows a non-text display column rather than falling through', async () => {
    expect(await optionsFor([{ id: 1, year: 1994, note: 'ignored' }], 'year')).toEqual([
      { value: '1', label: '1994' },
    ]);
  });

  it('falls back to any non-empty text column when the spec names none', async () => {
    // An FK the generator could not resolve — an excluded target, a page made
    // before the stamp. A degraded label still beats a picker of raw ids.
    expect(await optionsFor([{ id: 7, sku: 'SKU-9' }])).toEqual([{ value: '7', label: 'SKU-9' }]);
  });

  it('falls back when the named column is empty on this row', async () => {
    expect(await optionsFor([{ id: 3, company: '', sku: 'SKU-9' }], 'company')).toEqual([
      { value: '3', label: 'SKU-9' },
    ]);
  });

  it('never labels a row with its own key column by accident', async () => {
    // `id` is the value; using it as the label too would render "7 — 7".
    expect(await optionsFor([{ id: '7' }])).toEqual([{ value: '7', label: '7' }]);
  });

  it('skips empty strings rather than showing a blank option', async () => {
    expect(await optionsFor([{ id: 3, name: '', title: 'Ops lead' }])).toEqual([
      { value: '3', label: 'Ops lead' },
    ]);
  });

  it('never labels a row with a column the spec does not have', async () => {
    expect(await optionsFor([{ id: 4, name: 'Ava' }], 'company')).toEqual([
      { value: '4', label: 'Ava' },
    ]);
  });

  it('renders a missing key as an empty value rather than "undefined"', async () => {
    expect(await optionsFor([{ name: 'Ava' }])).toEqual([{ value: '', label: 'Ava' }]);
  });
});
