// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The mail reader.
 *
 *   1. Sample mails from real clients, read end to end: the text, the reply,
 *      the scrub of our own tokens, the sender trust, a bounce.
 *   2. Sender trust from `Authentication-Results`, rule by rule.
 *   3. Reply trimming in the eight languages.
 *   4. The scrub, the caps, charsets and HTML.
 *   5. Delivery reports.
 *   6. The worker thread: its limits, its timer, a crash it survives.
 *   7. The reader: no handler, backpressure, what ends how.
 *   8. Through the inbound core on every engine.
 */
import { settingsRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  capUtf8,
  createMailInboundChannel,
  createMailReader,
  htmlToText,
  mailCandidate,
  MAIL_STORED_TEXT_MAX,
  MAIL_WORKER_LIMITS,
  mailScrubScope,
  parseAuthResults,
  parseHere,
  parseInWorker,
  readingOf,
  readReport,
  scrubPatterns,
  scrubText,
  senderTrust,
  trimReply,
  type MailHandler,
  type MailReading,
  type MailTrustRule,
  type ParsedMail,
  type WorkerAnswer,
} from '../src/email/inbound/index.js';
import { createInboundCore, InboundDeferError, InboundFailedError, InboundJobError, InboundRetryError, type InboundCore } from '../src/inbound/index.js';
import { appleMailReply, bounceReport, charsetMail, forgedMail, gmailReply, LINK_CODE, OUR_MESSAGE_ID, OUR_SCOPE, outlookReply, REPLY_TOKEN } from './mail-reader.fixtures.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const T0 = 1_800_000_000_000;
const GMAIL: MailTrustRule = { kind: 'authentication-results', authservIds: ['mx.google.com'] };
const MAILBOX: MailTrustRule = { kind: 'authentication-results', authservIds: ['mx.mailbox.example'] };

/** Parses in this thread (the worker's own code, without a thread) and reads. */
async function read(raw: Buffer, rule: MailTrustRule = GMAIL, occurredAt: number | null = T0): Promise<MailReading> {
  const answer = await parseHere(new Uint8Array(raw).buffer, MAIL_WORKER_LIMITS, false);
  if (!answer.ok) throw new Error(answer.reason);
  const reader = createMailReader({ trustRule: async () => rule, scrubScope: async () => OUR_SCOPE, parse: async () => answer });
  return reader.reading({ raw, source: 'imap', account: 'box1', occurredAt, storedAt: T0 + 60_000 });
}

describe('sample mails, read end to end', () => {
  it('Gmail: the reply above the wrapped attribution, our token and link scrubbed from both texts, a DMARC pass', async () => {
    const reading = await read(gmailReply());
    expect(reading.kind).toBe('message');
    expect(reading.from).toBe('marta.kovac@lumen.example');
    expect(reading.fromName).toBe('Marta Kovac');
    expect(reading.trust).toEqual({ trust: 'pass', why: 'dmarc-pass' });
    expect(reading.text.trimmedBy).toBe('marker');
    expect(reading.text.reply).toBe('Hi, yes, a replacement is fine. I can send photos of the box too.\n\nMarta');
    expect(reading.text.fromHtml).toBe(false);
    for (const text of [reading.text.stored, reading.text.full, reading.text.reply]) {
      expect(text).not.toContain(REPLY_TOKEN);
      expect(text).not.toContain(LINK_CODE);
    }
    expect(reading.text.stored).toContain('Hearth Support <\n[reply address]> wrote:');
    expect(reading.text.stored).toContain('Your request: [link]');
    expect(reading.text.scrubbed).toEqual({ addresses: 1, links: 1 });
    expect(reading.inReplyTo).toBe(OUR_MESSAGE_ID);
    expect(reading.references).toEqual([OUR_MESSAGE_ID]);
    expect(reading.messageId).toBe('<CAF3mXq1xYz9k2wH8pLm4@mail.gmail.com>');
    expect(reading.subject).toBe('Re: [HH-3502] My kettle arrived cracked');
    // The source's receipt time, never the sender's Date.
    expect(reading.receivedAt).toBe(T0);
    expect(reading.sentAt).toBe(Date.parse('2026-12-15T09:14:03Z'));
    expect(reading.to).toEqual([`help+${REPLY_TOKEN.toLowerCase()}@hearth.example`]);
    expect(reading.signals).toMatchObject({ autoSubmitted: null, returnPath: 'present', list: false, system: false });
  });

  it('Outlook, German, Latin-1: cut at the header block under its rule, umlauts intact, the mailbox server trusted', async () => {
    const reading = await read(outlookReply(), MAILBOX);
    expect(reading.text.trimmedBy).toBe('marker');
    expect(reading.text.reply).toBe('Danke, das passt so. Bitte schicken Sie den Ersatz an die Kanzlei.\n\nViele Grüße\nJonas Weber');
    expect(reading.subject).toBe('AW: [HH-3510] Lieferung verspätet');
    expect(reading.trust).toEqual({ trust: 'pass', why: 'dmarc-pass' });
    expect(reading.text.full).not.toContain('Hx3Lm8Qw2Rt6Yv9Zc4Bn');
    expect(reading.text.full).not.toContain('Wq2Lp9Xs4Tn7');
    // The same mail through Gmail's rule: a server it does not trust wrote the verdict.
    expect((await read(outlookReply(), GMAIL)).trust).toEqual({ trust: 'unknown', why: 'untrusted-server' });
  });

  it('Apple Mail, French: the attribution with its no-break space, quoted; DMARC none is unknown, never a pass', async () => {
    const reading = await read(appleMailReply(), MAILBOX);
    expect(reading.fromName).toBe('Chloé Martin');
    expect(reading.text.trimmedBy).toBe('marker');
    expect(reading.text.reply).toBe('Bonjour,\n\nOui, merci. Je préfère un remboursement.\n\nEnvoyé de mon iPhone');
    expect(reading.trust).toEqual({ trust: 'unknown', why: 'dmarc-none' });
    expect(reading.text.full).not.toContain('Pz5Wk1Mq8Ns3Lc7Vd2Fg');
    expect(reading.text.full).not.toContain('Mm4Hh8Jj2Kk6');
  });

  it('a bounce: read as a delivery report before anything else, naming our reply by its Message-ID', async () => {
    const reading = await read(bounceReport(), MAILBOX);
    expect(reading.kind).toBe('delivery-report');
    expect(reading.signals).toMatchObject({ returnPath: 'empty', autoSubmitted: 'auto-replied', system: true });
    expect(reading.report).toMatchObject({
      type: 'delivery-status',
      originalMessageId: OUR_MESSAGE_ID,
      names: { kind: 'outbox', jobId: 'job_01JF3Q8Z5X7Y2K4M6N8P0R2T4V' },
      outcome: 'failed',
      recipients: [{ address: 'old.address@lumen.example', action: 'failed', status: '5.1.1', permanent: true, mailboxGone: true }],
    });
    expect(reading.report!.recipients[0]!.diagnostic).toContain('User unknown');
    // The returned headers held a reply token; the stored text of a report is scrubbed like any other.
    expect(reading.text.full).not.toContain(REPLY_TOKEN);
  });

  it('forged senders: a second verdict in Gmail\'s name, a DMARC fail, two Froms', async () => {
    const repeated = await read(forgedMail('repeated'));
    expect(repeated.trust).toEqual({ trust: 'unknown', why: 'results-repeated' });
    expect(repeated.cc).toEqual(['attacker@evil.example']);
    expect((await read(forgedMail('failing'))).trust).toEqual({ trust: 'fail', why: 'dmarc-fail' });
    const two = await read(forgedMail('two-froms'));
    expect(two.from).toBeNull();
    expect(two.trust).toEqual({ trust: 'fail', why: 'from-unreadable' });
  });
});

