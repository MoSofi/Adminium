// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A MAILBOX, READ OVER IMAP, AND NOTHING ELSE.
 *
 * The client says only what reading an inbox needs, and nothing that changes
 * a mailbox: the inbox is opened with `EXAMINE` (read-only), every message is
 * fetched with `BODY.PEEK` (which leaves it unread), and no command that moves,
 * marks, copies or deletes is in this file. Only the inbox: never Sent,
 * Drafts or Spam.
 *
 * ─── The connection ─────────────────────────────────────────────────────────
 * Port 993 is TLS from the first byte. Port 143 must offer `STARTTLS`, and the
 * client upgrades before it signs in: a password never crosses a plain
 * connection, and a server that offers no upgrade is refused. The
 * certificate is always checked against the host name the owner typed, even
 * when the dialled address is the one the host guard checked; there is no
 * switch that turns the check off. Nothing here logs: the password, the
 * commands and the server's answers never reach a logger.
 *
 * ─── What a failure says ────────────────────────────────────────────────────
 * Every failure is an {@link ImapFailure}: the step it happened in, a stable
 * code the screen words, and at most the server's own words after its status
 * (200 printable characters), only once the server has shown it speaks IMAP.
 * Never the command sent, so never the login.
 *
 * ─── Bounds ─────────────────────────────────────────────────────────────────
 * Each command waits at most `commandTimeoutMs`, and nothing runs past
 * `deadline`. A line or a part larger than the reader takes ends the
 * connection (`imap-wire.ts`).
 */
import { connect as netConnect, isIP, type Socket } from 'node:net';
import { connect as tlsConnect, type ConnectionOptions, type TLSSocket } from 'node:tls';

import {
  fetchItems,
  ImapResponseReader,
  ImapWireError,
  internalDateMs,
  numberOf,
  searchDay,
  serverWords,
  statusOf,
  type ImapResponse,
  type ImapStatus,
  type ImapValue,
} from './imap-wire.js';

/** The ports a mailbox may be read on: IMAP with STARTTLS, and IMAP over TLS. */
export const IMAP_PORTS = [143, 993] as const;
export type ImapPort = (typeof IMAP_PORTS)[number];

/** Where a connect stands, in the order the screen shows them. */
export const IMAP_STEPS = ['find', 'secure', 'sign-in', 'open', 'read'] as const;
export type ImapStep = (typeof IMAP_STEPS)[number];

/** Why a connect or a read stopped. Stable: the screen words each one. */
export const IMAP_FAILURES = [
  /** The name does not resolve. */
  'not-found',
  /** The host guard refused the address (a blocked range, or this server's own network under a strict policy). */
  'network-policy',
  /** Nothing answers on that port: IMAP is off, or a firewall says no. */
  'refused',
  'timeout',
  /** The secure connection failed: a certificate that does not match or is not trusted, or no common protocol. */
  'tls',
  /** Port 143 without `STARTTLS`: the password would cross in the clear. */
  'no-starttls',
  /** What answered is not an IMAP server. */
  'not-imap',
  /** The server takes no password sign-in (Microsoft 365, Gmail without an app password). */
  'login-disabled',
  /** The server refused the sign-in. */
  'auth',
  /** The inbox could not be opened. */
  'no-inbox',
  /** The server closed the connection, or sent what this reader does not take. */
  'dropped',
] as const;
export type ImapFailureCode = (typeof IMAP_FAILURES)[number];

export class ImapFailure extends Error {
  override readonly name = 'ImapFailure';

  constructor(
    readonly step: ImapStep,
    readonly code: ImapFailureCode,
    /** The server's own words, safe to show; null when there are none to show. */
    readonly detail: string | null = null,
  ) {
    super(`The mailbox could not be read: ${code} at ${step}.`);
  }
}

