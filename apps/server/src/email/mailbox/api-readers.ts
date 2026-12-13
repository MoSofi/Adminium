// SPDX-License-Identifier: AGPL-3.0-only
/**
 * READING THE INBOX THROUGH MICROSOFT GRAPH AND THE GMAIL API, read only.
 *
 * Each reader keeps where reading stands in the provider's own terms, as a
 * small JSON value on the mailbox (`cursor`):
 *   - Graph: a delta link of the inbox, and how many messages its current
 *     round has given. A first round starts at a moment: only mail received
 *     from then on is in it, so a first connect reads nothing older.
 *   - Gmail: a history id. A first connect takes the mailbox's current one.
 *
 * Only the inbox is read: never Sent, Drafts or Spam. A message rescued from
 * Junk into the inbox is new to the inbox, and read.
 *
 * ─── When the provider forgets where reading stood ──────────────────────────
 * Gmail keeps history for about a week, and answers 404 after; Graph drops a
 * delta link when it likes, and answers 410 or `syncStateNotFound`. Then the
 * reader starts again from the last mail it stored, less an hour: Graph with a
 * new round from that moment, Gmail by listing the inbox after taking a fresh
 * history id. A repeat is the core's to drop. A Graph round of 5,000 or more
 * may have been cut short by Graph, so it is treated like a forgotten one.
 *
 * ─── Ids ────────────────────────────────────────────────────────────────────
 * Graph is asked for immutable ids, which do not change when a message moves
 * between folders, so a repeat is always known as one.
 */
import { ApiFailure, errorOf, failureOf, jsonOf, type ApiFetch, type ApiResponse, type MailboxEndpoints } from './api-http.js';
import { MAILBOX_MESSAGE_MAX } from './limits.js';
import type { MailboxProvider } from './providers.js';

/** One message the provider says arrived in the inbox. */
export interface ApiMessageRef {
  id: string;
  receivedAt: number | null;
}

export type ApiMessage =
  | { kind: 'whole'; raw: Buffer; receivedAt: number | null }
  /** Larger than {@link MAILBOX_MESSAGE_MAX}: its header block alone. */
  | { kind: 'header'; header: Buffer; receivedAt: number | null };

/** What one reader call needs: a token that is fresh, and where to stop. */
export interface ApiContext {
  /** An access token; renewed when it ends. `again`: the last one was refused, so a new one. */
  token(again?: boolean): Promise<string>;
  /** The shared mailbox read, or null for the account's own. */
  shared: string | null;
  deadline: number;
}

export interface ApiChanges {
  refs: ApiMessageRef[];
  /** Where reading stands once these are stored. */
  cursor: string;
  /** More waits past these. */
  more: boolean;
}

export interface ApiReader {
  /** The source's name, on its events. */
  readonly source: 'graph' | 'gmail';
  /** Where reading starts for mail received from `since` on. */
  start(context: ApiContext, since: number): Promise<string>;
  /** What arrived after `cursor`, at most `max`; `forgotten` when the provider no longer knows the cursor. */
  changes(context: ApiContext, cursor: string, max: number): Promise<ApiChanges | 'forgotten'>;
  /** The inbox's messages received from `since` on, up to `max` (and whether more wait), for a new start. */
  since(context: ApiContext, since: number, max: number): Promise<{ refs: ApiMessageRef[]; more: boolean; cursor: string | null }>;
  /** One message; null when it is gone or no longer in the inbox. */
  fetch(context: ApiContext, ref: ApiMessageRef): Promise<ApiMessage | null>;
  /** Whether the inbox can be opened at all: a connect's last step. */
  open(context: ApiContext): Promise<void>;
}

const JSON_LIMIT = 4 * 1024 * 1024;
/** Graph's page, and so the step in which a poll's 500 are taken. */
const GRAPH_PAGE = 50;
/** A Graph round this long may have been cut short. */
export const GRAPH_ROUND_MAX = 5000;
/** Pages read in one call at most, so a broken provider cannot keep a poll forever. */
const PAGES_MAX = 40;

/** Calls one address with the context's token; a refused token is renewed once. */
async function call(fetchApi: ApiFetch, context: ApiContext, url: string, extra: { limit?: number; headers?: Record<string, string>; step?: 'open' | 'read' } = {}): Promise<ApiResponse> {
  const step = extra.step ?? 'read';
  const once = async (again: boolean) =>
    fetchApi(url, { method: 'GET', headers: { authorization: `Bearer ${await context.token(again)}`, ...extra.headers }, limit: extra.limit ?? JSON_LIMIT, deadline: context.deadline, step });
  let response = await once(false);
  if (response.status === 401) response = await once(true);
  return response;
}