describe('sender trust', () => {
  const headers = (...values: string[]) => values.map((value) => ({ name: 'authentication-results', value }));
  const trust = (rule: MailTrustRule, from: string | null, parsed: string[], ...values: string[]) =>
    senderTrust({ headers: headers(...values), from, parsedFrom: parsed.map((address) => ({ address })), rule });

  it('reads an Authentication-Results header with comments, quotes, versions and properties', () => {
    expect(parseAuthResults('mx.example 1; (note; with ; semicolons) dkim=pass (good (nested) sig) header.d=a.example header.s="s;1"; dmarc=pass header.from=A.Example; none')).toEqual({
      authservId: 'mx.example',
      results: [
        { method: 'dkim', result: 'pass', props: { 'header.d': 'a.example', 'header.s': 's;1' } },
        { method: 'dmarc', result: 'pass', props: { 'header.from': 'A.Example' } },
      ],
    });
    expect(parseAuthResults('mx.example; none')).toEqual({ authservId: 'mx.example', results: [] });
    expect(parseAuthResults('dmarc=pass')).toBeNull();
  });

  it('passes only a DMARC pass, aligned with the From read here, from the trusted server on top', () => {
    const from = 'a@shop.example';
    expect(trust(GMAIL, from, [from], 'mx.google.com; dmarc=pass header.from=shop.example')).toEqual({ trust: 'pass', why: 'dmarc-pass' });
    expect(trust(GMAIL, from, [from], 'MX.Google.com; dmarc=pass header.from=SHOP.example.')).toEqual({ trust: 'pass', why: 'dmarc-pass' });
    // Another domain's pass: two readings of one From.
    expect(trust(GMAIL, from, [from], 'mx.google.com; dmarc=pass header.from=evil.example')).toEqual({ trust: 'fail', why: 'dmarc-unaligned' });
    expect(trust(GMAIL, from, [from], 'mx.google.com; dmarc=pass')).toEqual({ trust: 'unknown', why: 'dmarc-unaligned' });
    // The trusted server is not the topmost: whatever is on top was written after it, by anyone.
    expect(trust(GMAIL, from, [from], 'relay.evil.example; dmarc=pass header.from=shop.example', 'mx.google.com; dmarc=pass header.from=shop.example')).toEqual({ trust: 'unknown', why: 'untrusted-server' });
    expect(trust(GMAIL, from, [from])).toEqual({ trust: 'unknown', why: 'no-results' });
    expect(trust({ kind: 'none' }, from, [from], 'mx.google.com; dmarc=pass header.from=shop.example')).toEqual({ trust: 'unknown', why: 'no-rule' });
    expect(trust(GMAIL, from, [from], 'mx.google.com; spf=pass smtp.mailfrom=shop.example')).toEqual({ trust: 'unknown', why: 'dmarc-absent' });
    expect(trust(GMAIL, from, [from], 'mx.google.com; dmarc=temperror')).toEqual({ trust: 'unknown', why: 'dmarc-error' });
    expect(trust(GMAIL, from, [from], 'mx.google.com; dmarc=bestguesspass header.from=shop.example')).toEqual({ trust: 'unknown', why: 'dmarc-other' });
    expect(trust(GMAIL, from, [from], 'mx.google.com; dmarc=pass header.from=shop.example; dmarc=fail header.from=shop.example')).toEqual({ trust: 'fail', why: 'dmarc-mixed' });
    // An internationalised domain, written either way.
    expect(trust(GMAIL, 'a@bücher.example', ['a@bücher.example'], 'mx.google.com; dmarc=pass header.from=xn--bcher-kva.example')).toEqual({ trust: 'pass', why: 'dmarc-pass' });
  });

  it('fails a From that is not one plain address, or that the parser read differently', () => {
    expect(trust(GMAIL, null, [], 'mx.google.com; dmarc=pass header.from=shop.example')).toEqual({ trust: 'fail', why: 'from-unreadable' });
    expect(trust(GMAIL, 'a@shop.example', ['b@evil.example'], 'mx.google.com; dmarc=pass header.from=shop.example')).toEqual({ trust: 'fail', why: 'from-disagrees' });
    expect(trust(GMAIL, 'a@shop.example', ['a@shop.example', 'b@evil.example'])).toEqual({ trust: 'fail', why: 'from-disagrees' });
  });
});

