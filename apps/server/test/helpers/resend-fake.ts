// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A fake of the parts of Resend's API that receiving mail uses, in memory,
 * as the `fetch` the client calls and the download its raw-message links
 * take, with Resend's documented shapes: `GET /emails/receiving` (newest
 * first, `after` an exclusive cursor, `start_date`/`end_date`), `GET
 * /emails/receiving/:id` (with `raw.download_url`, `authentication`,
 * `headers`), `POST /webhooks` (a `whsec_` signing secret) and `DELETE
 * /webhooks/:id`. No Resend account was used to write it: the shapes are the
 * ones in Resend's API reference, and the owner's walk (`manual-walks.md`)
 * checks them against the real service.
 */
import { randomBytes, randomUUID } from 'node:crypto';

import { ResendFailure, svixSign } from '../../src/email/resend/index.js';

export interface FakeReceived {
  id: string;
  createdAt: number;
  from: string;
  subject: string;
  raw: Buffer | null;
  authentication: { spf: string; dkim: string; dmarc: string } | null;
  headers: Record<string, string>;
  /** Over the account's quota when received: no content can be read. */
  aboveQuota?: boolean;
}

export interface FakeCall {
  method: string;
  path: string;
  authorization: string | null;
  userAgent: string | null;
}

const LINK_ORIGIN = 'https://cdn.resend-fake.test';

export class ResendFake {
  /** Keys this fake knows: `full` reads received mail, `sending` may only send. */
  readonly keys = new Map<string, 'full' | 'sending'>();
  readonly received: FakeReceived[] = [];
  readonly webhooks = new Map<string, { endpoint: string; events: string[]; secret: string }>();
  readonly calls: FakeCall[] = [];
  readonly downloads: string[] = [];
  /** The next calls to a path starting with this answer with this status and error name, once each. */
  readonly failNext: { path: string; status: number; name: string; message?: string }[] = [];
  /** Links that answer 404, as an expired one does. */
  readonly expiredLinks = new Set<string>();
  /** Whether creating a webhook is refused. */
  refuseWebhooks = false;

  constructor() {
    this.keys.set('re_full_access_key_1', 'full');
    this.keys.set('re_sending_only_key', 'sending');
  }

  /** A mail Resend received, newest at the end of `received`. */
  receive(input: Partial<FakeReceived> & { createdAt: number; raw?: Buffer | null }): FakeReceived {
    const raw = input.raw === undefined ? Buffer.from(`From: ${input.from ?? 'Marta <marta@lumen.example>'}\r\nSubject: ${input.subject ?? 'Hello'}\r\n\r\nbody\r\n`) : input.raw;
    const one: FakeReceived = {
      id: input.id ?? randomUUID(),
      createdAt: input.createdAt,
      from: input.from ?? 'Marta <marta@lumen.example>',
      subject: input.subject ?? 'Hello',
      raw,
      authentication: input.authentication === undefined ? { spf: 'pass', dkim: 'pass', dmarc: 'pass' } : input.authentication,
      headers: input.headers ?? { from: input.from ?? 'Marta <marta@lumen.example>', subject: input.subject ?? 'Hello' },
      ...(input.aboveQuota === undefined ? {} : { aboveQuota: input.aboveQuota }),
    };
    this.received.push(one);
    return one;
  }

  /** A webhook's body and headers, signed with the registered secret, `at` seconds. */
  webhook(email: FakeReceived, at: number, webhookId?: string): { body: Buffer; headers: Record<string, string> } {
    const hook = webhookId === undefined ? [...this.webhooks.values()][0] : this.webhooks.get(webhookId);
    if (hook === undefined) throw new Error('No webhook is registered.');
    const body = Buffer.from(
      JSON.stringify({ type: 'email.received', created_at: new Date(email.createdAt).toISOString(), data: { email_id: email.id, created_at: new Date(email.createdAt).toISOString(), from: email.from, to: ['help@abc.resend.app'], subject: email.subject, attachments: [] } }),
    );
    const id = `msg_${randomBytes(8).toString('hex')}`;
    const timestamp = String(Math.floor(at / 1000));
    return { body, headers: { 'content-type': 'application/json', 'svix-id': id, 'svix-timestamp': timestamp, 'svix-signature': svixSign(hook.secret, id, timestamp, body) } };
  }

  private answer(status: number, json: unknown): Response {
    return new Response(JSON.stringify(json), { status, headers: { 'content-type': 'application/json' } });
  }

  private error(status: number, name: string, message = name): Response {
    return this.answer(status, { statusCode: status, name, message });
  }

