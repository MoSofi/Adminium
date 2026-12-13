// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Microsoft's and Google's sign-in, Graph's and Gmail's read calls, as one
 * local HTTP server: what the mailbox readers are tested against, with real
 * requests over a socket, so a wrong method, path, header or form is a real
 * failure here too.
 *
 * Only the calls the readers make, with the answers and errors their docs
 * give: a 400 `invalid_grant` for an ended refresh token, `invalid_client` for
 * a wrong secret, 401 for an ended access token, 410 and `syncStateNotFound`
 * for a forgotten delta link, 404 for a forgotten Gmail history id. Every
 * request is logged by method and path, never with its token, so a test can
 * prove nothing but reads was asked.
 *
 * And the two send calls the server's own mail goes out through: Graph
 * `sendMail` (base64 MIME as `text/plain`, 202) and Gmail's upload
 * `messages/send` (`message/rfc822`). Each takes only a token granted to send:
 * a reading token is refused with 403, as the providers do.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import type { MailboxEndpoints } from '../../src/email/mailbox/index.js';

export interface FakeAccount {
  subject: string;
  address: string;
  /** Microsoft: shared mailboxes this account can open. */
  canOpen?: string[];
}

interface FakeMessage {
  id: string;
  /** The mailbox it is in. */
  mailbox: string;
  raw: string;
  receivedAt: number;
  folder: 'inbox' | 'junk' | 'sent';
  /** Its turn: Graph's delta and Gmail's history both count by it. */
  seq: number;
}

interface Grant {
  account: FakeAccount;
  provider: 'microsoft' | 'google';
  scope: string;
  clientId: string;
}

export const FAKE_CLIENTS = {
  microsoft: { id: '1b2c3d4e-5f60-4a1b-8c9d-0e1f2a3b4c5d', secret: 'ms-client-secret-value' },
  google: { id: '123456789012-abcdefghijklmnop.apps.googleusercontent.com', secret: 'google-client-secret-value' },
} as const;

const b64url = (value: string): string => Buffer.from(value, 'utf8').toString('base64url');

export class OAuthFake {
  private server: Server | null = null;
  base = '';
  /** Every call, as `METHOD /path` (no query, no token). */
  readonly calls: string[] = [];
  private seq = 0;
  private codes = new Map<string, Grant>();
  private refresh = new Map<string, Grant>();
  private access = new Map<string, Grant>();
  private messages: FakeMessage[] = [];
  /** Graph delta tokens below this are forgotten (410). */
  forgottenBelow = 0;
  /** Graph answers a forgotten link with `syncStateNotFound` instead of 410. */
  forgetWithCode = false;
  /** Gmail history ids below this are forgotten (404). */
  historyFrom = 0;
  /** The client secret each provider takes; change it to refuse the app. */
  secrets: Record<'microsoft' | 'google', string> = { microsoft: FAKE_CLIENTS.microsoft.secret, google: FAKE_CLIENTS.google.secret };
  /** Google: how long a refresh token lives, in seconds, for an app in testing; null: no end. */
  googleRefreshLife: number | null = null;
  /** Google: the scopes a sign-in gives back (a person may untick the mail one). */
  googleGrants: string | null = null;
  /** The access tokens' life, in seconds. */
  accessLife = 3600;
  /** Every call to Graph or Gmail answers 401 until cleared (an ended access token). */
  refuseAccess = false;
  /** Every message sent, as the provider took it. */
  readonly sent: { provider: 'microsoft' | 'google'; account: string; mime: string }[] = [];