describe('reply trimming in the eight languages', () => {
  const reply = (lines: string[]) => trimReply(lines.join('\n'));
  const quoted = ['> Hello, would a replacement suit you?', '> Hearth'];

  it.each([
    ['English', 'On Tue, Dec 15, 2026 at 9:02 AM Hearth Support <help@hearth.example> wrote:'],
    ['German', 'Am Di., 15. Dez. 2026 um 09:02 Uhr schrieb Hearth Support <help@hearth.example>:'],
    ['French', 'Le mar. 15 déc. 2026 à 09:02, Hearth Support <help@hearth.example> a écrit :'],
    ['Czech', 'Dne 15. 12. 26 v 9:02 Hearth Support napsal(a):'],
    ['Czech (Gmail)', 'út 15. 12. 2026 v 9:02 odesílatel Hearth Support <help@hearth.example> napsal:'],
    ['Danish', 'Den 15. dec. 2026 kl. 09.02 skrev Hearth Support <help@hearth.example>:'],
    ['Arabic', 'في الثلاثاء، ١٥ ديسمبر ٢٠٢٦ في ٩:٠٢ ص، كتب ‏Hearth Support‏ <help@hearth.example>:'],
    ['Chinese, simplified', 'Hearth Support <help@hearth.example> 于2026年12月15日周二 09:02写道：'],
    ['Chinese, traditional', 'Hearth Support <help@hearth.example> 於 2026年12月15日 週二 上午9:02寫道：'],
  ])('%s: cut at the attribution line', (_language, attribution) => {
    expect(reply(['Thanks, that works.', '', attribution, '', ...quoted])).toEqual({ reply: 'Thanks, that works.', cut: 'attribution' });
  });

  it('joins an attribution a client wrapped over two or three lines', () => {
    expect(reply(['Thanks.', '', 'On Tue, Dec 15, 2026 at 9:02 AM Hearth Support <', 'help@hearth.example> wrote:', ...quoted]).cut).toBe('attribution');
    expect(reply(['Thanks.', 'Am Dienstag, 15. Dezember 2026', 'um 09:02 Uhr schrieb Hearth', 'Support <help@hearth.example>:', ...quoted]).cut).toBe('attribution');
  });

  it.each([
    ['English', ['From: Hearth Support <help@hearth.example>', 'Sent: Tuesday, December 15, 2026 9:02 AM', 'To: Ana <ana@shop.example>', 'Subject: Your request']],
    ['French', ['De : Hearth Support <help@hearth.example>', 'Envoyé : mardi 15 décembre 2026 09:02', 'À : Ana', 'Objet : Votre demande']],
    ['Czech', ['Od: Hearth Support <help@hearth.example>', 'Odesláno: úterý 15. prosince 2026 9:02', 'Komu: Ana', 'Předmět: Váš požadavek']],
    ['Danish', ['Fra: Hearth Support <help@hearth.example>', 'Sendt: 15. december 2026 09:02', 'Til: Ana', 'Emne: Din henvendelse']],
    ['Arabic', ['من: Hearth Support <help@hearth.example>', 'تم الإرسال: الثلاثاء، ١٥ ديسمبر ٢٠٢٦', 'إلى: Ana', 'الموضوع: طلبك']],
    ['Chinese, simplified', ['发件人: Hearth Support <help@hearth.example>', '发送时间: 2026年12月15日 9:02', '收件人: Ana', '主题: 您的请求']],
    ['Chinese, traditional', ['寄件者: Hearth Support <help@hearth.example>', '寄件日期: 2026年12月15日 上午 09:02', '收件者: Ana', '主旨: 您的請求']],
  ])('%s: cut at an Outlook header block, and the rule above it', (_language, block) => {
    expect(reply(['Thanks, that works.', '', '________________________________', ...block, '', 'Hello, would a replacement suit you?'])).toEqual({ reply: 'Thanks, that works.', cut: 'header-block' });
  });

  it.each([
    '-----Original Message-----',
    '-----Ursprüngliche Nachricht-----',
    "-----Message d'origine-----",
    '-----Původní zpráva-----',
    '-----Oprindelig meddelelse-----',
    '-----الرسالة الأصلية-----',
    '-----原始邮件-----',
    '-----原始郵件-----',
  ])('cut at the separator %s', (separator) => {
    expect(reply(['Thanks.', separator, 'From: Hearth', 'Hello'])).toEqual({ reply: 'Thanks.', cut: 'separator' });
  });

  it('cuts at our own marker first, the quote it sits in and its attribution with it', () => {
    expect(reply(['Thanks.', '', 'Someone said earlier: On Monday we wrote: nothing', '', 'On Tue, 15 Dec 2026, Hearth <[reply address]> wrote:', '> ##- Reply above this line -##', '> Hello'])).toEqual({ reply: 'Thanks.\n\nSomeone said earlier: On Monday we wrote: nothing', cut: 'marker' });
  });

  it('never takes a sentence of the customer\'s own for an attribution, and keeps answers typed into the quote', () => {
    const own = reply(['On Monday my husband wrote:', 'the kettle leaks.', '', 'Can you help?']);
    expect(own).toEqual({ reply: 'On Monday my husband wrote:\nthe kettle leaks.\n\nCan you help?', cut: null });
    // A dated "wrote:" whose next words are not quoted is the customer's own text too.
    expect(reply(['On 3 May 2026 I wrote:', 'please refund.']).cut).toBeNull();
    const interleaved = reply(['> Which colour?', 'Blue, please.', '> And which size?', 'Large.']);
    expect(interleaved).toEqual({ reply: '> Which colour?\nBlue, please.\n> And which size?\nLarge.', cut: null });
    expect(reply(['Large, thanks.', '', '> Which size?', '> Hearth'])).toEqual({ reply: 'Large, thanks.', cut: 'quote' });
  });

  it('keeps everything when the answer is below the quote, and never cuts a forward', () => {
    expect(reply(['On Tue, 15 Dec 2026 at 9:02, Hearth <help@hearth.example> wrote:', '> Which size?', '', 'Large.'])).toEqual({ reply: 'On Tue, 15 Dec 2026 at 9:02, Hearth <help@hearth.example> wrote:\n> Which size?\n\nLarge.', cut: null });
    const forward = ['See below, this is the shop\'s answer.', '', '---------- Forwarded message ---------', 'From: Shop <shop@shop.example>', 'Date: Tue, 15 Dec 2026', 'Subject: Order', 'To: me', '', 'Your order is lost.'];
    // A forwarded header block is a header block: cut. But its separator alone is not one of ours.
    expect(reply(forward.filter((line) => !line.startsWith('From') && !line.startsWith('Date') && !line.startsWith('To') && !line.startsWith('Subject'))).cut).toBeNull();
  });

  it('reads an HTML-only reply, its blockquote marked as a quote', () => {
    const text = htmlToText('<div>Large, thanks.</div><div class="gmail_quote"><div>On Tue, 15 Dec 2026 at 9:02, Hearth &lt;help@hearth.example&gt; wrote:<br></div><blockquote><div>Which size?</div><blockquote>Nested</blockquote></blockquote></div>');
    expect(text).toBe('Large, thanks.\nOn Tue, 15 Dec 2026 at 9:02, Hearth <help@hearth.example> wrote:\n> Which size?\n> > Nested');
    expect(trimReply(text)).toEqual({ reply: 'Large, thanks.', cut: 'attribution' });
  });
});