/** How a socket is opened: the real network, or a test's. */
export interface ImapNet {
  /** Opens a connection to `address` (TLS when `tls`), checking the certificate against `servername`. */
  open(target: { address: string; port: number; servername: string | null; tls: boolean }): Promise<Socket | TLSSocket>;
  /** Upgrades a plain connection (STARTTLS), checking the certificate against `servername`. */
  upgrade(socket: Socket, servername: string | null, host: string): Promise<TLSSocket>;
}

export interface ImapNetOptions {
  /** A certificate authority to trust besides the system's: a test's own. Never a switch that turns the check off. */
  ca?: string | undefined;
  /** A test's port in place of 143 or 993. */
  portFor?: ((port: number) => number) | undefined;
  connectTimeoutMs?: number | undefined;
}

const CONNECT_TIMEOUT_MS = 10_000;

function tlsOptions(options: ImapNetOptions, servername: string | null): ConnectionOptions {
  return {
    rejectUnauthorized: true,
    minVersion: 'TLSv1.2',
    ...(servername === null ? {} : { servername }),
    ...(options.ca === undefined ? {} : { ca: options.ca }),
  };
}

/** The network as it is. `options` is for tests: a trusted test authority and a port map. */
export function createImapNet(options: ImapNetOptions = {}): ImapNet {
  const timeout = options.connectTimeoutMs ?? CONNECT_TIMEOUT_MS;
  const portOf = options.portFor ?? ((port: number) => port);

  function settle<S extends Socket>(socket: S, ready: string): Promise<S> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.destroy();
        reject(Object.assign(new Error('connect timeout'), { code: 'ETIMEDOUT' }));
      }, timeout);
      socket.once(ready, () => {
        clearTimeout(timer);
        resolve(socket);
      });
      socket.once('error', (error) => {
        clearTimeout(timer);
        socket.destroy();
        reject(error);
      });
    });
  }

  return {
    open(target) {
      const port = portOf(target.port);
      if (target.tls) return settle(tlsConnect({ host: target.address, port, ...tlsOptions(options, target.servername) }), 'secureConnect');
      return settle(netConnect({ host: target.address, port }), 'connect');
    },
    upgrade(socket, servername) {
      return settle(tlsConnect({ socket, ...tlsOptions(options, servername) }), 'secureConnect');
    },
  };
}

/** What the inbox says when it is opened. */
export interface ImapInbox {
  /** The mailbox's numbering. A different one renumbers every message. Kept as text: it is a 32-bit unsigned number. */
  uidValidity: string;
  /** The UID the next message will get. */
  uidNext: number;
  /** How many messages it holds. */
  exists: number;
}

export interface ImapMessageMeta {
  uid: number;
  size: number;
  /** When the server received it: the provider's own time. */
  receivedAt: number | null;
}

export interface ImapConnectOptions {
  /** The host name the owner typed: what the certificate is checked against. */
  host: string;
  /** What the host guard said to dial; null to dial the name. */
  address: string | null;
  port: ImapPort;
  username: string;
  password: string;
  net?: ImapNet | undefined;
  commandTimeoutMs?: number | undefined;
  /** Nothing runs past this instant. */
  deadline?: number | undefined;
  /** The largest part read in one piece: a whole message at most. */
  literalMax?: number | undefined;
  /** Called as each step begins, for a screen that shows them. */
  onStep?: ((step: ImapStep) => void) | undefined;
  now?: (() => number) | undefined;
}

const COMMAND_TIMEOUT_MS = 20_000;
/** A part larger than this ends the connection: the poll asks for nothing larger than its own message limit. */
export const IMAP_LITERAL_MAX = 32 * 1024 * 1024;

