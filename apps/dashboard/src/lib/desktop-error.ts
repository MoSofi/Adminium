// SPDX-License-Identifier: MIT
/**
 * The code behind a refusal of the desktop app's bridge (`desktop-runtime.ts`
 * finds the bridge). A file of its own: only a screen of the desktop app asks,
 * and the first load carries none of it.
 */

import type { DesktopErrorCode } from '@adminium/desktop/api';

/**
 * Every code bridge can reject with, for {@link desktopErrorCode}.
 *
 * A `Record<DesktopErrorCode, true>` and not an array, because an array is how
 * this went wrong: `readonly DesktopErrorCode[]` accepts a list that is MISSING
 * a member — only a wrong one is an error — so when added `LAN_PORT_IN_USE` to
 * `api.d.ts` this list kept typechecking without it, and `desktopErrorCode()`
 * answered `null` for the one rejection the LAN settings form has to identify
 * to render "Try 4601". The failure was invisible in exactly the way a missing
 * case always is: nothing throws, the code is simply not recognized, and the
 * form shows a generic error forever.
 *
 * The mapped type makes the compiler the reviewer — adding a code to
 * `DesktopErrorCode` without adding it here is now a build error.
 */
const DESKTOP_ERROR_CODES: Readonly<Record<DesktopErrorCode, true>> = {
  INVALID_PAYLOAD: true,
  UNTRUSTED_SENDER: true,
  UNAVAILABLE: true,
  CAPABILITY_NOT_GRANTED: true,
  CAPABILITY_STUB: true,
  LAN_PORT_IN_USE: true,
  INTERNAL: true,
};

/**
 * The error code behind a bridge rejection, or `null` if it is not one.
 *
 * Reads `code` when it survived and falls back to parsing the `"<CODE>: …"`
 * message prefix when it did not — `contextBridge` copies errors between two V8
 * contexts and guarantees only the standard fields, so the prefix is the half of
 * the contract that always holds (see `DesktopBridgeError` in the preload). The
 * codes this matters most for are `CAPABILITY_NOT_GRANTED` and
 * `CAPABILITY_STUB`, which manifest pages branch on to render consent or a "no
 * driver in this build" state rather than an error toast.
 */
export function desktopErrorCode(error: unknown): DesktopErrorCode | null {
  if (typeof error !== 'object' || error === null) return null;
  const code = (error as { code?: unknown }).code;
  if (typeof code === 'string' && isDesktopErrorCode(code)) return code;
  const message = (error as { message?: unknown }).message;
  if (typeof message !== 'string') return null;
  const prefix = message.slice(0, message.indexOf(': '));
  return isDesktopErrorCode(prefix) ? prefix : null;
}

function isDesktopErrorCode(value: string): value is DesktopErrorCode {
  return Object.hasOwn(DESKTOP_ERROR_CODES, value);
}