describe('the scrub, the caps, charsets and HTML', () => {
  const patterns = scrubPatterns({ hosts: ['help.hearth.example', 'Shop.Hearth.example:443', 'not a host'], addresses: ['Help@Hearth.example', 'Hearth <orders+x@hearth.example>', '@bad'] });

  it('takes out tagged forms of our addresses and every URL on our hosts, and nothing else', () => {
    const text = [
      'write to help+AbC123_-x.y@hearth.example or HELP+zz@HEARTH.EXAMPLE',
      'mailto:help%2Bq9@hearth.example?subject=hi',
      'plain help@hearth.example stays, help+x@hearth.example.evil.com stays, helper+x@hearth.example and xhelp+x@hearth.example stay',
      'orders+z@hearth.example',
      'https://help.hearth.example/requests/HH-1#k=SECRET and http://shop.hearth.example:8443/m/s/abc?x=1.',
      'help.hearth.example/r/TOKEN, but help.hearth.example alone stays',
      'https://help.hearth.example.evil.com/x stays, https://other.example/x stays, user@help.hearth.example stays',
    ].join('\n');
    const out = scrubText(text, patterns);
    expect(out.text).toBe(
      [
        'write to [reply address] or [reply address]',
        '[reply address]?subject=hi',
        'plain help@hearth.example stays, help+x@hearth.example.evil.com stays, helper+x@hearth.example and xhelp+x@hearth.example stay',
        '[reply address]',
        '[link] and [link]',
        '[link] but help.hearth.example alone stays',
        'https://help.hearth.example.evil.com/x stays, https://other.example/x stays, user@help.hearth.example stays',
      ].join('\n'),
    );
    expect(out).toMatchObject({ addresses: 4, links: 3 });
    expect(scrubText('nothing', scrubPatterns({ hosts: [], addresses: [] }))).toEqual({ text: 'nothing', addresses: 0, links: 0 });
  });

  it('caps stored text at 60,000 UTF-8 bytes on a character edge, and keeps the whole text for the private file', async () => {
    const long = `${'好'.repeat(25_000)}😀${'x'.repeat(10)}`;
    const capped = capUtf8(long, MAIL_STORED_TEXT_MAX);
    expect(capped.cut).toBe(true);
    expect(Buffer.byteLength(capped.text, 'utf8')).toBe(60_000);
    expect(capUtf8('😀😀', 5)).toEqual({ text: '😀', cut: true });
    expect(capUtf8('abc', 3)).toEqual({ text: 'abc', cut: false });
    const reading = await read(charsetMail('utf-8', long));
    expect(Buffer.byteLength(reading.text.stored, 'utf8')).toBeLessThanOrEqual(MAIL_STORED_TEXT_MAX);
    expect(reading.text.storedCut).toBe(true);
    expect(reading.text.full).toBe(long);
    expect(reading.text.fullCut).toBe(false);
  });

  it.each([
    ['windows-1256', 'شكرا، المنتج وصل مكسورا.'],
    ['iso-8859-2', 'Dobrý den, zásilka přišla poškozená. Děkuji.'],
    ['windows-1252', 'Merci, ça marche. Grüße, Søren.'],
    ['gbk', '你好，水壶到的时候是坏的。谢谢。'],
    ['big5', '你好，水壺到的時候是壞的。謝謝。'],
  ] as const)('decodes %s', async (charset, body) => {
    expect((await read(charsetMail(charset, body))).text.full).toBe(body);
  });

  it('drops control characters, keeps direction marks, and gives the text a hash that ignores spacing', async () => {
    const a = await read(charsetMail('utf-8', 'مرحبا‏\u0007 world\u0000  ok'));
    expect(a.text.full).toBe('مرحبا‏ world  ok');
    const b = await read(charsetMail('utf-8', 'مرحبا‏ world ok'));
    expect(a.text.hash).toBe(b.text.hash);
    expect((await read(charsetMail('utf-8', 'something else'))).text.hash).not.toBe(a.text.hash);
  });

  it('turns HTML into text with nothing run: no script, no style, links named, lists and rows kept', () => {
    expect(
      htmlToText(
        '<html><head><style>p{color:red}</style><script>alert(1)</script></head><body><p>Hi <b>there</b>&nbsp;&amp; you</p><ul><li>one</li><li>two</li></ul><table><tr><td>a</td><td>b</td></tr></table><p><a href="https://shop.example/x">our page</a> <a href="mailto:x@shop.example">x@shop.example</a> <a href="javascript:alert(1)">bad</a></p><img src="cid:1" alt="logo"><pre>  kept\n  as is</pre><form><button>Pay</button></form></body></html>',
      ),
    ).toBe('Hi there & you\n- one\n- two\na\tb\nour page <https://shop.example/x> x@shop.example bad\n[logo]\n  kept\n  as is');
    // Nested thousands deep: the walk keeps its own stack. (Far deeper costs the HTML parser time, which the worker's timer stops.)
    expect(htmlToText(`${'<div>'.repeat(5_000)}deep${'</div>'.repeat(5_000)}`)).toBe('deep');
  });

  it('reads an HTML-only mail as text, and keeps the other parts addressable by index', async () => {
    const raw = Buffer.from(
      [
        'From: a@shop.example',
        'To: help@hearth.example',
        'Content-Type: multipart/mixed; boundary="b1"',
        '',
        '--b1',
        'Content-Type: text/html; charset=utf-8',
        '',
        '<p>See the photo.</p><img src="cid:p1" alt="photo">',
        '--b1',
        'Content-Type: image/png; name="kettle.png"',
        'Content-Disposition: attachment; filename="kettle.png"',
        'Content-Transfer-Encoding: base64',
        '',
        Buffer.from('not really a png').toString('base64'),
        '--b1--',
        '',
      ].join('\r\n'),
    );
    const reading = await read(raw);
    expect(reading.text).toMatchObject({ full: 'See the photo.\n[photo]', fromHtml: true });
    expect(reading.parts).toEqual([expect.objectContaining({ index: 0, filename: 'kettle.png', mimeType: 'image/png', disposition: 'attachment', size: 16 })]);
    const withBytes = await parseHere(new Uint8Array(raw).buffer, MAIL_WORKER_LIMITS, true);
    expect(withBytes.ok && Buffer.from(withBytes.contents![0]!).toString()).toBe('not really a png');
  });
});

