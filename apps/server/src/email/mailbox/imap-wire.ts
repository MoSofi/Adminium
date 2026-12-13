// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE IMAP WIRE, read: what a mail server's answers are made of, as values.
 *
 * Only what reading an inbox needs (RFC 9051 and RFC 3501): a response is one
 * line, which may carry literals (`{12}` and then exactly 12 bytes). A line
 * reads as a list of values: an atom (`OK`, `UID`, `BODY[]`), a quoted string,
 * a literal (bytes, never read as text), `NIL`, or a parenthesised list of
 * these.
 *
 * Pure: no socket. The client (`imap-client.ts`) feeds it bytes; it says when
 * a whole response has arrived and what it holds.
 *
 * ─── Limits ─────────────────────────────────────────────────────────────────
 * A server is not trusted to be small. A line without its literals stops at
 * {@link IMAP_LINE_MAX} bytes, and one literal at the size the reader allows
 * (a whole message at most): past either, the reader throws, and the client
 * closes the connection. A list nests at most {@link IMAP_DEPTH_MAX} deep.
 */

/** A line's own text, without its literals, at most. A longer one is not a mail server's. */
export const IMAP_LINE_MAX = 64 * 1024;
/** How deep a parenthesised list may nest. A body structure is the deepest a reader asks for, and this one asks for none. */
export const IMAP_DEPTH_MAX = 32;

export type ImapValue = string | Buffer | null | ImapValue[];

/** One whole response: its text with each literal replaced by a marker, and the literals in order. */
export interface ImapResponse {
  /** The line as text, a literal standing as `{#n}` (its index), so a reader of status lines never sees its bytes. */
  text: string;
  literals: Buffer[];
}

export class ImapWireError extends Error {
  override readonly name = 'ImapWireError';
}

const LITERAL_AT_END = /\{(\d{1,10})\+?\}$/;

/**
 * Collects bytes into whole responses. `literalMax` is the largest literal it
 * takes: a server announcing a larger one ends the connection.
 */
export class ImapResponseReader {
  private buffer: Buffer = Buffer.alloc(0);
  private text = '';
  private textBytes = 0;
  private literals: Buffer[] = [];
  /** The bytes still owed to the literal being read, or null while a line is read. */
  private owed: number | null = null;

  constructor(private readonly literalMax: number) {}

  /** Adds bytes and gives back every response they complete. */
  push(chunk: Buffer): ImapResponse[] {
    this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk]);
    const out: ImapResponse[] = [];
    for (;;) {
      if (this.owed !== null) {
        if (this.buffer.length < this.owed) return out;
        this.literals.push(Buffer.from(this.buffer.subarray(0, this.owed)));
        this.text += `{#${this.literals.length - 1}}`;
        this.buffer = this.buffer.subarray(this.owed);
        this.owed = null;
        continue;
      }
      const end = this.buffer.indexOf('\r\n');
      if (end === -1) {
        if (this.textBytes + this.buffer.length > IMAP_LINE_MAX) throw new ImapWireError('The server sent a line that is too long.');
        return out;
      }
      const piece = this.buffer.subarray(0, end).toString('latin1');
      this.buffer = this.buffer.subarray(end + 2);
      this.textBytes += piece.length;
      if (this.textBytes > IMAP_LINE_MAX) throw new ImapWireError('The server sent a line that is too long.');
      const literal = LITERAL_AT_END.exec(piece);
      if (literal !== null) {
        const size = Number(literal[1]);
        if (!Number.isSafeInteger(size) || size > this.literalMax) throw new ImapWireError('The server sent a part larger than this reader takes.');
        this.text += piece.slice(0, literal.index);
        this.owed = size;
        continue;
      }
      this.text += piece;
      out.push({ text: this.text, literals: this.literals });
      this.text = '';
      this.textBytes = 0;
      this.literals = [];
    }
  }

  /** Bytes held that are not yet a whole response. */
  get pending(): number {
    return this.buffer.length + this.textBytes;
  }
}

/**
 * Reads a response's text (from `at`) into values. Literals come from the
 * response's own list. Throws {@link ImapWireError} on a shape no server sends.
 */
export function parseValues(response: ImapResponse, at = 0): ImapValue[] {
  const { text, literals } = response;
  let i = at;
  const stack: ImapValue[][] = [[]];

  const top = (): ImapValue[] => stack[stack.length - 1]!;

  while (i < text.length) {
    const ch = text[i]!;
    if (ch === ' ') {
      i += 1;
      continue;
    }
    if (ch === '(') {
      if (stack.length > IMAP_DEPTH_MAX) throw new ImapWireError('The server sent lists nested too deep.');
      const list: ImapValue[] = [];
      top().push(list);
      stack.push(list);
      i += 1;
      continue;
    }
    if (ch === ')') {
      if (stack.length === 1) throw new ImapWireError('The server closed a list it never opened.');
      stack.pop();
      i += 1;
      continue;
    }
    if (ch === '"') {
      let value = '';
      i += 1;
      for (;;) {
        if (i >= text.length) throw new ImapWireError('The server left a quoted string open.');
        const c = text[i]!;
        if (c === '\\' && i + 1 < text.length) {
          value += text[i + 1];
          i += 2;
          continue;
        }
        if (c === '"') {
          i += 1;
          break;
        }
        value += c;
        i += 1;
      }
      top().push(value);
      continue;
    }
    if (ch === '{' && text[i + 1] === '#') {
      const close = text.indexOf('}', i);
      const index = Number(text.slice(i + 2, close));
      const literal = literals[index];
      if (close === -1 || literal === undefined) throw new ImapWireError('The server sent a literal out of place.');
      top().push(literal);
      i = close + 1;
      continue;
    }
    // An atom, which may hold a bracketed part with spaces and lists in it (`BODY[HEADER.FIELDS (A B)]`) and a partial (`<0>`).
    let atom = '';
    let bracket = 0;
    while (i < text.length) {
      const c = text[i]!;
      if (bracket === 0 && (c === ' ' || c === '(' || c === ')')) break;
      if (c === '[') bracket += 1;
      if (c === ']') bracket = Math.max(0, bracket - 1);
      atom += c;
      i += 1;
    }
    top().push(atom.toUpperCase() === 'NIL' ? null : atom);
  }
  if (stack.length !== 1) throw new ImapWireError('The server left a list open.');
  return stack[0]!;
}