/** Error codes of the system's network calls, as a failure. */
function failureOfNetwork(error: unknown, step: ImapStep): ImapFailure {
  if (error instanceof ImapFailure) return error;
  const code = typeof error === 'object' && error !== null ? String((error as { code?: unknown }).code ?? '') : '';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || code === 'EAI_NONAME') return new ImapFailure('find', 'not-found');
  if (code === 'ECONNREFUSED' || code === 'EHOSTUNREACH' || code === 'ENETUNREACH' || code === 'ECONNRESET') return new ImapFailure(step, code === 'ECONNRESET' ? 'dropped' : 'refused');
  if (code === 'ETIMEDOUT' || code === 'ESOCKETTIMEDOUT') return new ImapFailure(step, 'timeout');
  if (code.startsWith('ERR_TLS') || code.startsWith('ERR_SSL') || code.includes('CERT') || code === 'DEPTH_ZERO_SELF_SIGNED_CERT' || code === 'SELF_SIGNED_CERT_IN_CHAIN' || code === 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY' || code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE') {
    return new ImapFailure('secure', 'tls');
  }
  if (error instanceof ImapWireError) return new ImapFailure(step, 'dropped');
  return new ImapFailure(step, step === 'secure' ? 'tls' : 'dropped');
}

/** UIDs as an IMAP set: runs folded (`3:7,9`). */
export function uidSet(uids: readonly number[]): string {
  const sorted = [...new Set(uids)].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0];
  let prev = start;
  for (let k = 1; k <= sorted.length; k += 1) {
    const uid = sorted[k];
    if (uid !== undefined && prev !== undefined && uid === prev + 1) {
      prev = uid;
      continue;
    }
    if (start !== undefined && prev !== undefined) parts.push(start === prev ? String(start) : `${start}:${prev}`);
    start = uid;
    prev = uid;
  }
  return parts.join(',');
}

