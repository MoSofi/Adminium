// SPDX-License-Identifier: MIT
/**
 * THE SESSION AN OFFLINE QUEUE SENDS THROUGH, for an add-on's page
 * (`openQueue` of `@adminiumjs/app-kit/offline` keeps the saves; this sends
 * them). The same data routes as `useWrite`, as the signed-in person, with
 * two things a queue needs and a page's own save does not: a create carries
 * the retry key its table keeps, and an answer that never came is told apart
 * from a refusal, so the line waits.
 *
 * It sends for one person. A queue lives longer than the page's draw: when
 * somebody else is signed in on this browser by then, nothing goes as them.
 * Each call says whose it is, and the server refuses it for anybody else:
 * what this page knows of the sign-in may be older than another tab's. What
 * was kept waits for whoever made it.
 */
import type { DataRow, QueueSaved, QueueSessionResult } from '@adminium/add-on-contracts/runtime';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { createCrudApi } from '../../api/crud.js';
import { api, ApiError, csrfHeaders, hasCsrfToken } from '../../app/api.js';
import { bootstrapQuery, type BootstrapData } from '../../app/bootstrap.js';
import { actingOptions, comeBack, signalNow } from '../../offline/open.js';
import { ADD_ON_QUEUE_PREFIX, noteStore } from '../deviceSaves.js';
import { addOnKitQuery, resolveOwnTable, useKit, type Kit } from './resolve.js';

/** Nothing was heard back. The queue reads the name, not the class. */
class LostReply extends Error {
  override readonly name = 'LostReply';
}

/** A refusal the queue takes for "not now": whoever is signed in is not who made the save. */
const changedHands = (): ApiError => new ApiError(401, 'SESSION_CHANGED', 'Somebody else is signed in on this browser now.', null);

/** The same call, with an answer that never came said as such. A fault of the page's own stays what it is. */
async function heard<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (caught) {
    if (caught instanceof ApiError) {
      if (caught.status >= 500) throw new LostReply(caught.message);
      throw caught;
    }
    // `fetch` rejects with a TypeError when the network does not answer.
    if (caught instanceof TypeError) throw new LostReply(caught.message);
    throw caught;
  }
}

async function saved(call: () => Promise<{ data: unknown }>): Promise<QueueSaved> {
  try {
    return { state: 'saved', row: ((await heard(call)).data ?? {}) as DataRow };
  } catch (caught) {
    if (caught instanceof LostReply) return { state: 'unknown' };
    if (caught instanceof ApiError) return { state: 'refused', error: { status: caught.status, code: caught.code, message: caught.message, details: caught.details } };
    throw caught;
  }
}

/** A file call of the queue's: the bytes for a column of one of the add-on's own tables, or a file taken back. Anything else is refused here. */
async function fileCall(kit: Kit, method: string, path: string, body: unknown, headers: Record<string, string>): Promise<unknown> {
  let to: string;
  const [route = '', query = ''] = path.split('?');
  if (method === 'POST' && route === '/files') {
    const params = new URLSearchParams(query);
    const named = params.get('table') ?? '';
    // A file kept by a part names the real table; one a page kept itself, the short name.
    const own = Object.entries(kit.reply.tables).find(([ref, table]) => ref === named || table.id === named);
    if (own === undefined) throw new Error(`"${named}" is not a table of ${kit.addOnKey}: its queue sends no file there.`);
    params.set('connectionId', kit.reply.connectionId);
    params.set('table', own[1].id);
    to = `/api/v1/files?${params.toString()}`;
  } else if (method === 'DELETE' && /^\/files\/[A-Za-z0-9_-]+$/.test(route) && query === '') {
    to = `/api/v1${route}`;
  } else {
    throw new Error(`A queue's session sends files only: ${method} ${route} is not its to call.`);
  }
  const reply = await fetch(to, { method, credentials: 'same-origin', headers: { accept: 'application/json', ...headers, ...csrfHeaders() }, ...(method === 'POST' ? { body: body as BodyInit } : {}) });
  if (reply.status === 204) return null;
  const answer = (await reply.json().catch(() => null)) as { error?: { code?: string; message?: string; details?: unknown } } | null;
  if (!reply.ok) throw new ApiError(reply.status, answer?.error?.code ?? 'INTERNAL', answer?.error?.message ?? `Request failed with status ${String(reply.status)}.`, null, answer?.error?.details);
  return answer;
}

