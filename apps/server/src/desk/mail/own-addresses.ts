// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE DESK'S OWN ADDRESSES ARE NOBODY'S.
 *
 * Mail to a desk lands in its ticket for anyone holding the ticket's link. So
 * an address the desk reads (a mailbox, an alias, a mail service's inbound
 * address, or a reply token `help+r…@`) must never be a customer's: a
 * stranger could sign up somewhere with their own ticket's reply address,
 * and the service's verification mail would land in their ticket.
 *
 * Compared in the form the caps compare addresses (`capValue`): lower case,
 * no `+tag`, Gmail's dots folded. Refused at a confirm, at a sign-in link and
 * when staff add an address.
 */
import { capValue } from '../../public-api/anonymous-caps.js';

/** Whether an address is one of these own addresses, in any of its spellings. */
export function isOwnAddress(address: string, own: readonly string[]): boolean {
  const form = capValue(address);
  if (form === null || !form.includes('@')) return false;
  return own.some((one) => capValue(one) === form);
}

/** A guard over addresses read when asked: the mailboxes and services change while the server runs. */
export function ownAddressGuard(ownAddresses: () => Promise<readonly string[]>): (address: string) => Promise<boolean> {
  return async (address) => isOwnAddress(address, await ownAddresses());
}