/** A string as an IMAP quoted string, or null when it needs a literal (non-ASCII, a line break). */
function quoted(value: string): string | null {
  // eslint-disable-next-line no-control-regex -- control characters and anything past ASCII go as a literal.
  if (/[^\x20-\x7e]/.test(value)) return null;
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

type Part = string | { literal: Buffer };

/** One open, signed-in connection to a mailbox. */
export class ImapSession {
  private reader: ImapResponseReader;
  private queue: ImapResponse[] = [];
  private waiter: { resolve: (r: ImapResponse) => void; reject: (e: unknown) => void } | null = null;
  private closed: unknown = null;
  private tag = 0;
  private capabilities = new Set<string>();
  private socket: Socket | TLSSocket;
  private readonly now: () => number;
  private readonly commandTimeoutMs: number;
  private readonly deadline: number;
  private step: ImapStep = 'secure';

  private constructor(socket: Socket | TLSSocket, private readonly options: ImapConnectOptions) {
    this.socket = socket;
    this.now = options.now ?? Date.now;
    this.commandTimeoutMs = options.commandTimeoutMs ?? COMMAND_TIMEOUT_MS;
    this.deadline = options.deadline ?? Number.POSITIVE_INFINITY;
    this.reader = new ImapResponseReader(options.literalMax ?? IMAP_LITERAL_MAX);
    this.listen(socket);
  }

  /** Connects, secures and signs in. Throws {@link ImapFailure}. */
  static async open(options: ImapConnectOptions): Promise<ImapSession> {
    const net = options.net ?? createImapNet();
    const servername = isIP(options.host) === 0 ? options.host : null;
    options.onStep?.('secure');
    let socket: Socket | TLSSocket;
    try {
      socket = await net.open({ address: options.address ?? options.host, port: options.port, servername, tls: options.port === 993 });
    } catch (error) {
      throw failureOfNetwork(error, 'secure');
    }
    const session = new ImapSession(socket, options);
    try {
      await session.greet();
      if (options.port === 143) {
        await session.refreshCapabilities();
        if (!session.capabilities.has('STARTTLS')) throw new ImapFailure('secure', 'no-starttls');
        const answer = await session.command(['STARTTLS']);
        if (answer.status.word !== 'OK') throw new ImapFailure('secure', 'no-starttls', serverWords(answer.status.rest));
        let upgraded: TLSSocket;
        session.detach();
        try {
          upgraded = await net.upgrade(socket as Socket, servername, options.host);
        } catch (error) {
          throw failureOfNetwork(error, 'secure');
        }
        session.adopt(upgraded);
      }
      await session.refreshCapabilities();
      await session.signIn();
      return session;
    } catch (error) {
      session.destroy();
      throw error instanceof ImapFailure ? error : failureOfNetwork(error, session.step);
    }
  }

  private listen(socket: Socket | TLSSocket): void {
    socket.on('data', (chunk: Buffer) => {
      let responses: ImapResponse[];
      try {
        responses = this.reader.push(chunk);
      } catch (error) {
        this.fail(error);
        return;
      }
      for (const response of responses) this.deliver(response);
    });
    socket.on('error', (error) => this.fail(error));
    socket.on('close', () => this.fail(new ImapFailure(this.step, 'dropped')));
  }

  /** Stops reading the plain connection, before it is wrapped. */
  private detach(): void {
    this.socket.removeAllListeners('data');
    this.socket.removeAllListeners('error');
    this.socket.removeAllListeners('close');
  }

  private adopt(socket: TLSSocket): void {
    this.socket = socket;
    this.reader = new ImapResponseReader(this.options.literalMax ?? IMAP_LITERAL_MAX);
    this.queue = [];
    this.listen(socket);
  }

  private deliver(response: ImapResponse): void {
    if (this.waiter !== null) {
      const waiter = this.waiter;
      this.waiter = null;
      waiter.resolve(response);
      return;
    }
    this.queue.push(response);
  }

  private fail(error: unknown): void {
    if (this.closed !== null) return;
    this.closed = error;
    if (this.waiter !== null) {
      const waiter = this.waiter;
      this.waiter = null;
      waiter.reject(error);
    }
  }

  private next(): Promise<ImapResponse> {
    const queued = this.queue.shift();
    if (queued !== undefined) return Promise.resolve(queued);
    if (this.closed !== null) return Promise.reject(this.closed);
    const left = Math.min(this.commandTimeoutMs, this.deadline - this.now());
    if (left <= 0) return Promise.reject(new ImapFailure(this.step, 'timeout'));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiter = null;
        reject(new ImapFailure(this.step, 'timeout'));
      }, left);
      this.waiter = {
        resolve: (response) => {
          clearTimeout(timer);
          resolve(response);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      };
    });
  }

  private write(text: string | Buffer): void {
    this.socket.write(text);
  }

  private async greet(): Promise<void> {
    this.step = 'secure';
    const greeting = statusOf(await this.next());
    if (greeting.tag !== '*' || (greeting.word !== 'OK' && greeting.word !== 'PREAUTH')) {
      // A `* BYE` is a server that will not talk now; anything else is not IMAP. Neither has words worth showing.
      throw new ImapFailure('secure', greeting.tag === '*' && greeting.word === 'BYE' ? 'refused' : 'not-imap');
    }
    this.readCapabilityCode(greeting);
  }

  private readCapabilityCode(status: ImapStatus): void {
    if (status.code !== null && status.code.toUpperCase().startsWith('CAPABILITY ')) {
      this.capabilities = new Set(status.code.toUpperCase().split(' ').slice(1));
    }
  }

  private async refreshCapabilities(): Promise<void> {
    const answer = await this.command(['CAPABILITY']);
    for (const line of answer.untagged) {
      const status = statusOf(line);
      if (status.word === 'CAPABILITY') this.capabilities = new Set(status.rest.toUpperCase().split(' ').filter((word) => word.length > 0));
    }
  }

  private async signIn(): Promise<void> {
    this.step = 'sign-in';
    this.options.onStep?.('sign-in');
    if (this.capabilities.has('LOGINDISABLED')) throw new ImapFailure('sign-in', 'login-disabled');
    const user = quoted(this.options.username);
    const pass = quoted(this.options.password);
    const parts: Part[] = ['LOGIN', user ?? { literal: Buffer.from(this.options.username, 'utf8') }, pass ?? { literal: Buffer.from(this.options.password, 'utf8') }];
    const answer = await this.command(parts);
    if (answer.status.word !== 'OK') {
      const words = serverWords(`${answer.status.word} ${answer.status.code === null ? '' : `[${answer.status.code}] `}${answer.status.rest}`);
      throw new ImapFailure('sign-in', 'auth', words);
    }
  }

  /** Sends one command and reads to its tagged answer. Literals wait for the server's go-ahead. */
  private async command(parts: readonly Part[]): Promise<{ status: ImapStatus; untagged: ImapResponse[] }> {
    if (this.now() >= this.deadline) throw new ImapFailure(this.step, 'timeout');
    this.tag += 1;
    const tag = `a${this.tag}`;
    let line = tag;
    for (const part of parts) {
      if (typeof part === 'string') {
        line += ` ${part}`;
        continue;
      }
      this.write(`${line} {${part.literal.length}}\r\n`);
      line = '';
      const go = await this.next();
      if (!go.text.startsWith('+')) {
        const status = statusOf(go);
        throw new ImapFailure(this.step, this.step === 'sign-in' ? 'auth' : 'dropped', serverWords(status.rest));
      }
      this.write(part.literal);
    }
    this.write(`${line}\r\n`);
    const untagged: ImapResponse[] = [];
    for (;;) {
      const response = await this.next();
      if (response.text.startsWith('+')) continue;
      const status = statusOf(response);
      if (status.tag === tag) return { status, untagged };
      if (status.tag === '*' && status.word === 'BYE') throw new ImapFailure(this.step, 'dropped', serverWords(status.rest));
      untagged.push(response);
    }
  }

  /** Opens the inbox read-only. Throws `no-inbox`. */
  async examineInbox(): Promise<ImapInbox> {
    this.step = 'open';
    this.options.onStep?.('open');
    const answer = await this.command(['EXAMINE', 'INBOX']);
    if (answer.status.word !== 'OK') throw new ImapFailure('open', 'no-inbox', serverWords(answer.status.rest));
    let uidValidity: string | null = null;
    let uidNext: number | null = null;
    let exists = 0;
    for (const line of answer.untagged) {
      const status = statusOf(line);
      if (status.word === 'EXISTS' && status.number !== null) exists = status.number;
      const code = status.code?.split(' ') ?? [];
      if (code[0]?.toUpperCase() === 'UIDVALIDITY' && /^\d{1,10}$/.test(code[1] ?? '')) uidValidity = code[1]!;
      if (code[0]?.toUpperCase() === 'UIDNEXT' && /^\d{1,10}$/.test(code[1] ?? '')) uidNext = Number(code[1]);
    }
    if (uidValidity === null) throw new ImapFailure('open', 'no-inbox');
    // A server that does not say UIDNEXT: the highest UID there is, plus one.
    if (uidNext === null) {
      const all = exists === 0 ? [] : await this.searchUids('1:*');
      uidNext = all.length === 0 ? 1 : Math.max(...all) + 1;
    }
    this.step = 'read';
    return { uidValidity, uidNext, exists };
  }

  private async searchUids(criteria: string): Promise<number[]> {
    const answer = await this.command(['UID', 'SEARCH', criteria]);
    if (answer.status.word !== 'OK') throw new ImapFailure('read', 'dropped', serverWords(answer.status.rest));
    const uids: number[] = [];
    for (const line of answer.untagged) {
      const status = statusOf(line);
      if (status.word !== 'SEARCH') continue;
      for (const word of status.rest.split(' ')) if (/^\d{1,10}$/.test(word)) uids.push(Number(word));
    }
    return uids.sort((a, b) => a - b);
  }

  /** The UIDs from `from` up. `n:*` names the last message when none is that high, so that one is left out here. */
  async uidsFrom(from: number): Promise<number[]> {
    return (await this.searchUids(`UID ${Math.max(1, from)}:*`)).filter((uid) => uid >= from);
  }

  /** The UIDs of mail that arrived on or after the day of `ms` (UTC). */
  async uidsSince(ms: number): Promise<number[]> {
    return this.searchUids(`SINCE ${searchDay(ms)}`);
  }

  private async fetch(uids: readonly number[], items: string): Promise<Map<number, Map<string, ImapValue>>> {
    const out = new Map<number, Map<string, ImapValue>>();
    if (uids.length === 0) return out;
    const answer = await this.command(['UID', 'FETCH', uidSet(uids), items]);
    if (answer.status.word !== 'OK') throw new ImapFailure('read', 'dropped', serverWords(answer.status.rest));
    for (const line of answer.untagged) {
      if (statusOf(line).word !== 'FETCH') continue;
      let found: Map<string, ImapValue>;
      try {
        found = fetchItems(line);
      } catch {
        throw new ImapFailure('read', 'dropped');
      }
      const uid = numberOf(found.get('UID'));
      if (uid === null) continue;
      const known = out.get(uid);
      if (known === undefined) out.set(uid, found);
      else for (const [key, value] of found) known.set(key, value);
    }
    return out;
  }

  /** Each message's size and receipt time. */
  async fetchMeta(uids: readonly number[]): Promise<ImapMessageMeta[]> {
    const found = await this.fetch(uids, '(UID RFC822.SIZE INTERNALDATE)');
    return [...found.entries()]
      .map(([uid, items]) => ({ uid, size: numberOf(items.get('RFC822.SIZE')) ?? 0, receivedAt: internalDateMs(items.get('INTERNALDATE') ?? null) }))
      .sort((a, b) => a.uid - b.uid);
  }

  /** Each message's exact bytes, left unread. */
  async fetchBodies(uids: readonly number[]): Promise<Map<number, Buffer>> {
    return bytesOf(await this.fetch(uids, '(UID BODY.PEEK[])'), 'BODY[]');
  }

  /** Each message's header block, left unread. */
  async fetchHeaders(uids: readonly number[]): Promise<Map<number, Buffer>> {
    return bytesOf(await this.fetch(uids, '(UID BODY.PEEK[HEADER])'), 'BODY[HEADER]');
  }

  /** One header field of each message, as its lines (`Name: value`), left unread. */
  async fetchHeaderField(uids: readonly number[], field: string): Promise<Map<number, Buffer>> {
    if (!/^[A-Za-z0-9-]{1,64}$/.test(field)) throw new Error('A header field name must be plain.');
    const name = field.toUpperCase();
    const found = await this.fetch(uids, `(UID BODY.PEEK[HEADER.FIELDS (${name})])`);
    const out = new Map<number, Buffer>();
    for (const [uid, items] of found) {
      for (const [key, value] of items) {
        if (key.startsWith('BODY[HEADER.FIELDS') && Buffer.isBuffer(value)) out.set(uid, value);
        else if (key.startsWith('BODY[HEADER.FIELDS') && typeof value === 'string') out.set(uid, Buffer.from(value, 'latin1'));
      }
    }
    return out;
  }

  /** Says goodbye and closes. Never throws. */
  async close(): Promise<void> {
    try {
      if (this.closed === null) await this.command(['LOGOUT']);
    } catch {
      // Closing anyway.
    }
    this.destroy();
  }

  destroy(): void {
    if (this.closed === null) this.closed = new ImapFailure(this.step, 'dropped');
    this.socket.destroy();
  }
}

function bytesOf(found: Map<number, Map<string, ImapValue>>, key: string): Map<number, Buffer> {
  const out = new Map<number, Buffer>();
  for (const [uid, items] of found) {
    const value = items.get(key);
    if (Buffer.isBuffer(value)) out.set(uid, value);
    else if (typeof value === 'string') out.set(uid, Buffer.from(value, 'latin1'));
  }
  return out;
}