function need(response: ApiResponse, step: 'open' | 'read' = 'read'): Record<string, unknown> {
  if (response.status !== 200) throw failureOf(response, step);
  const json = jsonOf(response);
  if (json === null) throw new ApiFailure(step, 'provider-error', 'The answer is not one this reader takes.');
  return json;
}

const timeOf = (value: unknown): number | null => {
  const at = typeof value === 'string' ? Date.parse(value) : typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(at) ? at : null;
};

/** A header block, from a provider's list of headers. */
function headerBlock(headers: unknown): Buffer | null {
  if (!Array.isArray(headers)) return null;
  const lines: string[] = [];
  for (const one of headers) {
    const name = (one as { name?: unknown } | null)?.name;
    const value = (one as { value?: unknown } | null)?.value;
    if (typeof name === 'string' && /^[!-9;-~]+$/.test(name) && typeof value === 'string') lines.push(`${name}: ${value.replace(/\r?\n/g, ' ')}`);
  }
  return lines.length === 0 ? null : Buffer.from(`${lines.join('\r\n')}\r\n\r\n`, 'utf8');
}

// ─── Microsoft Graph ────────────────────────────────────────────────────────

interface GraphCursor {
  link: string;
  round: number;
}

function graphCursorOf(raw: string, base: string): GraphCursor | null {
  try {
    const value = JSON.parse(raw) as Partial<GraphCursor> | null;
    if (value === null || typeof value.link !== 'string' || !value.link.startsWith(`${base}/`)) return null;
    return { link: value.link, round: typeof value.round === 'number' ? value.round : 0 };
  } catch {
    return null;
  }
}

const isoOf = (at: number): string => new Date(at).toISOString().replace(/\.\d{3}Z$/, 'Z');

export function createGraphReader(fetchApi: ApiFetch, endpoints: MailboxEndpoints): ApiReader {
  const base = endpoints.graph;
  const who = (context: ApiContext): string => (context.shared === null ? 'me' : `users/${encodeURIComponent(context.shared)}`);
  const prefer = { prefer: `IdType="ImmutableId", odata.maxpagesize=${GRAPH_PAGE}` };

  const firstLink = (context: ApiContext, since: number): string =>
    `${base}/v1.0/${who(context)}/mailFolders/inbox/messages/delta?${new URLSearchParams({ $select: 'id,receivedDateTime', $filter: `receivedDateTime ge ${isoOf(since)}` }).toString()}`;

  const refsOf = (json: Record<string, unknown>): ApiMessageRef[] => {
    const value = json['value'];
    if (!Array.isArray(value)) throw new ApiFailure('read', 'provider-error', 'The answer is not one this reader takes.');
    const refs: ApiMessageRef[] = [];
    for (const one of value as Record<string, unknown>[]) {
      // A message gone from the inbox (moved, deleted): nothing to read.
      if (one === null || typeof one !== 'object' || one['@removed'] !== undefined) continue;
      if (typeof one['id'] === 'string' && one['id'].length > 0 && one['id'].length <= 512) refs.push({ id: one['id'], receivedAt: timeOf(one['receivedDateTime']) });
    }
    return refs;
  };

  const forgotten = (response: ApiResponse): boolean => {
    if (response.status === 410) return true;
    const { word } = errorOf(response);
    return word === 'syncStateNotFound' || word === 'syncStateInvalid' || word === 'resyncRequired';
  };

  const nextOf = (json: Record<string, unknown>, key: '@odata.nextLink' | '@odata.deltaLink'): string | null => {
    const link = json[key];
    return typeof link === 'string' && link.startsWith(`${base}/`) ? link : null;
  };

  return {
    source: 'graph',

    async start(context, since) {
      return JSON.stringify({ link: firstLink(context, since), round: 0 } satisfies GraphCursor);
    },

    async changes(context, raw, max) {
      const cursor = graphCursorOf(raw, base);
      if (cursor === null) return 'forgotten';
      const refs: ApiMessageRef[] = [];
      let link = cursor.link;
      let round = cursor.round;
      for (let page = 0; page < PAGES_MAX && refs.length + GRAPH_PAGE <= Math.max(max, GRAPH_PAGE); page += 1) {
        const response = await call(fetchApi, context, link, { headers: prefer });
        if (forgotten(response)) return 'forgotten';
        const json = need(response);
        const got = refsOf(json);
        refs.push(...got);
        round += Array.isArray(json['value']) ? json['value'].length : 0;
        const next = nextOf(json, '@odata.nextLink');
        if (next !== null) {
          link = next;
          continue;
        }
        const delta = nextOf(json, '@odata.deltaLink');
        if (delta === null) throw new ApiFailure('read', 'provider-error', 'The answer has no next page and no delta link.');
        // A round this long may have been cut short by Graph: read as if the link were forgotten.
        if (round >= GRAPH_ROUND_MAX) return 'forgotten';
        return { refs, cursor: JSON.stringify({ link: delta, round: 0 } satisfies GraphCursor), more: false };
      }
      return { refs, cursor: JSON.stringify({ link, round } satisfies GraphCursor), more: true };
    },

    async since(context, since) {
      // A new round from that moment is itself the listing: what it gives first is the inbox since then.
      return { refs: [], more: true, cursor: JSON.stringify({ link: firstLink(context, since), round: 0 } satisfies GraphCursor) };
    },

    async fetch(context, ref) {
      const id = encodeURIComponent(ref.id);
      const whole = await call(fetchApi, context, `${base}/v1.0/${who(context)}/messages/${id}/$value`, { limit: MAILBOX_MESSAGE_MAX, headers: { ...prefer, accept: 'message/rfc822, */*' } });
      if (whole.status === 404) return null;
      if (whole.status !== 200) throw failureOf(whole, 'read');
      if (!whole.truncated) return { kind: 'whole', raw: whole.body, receivedAt: ref.receivedAt };
      const head = await call(fetchApi, context, `${base}/v1.0/${who(context)}/messages/${id}?$select=internetMessageHeaders,receivedDateTime`, { headers: prefer });
      if (head.status === 404) return null;
      const header = headerBlock(need(head)['internetMessageHeaders']);
      return header === null ? null : { kind: 'header', header, receivedAt: ref.receivedAt };
    },

    async open(context) {
      need(await call(fetchApi, context, `${base}/v1.0/${who(context)}/mailFolders/inbox?$select=id`, { step: 'open' }), 'open');
    },
  };
}

