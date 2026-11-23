// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A PERSON WITH NO MAILBOX signs in with a name. It is stored in the account's
 * one address column as `name@no-mailbox.invalid`, so the column stays required
 * and unique. `.invalid` is reserved (RFC 2606) and can never resolve, and no
 * mail is ever queued to it.
 */

export const NO_MAILBOX_DOMAIN = 'no-mailbox.invalid';
const SUFFIX = `@${NO_MAILBOX_DOMAIN}`;

/** What a sign-in name may be: three characters at least (what the sign-in body takes), and nothing a person could mistake for an address. */
const SIGN_IN_NAME = /^[a-z0-9][a-z0-9._-]{2,63}$/;

/** What was typed in the sign-in box, as the address column holds it. */
export function signInKey(input: string): string {
  const value = input.trim().toLowerCase();
  if (value === '' || value.includes('@')) return value;
  return `${value}${SUFFIX}`;
}

export function isNoMailbox(email: string): boolean {
  return email.trim().toLowerCase().endsWith(SUFFIX);
}

/** The name a no-mailbox account signs in with; null for an account with a real address. */
export function signInNameOf(email: string): string | null {
  const value = email.trim().toLowerCase();
  return value.endsWith(SUFFIX) ? value.slice(0, -SUFFIX.length) : null;
}

export function isSignInName(input: string): boolean {
  return SIGN_IN_NAME.test(input.trim().toLowerCase());
}
