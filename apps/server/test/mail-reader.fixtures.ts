// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Sample mails for the mail reader's suite, written for it in the shapes real
 * clients send (Gmail, Outlook, Apple Mail, Thunderbird, a mail system's
 * bounce) and a forged sender. Every name, address, token and id is made up.
 *
 * Our side, as the scrub sees it: the desk receives at `help@hearth.example`
 * and links to `help.hearth.example`. A reply address is that mailbox with a
 * tag (`help+<token>@`), and a request's link carries its code after `#k=`.
 */

export const OUR_SCOPE = { hosts: ['help.hearth.example'], addresses: ['help@hearth.example'] } as const;
export const REPLY_TOKEN = 'r7Qk2LxW9pZt4VbN8mHs';
export const LINK_CODE = 'q8VtW2nR5yL0cP7aZ3';
/** The Message-ID our reply left with: an outbox mail's. */
export const OUR_MESSAGE_ID = '<eob_job_01JF3Q8Z5X7Y2K4M6N8P0R2T4V@hearth.example>';

const crlf = (lines: readonly string[]): string => lines.join('\r\n');

/** Bytes of `text` in a legacy charset, built from Node's own decoder, so the suite needs no encoder package. */
export function encodeLegacy(text: string, charset: 'windows-1256' | 'iso-8859-2' | 'windows-1252' | 'gbk' | 'big5'): Buffer {
  const map = legacyMap(charset);
  const out: number[] = [];
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (code < 0x80) {
      out.push(code);
      continue;
    }
    const bytes = map.get(char);
    if (bytes === undefined) throw new Error(`${charset} has no ${char}`);
    out.push(...bytes);
  }
  return Buffer.from(out);
}

const maps = new Map<string, Map<string, number[]>>();
function legacyMap(charset: string): Map<string, number[]> {
  const known = maps.get(charset);
  if (known !== undefined) return known;
  const decoder = new TextDecoder(charset);
  const map = new Map<string, number[]>();
  const single = charset !== 'gbk' && charset !== 'big5';
  if (single) {
    for (let byte = 0x80; byte <= 0xff; byte += 1) {
      const char = decoder.decode(Uint8Array.of(byte));
      if (char !== '�' && !map.has(char)) map.set(char, [byte]);
    }
  } else {
    for (let lead = 0x81; lead <= 0xfe; lead += 1) {
      for (let trail = 0x40; trail <= 0xfe; trail += 1) {
        const char = decoder.decode(Uint8Array.of(lead, trail));
        if ([...char].length === 1 && char !== '�' && !map.has(char)) map.set(char, [lead, trail]);
      }
    }
  }
  maps.set(charset, map);
  return map;
}

/** Quoted-printable of UTF-8 or other bytes, soft-wrapped at 76 as clients do. */
export function quotedPrintable(bytes: Buffer): string {
  const lines: string[] = [];
  for (const line of bytes.toString('latin1').split('\n')) {
    let out = '';
    let width = 0;
    for (const char of line.replace(/\r$/u, '')) {
      const code = char.charCodeAt(0);
      const piece = code === 0x3d || code > 0x7e || (code < 0x20 && code !== 0x09) ? `=${code.toString(16).toUpperCase().padStart(2, '0')}` : char;
      if (width + piece.length > 75) {
        out += '=\r\n';
        width = 0;
      }
      out += piece;
      width += piece.length;
    }
    lines.push(out);
  }
  return lines.join('\r\n');
}