// ─── Gmail ──────────────────────────────────────────────────────────────────

interface GmailCursor {
  history: string;
}

const HISTORY_ID = /^\d{1,20}$/;

function gmailCursorOf(raw: string): GmailCursor | null {
  try {
    const value = JSON.parse(raw) as Partial<GmailCursor> | null;
    return value !== null && typeof value.history === 'string' && HISTORY_ID.test(value.history) ? { history: value.history } : null;
  } catch {
    return null;
  }
}

/** A message id as Gmail gives them. */
const GMAIL_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** Gmail sends a raw message as base64url inside JSON. */
const RAW_LIMIT = Math.ceil((MAILBOX_MESSAGE_MAX * 4) / 3) + 64 * 1024;

export function createGmailReader(fetchApi: ApiFetch, endpoints: MailboxEndpoints): ApiReader {
  const api = `${endpoints.gmail}/gmail/v1/users/me`;

  async function current(context: ApiContext, step: 'open' | 'read'): Promise<string> {
    const history = need(await call(fetchApi, context, `${api}/profile`, { step }), step)['historyId'];
    const id = typeof history === 'number' ? String(history) : history;
    if (typeof id !== 'string' || !HISTORY_ID.test(id)) throw new ApiFailure(step, 'provider-error', 'The mailbox has no history id.');
    return id;
  }

  return {
    source: 'gmail',

    async start(context) {
      return JSON.stringify({ history: await current(context, 'open') } satisfies GmailCursor);
    },

    async changes(context, raw, max) {
      const cursor = gmailCursorOf(raw);
      if (cursor === null) return 'forgotten';
      const refs: ApiMessageRef[] = [];
      const seen = new Set<string>();
      let pageToken: string | null = null;
      let last = cursor.history;
      for (let page = 0; page < PAGES_MAX; page += 1) {
        const params = new URLSearchParams({ startHistoryId: cursor.history, labelId: 'INBOX', maxResults: '100' });
        params.append('historyTypes', 'messageAdded');
        params.append('historyTypes', 'labelAdded');
        if (pageToken !== null) params.set('pageToken', pageToken);
        const response = await call(fetchApi, context, `${api}/history?${params.toString()}`);
        if (response.status === 404) return 'forgotten';
        const json = need(response);
        const records = Array.isArray(json['history']) ? (json['history'] as Record<string, unknown>[]) : [];
        for (const record of records) {
          const ids: string[] = [];
          const added = Array.isArray(record['messagesAdded']) ? (record['messagesAdded'] as Record<string, unknown>[]) : [];
          const labelled = Array.isArray(record['labelsAdded']) ? (record['labelsAdded'] as Record<string, unknown>[]) : [];
          for (const one of added) {
            const message = one['message'] as { id?: unknown; labelIds?: unknown } | undefined;
            if (typeof message?.id === 'string' && GMAIL_ID.test(message.id) && Array.isArray(message.labelIds) && message.labelIds.includes('INBOX')) ids.push(message.id);
          }
          for (const one of labelled) {
            const message = one['message'] as { id?: unknown } | undefined;
            if (typeof message?.id === 'string' && GMAIL_ID.test(message.id) && Array.isArray(one['labelIds']) && one['labelIds'].includes('INBOX')) ids.push(message.id);
          }
          const fresh = ids.filter((id) => !seen.has(id));
          // Whole records only, so the place can move past each one taken.
          if (refs.length > 0 && refs.length + fresh.length > max) return { refs, cursor: JSON.stringify({ history: last } satisfies GmailCursor), more: true };
          for (const id of fresh) {
            seen.add(id);
            refs.push({ id, receivedAt: null });
          }
          if (typeof record['id'] === 'string' && HISTORY_ID.test(record['id'])) last = record['id'];
        }
        const next = json['nextPageToken'];
        if (typeof next === 'string' && next.length > 0 && next.length <= 512) {
          pageToken = next;
          continue;
        }
        const now = json['historyId'];
        const end = typeof now === 'number' ? String(now) : now;
        return { refs, cursor: JSON.stringify({ history: typeof end === 'string' && HISTORY_ID.test(end) ? end : last } satisfies GmailCursor), more: false };
      }
      return { refs, cursor: JSON.stringify({ history: last } satisfies GmailCursor), more: true };
    },

    async since(context, since, max) {
      // The fresh place first, so nothing that lands during the listing is missed: a repeat is dropped.
      const cursor = JSON.stringify({ history: await current(context, 'read') } satisfies GmailCursor);
      const refs: ApiMessageRef[] = [];
      let pageToken: string | null = null;
      for (let page = 0; page < PAGES_MAX; page += 1) {
        const params = new URLSearchParams({ q: `in:inbox after:${Math.floor(since / 1000)}`, maxResults: '100' });
        if (pageToken !== null) params.set('pageToken', pageToken);
        const json = need(await call(fetchApi, context, `${api}/messages?${params.toString()}`));
        for (const one of Array.isArray(json['messages']) ? (json['messages'] as Record<string, unknown>[]) : []) {
          if (typeof one['id'] === 'string' && GMAIL_ID.test(one['id'])) refs.push({ id: one['id'], receivedAt: null });
          if (refs.length > max) return { refs: refs.slice(0, max), more: true, cursor };
        }
        const next = json['nextPageToken'];
        if (typeof next !== 'string' || next.length === 0) break;
        pageToken = next;
      }
      // Gmail lists newest first; read oldest first.
      return { refs: refs.reverse(), more: false, cursor };
    },

    async fetch(context, ref) {
      if (!GMAIL_ID.test(ref.id)) return null;
      const small = await call(fetchApi, context, `${api}/messages/${ref.id}?format=minimal`);
      if (small.status === 404) return null;
      const meta = need(small);
      const labels = Array.isArray(meta['labelIds']) ? (meta['labelIds'] as unknown[]) : [];
      // Moved out of the inbox meanwhile, or a draft, spam or sent mail that came by a label.
      if (!labels.includes('INBOX') || labels.includes('SPAM') || labels.includes('DRAFT') || labels.includes('TRASH')) return null;
      const receivedAt = timeOf(Number(meta['internalDate']));
      if (Number(meta['sizeEstimate']) > MAILBOX_MESSAGE_MAX) {
        const head = await call(fetchApi, context, `${api}/messages/${ref.id}?format=metadata`);
        if (head.status === 404) return null;
        const header = headerBlock((need(head)['payload'] as { headers?: unknown } | undefined)?.headers);
        return header === null ? null : { kind: 'header', header, receivedAt };
      }
      const full = await call(fetchApi, context, `${api}/messages/${ref.id}?format=raw`, { limit: RAW_LIMIT });
      if (full.status === 404) return null;
      const raw = need(full)['raw'];
      if (typeof raw !== 'string') throw new ApiFailure('read', 'provider-error', 'The message has no raw form.');
      return { kind: 'whole', raw: Buffer.from(raw, 'base64url'), receivedAt };
    },

    async open(context) {
      need(await call(fetchApi, context, `${api}/labels/INBOX`, { step: 'open' }), 'open');
    },
  };
}

export function readerFor(provider: MailboxProvider, fetchApi: ApiFetch, endpoints: MailboxEndpoints): ApiReader {
  return provider === 'microsoft' ? createGraphReader(fetchApi, endpoints) : createGmailReader(fetchApi, endpoints);
}