export function useQueueSession(): QueueSessionResult {
  const kit = useKit();
  const client = useQueryClient();
  const person = useSuspenseQuery(bootstrapQuery()).data.user.id;
  const { addOnKey, install } = kit;
  const { connectionId } = kit.reply;
  const storeName = `${ADD_ON_QUEUE_PREFIX}${addOnKey}${install === null ? '' : `.${install}`}:${connectionId}:${person}`;
  useEffect(() => noteStore(storeName), [storeName]);
  return useMemo<QueueSessionResult>(() => {
    /** The kit's read as it is when a line goes: a grant may have changed since the page was drawn. */
    const current = (): Kit => ({ addOnKey, install, reply: client.getQueryData(addOnKitQuery(addOnKey, install).queryKey) ?? kit.reply });
    const own = (table: string) => resolveOwnTable(current(), table);
    const acting = actingOptions(person, install, connectionId);
    const base = (table: string): string => `/api/v1/data/${encodeURIComponent(connectionId)}/${encodeURIComponent(own(table).id)}`;
    const row = (table: string, id: string | number): string => `${base(table)}/${encodeURIComponent(String(id))}`;
    const as = <T>(call: () => Promise<T>): (() => Promise<T>) => async () => {
      if (client.getQueryData<BootstrapData>(bootstrapQuery().queryKey)?.user.id !== person) throw changedHands();
      // A page that opened without a signal holds no token yet: who is signed in is asked before anything is sent.
      if (!hasCsrfToken() && !(await comeBack())) throw signalNow() === 'refused' ? changedHands() : new LostReply('Not heard from the server yet.');
      return call();
    };
    const written = async (call: () => Promise<{ data: unknown }>): Promise<QueueSaved> => {
      const answer = await saved(as(call));
      if (answer.state !== 'unknown') void client.invalidateQueries({ queryKey: ['data', connectionId] });
      return answer;
    };
    return {
      connectionId,
      storeName,
      now: () => new Date(),
      create: (table, values, key) => written(() => api.post(base(table), { values, clientKey: key }, acting)),
      update: (table, id, values, more) => written(() => api.patch(row(table, id), { values, ...(more?.seen === undefined ? {} : { seen: more.seen }) }, acting)),
      act: (table, id, action, from, more) =>
        written(() => {
          const states = own(table).own.states;
          if (states === undefined) throw new Error(`"${table}" keeps no states: its rows are not moved.`);
          // One of the table's declared actions, or else a state's own name (as `useStateMove` reads them).
          return states.actions?.some((candidate) => candidate.id === action) === true
            ? api.post(`${row(table, id)}/actions/${encodeURIComponent(action)}`, { from, ...(more?.values === undefined ? {} : { values: more.values }) }, acting)
            : api.patch(row(table, id), { values: { ...(more?.values ?? {}), [states.column]: action }, from }, acting);
        }),
      get: async (table, id) => {
        try {
          return (await heard(as(() => createCrudApi(connectionId, own(table).id, { read: acting }).get(String(id))))).data as DataRow;
        } catch (caught) {
          if (caught instanceof ApiError && caught.status === 404) return null;
          throw caught;
        }
      },
      list: async (table, query = {}) => ({
        rows: ((await heard(as(() => createCrudApi(connectionId, own(table).id, { read: acting }).list({ ...(query.where === undefined ? {} : { where: query.where }), limit: Math.min(query.limit ?? 50, 200) })))).data ?? []) as DataRow[],
      }),
      call: async <T,>(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown, headers?: Record<string, string>) => (await heard(as(() => fileCall(current(), method, path, body, { ...headers, ...acting.headers })))) as T,
    };
    // `kit.reply` moves whenever the kit is read again; the session reads it afresh, so it stays the same object.
  }, [client, person, addOnKey, install, connectionId]);
}
