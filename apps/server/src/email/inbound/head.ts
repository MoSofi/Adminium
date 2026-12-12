// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE FIRST LOOK AT A RAW MAIL: its header lines and who it says it is from,
 * read when it is stored, before anything parses it.
 *
 * Why at all, when parsing waits for the job: an erasure finds a stored event
 * by its sender's keyed hash, and a mail stored with no sender can never be
 * found again. So the `From` line is read here, bounded, with no MIME walk and
 * no decoding of anything but the header block itself.
 *
 * What this proves: nothing. A `From` is whatever the sender typed. It names
 * whose words these may be (to erase them), never who sent them. Sender trust
 * is the reader's, on its own evidence.
 *
 * A `From` this cannot read as exactly one plain address gives no sender. The
 * event is then kept with no subject, and its channel keeps a failed body of
 * such a mail for a week, not three months.
 */
import { normaliseAddress } from '../../public-api/claim-code.js';
import { INBOUND_HEAD_MAX } from '../../inbound/index.js';
import { PLAIN_DOTTED } from '../plain-address.js';

/** The header block: the bytes before the first empty line, at most {@link INBOUND_HEAD_MAX} of them, as text. */
export function mailHeadOf(raw: Buffer): string {
  const window = raw.subarray(0, Math.min(raw.length, INBOUND_HEAD_MAX + 4));
  const crlf = window.indexOf('\r\n\r\n');
  const lf = window.indexOf('\n\n');
  const ends = [crlf, lf].filter((at) => at >= 0);
  const end = ends.length === 0 ? window.length : Math.min(...ends);
  // UTF-8, because a header may be (RFC 6532); anything else reads as replacement characters, never as more lines.
  return window.subarray(0, Math.min(end, INBOUND_HEAD_MAX)).toString('utf8');
}

/** Each header as one line, folding undone, in order. Names are lower case. */
export function headerLines(head: string): { name: string; value: string }[] {
  const out: { name: string; value: string }[] = [];
  for (const line of head.split(/\r?\n/)) {
    if (line === '') break;
    if ((line.startsWith(' ') || line.startsWith('\t')) && out.length > 0) {
      out[out.length - 1]!.value += ` ${line.trim()}`;
      continue;
    }
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    out.push({ name: line.slice(0, colon).trim().toLowerCase(), value: line.slice(colon + 1).trim() });
  }
  return out;
}

/** A display name or comment is set aside: quoted text, then `(…)` comments, so neither can hide a second address. */
function withoutNames(value: string): string {
  return value.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\([^()]*\)/g, ' ');
}

/**
 * The one address of a mail's `From`, normalised, or null: no `From`, more
 * than one, a group, or anything that is not exactly one plain address.
 */
export function fromAddressOf(head: string): string | null {
  const froms = headerLines(head).filter((line) => line.name === 'from');
  if (froms.length !== 1) return null;
  const value = withoutNames(froms[0]!.value);
  // A list of mailboxes, or a group (`name: a@b;`): not one sender.
  if (value.includes(',') || value.includes(';') || value.includes(':')) return null;
  const angled = [...value.matchAll(/<([^<>]*)>/g)];
  let address: string;
  if (angled.length === 1) address = angled[0]![1]!.trim();
  else if (angled.length === 0) address = value.trim();
  else return null;
  if (address.length === 0 || address.length > 254 || !PLAIN_DOTTED.test(address)) return null;
  return normaliseAddress(address);
}

/** The subject an inbound mail is stored under, for its erasure: `mailto:` and the normalised address. */
export function mailSubject(address: string): string {
  return `mailto:${normaliseAddress(address)}`;
}