/** Gmail, English, both parts; Gmail's own verdict on top; the attribution wrapped over two lines as Gmail does. */
export function gmailReply(): Buffer {
  const plain = [
    'Hi, yes, a replacement is fine. I can send photos of the box too.',
    '',
    'Marta',
    '',
    'On Tue, 15 Dec 2026 at 09:02, Hearth Support <',
    `help+${REPLY_TOKEN}@hearth.example> wrote:`,
    '',
    '> ##- Please type your reply above this line -##',
    '>',
    '> Hello Marta, sorry about the kettle. Would a replacement suit you?',
    '>',
    `> Your request: https://help.hearth.example/requests/HH-3502#k=${LINK_CODE}`,
    '>',
  ].join('\n');
  const html = [
    '<div dir="ltr">Hi, yes, a replacement is fine. I can send photos of the box too.<div><br></div><div>Marta</div></div><br>',
    '<div class="gmail_quote"><div dir="ltr" class="gmail_attr">On Tue, 15 Dec 2026 at 09:02, Hearth Support &lt;<a href="mailto:help+' +
      REPLY_TOKEN +
      '@hearth.example">help+' +
      REPLY_TOKEN +
      '@hearth.example</a>&gt; wrote:<br></div>',
    '<blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex">',
    '<p>##- Please type your reply above this line -##</p><p>Hello Marta, sorry about the kettle.</p>',
    `<p>Your request: <a href="https://help.hearth.example/requests/HH-3502#k=${LINK_CODE}">HH-3502</a></p></blockquote></div>`,
  ].join('\r\n');
  return Buffer.from(
    crlf([
      'Delivered-To: help@hearth.example',
      'Received: by 2002:a05:7300:5b0e:b0:12f:3c1:9a2 with SMTP id k14csp223190dyb;',
      '        Tue, 15 Dec 2026 01:14:05 -0800 (PST)',
      'ARC-Authentication-Results: i=1; mx.google.com;',
      '       dkim=pass header.i=@lumen.example header.s=s1 header.b=AbCdEf12;',
      '       dmarc=pass (p=QUARANTINE sp=QUARANTINE dis=NONE) header.from=lumen.example',
      'Return-Path: <marta.kovac@lumen.example>',
      'Received-SPF: pass (google.com: domain of marta.kovac@lumen.example designates 192.0.2.10 as permitted sender) client-ip=192.0.2.10;',
      'Authentication-Results: mx.google.com;',
      '       dkim=pass header.i=@lumen.example header.s=s1 header.b=AbCdEf12;',
      '       spf=pass (google.com: domain of marta.kovac@lumen.example designates 192.0.2.10 as permitted sender) smtp.mailfrom=marta.kovac@lumen.example;',
      '       dmarc=pass (p=QUARANTINE sp=QUARANTINE dis=NONE) header.from=lumen.example',
      'MIME-Version: 1.0',
      `References: ${OUR_MESSAGE_ID}`,
      `In-Reply-To: ${OUR_MESSAGE_ID}`,
      'From: Marta Kovac <marta.kovac@lumen.example>',
      'Date: Tue, 15 Dec 2026 10:14:03 +0100',
      'Message-ID: <CAF3mXq1xYz9k2wH8pLm4@mail.gmail.com>',
      'Subject: Re: [HH-3502] My kettle arrived cracked',
      `To: Hearth Support <help+${REPLY_TOKEN}@hearth.example>`,
      'Content-Type: multipart/alternative; boundary="000000000000a1b2c3d4e5f60718"',
      '',
      '--000000000000a1b2c3d4e5f60718',
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      quotedPrintable(Buffer.from(plain, 'utf8')),
      '--000000000000a1b2c3d4e5f60718',
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      quotedPrintable(Buffer.from(html, 'utf8')),
      '--000000000000a1b2c3d4e5f60718--',
      '',
    ]),
    'latin1',
  );
}

/** Outlook, German, Latin-1 quoted-printable, its header block under a rule, read from a mailbox whose server is `mx.mailbox.example`. */
export function outlookReply(): Buffer {
  const plain = [
    'Danke, das passt so. Bitte schicken Sie den Ersatz an die Kanzlei.',
    '',
    'Viele Grüße',
    'Jonas Weber',
    '',
    '________________________________',
    `Von: Hearth Support <help+Hx3Lm8Qw2Rt6Yv9Zc4Bn@hearth.example>`,
    'Gesendet: Dienstag, 15. Dezember 2026 09:02',
    'An: Jonas Weber <jonas.weber@kanzlei-weber.example>',
    'Betreff: [HH-3510] Lieferung verspätet',
    '',
    '##- Bitte schreiben Sie Ihre Antwort über dieser Zeile -##',
    '',
    'Hallo Jonas, Ihre Lieferung kommt am Freitag.',
    'Ihre Anfrage: https://help.hearth.example/requests/HH-3510#k=Wq2Lp9Xs4Tn7',
  ].join('\r\n');
  return Buffer.from(
    crlf([
      'Return-Path: <jonas.weber@kanzlei-weber.example>',
      'Authentication-Results: mx.mailbox.example; dkim=pass header.d=kanzlei-weber.example; spf=pass smtp.mailfrom=kanzlei-weber.example; dmarc=pass (policy=none) header.from=kanzlei-weber.example',
      'Received: from EUR03-AM7-obe.outbound.protection.outlook.example (mail-am7eur03on2101.outbound.protection.outlook.example [192.0.2.30])',
      '\tby mx.mailbox.example with ESMTPS; Tue, 15 Dec 2026 09:40:11 +0100',
      'From: Jonas Weber <jonas.weber@kanzlei-weber.example>',
      `To: Hearth Support <help+Hx3Lm8Qw2Rt6Yv9Zc4Bn@hearth.example>`,
      'Subject: AW: [HH-3510] Lieferung =?iso-8859-1?Q?versp=E4tet?=',
      'Thread-Topic: [HH-3510] Lieferung verspätet',
      'Thread-Index: AQHbTq1x2fR0aV9kL0ub4Wn8H1x2Ag==',
      'Date: Tue, 15 Dec 2026 08:40:09 +0000',
      'Message-ID: <AM7PR03MB65770B1C2D3E4F5A6B7C8D9EAM7PR03MB6577.eurprd03.prod.outlook.example>',
      'In-Reply-To: <eob_job_01JF3R0A1B2C3D4E5F6G7H8J9K@hearth.example>',
      'Content-Language: de-DE',
      'X-MS-Has-Attach:',
      'Content-Type: multipart/alternative; boundary="_000_AM7PR03MB65770B1C_"',
      'MIME-Version: 1.0',
      '',
      '--_000_AM7PR03MB65770B1C_',
      'Content-Type: text/plain; charset="iso-8859-1"',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      quotedPrintable(Buffer.from(plain, 'latin1')),
      '',
      '--_000_AM7PR03MB65770B1C_',
      'Content-Type: text/html; charset="iso-8859-1"',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      quotedPrintable(Buffer.from('<html><body><p>Danke, das passt so.</p><div id="divRplyFwdMsg"><b>Von:</b> Hearth Support</div></body></html>', 'latin1')),
      '',
      '--_000_AM7PR03MB65770B1C_--',
      '',
    ]),
    'latin1',
  );
}