describe('delivery reports', () => {
  const contentType = 'multipart/report; report-type=delivery-status; boundary="x"';
  const status = (blocks: string[]) => ['Reporting-MTA: dns; relay.example', '', ...blocks].join('\r\n');

  it('reads each recipient, the worst outcome first, and only a mailbox status as "the mailbox is gone"', () => {
    const report = readReport({
      contentType,
      status: status(['Final-Recipient: rfc822; <A@x.example>', 'Action: failed', 'Status: 5.2.2 (mailbox full)', '', 'Final-Recipient: rfc822;b@x.example', 'Action: delayed', 'Status: 4.4.1']),
      returned: `Message-ID: ${OUR_MESSAGE_ID}\r\n`,
    });
    expect(report).toMatchObject({ outcome: 'failed', recipients: [{ address: 'a@x.example', status: '5.2.2', permanent: true, mailboxGone: false }, { address: 'b@x.example', action: 'delayed', permanent: false, mailboxGone: false }] });
    expect(readReport({ contentType, status: status(['Final-Recipient: rfc822; a@x.example', 'Action: failed', 'Status: 5.2.1']), returned: null })!.recipients[0]!.mailboxGone).toBe(true);
    // 5.1.7 and 5.1.8 are about OUR address, never the recipient's.
    expect(readReport({ contentType, status: status(['Final-Recipient: rfc822; a@x.example', 'Action: failed', 'Status: 5.1.8']), returned: null })!.recipients[0]).toMatchObject({ permanent: true, mailboxGone: false });
    expect(readReport({ contentType, status: status(['Final-Recipient: rfc822; a@x.example', 'Action: delayed', 'Status: 4.4.7']), returned: null })!.outcome).toBe('delayed');
    expect(readReport({ contentType, status: status(['Final-Recipient: rfc822; a@x.example', 'Action: delivered', 'Status: 2.0.0']), returned: null })!.outcome).toBe('delivered');
  });

  it('names the mail it is about: the returned headers first, else a field, else nothing', () => {
    expect(readReport({ contentType, status: status([]), returned: 'Message-ID: <esnd_01JF3Q8Z5X7Y2K4M6N8P0R2T4V@shop.example>' })).toMatchObject({ names: { kind: 'campaign', sendId: 'esnd_01JF3Q8Z5X7Y2K4M6N8P0R2T4V' } });
    expect(readReport({ contentType, status: 'Reporting-MTA: dns; r\r\nOriginal-Message-ID: <someone-else@x.example>\r\n', returned: null })).toMatchObject({ originalMessageId: '<someone-else@x.example>', names: null });
    expect(readReport({ contentType, status: null, returned: null })).toMatchObject({ originalMessageId: null, names: null, recipients: [], outcome: 'other' });
  });

  it('reads a feedback report, and a mail that only says it is a report is not one', async () => {
    expect(readReport({ contentType: 'multipart/report; report-type="feedback-report"', status: 'Feedback-Type: abuse\r\nUser-Agent: x\r\nVersion: 1', returned: `Message-ID: ${OUR_MESSAGE_ID}` })).toMatchObject({ type: 'feedback-report', feedbackType: 'abuse', originalMessageId: OUR_MESSAGE_ID });
    expect(readReport({ contentType: 'multipart/mixed; report-type=delivery-status', status: null, returned: null })).toBeNull();
    expect(readReport({ contentType: 'multipart/report; report-type=disposition-notification', status: null, returned: null })).toBeNull();
    // A plain mail with "delivery-status" in its subject is a message.
    expect((await read(charsetMail('utf-8', 'Action: failed\nStatus: 5.1.1', ['X-Note: multipart/report; report-type=delivery-status']))).kind).toBe('message');
    const delayed = await read(bounceReport('4.4.1', 'delayed'), MAILBOX);
    expect(delayed.report).toMatchObject({ outcome: 'delayed', recipients: [{ permanent: false }] });
  });
});

