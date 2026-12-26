// SPDX-License-Identifier: MIT
/**
 * What a shared tablet keeps on itself: its token, and what was pressed while
 * there was no signal. Never a PIN: a kept press holds it locked for the
 * server alone (`lock.ts`). And what the page last read (the short names,
 * the buttons), so that it opens again without a signal; it goes when the
 * tablet is ended or switched off, and is not used after {@link READ_KEPT_MS}. A browser that keeps nothing (a private window)
 * still works until it is closed.
 */
import type { KeptPress, PinNames } from './api.js';

const TOKEN = 'adminium-pin-tablet';
const KEPT = 'adminium-pin-kept';
const beside = new Map<string, string>();

function read(name: string): string | null {
  try {
    return window.localStorage.getItem(name) ?? beside.get(name) ?? null;
  } catch {
    return beside.get(name) ?? null;
  }
}

function write(name: string, value: string): void {
  beside.set(name, value);
  try {
    window.localStorage.setItem(name, value);
  } catch {
    // Kept in this page alone.
  }
}

export const tokenKept = (): string | null => read(TOKEN);
export const keepToken = (token: string): void => write(TOKEN, token);

/** The kept presses, the oldest first. */
export function pressesKept(): KeptPress[] {
  try {
    const kept = JSON.parse(read(KEPT) ?? '[]') as unknown;
    // One bent entry would hold back every other: the door takes all of a sending or nothing.
    return Array.isArray(kept) ? (kept as Partial<KeptPress>[]).filter((one): one is KeptPress => [one?.person, one?.act, one?.key, one?.saidAt].every((said) => typeof said === 'string') && !Number.isNaN(Date.parse(one.saidAt!))) : [];
  } catch {
    return [];
  }
}

export function keepPress(press: KeptPress): void {
  write(KEPT, JSON.stringify([...pressesKept().filter((one) => one.key !== press.key), press].sort((a, b) => Date.parse(a.saidAt) - Date.parse(b.saidAt))));
}

/** The server has these: they go. Anything pressed meanwhile stays. */
export function dropPresses(keys: readonly string[]): void {
  write(KEPT, JSON.stringify(pressesKept().filter((one) => !keys.includes(one.key))));
}

const READ = 'adminium-pin-read';
/** The names are drawn again without a signal for so long after they were read. */
export const READ_KEPT_MS = 36 * 3_600_000;

/** What the page read, and how far the server's clock was ahead of this tablet's. */
export interface KeptRead {
  read: PinNames;
  ahead: number;
}
export function keepRead(kept: KeptRead): void {
  write(READ, JSON.stringify({ at: Date.now(), ...kept }));
}
export function readKept(): KeptRead | null {
  try {
    const kept = JSON.parse(read(READ) ?? 'null') as (Partial<KeptRead> & { at?: unknown }) | null;
    const age = Date.now() - Number(kept?.at);
    return kept?.read === undefined || typeof kept.ahead !== 'number' || !(Math.abs(age) < READ_KEPT_MS) ? null : { read: kept.read, ahead: kept.ahead };
  } catch {
    return null;
  }
}
export function forgetRead(): void {
  beside.delete(READ);
  try {
    window.localStorage.removeItem(READ);
  } catch {
    // Nothing was kept.
  }
}

/** A press's own key, also where the page came without https and there is no `randomUUID`. */
export function pressKey(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
