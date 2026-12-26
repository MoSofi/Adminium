// SPDX-License-Identifier: MIT
/**
 * What a shared tablet asks its server (`/x/pin/api/*`), with the tablet's own
 * token in the body and never a cookie: whoever is signed in on the same
 * browser is nobody here.
 */
import type { XBusiness } from '../api.js';
import type { StatusValue } from '../status/api.js';
import type { ServerWords } from '../words.js';

export type PinValue = StatusValue | { kind: 'minutes'; value: number };
export interface PinShown {
  /** The words, "{value}" where the value goes. */
  label: string;
  value: PinValue;
}
export interface PinAct {
  id: string;
  label: string;
  hint: string | null;
  icon: 'in' | 'break' | 'back' | 'out' | null;
  done: string | null;
  first: boolean;
  extra: boolean;
}
export interface PinName {
  key: string;
  name: string;
  here: boolean;
  near: { at: string | null; ends: boolean } | null;
}
export interface PinNames {
  business: XBusiness;
  accent: string;
  language: string;
  title: string;
  place: string;
  zone: string;
  now: string;
  digits: number;
  alike: boolean;
  /** The server's public key, for a PIN typed without a signal. */
  lock: string;
  /** Null where the names are switched off: a person types their number. */
  people: PinName[] | null;
  acts: PinAct[];
  /** Whether the owner lets a page be kept: this one then opens again without a signal, with the names it had. */
  keeps?: boolean;
  i18n?: ServerWords;
}
export interface PinOpen {
  state: 'open';
  ticket: string;
  name: string;
  acts: PinAct[];
  shows: (PinShown & { more: PinShown[] })[];
  next: { label: string; starts: string | null; ends: string | null; says: string | null } | null;
  newCode: { at: string; by: string | null } | null;
}
export type PinOpened = { state: 'noted'; at: string } | { state: 'none' } | { state: 'alike'; ticket: string; acts: PinAct[] } | PinOpen;
export type PinActed = { state: 'done'; act: string; at: string } | { state: 'noted'; at: string } | { state: 'over' };
export type PinSetUp = { state: 'noted'; at: string } | { state: 'later' } | { state: 'old' } | { state: 'choose' } | { state: 'easy' } | ({ state: 'set' } & Omit<PinOpen, 'state' | 'newCode'>);

/** A press kept while there is no signal. */
export interface KeptPress {
  person: string;
  by: 'row' | 'number';
  act: string;
  key: string;
  saidAt: string;
  sealed: string | null;
}

/** No signal, or a server that cannot answer now: the press is kept. `wait`: the server is there and says "in a moment". */
export class NoLine extends Error {
  constructor(readonly wait = false) {
    super();
  }
}
/** Enough of this person's was kept for a day: this one press stays here, and the tablet goes on. */
export class NoRoom extends Error {}
/** The owner has the tablets switched off. */
export class SwitchedOff extends Error {}
/** The one answer for a tablet that is not, or no longer, connected. */
export class Unconnected extends Error {}

/** Somebody stands in front of it: after this long it goes on without the server. */
const WAIT_MS = 8_000;

async function send(path: string, body: unknown): Promise<{ status: number; said: Record<string, unknown> }> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS);
  try {
    const response = await fetch(`/x/pin/api/${path}`, { method: 'POST', credentials: 'omit', cache: 'no-store', headers: { accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal });
    return { status: response.status, said: (await response.json()) as Record<string, unknown> };
  } catch {
    throw new NoLine();
  } finally {
    clearTimeout(timer);
  }
}

async function ask<T>(path: string, body: unknown): Promise<T> {
  const { status, said } = await send(path, body);
  if (status === 200) return said as T;
  if (status === 404 && said['error'] === 'unconnected') throw new Unconnected();
  if (said['error'] === 'off') throw new SwitchedOff();
  if (said['error'] === 'full') throw new NoRoom();
  throw new NoLine(said['error'] === 'wait');
}

export async function pair(code: string, language: string): Promise<{ token: string } | { state: 'wrong' | 'old' | 'wait' }> {
  const { status, said } = await send('pair', { code, language });
  if (status === 200) return { token: String(said['token']) };
  if (status === 429) return { state: 'wait' };
  if (said['error'] === 'old') return { state: 'old' };
  if (status === 404) return { state: 'wrong' };
  throw new NoLine();
}

export const names = (device: string, kept: number, language: string): Promise<PinNames> => ask('names', { device, kept, language });
export const open = (device: string, person: string, pin: string): Promise<PinOpened> => ask('open', { device, person, pin });
/** Names what it sends: the door takes nothing more, and a caller's press knows more. */
export const act = (device: string, press: { ticket: string; act: string; key: string; saidAt: string }): Promise<PinActed> => ask('act', { device, ticket: press.ticket, act: press.act, key: press.key, saidAt: press.saidAt });
export const setUp = (device: string, person: string, code: string, pin?: string): Promise<PinSetUp> => ask('setup', { device, person, code, ...(pin === undefined ? {} : { pin }) });
export const queue = (device: string, items: KeptPress[], more: boolean): Promise<{ taken: string[] }> => ask('queue', { device, items, more });
