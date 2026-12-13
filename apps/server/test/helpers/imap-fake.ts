// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A local IMAP server for tests: one inbox, the commands a reader sends, and a
 * record of every command it was sent (never their arguments for `LOGIN`), so
 * a test can show nothing changed the mailbox.
 *
 * Plain by default (the test's net then says "TLS" without wrapping), or real
 * TLS with a certificate the test made: from the first byte (`tls: 'implicit'`),
 * or after `STARTTLS`.
 */
import { connect as netConnect, createServer, type Server, type Socket } from 'node:net';
import { TLSSocket } from 'node:tls';

import type { ImapNet } from '../../src/email/mailbox/imap-client.js';

export interface FakeMessage {
  uid: number;
  raw: Buffer;
  /** When it arrived, epoch ms. */
  at: number;
}

export interface ImapFakeOptions {
  user?: string;
  pass?: string;
  uidValidity?: string;
  /** `STARTTLS` in the capabilities (and a working upgrade when `cert` is given). */
  starttls?: boolean;
  /** No password sign-in. */
  loginDisabled?: boolean;
  /** Real TLS: the key and certificate to answer with. */
  cert?: { key: string; cert: string } | undefined;
  /** `implicit`: TLS from the first byte. `starttls`: after the command. `none`: never (the test's net pretends). */
  tls?: 'implicit' | 'starttls' | 'none';
  /** What to greet with, in place of `* OK`. */
  greeting?: string;
  /** Leave out `UIDNEXT` when the inbox is opened. */
  noUidNext?: boolean;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function internalDate(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCDate())}-${MONTHS[d.getUTCMonth()]}-${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} +0000`;
}

function inSet(set: string, uid: number, max: number): boolean {
  return set.split(',').some((part) => {
    const [a, b] = part.split(':');
    const lo = a === '*' ? max : Number(a);
    const hi = b === undefined ? lo : b === '*' ? max : Number(b);
    return uid >= Math.min(lo, hi) && uid <= Math.max(lo, hi);
  });
}

function headerOf(raw: Buffer): Buffer {
  const end = raw.indexOf('\r\n\r\n');
  return end === -1 ? raw : raw.subarray(0, end + 4);
}

function fieldOf(raw: Buffer, field: string): Buffer {
  const lines = headerOf(raw).toString('latin1').split('\r\n');
  const kept = lines.filter((line) => line.toLowerCase().startsWith(`${field.toLowerCase()}:`));
  return Buffer.from(`${kept.join('\r\n')}${kept.length > 0 ? '\r\n' : ''}\r\n`, 'latin1');
}

export class ImapFake {
  readonly messages: FakeMessage[] = [];
  /** Every command's verb, in order (`LOGIN`, `EXAMINE`, `UID FETCH`…). */
  readonly commands: string[] = [];
  /** How many connections were opened. */
  connections = 0;
  uidValidity: string;
  private nextUid = 1;
  private server: Server;
  port = 0;
  /** While set, every connection is closed at once. */
  down = false;

  constructor(private readonly options: ImapFakeOptions = {}) {
    this.uidValidity = options.uidValidity ?? '1700000001';
    this.server = createServer((socket) => this.serve(socket));
  }

  async start(): Promise<this> {
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    const address = this.server.address();
    this.port = typeof address === 'object' && address !== null ? address.port : 0;
    return this;
  }

  private readonly open = new Set<Socket>();

  async stop(): Promise<void> {
    for (const socket of this.open) socket.destroy();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  /** Adds a message as the server would receive it. */
  add(raw: Buffer | string, at = Date.now()): number {
    const uid = this.nextUid;
    this.nextUid += 1;
    this.messages.push({ uid, raw: Buffer.isBuffer(raw) ? raw : Buffer.from(raw, 'utf8'), at });
    return uid;
  }

  /** Renumbers the mailbox, as a server rebuild does. */
  renumber(uidValidity: string): void {
    this.uidValidity = uidValidity;
    let uid = 1;
    for (const message of this.messages) message.uid = uid++;
    this.nextUid = uid;
  }

  get uidNext(): number {
    return this.nextUid;
  }

  private serve(raw: Socket): void {
    this.connections += 1;
    this.open.add(raw);
    raw.on('close', () => this.open.delete(raw));
    if (this.down) {
      raw.destroy();
      return;
    }
    const tls = this.options.tls ?? 'none';
    let socket: Socket = tls === 'implicit' && this.options.cert !== undefined ? new TLSSocket(raw, { isServer: true, ...this.options.cert }) : raw;
    let buffer = Buffer.alloc(0);
    let literal: { owed: number | null; head: string; parts: Buffer[] } | null = null;
    let signedIn = false;
    const send = (line: string | Buffer) => socket.write(line);

    const handle = (line: string, literals: Buffer[]): void => {
      const space = line.indexOf(' ');
      const tag = line.slice(0, space);
      const rest = line.slice(space + 1);
      const upper = rest.toUpperCase();
      const verb = upper.startsWith('UID ') ? upper.split(' ').slice(0, 2).join(' ') : upper.split(' ')[0]!;
      this.commands.push(verb);
      const caps = ['IMAP4rev1', ...(this.options.starttls === false ? [] : ['STARTTLS']), ...(this.options.loginDisabled === true ? ['LOGINDISABLED'] : [])].join(' ');
      if (verb === 'CAPABILITY') {
        send(`* CAPABILITY ${caps}\r\n${tag} OK done\r\n`);
      } else if (verb === 'STARTTLS') {
        send(`${tag} OK go ahead\r\n`);
        if (tls === 'starttls' && this.options.cert !== undefined) {
          socket.removeAllListeners('data');
          socket = new TLSSocket(socket, { isServer: true, ...this.options.cert });
          buffer = Buffer.alloc(0);
          socket.on('data', onData);
          socket.on('error', () => undefined);
        }
      } else if (verb === 'LOGIN') {
        let next = 0;
        // eslint-disable-next-line no-control-regex -- a NUL stands where a literal was cut out of the line.
        const args = [...rest.matchAll(/"((?:[^"\\]|\\.)*)"|\u0000/g)].map((m) => (m[0] === '\u0000' ? (literals[next++]?.toString('utf8') ?? '') : m[1]!.replace(/\\(.)/g, '$1')));
        if (args[0] === (this.options.user ?? 'help@desk.example') && args[1] === (this.options.pass ?? 'app-password')) {
          signedIn = true;
          send(`${tag} OK signed in\r\n`);
        } else {
          send(`${tag} NO [AUTHENTICATIONFAILED] Invalid credentials (Failure)\r\n`);
        }
      } else if (!signedIn && verb !== 'LOGOUT') {
        send(`${tag} BAD sign in first\r\n`);
      } else if (verb === 'EXAMINE') {
        if (!upper.includes('INBOX')) {
          send(`${tag} NO no such mailbox\r\n`);
          return;
        }
        send(`* ${this.messages.length} EXISTS\r\n* OK [UIDVALIDITY ${this.uidValidity}] UIDs valid\r\n${this.options.noUidNext === true ? '' : `* OK [UIDNEXT ${this.nextUid}] next\r\n`}${tag} OK [READ-ONLY] done\r\n`);
      } else if (verb === 'UID SEARCH') {
        const criteria = rest.slice('UID SEARCH '.length);
        const max = this.messages.reduce((m, msg) => Math.max(m, msg.uid), 0);
        let found: number[];
        if (criteria.toUpperCase().startsWith('SINCE ')) {
          const day = Date.parse(`${criteria.slice(6)} 00:00 UTC`);
          found = this.messages.filter((m) => m.at >= day).map((m) => m.uid);
        } else {
          const set = criteria.replace(/^UID /i, '');
          found = max === 0 ? [] : this.messages.filter((m) => inSet(set, m.uid, max)).map((m) => m.uid);
          // `n:*` with n past the last UID still names the last message (RFC 9051).
          if (found.length === 0 && max > 0 && /:\*$/.test(set)) found = [max];
        }
        send(`* SEARCH${found.map((u) => ` ${u}`).join('')}\r\n${tag} OK done\r\n`);
      } else if (verb === 'UID FETCH') {
        const [, , set = '', ...items] = rest.split(' ');
        const what = items.join(' ').toUpperCase();
        const max = this.messages.reduce((m, msg) => Math.max(m, msg.uid), 0);
        this.messages.forEach((message, index) => {
          if (!inSet(set, message.uid, max)) return;
          const parts: (string | Buffer)[] = [`* ${index + 1} FETCH (UID ${message.uid}`];
          if (what.includes('RFC822.SIZE')) parts.push(` RFC822.SIZE ${message.raw.length}`);
          if (what.includes('INTERNALDATE')) parts.push(` INTERNALDATE "${internalDate(message.at)}"`);
          const field = /HEADER\.FIELDS \(([A-Z0-9-]+)\)/.exec(what);
          let body: Buffer | null = null;
          let name = '';
          if (field !== null) {
            body = fieldOf(message.raw, field[1]!);
            name = `BODY[HEADER.FIELDS (${field[1]})]`;
          } else if (what.includes('BODY.PEEK[HEADER]')) {
            body = headerOf(message.raw);
            name = 'BODY[HEADER]';
          } else if (what.includes('BODY.PEEK[]')) {
            body = message.raw;
            name = 'BODY[]';
          }
          if (body !== null) parts.push(` ${name} {${body.length}}\r\n`, body);
          parts.push(')\r\n');
          for (const part of parts) send(part);
        });
        send(`${tag} OK done\r\n`);
      } else if (verb === 'LOGOUT') {
        send(`* BYE bye\r\n${tag} OK done\r\n`);
        socket.end();
      } else {
        send(`${tag} BAD not here\r\n`);
      }
    };

    const onData = (chunk: Buffer): void => {
      buffer = Buffer.concat([buffer, chunk]);
      for (;;) {
        if (literal !== null && literal.owed !== null) {
          if (buffer.length < literal.owed) return;
          literal.parts.push(Buffer.from(buffer.subarray(0, literal.owed)));
          buffer = buffer.subarray(literal.owed);
          literal.owed = null;
        }
        const end = buffer.indexOf('\r\n');
        if (end === -1) return;
        const piece = buffer.subarray(0, end).toString('latin1');
        buffer = buffer.subarray(end + 2);
        const lit = /\{(\d+)\}$/.exec(piece);
        const head = literal === null ? '' : literal.head;
        const parts = literal === null ? [] : literal.parts;
        if (lit !== null) {
          literal = { owed: Number(lit[1]), head: `${head}${piece.slice(0, lit.index)}\u0000`, parts };
          send('+ go on\r\n');
          continue;
        }
        literal = null;
        handle(head + piece, parts);
      }
    };

    socket.on('data', onData);
    socket.on('error', () => undefined);
    raw.on('error', () => undefined);
    send(`${this.options.greeting ?? '* OK fake IMAP ready'}\r\n`);
  }
}

/** A net that dials the fake in the clear and pretends to wrap: the wire is under test, not TLS. */
export function plainNet(fake: { port: number }): ImapNet {
  return {
    open: () =>
      new Promise((resolve, reject) => {
        const socket: Socket = netConnect({ host: '127.0.0.1', port: fake.port }, () => resolve(socket));
        socket.once('error', reject);
      }),
    upgrade: async (socket) => socket as unknown as TLSSocket,
  };
}