/** A tagged or untagged status: `* OK [UIDNEXT 5] …`, `a3 NO [AUTHENTICATIONFAILED] …`. */
export interface ImapStatus {
  tag: string;
  /** `OK`, `NO`, `BAD`, `BYE`, `PREAUTH`, or an untagged data word (`EXISTS`, `SEARCH`, `FETCH`, `CAPABILITY`). */
  word: string;
  /** For `* 12 EXISTS` and `* 12 FETCH`: the number. */
  number: number | null;
  /** The bracketed code, `UIDNEXT 5`, without brackets. */
  code: string | null;
  /** What follows the code: the server's own words. */
  rest: string;
}

const STATUS_WORDS = new Set(['OK', 'NO', 'BAD', 'BYE', 'PREAUTH']);

/** Reads the head of a response line. Never throws: a line of no known shape gives an empty word. */
export function statusOf(response: ImapResponse): ImapStatus {
  const text = response.text;
  const firstSpace = text.indexOf(' ');
  const tag = firstSpace === -1 ? text : text.slice(0, firstSpace);
  let rest = firstSpace === -1 ? '' : text.slice(firstSpace + 1);
  let number: number | null = null;
  const numbered = /^(\d{1,10}) /.exec(rest);
  if (numbered !== null && tag === '*') {
    number = Number(numbered[1]);
    rest = rest.slice(numbered[0].length);
  }
  const wordEnd = rest.indexOf(' ');
  const word = (wordEnd === -1 ? rest : rest.slice(0, wordEnd)).toUpperCase();
  rest = wordEnd === -1 ? '' : rest.slice(wordEnd + 1);
  let code: string | null = null;
  if (STATUS_WORDS.has(word) && rest.startsWith('[')) {
    const close = rest.indexOf(']');
    if (close !== -1) {
      code = rest.slice(1, close);
      rest = rest.slice(close + 1).trimStart();
    }
  }
  return { tag, word, number, code, rest };
}

/**
 * The server's own words, safe to show a person: printable ASCII only, at
 * most 200 characters. Never the command that was sent, because the caller
 * passes only what follows the status word.
 */
export const SERVER_WORDS_MAX = 200;
export function serverWords(rest: string): string | null {
  // eslint-disable-next-line no-control-regex -- a server's control characters are dropped, never shown.
  const plain = rest.replace(/\{#\d+\}/g, '').replace(/[^\x20-\x7e]/g, '').trim();
  if (plain.length === 0) return null;
  return plain.length > SERVER_WORDS_MAX ? `${plain.slice(0, SERVER_WORDS_MAX - 1)}…` : plain;
}

/** One `FETCH` response's items, by name in capitals: `UID`, `INTERNALDATE`, `RFC822.SIZE`, `BODY[]`, `BODY[HEADER.FIELDS (X)]`. */
export function fetchItems(response: ImapResponse): Map<string, ImapValue> {
  const items = new Map<string, ImapValue>();
  const values = parseValues(response);
  // `*`, the number, `FETCH`, then the list.
  const list = values.find((value): value is ImapValue[] => Array.isArray(value));
  if (list === undefined) return items;
  for (let k = 0; k + 1 < list.length; k += 2) {
    const name = list[k];
    if (typeof name !== 'string') continue;
    // A partial (`BODY[]<0>`) is named as the whole.
    items.set(name.toUpperCase().replace(/<\d+>$/, ''), list[k + 1] ?? null);
  }
  return items;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** `17-Nov-2026 10:32:00 +0100` as epoch milliseconds; null when it is not one. */
export function internalDateMs(value: ImapValue): number | null {
  if (typeof value !== 'string') return null;
  const match = /^\s?(\d{1,2})-([A-Za-z]{3})-(\d{4}) (\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/.exec(value);
  if (match === null) return null;
  const month = MONTHS.indexOf(match[2]!.toUpperCase());
  if (month === -1) return null;
  const utc = Date.UTC(Number(match[3]), month, Number(match[1]), Number(match[4]), Number(match[5]), Number(match[6]));
  const offset = (Number(match[8]) * 60 + Number(match[9])) * 60_000 * (match[7] === '-' ? -1 : 1);
  return utc - offset;
}

/** `17-Nov-2026`, the day form a `SEARCH SINCE` takes, in UTC. */
export function searchDay(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCDate()}-${MONTHS[d.getUTCMonth()]!.charAt(0)}${MONTHS[d.getUTCMonth()]!.slice(1).toLowerCase()}-${d.getUTCFullYear()}`;
}

/** A number the server sent: an atom of digits, else null. */
export function numberOf(value: ImapValue | undefined): number | null {
  if (typeof value !== 'string' || !/^\d{1,10}$/.test(value)) return null;
  return Number(value);
}
