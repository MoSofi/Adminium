// SPDX-License-Identifier: AGPL-3.0-only
/**
 * OUR OWN SECRETS, TAKEN OUT OF A CUSTOMER'S TEXT before it is stored.
 *
 * A reply quotes the mail it answers, and mail clients quote the attribution
 * line ABOVE any marker of ours: `On Tue, Hearth Support <help+TOKEN@…>
 * wrote:`, with the personal link and the sign-in link below it. Stored as
 * it came, every agent would read a customer's live reply token and links,
 * and a quote the trimmer missed would show them on the customer's page.
 *
 * So, before either text is stored:
 *   - a plus-tagged form of one of our own addresses (`help+anything@…`,
 *     also `%2B`-encoded in a `mailto:`) becomes {@link SCRUBBED_ADDRESS}.
 *     The plain address stays: it is no secret;
 *   - every URL on one of our own hosts becomes {@link SCRUBBED_LINK}. Not
 *     only those with a fragment: a token can ride in a path (`/m/s/…`) or
 *     a query as well, and a customer quoting our own page back loses
 *     nothing an agent cannot open themself.
 * The sealed raw mail is not touched. It is short-lived, and it is what a
 * reader fix replays.
 */

export const SCRUBBED_ADDRESS = '[reply address]';
export const SCRUBBED_LINK = '[link]';

/** Ours: the hosts our links are built on, and the addresses mail is sent from and received at. */
export interface ScrubScope {
  hosts: readonly string[];
  addresses: readonly string[];
}

/** At most this many of each, so a misconfigured list cannot build an unbounded pattern. */
const SCOPE_MAX = 64;
const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/u;
const LOCAL = /^[a-z0-9!#$%&'*/=?^_`{|}~.-]{1,64}$/u;

// Only the syntax characters: a `u` pattern refuses any other escape (`\-` in `no-reply` threw), and none of these lands in a class.
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\/]/gu, '\\$&');

interface Patterns {
  addresses: RegExp | null;
  links: RegExp | null;
}

/** The patterns for one scope. Addresses and hosts that are not plain are left out rather than escaped into a pattern. */
export function scrubPatterns(scope: ScrubScope): Patterns {
  const hosts = new Set<string>();
  for (const raw of scope.hosts.slice(0, SCOPE_MAX)) {
    const host = raw.trim().toLowerCase().replace(/:\d+$/u, '').replace(/\.$/u, '');
    if (HOST.test(host)) hosts.add(host);
  }
  const addresses: string[] = [];
  for (const raw of scope.addresses.slice(0, SCOPE_MAX)) {
    // `Name <a@b>` as a setting may hold it, or the bare address.
    const address = (/<([^<>]+)>/u.exec(raw)?.[1] ?? raw).trim().toLowerCase();
    const at = address.lastIndexOf('@');
    if (at <= 0) continue;
    // `help+tag@` is the same mailbox as `help@`: the tag is what is secret.
    const local = address.slice(0, at).split('+')[0]!;
    const domain = address.slice(at + 1);
    if (!LOCAL.test(local) || !HOST.test(domain)) continue;
    // Whole: not the tail of a longer local part (`xhelp+…`), nor the start of a longer domain (`…@hearth.example.evil.com`).
    addresses.push(`(?<![a-z0-9!#$%&'*/=?^_\`{|}~.+-])${escape(local)}(?:\\+|%2b)[^\\s@<>"'(),;:\\[\\]\\\\]+@${escape(domain)}(?![a-z0-9-]|\\.[a-z0-9])`);
  }
  const hostAlt = [...hosts].map(escape).join('|');
  const end = `(?=[:/?#\\s<>"'\\])\\],;]|$)`;
  return {
    addresses: addresses.length === 0 ? null : new RegExp(`(?:mailto:)?(?:${addresses.join('|')})`, 'giu'),
    links:
      hostAlt === ''
        ? null
        : new RegExp(`(?:https?://(?:[^\\s/@<>"']*@)?(?:${hostAlt})${end}(?::\\d{1,5})?(?:[/?#][^\\s<>"']*)?|(?<![a-z0-9.@-])(?:${hostAlt})(?::\\d{1,5})?[/?#][^\\s<>"']*)`, 'giu'),
  };
}

/** The text with our secrets replaced, and how many of each went. */
export function scrubText(text: string, patterns: Patterns): { text: string; addresses: number; links: number } {
  let addresses = 0;
  let links = 0;
  let out = text;
  if (patterns.addresses !== null) {
    out = out.replace(patterns.addresses, () => {
      addresses += 1;
      return SCRUBBED_ADDRESS;
    });
  }
  if (patterns.links !== null) {
    out = out.replace(patterns.links, () => {
      links += 1;
      return SCRUBBED_LINK;
    });
  }
  return { text: out, addresses, links };
}