  async start(): Promise<this> {
    this.server = createServer((request, response) => {
      this.handle(request, response).catch((error: unknown) => {
        response.writeHead(500, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ error: { code: 'fake', message: String(error) } }));
      });
    });
    await new Promise<void>((resolve) => this.server!.listen(0, '127.0.0.1', resolve));
    this.base = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    return this;
  }

  async stop(): Promise<void> {
    await new Promise<void>((resolve) => (this.server === null ? resolve() : this.server.close(() => resolve())));
  }

  get endpoints(): MailboxEndpoints {
    return { microsoftLogin: `${this.base}/ms-login`, graph: `${this.base}/graph`, googleAuth: `${this.base}/g-auth`, googleToken: `${this.base}/g-token`, gmail: `${this.base}/gmail` };
  }

  /** A code the provider would hand back after this account signed in. */
  codeFor(provider: 'microsoft' | 'google', account: FakeAccount, scope: string): string {
    const code = `code-${String(this.codes.size + 1)}-${Math.random().toString(36).slice(2)}`;
    this.codes.set(code, { account, provider, scope, clientId: FAKE_CLIENTS[provider].id });
    return code;
  }

  /** A mail lands in `mailbox` (the inbox unless said). */
  deliver(mailbox: string, raw: string, receivedAt: number, folder: FakeMessage['folder'] = 'inbox'): string {
    this.seq += 1;
    const id = `m${String(this.seq)}`;
    this.messages.push({ id, mailbox: mailbox.toLowerCase(), raw, receivedAt, folder, seq: this.seq });
    return id;
  }

  /** A mail moves to the inbox from Junk: new to the inbox. */
  rescue(id: string): void {
    const message = this.messages.find((one) => one.id === id);
    if (message === undefined) return;
    this.seq += 1;
    message.folder = 'inbox';
    message.seq = this.seq;
  }

  /** Every refresh token of this account ends (revoked, password changed). */
  revoke(address: string): void {
    for (const [token, grant] of [...this.refresh.entries()]) if (grant.account.address === address) this.refresh.delete(token);
    for (const [token, grant] of [...this.access.entries()]) if (grant.account.address === address) this.access.delete(token);
  }

  /** Graph forgets every delta link handed out so far; Gmail forgets the history before now. */
  forgetPlaces(): void {
    this.forgottenBelow = this.seq + 1;
    this.historyFrom = this.seq;
  }

  private body(request: IncomingMessage): Promise<string> {
    return new Promise((resolve) => {
      const parts: Buffer[] = [];
      request.on('data', (part: Buffer) => parts.push(part));
      request.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
    });
  }

  private json(response: ServerResponse, status: number, value: unknown): void {
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(value));
  }

  private issue(grant: Grant, withRefresh: boolean): Record<string, unknown> {
    const access = `at-${Math.random().toString(36).slice(2)}`;
    this.access.set(access, grant);
    const out: Record<string, unknown> = { token_type: 'Bearer', access_token: access, expires_in: this.accessLife, scope: grant.scope };
    if (withRefresh) {
      const refresh = `rt-${Math.random().toString(36).slice(2)}`;
      this.refresh.set(refresh, grant);
      out['refresh_token'] = refresh;
      if (grant.provider === 'google' && this.googleRefreshLife !== null) out['refresh_token_expires_in'] = this.googleRefreshLife;
    }
    if (grant.provider === 'google') {
      out['id_token'] = `${b64url('{"alg":"none"}')}.${b64url(JSON.stringify({ sub: grant.account.subject, email: grant.account.address, email_verified: true, aud: grant.clientId }))}.sig`;
    }
    return out;
  }

  private async token(provider: 'microsoft' | 'google', request: IncomingMessage, response: ServerResponse): Promise<void> {
    const form = new URLSearchParams(await this.body(request));
    if (form.get('client_id') !== FAKE_CLIENTS[provider].id || form.get('client_secret') !== this.secrets[provider]) {
      this.json(response, 401, { error: 'invalid_client', error_description: 'AADSTS7000215: Invalid client secret provided.' });
      return;
    }
    if (form.get('grant_type') === 'authorization_code') {
      const grant = this.codes.get(form.get('code') ?? '');
      if (grant === undefined || form.get('code_verifier') === null || form.get('redirect_uri') === null) {
        this.json(response, 400, { error: 'invalid_grant', error_description: 'The code is not valid.' });
        return;
      }
      this.codes.delete(form.get('code')!);
      if (provider === 'google' && this.googleGrants !== null) grant.scope = this.googleGrants;
      this.json(response, 200, this.issue(grant, true));
      return;
    }
    const grant = this.refresh.get(form.get('refresh_token') ?? '');
    if (grant === undefined) {
      this.json(response, 400, { error: 'invalid_grant', error_description: 'AADSTS70043: The refresh token has expired or is invalid.' });
      return;
    }
    // Microsoft hands a new refresh token each time; Google keeps the one it gave.
    this.json(response, 200, this.issue(grant, provider === 'microsoft'));
  }

  private who(request: IncomingMessage): Grant | null {
    if (this.refuseAccess) return null;
    const token = (request.headers.authorization ?? '').replace(/^Bearer /, '');
    return this.access.get(token) ?? null;
  }

  private inbox(mailbox: string): FakeMessage[] {
    return this.messages.filter((one) => one.mailbox === mailbox && one.folder === 'inbox').sort((a, b) => a.seq - b.seq);
  }

  private async graph(path: string, url: URL, request: IncomingMessage, response: ServerResponse): Promise<void> {
    const grant = this.who(request);
    if (grant === null) {
      this.json(response, 401, { error: { code: 'InvalidAuthenticationToken', message: 'Access token has expired or is not yet valid.' } });
      return;
    }
    const me = grant.account.address;
    if (path === '/v1.0/me') {
      this.json(response, 200, { id: grant.account.subject, mail: me, userPrincipalName: me });
      return;
    }
    if (path === '/v1.0/me/sendMail' && request.method === 'POST') {
      if (!grant.scope.split(' ').some((one) => one.endsWith('Mail.Send'))) {
        this.json(response, 403, { error: { code: 'ErrorAccessDenied', message: 'Access is denied. Check credentials and try again.' } });
        return;
      }
      if (request.headers['content-type'] !== 'text/plain') {
        this.json(response, 400, { error: { code: 'ErrorMimeContentInvalidBase64String', message: 'Invalid base64 string for MIME content.' } });
        return;
      }
      this.sent.push({ provider: 'microsoft', account: me, mime: Buffer.from(await this.body(request), 'base64').toString('utf8') });
      response.writeHead(202);
      response.end();
      return;
    }
    const match = /^\/v1\.0\/(me|users\/([^/]+))\/(.*)$/.exec(path);
    if (match === null) {
      this.json(response, 404, { error: { code: 'ResourceNotFound', message: 'no such path' } });
      return;
    }
    const mailbox = match[2] === undefined ? me : decodeURIComponent(match[2]).toLowerCase();
    if (mailbox !== me) {
      if (!grant.scope.includes('Mail.Read.Shared') || !(grant.account.canOpen ?? []).includes(mailbox)) {
        this.json(response, 403, { error: { code: 'ErrorAccessDenied', message: 'Access is denied. Check credentials and try again.' } });
        return;
      }
    }
    const rest = match[3]!;
    if (rest === 'mailFolders/inbox') {
      this.json(response, 200, { id: 'inbox-id' });
      return;
    }
    const page = Number(/odata\.maxpagesize=(\d+)/.exec(String(request.headers.prefer ?? ''))?.[1] ?? '10');
    if (rest === 'mailFolders/inbox/messages/delta') {
      const token = url.searchParams.get('$deltatoken');
      const skip = url.searchParams.get('$skiptoken');
      const filter = url.searchParams.get('$filter');
      let after = 0;
      let since = Number.NEGATIVE_INFINITY;
      if (token !== null) {
        after = Number(token);
        if (after < this.forgottenBelow) {
          if (this.forgetWithCode) this.json(response, 400, { error: { code: 'syncStateNotFound', message: 'The sync state is not found.' } });
          else this.json(response, 410, { error: { code: 'resyncRequired', message: 'Resync required.' } });
          return;
        }
      } else if (filter !== null) {
        since = Date.parse(/receivedDateTime ge (\S+)/.exec(filter)?.[1] ?? '');
      }
      const end = skip === null ? this.seq : Number(skip.split('.')[1]);
      const from = skip === null ? after : Number(skip.split('.')[0]);
      const list = this.inbox(mailbox).filter((one) => one.seq > from && one.seq <= end && one.receivedAt >= since);
      const taken = list.slice(0, page);
      const value = taken.map((one) => ({ id: one.id, receivedDateTime: new Date(one.receivedAt).toISOString() }));
      const base = `${this.base}/graph/v1.0/${match[1]!}/mailFolders/inbox/messages/delta`;
      if (list.length > page) {
        this.json(response, 200, { value, '@odata.nextLink': `${base}?$skiptoken=${String(taken.at(-1)!.seq)}.${String(end)}` });
      } else {
        this.json(response, 200, { value, '@odata.deltaLink': `${base}?$deltatoken=${String(end)}` });
      }
      return;
    }
    const one = /^messages\/([^/]+?)(\/\$value)?$/.exec(rest);
    if (one !== null) {
      const message = this.messages.find((m) => m.id === decodeURIComponent(one[1]!) && m.mailbox === mailbox);
      if (message === undefined) {
        this.json(response, 404, { error: { code: 'ErrorItemNotFound', message: 'The specified object was not found in the store.' } });
        return;
      }
      if (one[2] !== undefined) {
        response.writeHead(200, { 'content-type': 'message/rfc822' });
        response.end(message.raw);
        return;
      }
      const head = message.raw.split('\r\n\r\n')[0]!.split('\r\n').map((line) => ({ name: line.slice(0, line.indexOf(':')), value: line.slice(line.indexOf(':') + 1).trim() }));
      this.json(response, 200, { internetMessageHeaders: head, receivedDateTime: new Date(message.receivedAt).toISOString() });
      return;
    }
    this.json(response, 404, { error: { code: 'ResourceNotFound', message: 'no such path' } });
  }

  private async gmail(path: string, url: URL, request: IncomingMessage, response: ServerResponse): Promise<void> {
    const grant = this.who(request);
    if (grant === null) {
      this.json(response, 401, { error: { code: 401, message: 'Request had invalid authentication credentials.', status: 'UNAUTHENTICATED' } });
      return;
    }
    const me = grant.account.address;
    if (path === '/upload/gmail/v1/users/me/messages/send' && request.method === 'POST') {
      if (!grant.scope.split(' ').some((one) => one.endsWith('gmail.send')) || url.searchParams.get('uploadType') !== 'media') {
        this.json(response, 403, { error: { code: 403, message: 'Request had insufficient authentication scopes.', status: 'PERMISSION_DENIED' } });
        return;
      }
      this.sent.push({ provider: 'google', account: me, mime: await this.body(request) });
      this.seq += 1;
      this.json(response, 200, { id: `s${String(this.seq)}`, threadId: `s${String(this.seq)}`, labelIds: ['SENT'] });
      return;
    }
    if (path === '/gmail/v1/users/me/profile') {
      if (grant.scope.split(' ').every((one) => !one.endsWith('gmail.readonly'))) {
        this.json(response, 403, { error: { code: 403, message: 'Request had insufficient authentication scopes.', status: 'PERMISSION_DENIED' } });
        return;
      }
      this.json(response, 200, { emailAddress: me, historyId: String(this.seq) });
      return;
    }
    if (path === '/gmail/v1/users/me/labels/INBOX') {
      this.json(response, 200, { id: 'INBOX', name: 'INBOX' });
      return;
    }
    if (path === '/gmail/v1/users/me/history') {
      const start = Number(url.searchParams.get('startHistoryId'));
      if (start < this.historyFrom) {
        this.json(response, 404, { error: { code: 404, message: 'Requested entity was not found.', status: 'NOT_FOUND' } });
        return;
      }
      const page = Number(url.searchParams.get('maxResults') ?? '100');
      const from = Number(url.searchParams.get('pageToken') ?? String(start));
      const list = this.inbox(me).filter((one) => one.seq > from);
      const taken = list.slice(0, page);
      const history = taken.map((one) => ({ id: String(one.seq), messagesAdded: [{ message: { id: one.id, labelIds: ['INBOX', 'UNREAD'] } }] }));
      this.json(response, 200, { history, historyId: String(this.seq), ...(list.length > page ? { nextPageToken: String(taken.at(-1)!.seq) } : {}) });
      return;
    }
    if (path === '/gmail/v1/users/me/messages') {
      const after = Number(/after:(\d+)/.exec(url.searchParams.get('q') ?? '')?.[1] ?? '0') * 1000;
      const list = this.inbox(me).filter((one) => one.receivedAt >= after).reverse();
      this.json(response, 200, { messages: list.map((one) => ({ id: one.id, threadId: one.id })), resultSizeEstimate: list.length });
      return;
    }
    const one = /^\/gmail\/v1\/users\/me\/messages\/([^/]+)$/.exec(path);
    if (one !== null) {
      const message = this.messages.find((m) => m.id === one[1] && m.mailbox === me);
      if (message === undefined) {
        this.json(response, 404, { error: { code: 404, message: 'Requested entity was not found.', status: 'NOT_FOUND' } });
        return;
      }
      const labelIds = message.folder === 'inbox' ? ['INBOX', 'UNREAD'] : message.folder === 'junk' ? ['SPAM'] : ['SENT'];
      const base = { id: message.id, labelIds, internalDate: String(message.receivedAt), sizeEstimate: Buffer.byteLength(message.raw) };
      const format = url.searchParams.get('format');
      if (format === 'raw') this.json(response, 200, { ...base, raw: Buffer.from(message.raw, 'utf8').toString('base64url') });
      else if (format === 'metadata') {
        const headers = message.raw.split('\r\n\r\n')[0]!.split('\r\n').map((line) => ({ name: line.slice(0, line.indexOf(':')), value: line.slice(line.indexOf(':') + 1).trim() }));
        this.json(response, 200, { ...base, payload: { headers } });
      } else this.json(response, 200, base);
      return;
    }
    this.json(response, 404, { error: { code: 404, message: 'no such path', status: 'NOT_FOUND' } });
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? '/', this.base);
    this.calls.push(`${request.method ?? 'GET'} ${url.pathname}`);
    const path = url.pathname;
    if (request.method === 'POST' && /^\/ms-login\/[^/]+\/oauth2\/v2\.0\/token$/.test(path)) return this.token('microsoft', request, response);
    if (request.method === 'POST' && path === '/g-token/token') return this.token('google', request, response);
    const sending = path === '/graph/v1.0/me/sendMail' || path === '/gmail/upload/gmail/v1/users/me/messages/send';
    if (request.method !== 'GET' && !(request.method === 'POST' && sending)) {
      this.json(response, 405, { error: { code: 'MethodNotAllowed', message: 'read only' } });
      return;
    }
    if (path.startsWith('/graph/')) return this.graph(path.slice('/graph'.length), url, request, response);
    if (path.startsWith('/gmail/')) return this.gmail(path.slice('/gmail'.length), url, request, response);
    this.json(response, 404, { error: 'not_found' });
  }
}