/** Apple Mail, French, plain text only, a no-break space before the colon, quoted with `>`. */
export function appleMailReply(): Buffer {
  const plain = [
    'Bonjour,',
    '',
    'Oui, merci. Je préfère un remboursement.',
    '',
    'Envoyé de mon iPhone',
    '',
    `> Le 15 déc. 2026 à 09:02, Hearth Support <help+Pz5Wk1Mq8Ns3Lc7Vd2Fg@hearth.example> a écrit\u00a0:`,
    '> ',
    '> ##- Veuillez répondre au-dessus de cette ligne -##',
    '> Bonjour Chloé, souhaitez-vous un remplacement ?',
    `> https://help.hearth.example/requests/HH-3521#k=Mm4Hh8Jj2Kk6`,
  ].join('\n');
  return Buffer.from(
    crlf([
      'Return-Path: <chloe.martin@atelier-lune.example>',
      'Authentication-Results: mx.mailbox.example; spf=pass smtp.mailfrom=atelier-lune.example; dkim=none; dmarc=none header.from=atelier-lune.example',
      'From: =?utf-8?Q?Chlo=C3=A9_Martin?= <chloe.martin@atelier-lune.example>',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: quoted-printable',
      'Mime-Version: 1.0 (1.0)',
      'Subject: =?utf-8?Q?Re=C2=A0=3A_=5BHH-3521=5D_Mauvaise_couleur?=',
      'Date: Tue, 15 Dec 2026 09:31:44 +0100',
      'Message-Id: <5B7C1D3E-9F2A-4B6C-8D0E-1F2A3B4C5D6E@atelier-lune.example>',
      'References: <eob_job_01JF3S2B3C4D5E6F7G8H9J0K1M@hearth.example>',
      'In-Reply-To: <eob_job_01JF3S2B3C4D5E6F7G8H9J0K1M@hearth.example>',
      'To: Hearth Support <help+Pz5Wk1Mq8Ns3Lc7Vd2Fg@hearth.example>',
      'X-Mailer: iPhone Mail (22C152)',
      '',
      quotedPrintable(Buffer.from(plain, 'utf8')),
      '',
    ]),
    'latin1',
  );
}