  /** The `fetch` the client calls. */
  readonly fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const method = init?.method ?? 'GET';
    const headers = new Headers(init?.headers);
    this.calls.push({ method, path: `${url.pathname}${url.search}`, authorization: headers.get('authorization'), userAgent: headers.get('user-agent') });
    if (url.origin !== 'https://api.resend.com') return this.error(404, 'not_found');
    const failing = this.failNext.findIndex((one) => url.pathname.startsWith(one.path));
    if (failing >= 0) {
      const [one] = this.failNext.splice(failing, 1);
      return this.error(one!.status, one!.name, one!.message);
    }
    const key = (headers.get('authorization') ?? '').replace(/^Bearer /, '');
    const kind = this.keys.get(key);
    if (kind === undefined) return this.error(400, 'validation_error', 'API key is invalid');
    if (kind === 'sending') return this.error(401, 'restricted_api_key', 'This API key is restricted to only send emails');

    if (method === 'GET' && url.pathname === '/emails/receiving') {
      const limit = Number(url.searchParams.get('limit') ?? 20);
      const start = url.searchParams.get('start_date');
      const end = url.searchParams.get('end_date');
      const after = url.searchParams.get('after');
      let list = [...this.received].sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1));
      if (start !== null) list = list.filter((one) => one.createdAt >= Date.parse(start));
      if (end !== null) list = list.filter((one) => one.createdAt <= Date.parse(end));
      if (after !== null) {
        const at = list.findIndex((one) => one.id === after);
        list = at < 0 ? [] : list.slice(at + 1);
      }
      const page = list.slice(0, limit);
      return this.answer(200, {
        object: 'list',
        has_more: list.length > limit,
        data: page.map((one) => ({ id: one.id, to: ['help@abc.resend.app'], from: one.from, created_at: new Date(one.createdAt).toISOString(), subject: one.subject, bcc: [], cc: [], reply_to: [], message_id: `<${one.id}@lumen.example>`, attachments: [] })),
      });
    }
    const one = /^\/emails\/receiving\/([^/]+)$/.exec(url.pathname);
    if (method === 'GET' && one !== null) {
      const email = this.received.find((item) => item.id === decodeURIComponent(one[1]!));
      if (email === undefined) return this.error(404, 'not_found');
      if (email.aboveQuota === true) return this.error(403, 'email_above_quota', "You can't retrieve this email's content because it was above quota when received.");
      return this.answer(200, {
        object: 'email',
        id: email.id,
        to: ['help@abc.resend.app'],
        from: email.from,
        created_at: new Date(email.createdAt).toISOString(),
        subject: email.subject,
        html: null,
        text: null,
        headers: email.headers,
        authentication: email.authentication,
        message_id: `<${email.id}@lumen.example>`,
        raw: email.raw === null ? null : { download_url: `${LINK_ORIGIN}/${email.id}?signature=abc`, expires_at: new Date(email.createdAt + 3_600_000).toISOString() },
        attachments: [],
      });
    }
    if (method === 'POST' && url.pathname === '/webhooks') {
      if (this.refuseWebhooks) return this.error(422, 'invalid_parameter', 'The endpoint is not reachable.');
      const body = JSON.parse(String(init?.body ?? '{}')) as { endpoint: string; events: string[] };
      const id = randomUUID();
      const secret = `whsec_${randomBytes(24).toString('base64')}`;
      this.webhooks.set(id, { endpoint: body.endpoint, events: body.events, secret });
      return this.answer(200, { object: 'webhook', id, signing_secret: secret });
    }
    const hook = /^\/webhooks\/([^/]+)$/.exec(url.pathname);
    if (method === 'DELETE' && hook !== null) {
      const id = decodeURIComponent(hook[1]!);
      if (!this.webhooks.delete(id)) return this.error(404, 'not_found');
      return this.answer(200, { object: 'webhook', id, deleted: true });
    }
    return this.error(405, 'method_not_allowed');
  };

  /** The download a raw-message link takes. */
  readonly download = async (url: string, maxBytes: number): Promise<Buffer> => {
    this.downloads.push(url);
    if (!url.startsWith(`${LINK_ORIGIN}/`) || this.expiredLinks.has(url)) throw new ResendFailure('not-found', 404);
    const id = new URL(url).pathname.slice(1);
    const email = this.received.find((one) => one.id === id);
    if (email?.raw == null) throw new ResendFailure('not-found', 404);
    if (email.raw.length > maxBytes) throw new ResendFailure('too-large');
    return email.raw;
  };

  /** The seams the client takes. */
  seams(): { fetch: typeof globalThis.fetch; download: (url: string, maxBytes: number) => Promise<Buffer> } {
    return { fetch: this.fetch as typeof globalThis.fetch, download: this.download };
  }
}

export const FULL_KEY = 're_full_access_key_1';
export const SENDING_KEY = 're_sending_only_key';
