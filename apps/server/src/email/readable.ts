// SPDX-License-Identifier: MIT
/**
 * WHETHER A MAIL SERVER CAN BE GIVEN THE RECIPIENTS AT ALL, asked right before
 * a message is handed over.
 *
 * nodemailer names no mailbox for text it cannot read as an address (a second
 * "@", two addresses in angle brackets, a line break in the name), and leaves
 * it out without a word: a message to `anna@example.com, ben@@example.com`
 * goes to Anna alone and counts as sent, and through a mailbox somebody signed
 * in to, one to nobody would be handed on as it is. So such a message does not
 * go to anybody, and says why. Text without an "@" beside an address
 * (`Anna Berg, anna@example.com`) is a name, and is left out as ever.
 */
import { domainToASCII } from 'node:url';

/** Never tried again: the recipients stay what they are. It names none of them, as an error is kept and shown. */
export class UnreadableRecipientError extends Error {
  override readonly name = 'UnreadableRecipientError';
  constructor(readonly which: 'all' | 'some') {
    super(which === 'all' ? 'the recipient is not an e-mail address that mail can be sent to' : 'one of the recipients is not an e-mail address that mail can be sent to, so it was sent to none of them');
  }
}

/** A domain in other letters than a-z that has no form a mail server takes. */
function noDomain(address: string): boolean {
  const domain = address.slice(address.lastIndexOf('@') + 1);
  // eslint-disable-next-line no-control-regex -- ASCII is exactly the question.
  return /[^\x00-\x7f]/.test(domain) && domainToASCII(domain).split('.').some((label) => label === '');
}

/** Throws {@link UnreadableRecipientError} where a message to `to` would reach nobody, or not all that it names. */
export async function refuseUnreadable(to: string): Promise<void> {
  const { default: parse } = await import('nodemailer/lib/addressparser');
  const all = parse(to, { flatten: true });
  const bad = all.filter((one) => (one.address === '' ? one.name.includes('@') : noDomain(one.address)));
  const good = all.filter((one) => one.address !== '' && !noDomain(one.address));
  if (good.length === 0) throw new UnreadableRecipientError('all');
  if (bad.length > 0) throw new UnreadableRecipientError('some');
}