/** A mail system's report that our reply could not be delivered: an empty return path, the reply's own headers returned. */
export function bounceReport(status = '5.1.1', action = 'failed'): Buffer {
  return Buffer.from(
    crlf([
      'Return-Path: <>',
      'Authentication-Results: mx.mailbox.example; dkim=pass header.d=mail-relay.example',
      'From: Mail Delivery System <MAILER-DAEMON@mail-relay.example>',
      'To: help@hearth.example',
      'Subject: Undelivered Mail Returned to Sender',
      'Message-Id: <20261215081502.4F2A13C0@mail-relay.example>',
      'Date: Tue, 15 Dec 2026 09:15:02 +0100 (CET)',
      'Auto-Submitted: auto-replied',
      'MIME-Version: 1.0',
      'Content-Type: multipart/report; report-type=delivery-status;',
      '\tboundary="4F2A13C0.1765786502/mail-relay.example"',
      '',
      'This is a MIME-encapsulated message.',
      '',
      '--4F2A13C0.1765786502/mail-relay.example',
      'Content-Description: Notification',
      'Content-Type: text/plain; charset=us-ascii',
      '',
      'This is the mail system at host mail-relay.example.',
      '',
      "I'm sorry to have to inform you that your message could not",
      'be delivered to one or more recipients.',
      '',
      '<old.address@lumen.example>: host mx.lumen.example[192.0.2.20] said: 550 5.1.1',
      '    <old.address@lumen.example>: Recipient address rejected: User unknown',
      '',
      '--4F2A13C0.1765786502/mail-relay.example',
      'Content-Description: Delivery report',
      'Content-Type: message/delivery-status',
      '',
      'Reporting-MTA: dns; mail-relay.example',
      'X-Postfix-Queue-ID: 4F2A13C0',
      'Arrival-Date: Tue, 15 Dec 2026 09:14:58 +0100 (CET)',
      '',
      'Final-Recipient: rfc822; old.address@lumen.example',
      'Original-Recipient: rfc822;old.address@lumen.example',
      `Action: ${action}`,
      `Status: ${status}`,
      'Remote-MTA: dns; mx.lumen.example',
      'Diagnostic-Code: smtp; 550 5.1.1 <old.address@lumen.example>: Recipient address',
      '    rejected: User unknown',
      '',
      '--4F2A13C0.1765786502/mail-relay.example',
      'Content-Description: Undelivered Message Headers',
      'Content-Type: text/rfc822-headers',
      '',
      'From: Hearth Support <help+r7Qk2LxW9pZt4VbN8mHs@hearth.example>',
      'To: old.address@lumen.example',
      'Subject: [HH-3502] My kettle arrived cracked',
      `Message-ID: ${OUR_MESSAGE_ID}`,
      'Date: Tue, 15 Dec 2026 09:14:57 +0100',
      'Auto-Submitted: auto-replied',
      '',
      '--4F2A13C0.1765786502/mail-relay.example--',
      '',
    ]),
    'latin1',
  );
}

/**
 * A forged sender, three ways, all to Gmail: a real customer's address on a
 * domain with no DMARC record, a stranger on Cc, an `In-Reply-To` seen on an
 * earlier copy.
 *  - `repeated`: Gmail's own verdict on top (`none`), and a forged
 *    `mx.google.com` "pass" the attacker wrote lower down.
 *  - `failing`: the domain does publish DMARC, and Gmail says it failed.
 *  - `two-froms`: a second `From`, for any reader that takes the last one.
 */
export function forgedMail(shape: 'repeated' | 'failing' | 'two-froms'): Buffer {
  const verdict =
    shape === 'failing'
      ? 'Authentication-Results: mx.google.com; spf=fail smtp.mailfrom=small-shop.example; dkim=none; dmarc=fail (p=REJECT sp=REJECT dis=QUARANTINE) header.from=small-shop.example'
      : 'Authentication-Results: mx.google.com; spf=softfail (google.com: domain of transitioning customer@small-shop.example does not designate 198.51.100.66 as permitted sender) smtp.mailfrom=customer@small-shop.example; dmarc=none header.from=small-shop.example';
  return Buffer.from(
    crlf([
      'Delivered-To: help@hearth.example',
      verdict,
      'Return-Path: <customer@small-shop.example>',
      'Received: from evil.example (unknown [198.51.100.66]) by mx.google.com with ESMTP id x1si; Tue, 15 Dec 2026 02:00:00 -0800 (PST)',
      ...(shape === 'repeated' ? ['Authentication-Results: mx.google.com; dkim=pass; spf=pass; dmarc=pass header.from=small-shop.example'] : []),
      'From: Sam Rivera <customer@small-shop.example>',
      ...(shape === 'two-froms' ? ['From: attacker@evil.example'] : []),
      'To: help@hearth.example',
      'Cc: attacker@evil.example',
      `In-Reply-To: ${OUR_MESSAGE_ID}`,
      'Subject: Re: [HH-3502] please add my colleague',
      'Message-ID: <forged-1@evil.example>',
      'Date: Tue, 15 Dec 2026 11:00:00 +0100',
      'Content-Type: text/plain; charset=utf-8',
      '',
      'Please keep my colleague on copy from now on.',
      '',
    ]),
    'latin1',
  );
}

/** A plain mail in a charset, its body in that charset's bytes. */
export function charsetMail(charset: Parameters<typeof encodeLegacy>[1] | 'utf-8', body: string, extraHeaders: readonly string[] = []): Buffer {
  const head = Buffer.from(
    crlf(['From: someone@lumen.example', 'To: help@hearth.example', 'Subject: test', ...extraHeaders, `Content-Type: text/plain; charset=${charset === 'gbk' ? 'gb2312' : charset}`, 'Content-Transfer-Encoding: 8bit', '', '']),
    'latin1',
  );
  const bytes = charset === 'utf-8' ? Buffer.from(body, 'utf8') : encodeLegacy(body, charset);
  return Buffer.concat([head, bytes, Buffer.from('\r\n')]);
}