describe('the worker thread', () => {
  const nested = (depth: number): Buffer => {
    const open = Array.from({ length: depth }, (_, at) => `Content-Type: multipart/mixed; boundary="b${String(at)}"\r\n\r\n--b${String(at)}\r\n`).join('');
    const close = Array.from({ length: depth }, (_, at) => `\r\n--b${String(depth - 1 - at)}--`).join('');
    return Buffer.from(`From: a@shop.example\r\n${open}Content-Type: text/plain\r\n\r\ndeep${close}\r\n`);
  };

  it('parses in a thread of its own and hands back the same reading as in this one', async () => {
    const raw = gmailReply();
    const there = await parseInWorker(raw, MAIL_WORKER_LIMITS);
    const here = await parseHere(new Uint8Array(raw).buffer, MAIL_WORKER_LIMITS, false);
    expect(there).toEqual(here);
    expect(there.ok).toBe(true);
  });

  it('refuses what passes the limits, by name: too deep, too many parts', async () => {
    expect(await parseInWorker(nested(40), MAIL_WORKER_LIMITS)).toEqual({ ok: false, reason: 'mail-too-deep' });
    expect((await parseInWorker(nested(5), MAIL_WORKER_LIMITS)).ok).toBe(true);
    const parts = Array.from({ length: 600 }, (_, at) => `--p\r\nContent-Type: text/plain\r\n\r\npart ${String(at)}\r\n`).join('');
    expect(await parseInWorker(Buffer.from(`From: a@shop.example\r\nContent-Type: multipart/mixed; boundary="p"\r\n\r\n${parts}--p--\r\n`), MAIL_WORKER_LIMITS)).toEqual({ ok: false, reason: 'mail-too-many-parts' });
  });

  it('stops a parse that runs out of time or memory, and this thread goes on', async () => {
    const big = Buffer.from(`From: a@shop.example\r\nContent-Type: text/html\r\n\r\n${'<p>word word word</p>'.repeat(200_000)}\r\n`);
    expect(await parseInWorker(big, { ...MAIL_WORKER_LIMITS, timeoutMs: 1 })).toEqual({ ok: false, reason: 'mail-parse-timeout' });
    const starved = await parseInWorker(big, { ...MAIL_WORKER_LIMITS, heapMb: 8, youngMb: 1 });
    expect(starved.ok).toBe(false);
    expect(['mail-parse-memory', 'mail-parse-crashed']).toContain(!starved.ok && starved.reason);
    expect((await parseInWorker(gmailReply(), MAIL_WORKER_LIMITS)).ok).toBe(true);
  }, 60_000);
});

