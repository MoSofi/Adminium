// SPDX-License-Identifier: MIT
/**
 * What a shared tablet keeps on itself: its token, and what was pressed while
 * there was no signal. Never a PIN: a kept press holds it locked for the
 * server alone (`lock.ts`). A browser that keeps nothing (a private window)
 * still works until it is closed.
 */
import type { KeptPress } from './api.js';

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

/** A press's own key, also where the page came without https and there is no `randomUUID`. */
export function pressKey(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
