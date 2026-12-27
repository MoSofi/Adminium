// SPDX-License-Identifier: MIT
/**
 * The calls the status page makes to its own host (`/x/status/api/*`): what
 * the link shows, and what its reader answers.
 *
 * The link's token stands in the address's fragment, which no request
 * carries, and stays there: the reader comes back to this page from their
 * mail, their history or a bookmark, and reloads it.
 */
import type { XBusiness } from '../api.js';
import type { ServerWords } from '../words.js';
import { strangerCredentials } from '../stranger.js';

export type StatusValue =
  | { kind: 'text' | 'number'; value: string }
  | { kind: 'money'; value: string; currency: string }
  | { kind: 'yesNo'; value: boolean }
  | { kind: 'day' | 'moment' | 'time'; value: string; to?: string };

export interface StatusStep {
  label: string;
  state: 'done' | 'now' | 'next' | 'stopped';
  at: StatusValue | null;
}

export interface StatusOpened {
  business: XBusiness;
  accent: string;
  language: string;
  languages: string[];
  zone: string;
  status: {
    title: string;
    steps: StatusStep[];
    show: { label: string; value: StatusValue }[];
    /** `steps`: how far each line is, in the order of `rows`. */
    lines: { labels: string[]; rows: (StatusValue | null)[][]; steps?: StatusStep[][]; more: boolean } | null;
  };
  /** The number to call, when the business gives one. */
  phone?: string | null;
  asks?: StatusAsks | null;
  pay?: { ref: string; label: string; due: string; currency: string; online: boolean }[];
  i18n?: ServerWords;
}

export interface CardLine {
  title: StatusValue | null;
  note: StatusValue | null;
  marks: StatusValue[];
  pictures: string[];
  net: StatusValue | null;
  tax: StatusValue | null;
  gross: StatusValue | null;
  /** Null for a line that only says something. */
  adds: { net: string; tax: string; gross: string } | null;
}

export interface OpenCard {
  state: 'open';
  /** Proves which one was read; its first part names it. */
  proof: string;
  /** The same in every language while the very same thing is asked. */
  same: string;
  title: string;
  about: StatusValue | null;
  version: StatusValue | null;
  validUntil: StatusValue | null;
  show: { label: string; value: StatusValue }[];
  lines: CardLine[];
  currency: string | null;
  taxed: boolean;
  before: string | null;
  upTo: string | null;
  terms: string | null;
  button: { pay: string; free: string };
}

export interface ClosedCard {
  state: 'answered' | 'expired';
  title: string;
  about: StatusValue | null;
  version: StatusValue | null;
  said: { at: string; channel: string; gross: string | null; tax: string | null; currency: string | null; lines: { title: string; chosen: boolean; gross: string | null }[] } | null;
}

export interface StatusAsks {
  cards: (OpenCard | ClosedCard)[];
  about: { ref: string; label: StatusValue | null }[];
  say: ('call' | 'question')[];
}

/** Why an answer was not taken. `tries` and `offline` are this page's own. */
export type AnswerRefusal = 'answered' | 'changed' | 'newer' | 'expired' | 'gone' | 'call';

/** `settled` is false while the business's own rules still work on what the answer set off: the page has more to say soon. */
export type AnswerReply = { kind: 'read'; why: AnswerRefusal | null; settled: boolean; page: StatusOpened } | { kind: 'tries' | 'offline' | 'dead' };

export const tokenOf = (hash: string): string | null => /^#([A-Za-z0-9_-]{32})$/.exec(hash)?.[1] ?? null;

const post = (what: string, body: object, accept = 'application/json'): Promise<Response> =>
  fetch(`/x/status/api/${what}`, { method: 'POST', credentials: strangerCredentials(), headers: { 'content-type': 'application/json', accept }, body: JSON.stringify(body) });

/** A press's own key: the same press sent again, after a connection that broke, is one answer. */
export const pressKey = (): string => [...crypto.getRandomValues(new Uint8Array(24))].map((byte) => byte.toString(16).padStart(2, '0')).join('');

/** The server answered, and could not serve the page now: too many tries, or a fault of its own. */
export class StatusBusy extends Error {
  override readonly name = 'StatusBusy';
}

/** What the link shows. Null: it opens nothing, whichever the reason. */
export async function openStatus(token: string, language: string | null): Promise<StatusOpened | null> {
  const response = await post('open', { token, ...(language === null ? {} : { language }) });
  if (response.status === 404) return null;
  if (response.status === 429 || response.status >= 500) throw new StatusBusy();
  if (!response.ok) throw new Error('offline');
  return (await response.json()) as StatusOpened;
}

/** Sends the answer to one card, and brings the page as it stands after it. */
export async function sendAnswer(token: string, body: { language: string; proof: string; choices: boolean[]; gross: string; key: string }): Promise<AnswerReply> {
  try {
    const response = await post('answer', { token, ...body });
    if (response.status === 404) return { kind: 'dead' };
    if (response.status === 429) return { kind: 'tries' };
    if (!response.ok) return { kind: 'offline' };
    const read = (await response.json()) as { why: AnswerRefusal | null; settled: boolean; page: StatusOpened };
    return { kind: 'read', why: read.why, settled: read.settled, page: read.page };
  } catch {
    return { kind: 'offline' };
  }
}

/** Asks to be called, or asks a question. */
export async function sendWord(token: string, body: { language: string; about: string; kind: 'call' | 'question'; text?: string; key: string }): Promise<'sent' | 'tries' | 'offline'> {
  try {
    const response = await post('say', { token, ...body });
    return response.ok ? 'sent' : response.status === 429 ? 'tries' : 'offline';
  } catch {
    return 'offline';
  }
}

/** One picture of a line, or null when it does not open. The caller lets go of the address it makes. */
export async function readPicture(token: string, handle: string): Promise<Blob | null> {
  try {
    const response = await post('file', { token, handle }, 'image/*');
    return response.ok ? await response.blob() : null;
  } catch {
    return null;
  }
}

/** The pay page of something due, or null when it cannot be paid online now. */
export async function payAddress(token: string, ref: string): Promise<string | null> {
  try {
    const response = await post('pay', { token, ref });
    const url = response.ok ? ((await response.json()) as { url?: unknown }).url : null;
    return typeof url === 'string' && /^https?:\/\//.test(url) ? url : null;
  } catch {
    return null;
  }
}