describe('the reader', () => {
  const ok = async (): Promise<WorkerAnswer> => parseHere(new Uint8Array(gmailReply()).buffer, MAIL_WORKER_LIMITS, false);
  const event = (raw = gmailReply()) => ({ id: 'ine_1', channel: 'mail', account: 'box1', source: 'imap', kind: 'message', body: '', raw, occurredAt: T0, receivedAt: T0 + 1 });
  const deps = { trustRule: async () => GMAIL, scrubScope: async () => OUR_SCOPE };

  it('waits, unparsed, while nothing acts on a reading; then hands the handler the reading and its event', async () => {
    let parses = 0;
    const reader = createMailReader({ ...deps, parse: async () => ((parses += 1), ok()) });
    await expect(reader.read(event())).rejects.toBeInstanceOf(InboundDeferError);
    expect(parses).toBe(0);
    const seen: { reading: MailReading; ref: unknown }[] = [];
    const handler: MailHandler = async (reading, ref) => (seen.push({ reading, ref }), { outcome: 'processed' });
    reader.joinHandler(handler);
    expect(await reader.read(event())).toEqual({ outcome: 'processed' });
    expect(seen[0]!.ref).toEqual({ id: 'ine_1', source: 'imap', account: 'box1', kind: 'message' });
    expect(seen[0]!.reading.trust.trust).toBe('pass');
  });

  it('fails what cannot be read and retries what could not start; refuses an oversized mail before any parse', async () => {
    const answers: WorkerAnswer[] = [{ ok: false, reason: 'mail-too-deep' }, { ok: false, reason: 'mail-parse-timeout' }, { ok: false, reason: 'reader-unavailable' }];
    const reader = createMailReader({ ...deps, parse: async () => answers.shift()! });
    reader.joinHandler(async () => ({ outcome: 'processed' }));
    await expect(reader.read(event())).rejects.toMatchObject({ name: 'InboundFailedError', reason: 'mail-too-deep' });
    await expect(reader.read(event())).rejects.toMatchObject({ name: 'InboundFailedError', reason: 'mail-parse-timeout' });
    await expect(reader.read(event())).rejects.toBeInstanceOf(InboundRetryError);
    await expect(reader.read(event(Buffer.alloc(25 * 1024 * 1024 + 1, 0x61)))).rejects.toMatchObject({ name: 'InboundFailedError', reason: 'mail-too-large' });
  });

  it('runs at most two parses at once, queues a few, and sends the rest back to the store without a try', async () => {
    const gates: (() => void)[] = [];
    let peak = 0;
    let running = 0;
    const reader = createMailReader({
      ...deps,
      slots: { atOnce: 2, waiting: 2 },
      parse: async () => {
        running += 1;
        peak = Math.max(peak, running);
        await new Promise<void>((resolve) => gates.push(resolve));
        running -= 1;
        return ok();
      },
    });
    reader.joinHandler(async () => ({ outcome: 'processed' }));
    const started = [reader.read(event()), reader.read(event()), reader.read(event()), reader.read(event())];
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(reader.busy()).toEqual({ running: 2, waiting: 2 });
    await expect(reader.read(event())).rejects.toMatchObject({ name: 'InboundDeferError', reason: 'reader-busy' });
    while (gates.length > 0 || reader.busy().running > 0) {
      gates.shift()?.();
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    expect(await Promise.all(started)).toEqual(Array(4).fill({ outcome: 'processed' }));
    expect(peak).toBe(2);
    expect(reader.busy()).toEqual({ running: 0, waiting: 0 });
  });

  it('reads the trust rule and our scope before parsing, so an outage spends no parse', async () => {
    let parses = 0;
    const reader = createMailReader({ trustRule: async () => Promise.reject(new Error('store away')), scrubScope: async () => OUR_SCOPE, parse: async () => ((parses += 1), ok()) });
    reader.joinHandler(async () => ({ outcome: 'processed' }));
    await expect(reader.read(event())).rejects.toThrow('store away');
    expect(parses).toBe(0);
  });

  it('reads a mail the parser gave nothing for as an empty message, never a crash', () => {
    const empty: ParsedMail = { headers: [], headersDropped: 0, subject: null, messageId: null, inReplyTo: null, references: null, date: 'nonsense', from: [], replyTo: [], to: [], cc: [], addressesDropped: 0, text: null, htmlText: null, htmlCut: false, parts: [], report: { status: null, returned: null } };
    const reading = readingOf(empty, { from: null, rule: GMAIL, scope: OUR_SCOPE, occurredAt: null, storedAt: T0 });
    expect(reading).toMatchObject({ kind: 'message', from: null, receivedAt: T0, sentAt: null, trust: { trust: 'fail' }, text: { full: '', reply: '', fromHtml: false } });
  });
});

describe.each(META_ENGINES)('mail read through the inbound core — $name', (engine) => {
  let handle: MetaHandle;
  let core: InboundCore;
  let seen: MailReading[];
  const only = engine.available ? it : it.skip;
  const SECRET = 'a-mail-reader-test-secret-of-length-32';

  beforeAll(async () => {
    if (engine.available) handle = await engine.make();
  }, 120_000);
  afterAll(async () => {
    if (engine.available) await handle.destroy();
  });

  const rows = () => handle.meta.db.selectFrom('adminium_inbound_events').selectAll().execute() as Promise<Record<string, unknown>[]>;

  async function setUp(withHandler: boolean): Promise<void> {
    await sql`delete from adminium_inbound_events`.execute(handle.meta.db);
    seen = [];
    const channel = createMailInboundChannel({ reach: async () => ({ open: false, origin: null }) });
    channel.addSource({ name: 'imap', connected: async () => true, trustRule: async () => MAILBOX, addresses: async () => ['help@hearth.example'] });
    const reader = createMailReader({ trustRule: (source, account) => channel.trustRule(source, account), scrubScope: async () => ({ hosts: ['help.hearth.example'], addresses: await channel.ownAddresses() }) });
    if (withHandler) reader.joinHandler(async (reading) => (seen.push(reading), { outcome: 'processed' }));
    channel.joinReader((event) => reader.read(event));
    core = createInboundCore({ meta: handle.meta, secret: SECRET, channels: [channel], now: () => T0, enqueue: async () => undefined });
  }

  async function runToEnd(id: string): Promise<{ state: string }> {
    for (let tries = 0; tries < 6; tries += 1) {
      try {
        return await core.run(id);
      } catch (error) {
        if (!(error instanceof InboundJobError)) throw error;
      }
    }
    throw new Error('The event never ended.');
  }

  only('reads a stored mail in the worker and hands the thread its reading; with no thread it waits without a try', async () => {
    await setUp(false);
    await core.accept({ channel: 'mail', account: 'box1', source: 'imap', events: [mailCandidate({ providerId: 'imap:7:1', raw: outlookReply(), occurredAt: T0 - 5_000 })] });
    const id = String((await rows())[0]!['id']);
    expect(await core.run(id)).toEqual({ state: 'pending' });
    expect((await rows())[0]).toMatchObject({ state: 'pending', attempts: 0, reason: 'no-handler' });

    await setUp(true);
    await core.accept({ channel: 'mail', account: 'box1', source: 'imap', events: [mailCandidate({ providerId: 'imap:7:1', raw: outlookReply(), occurredAt: T0 - 5_000 })] });
    const fresh = String((await rows())[0]!['id']);
    expect(await core.run(fresh)).toEqual({ state: 'processed' });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ kind: 'message', from: 'jonas.weber@kanzlei-weber.example', receivedAt: T0 - 5_000, trust: { trust: 'pass' }, text: { trimmedBy: 'marker' } });
    expect(seen[0]!.text.full).not.toContain('Hx3Lm8Qw2Rt6Yv9Zc4Bn');
    // Done: the body went with it.
    expect((await rows())[0]).toMatchObject({ state: 'processed', sealedBody: null });
  });

  only('scrubs what settings say is ours, read fresh for each mail', async () => {
    const settings = settingsRepo(handle.meta);
    // Nothing set yet: only the mailboxes mail is read from.
    expect(await mailScrubScope(handle.meta, async () => ['Help <help@hearth.example>', 'not-an-address'])).toEqual({ hosts: [], addresses: ['help@hearth.example'] });
    await settings.set('system.publicOrigin', 'https://admin.hearth.example:8443');
    await settings.set('surfaces.domains', { 'help.hearth.example': { appKey: 'desk', side: 'customer' } } as never);
    await settings.set('surfaces.pageHosts', { 'go-now.hearth.example': { home: '/x/forms/news' } } as never);
    await settings.set('email.smtp', { host: 'localhost', port: 587, user: 'postmaster', passEncrypted: 'x', from: 'Hearth <no-reply@hearth.example>', secure: false } as never);
    await settings.set('email.senders', [{ address: 'billing@hearth.example', name: 'Billing' }] as never);
    const scope = await mailScrubScope(handle.meta, async () => ['help@hearth.example']);
    expect(new Set(scope.hosts)).toEqual(new Set(['admin.hearth.example', 'help.hearth.example', 'go-now.hearth.example']));
    expect(new Set(scope.addresses)).toEqual(new Set(['no-reply@hearth.example', 'billing@hearth.example', 'help@hearth.example']));
    // Settings change between mails, and the next mail sees it.
    await settings.set('system.publicOrigin', null);
    expect((await mailScrubScope(handle.meta, async () => [])).hosts).not.toContain('admin.hearth.example');
    const { text } = scrubText('see https://go-now.hearth.example/s/abc and no-reply+t1@hearth.example', scrubPatterns(scope));
    expect(text).toBe('see [link] and [reply address]');
  });

  only('ends a hostile mail on the failed list with its body kept, so a fixed reader can replay it', async () => {
    await setUp(true);
    const open = Array.from({ length: 40 }, (_, at) => `Content-Type: multipart/mixed; boundary="b${String(at)}"\r\n\r\n--b${String(at)}\r\n`).join('');
    await core.accept({ channel: 'mail', account: 'box1', source: 'imap', events: [mailCandidate({ providerId: 'imap:7:2', raw: Buffer.from(`From: a@shop.example\r\n${open}x`), occurredAt: null })] });
    const id = String((await rows())[0]!['id']);
    expect(await runToEnd(id)).toEqual({ state: 'failed' });
    expect((await rows())[0]).toMatchObject({ state: 'failed', reason: 'mail-too-deep' });
    expect((await core.failed.get(id))?.retryable).toBe(true);
    expect(seen).toHaveLength(0);
    expect(new InboundFailedError('mail-too-deep').reason).toBe('mail-too-deep');
  });
});
