// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Mails with files, for the mail files suites: built as a client sends them
 * (a multipart mail, the HTML's own pictures beside it by Content-ID), read
 * by the real reader in this thread, and their files taken by the store.
 * Every name and address is made up.
 */
import { createMailReader, parseHere, type MailFiles, type MailFilesTaken, type MailReading } from '../src/email/inbound/index.js';

export interface MailPart {
  name?: string | undefined;
  type: string;
  bytes: Buffer;
  /** Its Content-ID, for a picture the HTML shows. */
  cid?: string | undefined;
}

const base64 = (bytes: Buffer): string => (bytes.toString('base64').match(/.{1,76}/g) ?? ['']).join('\r\n');

function partLines(part: MailPart): string[] {
  const named = part.name === undefined ? '' : `; name="${part.name}"`;
  return [
    `Content-Type: ${part.type}${named}`,
    'Content-Transfer-Encoding: base64',
    part.cid === undefined ? `Content-Disposition: attachment${part.name === undefined ? '' : `; filename="${part.name}"`}` : 'Content-Disposition: inline',
    ...(part.cid === undefined ? [] : [`Content-ID: <${part.cid}>`]),
    '',
    base64(part.bytes),
  ];
}

/** A mail from Marta with these files; pictures with a `cid` sit with the HTML that shows them. */
export function mailWith(files: readonly MailPart[], opts: { text?: string; id?: string } = {}): Buffer {
  const shown = files.filter((part) => part.cid !== undefined);
  const attached = files.filter((part) => part.cid === undefined);
  const text = opts.text ?? 'The lamp arrived broken, photos attached.';
  const html = `<p>${text}</p>${shown.map((part) => `<img src="cid:${part.cid!}">`).join('')}`;
  const lines = [
    'From: Marta Kovac <marta@lumen.example>',
    'To: help@desk.example',
    'Subject: Broken lamp',
    `Message-ID: <${opts.id ?? 'm1'}@lumen.example>`,
    'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="MIX"',
    '',
    '--MIX',
    'Content-Type: multipart/alternative; boundary="ALT"',
    '',
    '--ALT',
    'Content-Type: text/plain; charset=utf-8',
    '',
    text,
    '--ALT',
    'Content-Type: multipart/related; boundary="REL"',
    '',
    '--REL',
    'Content-Type: text/html; charset=utf-8',
    '',
    html,
    ...shown.flatMap((part) => ['--REL', ...partLines(part)]),
    '--REL--',
    '--ALT--',
    ...attached.flatMap((part) => ['--MIX', ...partLines(part)]),
    '--MIX--',
    '',
  ];
  return Buffer.from(lines.join('\r\n'), 'utf8');
}

/** The mail read by the real reader, and its files taken by `files` as the handler that acts on it would. */
export async function takeMail(files: MailFiles, raw: Buffer, eventId: string): Promise<{ reading: MailReading; taken: MailFilesTaken }> {
  let out: { reading: MailReading; taken: MailFilesTaken } | null = null;
  const reader = createMailReader({
    trustRule: async () => ({ kind: 'authentication-results', authservIds: ['mx.desk.example'] }),
    scrubScope: async () => ({ hosts: [], addresses: ['help@desk.example'] }),
    parse: (bytes, limits, options) => parseHere(new Uint8Array(bytes).buffer, limits, options?.withContents ?? false),
  });
  reader.joinHandler(async (reading, event, parts) => {
    out = { reading, taken: await files.take({ event, reading, parts }) };
    return { outcome: 'processed' };
  });
  await reader.read({ id: eventId, channel: 'mail', account: 'box1', source: 'imap', kind: 'message', body: '', raw, occurredAt: null, receivedAt: Date.now() });
  if (out === null) throw new Error('the handler did not run');
  return out;
}
