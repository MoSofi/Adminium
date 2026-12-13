// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S MAIL, on SQLite, Postgres and MySQL: a received mail finds its
 * ticket (or is held, or dropped) by keyed digests alone; a reply's fate is
 * told on its message and puts its ticket back in front of a person; a
 * confirm link proves an address once; a rotation ends every link sent before.
 *
 * Every mail here is written for the test, in the shapes real mail comes in.
 */
import { notificationsRepo, publicKeysRepo, publicScopesRepo } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { createDeskMailWiring, type DeskMailWiring } from '../src/desk/mail/wiring.js';
import type { DeskIntakeInput } from '../src/desk/mail/inbound.js';
import { deskSendPlan, replyAboveLine } from '../src/desk/mail/outbound.js';
import { ccCopyMessageId, mintMessageId, readReplyToken } from '../src/desk/mail/keys.js';
import { isOwnAddress } from '../src/desk/mail/own-addresses.js';
import { deskMailRows } from '../src/desk/mail/rows.js';
import { createMailReader, MAIL_WORKER_LIMITS, parseHere, trimReply, type MailEventRef, type MailReading, type MailTrustRule } from '../src/email/inbound/index.js';
import { mailOptionsOf } from '../src/email/config.js';
import { InboundDeferError } from '../src/inbound/types.js';
import { markDeskBounces } from '../src/routes/mail-door/notices.js';
import { PermanentlyRefusedError, StoppedAtDeliveryError } from '../src/jobs/email-send.js';
import { addressKey } from '../src/public-api/claim-code.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const T0 = Date.parse('2026-12-15T09:00:00Z');
const BOX = 'help@hearth.example';
const GMAIL: MailTrustRule = { kind: 'authentication-results', authservIds: ['mx.google.com'] };
const crlf = (lines: readonly string[]): Buffer => Buffer.from(lines.join('\r\n'), 'utf8');

async function read(raw: Buffer, rule: MailTrustRule = { kind: 'none' }): Promise<MailReading> {
  const answer = await parseHere(new Uint8Array(raw).buffer, MAIL_WORKER_LIMITS, false);
  if (!answer.ok) throw new Error(answer.reason);
  const reader = createMailReader({ trustRule: async () => rule, scrubScope: async () => ({ addresses: [BOX], hosts: ['help.hearth.example'] }), parse: async () => answer });
  return reader.reading({ raw, source: 'imap', account: 'acct-1', occurredAt: T0, storedAt: T0 + 60_000 });
}

/** A customer's mail, as Gmail would hand it on. */
function customerMail(opts: { from?: string; to?: string; cc?: string[]; id: string; inReplyTo?: string; references?: string[]; body?: string; pass?: boolean; extra?: string[] }): Buffer {
  const from = opts.from ?? 'marta.kovac@lumen.example';
  return crlf([
    ...(opts.pass === true ? [`Authentication-Results: mx.google.com; dkim=pass header.d=lumen.example; spf=pass smtp.mailfrom=${from}; dmarc=pass (p=REJECT) header.from=lumen.example`] : []),
    `Return-Path: <${from}>`,
    `From: Marta Kovac <${from}>`,
    `To: ${opts.to ?? BOX}`,
    ...(opts.cc === undefined ? [] : [`Cc: ${opts.cc.join(', ')}`]),
    'Subject: Re: The kettle arrived cracked',
    `Message-ID: ${opts.id}`,
    ...(opts.inReplyTo === undefined ? [] : [`In-Reply-To: ${opts.inReplyTo}`]),
    ...(opts.references === undefined ? [] : [`References: ${opts.references.join(' ')}`]),
    'Date: Tue, 15 Dec 2026 10:02:11 +0100',
    'MIME-Version: 1.0',
    ...(opts.extra ?? []),
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    opts.body ?? 'Hi, a replacement is fine. I can send photos of the box too.',
    '',
    'Marta',
  ]);
}

/** A bounce from a relay, about one of our mails, for the address it says failed. */
function bounce(original: string, recipient = 'marta.kovac@lumen.example'): Buffer {
  return crlf([
    'Return-Path: <>',
    'From: Mail Delivery System <MAILER-DAEMON@mail-relay.example>',
    `To: ${BOX}`,
    'Subject: Undelivered Mail Returned to Sender',
    'Message-ID: <20261215091502.4F2A13C0@mail-relay.example>',
    'Date: Tue, 15 Dec 2026 10:15:02 +0100',
    'Auto-Submitted: auto-replied',
    'MIME-Version: 1.0',
    'Content-Type: multipart/report; report-type=delivery-status; boundary="b-4F2A"',
    '',
    '--b-4F2A',
    'Content-Type: text/plain; charset=us-ascii',
    '',
    'Your message could not be delivered.',
    '',
    '--b-4F2A',
    'Content-Type: message/delivery-status',
    '',
    'Reporting-MTA: dns; mail-relay.example',
    '',
    `Final-Recipient: rfc822; ${recipient}`,
    'Action: failed',
    'Status: 5.1.1',
    'Diagnostic-Code: smtp; 550 5.1.1 User unknown',
    '',
    '--b-4F2A',
    'Content-Type: text/rfc822-headers',
    '',
    `From: Hearth Support <${BOX}>`,
    'To: marta.kovac@lumen.example',
    'Subject: Your request',
    `Message-ID: ${original}`,
    '',
    '--b-4F2A--',
    '',
  ]);
}

const event = (kind = 'message'): MailEventRef => ({ id: `ine_${Math.random().toString(36).slice(2)}`, source: 'imap', account: 'acct-1', kind });

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk's mail [${dialect}]`, () => {
    let s: WholeServer;
    let db: Kysely<SourceDatabase>;
    let mail: DeskMailWiring;
    let reader = '';
    const taken: DeskIntakeInput[] = [];
    const plus: 'yes' | 'unknown' = 'yes';
    let keyId = '';
    let otherKey = '';
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const time = (ms: number): string => (dialect === 'mysql' ? new Date(ms).toISOString().slice(0, 19).replace('T', ' ') : new Date(ms).toISOString());
    const one = async (ref: string, id: string | number): Promise<Record<string, unknown>> => (await s.rows(`SELECT * FROM ${real(ref)} WHERE id = ${String(id)}`))[0]!;
    let nextId = 100;
    const insert = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      const id = (nextId += 1);
      await db.insertInto(real(ref) as never).values({ id, ...values } as never).execute();
      return id;
    };
    const ticket = async (values: Record<string, unknown> = {}): Promise<number> =>
      insert('tickets', { code: `T-${String(nextId + 1)}`, subject: 'The kettle arrived cracked', state: 'waiting', customer_state: 'waiting', email: 'marta.kovac@lumen.example', address_state: 'confirmed', epoch: 0, created_at: time(T0), updated_at: time(T0), ...values });
    const message = async (ticketId: number, values: Record<string, unknown> = {}): Promise<{ id: number; messageId: string }> => {
      const messageId = (values['message_id'] as string | undefined) ?? mintMessageId('hearth.example');
      const id = await insert('ticket_messages', { ticket_id: String(ticketId), side: 'agent', body: 'We are sending a new one.', message_id: messageId, message_id_key: await mail.keys.messageKey(messageId), delivery: 'accepted', created_at: time(T0 + nextId * 1000), ...values });
      return { id, messageId };
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest(), { people: { ana: ['agent'] } });
      db = (await s.manager.data(s.connectionId)).db as Kysely<SourceDatabase>;
      reader = `desk:${s.connectionId}:${s.t('tickets')}`;
      mail = createDeskMailWiring({
        meta: s.meta,
        secret: 'a-test-secret-of-some-length-0123456789',
        manager: s.manager,
        viewFor: (connectionId) => factsViewFor(s.meta, connectionId),
        mailboxes: {
          byAccount: async (account) => (account === 'acct-1' ? ({ reader, address: BOX, plusAddressing: plus } as never) : null),
          list: async () => [{ reader, address: BOX } as never],
        },
        addressSecret: addressKey('a-test-secret-of-some-length-0123456789'),
        ownAddresses: async () => [BOX, 'support@hearth.example'],
        now: () => T0 + 120_000,
      });
      mail.joinIntake({ take: async (input) => (taken.push(input), { outcome: 'processed' }) });
      const scope = await publicScopesRepo(s.meta).create({ connectionId: s.connectionId, side: 'customer', name: 'help', timezone: 'Europe/Berlin', document: '{}' });
      const key = (prefix: string) => publicKeysRepo(s.meta).create({ name: prefix, prefix, tokenHash: prefix.padEnd(64, 'h'), tokenEncrypted: 'sealed', scopeId: scope.id, side: 'customer' });
      keyId = (await key('adm_pub_deskmail1')).id;
      otherKey = (await key('adm_pub_deskmail2')).id;
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    describe('a reply that did not get through', () => {
      it('is a bounce after the relay took it: the latest reply opens its ticket again, and its assignee is told', async () => {
        const agent = await insert('agents', { user_id: s.ids['ana'], name: 'Ana', active: 1 });
        const id = await ticket({ assignee_id: String(agent) });
        await message(id, { created_at: time(T0 - 60_000) });
        const latest = await message(id);
        const report = { app: 'helpdesk', connectionId: s.connectionId, table: s.t('ticket_messages'), pk: { id: latest.id } };
        expect(await mail.reported(report, 'failed', 'gave-up', T0)).toBe(true);
        expect((await one('ticket_messages', latest.id))['delivery']).toBe('bounced');
        const after = await one('tickets', id);
        expect([after['state'], after['customer_state']]).toEqual(['open', 'open']);
        const events = await s.rows(`SELECT kind, from_state, to_state FROM ${real('ticket_events')} WHERE ticket_id = '${String(id)}' ORDER BY id`);
        expect(events.map((row) => row['kind'])).toEqual(['state', 'bounced']);
        expect(events[0]).toMatchObject({ from_state: 'waiting', to_state: 'open' });
        const told = await notificationsRepo(s.meta).listForUser(s.ids['ana']!);
        expect(told.map((row) => row.kind)).toContain('desk.reply-undelivered');
        // Told twice, it changes nothing the second time.
        expect(await mail.reported(report, 'failed', 'gave-up', T0)).toBe(true);
        expect((await s.rows(`SELECT COUNT(*) AS n FROM ${real('ticket_events')} WHERE ticket_id = '${String(id)}'`))[0]!['n']).toBe(dialect === 'postgres' ? '2' : 2);
      });

      it('a reply not sent because the address bounced for good before: open again, and the notice says why', async () => {
        const agent = await insert('agents', { user_id: s.ids['ana'], name: 'Ana', active: 1 });
        const id = await ticket({ assignee_id: String(agent) });
        const latest = await message(id, { delivery: 'queued' });
        const report = { app: 'helpdesk', connectionId: s.connectionId, table: s.t('ticket_messages'), pk: { id: latest.id } };
        expect(await mail.reported(report, 'suppressed', 'hard-bounce', T0)).toBe(true);
        expect((await one('ticket_messages', latest.id))['delivery']).toBe('suppressed');
        expect((await one('tickets', id))['state']).toBe('open');
        const told = (await notificationsRepo(s.meta).listForUser(s.ids['ana']!)).filter((row) => row.kind === 'desk.reply-undelivered');
        expect(told.map((row) => row.body)).toContain('It was not sent: earlier mail to this address bounced for good. The ticket is open again. Check the address with the customer another way.');
      });

      it('an older reply is only marked: a newer one went since', async () => {
        const id = await ticket();
        const older = await message(id, { created_at: time(T0 - 120_000) });
        await message(id);
        await mail.reported({ app: 'helpdesk', connectionId: s.connectionId, table: s.t('ticket_messages'), pk: { id: older.id } }, 'failed', 'gave-up', T0);
        expect((await one('ticket_messages', older.id))['delivery']).toBe('bounced');
        expect((await one('tickets', id))['state']).toBe('waiting');
      });

      it("a give-up's cause: refused for good is a bounce, the stop list suppressed; another row is the outbox's", async () => {
        const id = await ticket();
        const sent = await message(id, { delivery: 'queued' });
        const { deskDeliveryOfError } = await import('../src/desk/mail/wiring.js');
        const stopped = deskDeliveryOfError(new StoppedAtDeliveryError('do-not-email', 'stopped'));
        expect(stopped).toEqual({ event: 'suppressed', reason: 'do-not-email' });
        expect(deskDeliveryOfError(new PermanentlyRefusedError({ code: 550, response: '550 no' } as never)).event).toBe('bounced');
        expect(deskDeliveryOfError(new Error('timeout'))).toEqual({ event: 'failed', reason: 'gave-up' });
        expect(deskDeliveryOfError(new StoppedAtDeliveryError('hard-bounce', 'bounced before'))).toEqual({ event: 'suppressed', reason: 'hard-bounce' });
        await mail.reported({ app: 'helpdesk', connectionId: s.connectionId, table: s.t('ticket_messages'), pk: { id: sent.id } }, stopped.event, stopped.reason, T0);
        expect((await one('ticket_messages', sent.id))['delivery']).toBe('suppressed');
        expect(await mail.reported({ app: 'helpdesk', connectionId: s.connectionId, table: s.t('tickets'), pk: { id } }, 'failed', 'gave-up', T0)).toBe(false);
      });

      it("a service's notice finds the reply by its Message-ID alone; a Cc's copy moves nothing", async () => {
        const id = await ticket();
        const sent = await message(id);
        expect(await mail.noticed(ccCopyMessageId(sent.messageId, 'a'.repeat(64)), 'bounced', 'notice', T0)).toBe(true);
        expect((await one('ticket_messages', sent.id))['delivery']).toBe('accepted');
        expect(await mail.noticed(sent.messageId, 'bounced', 'notice', T0)).toBe(true);
        expect((await one('ticket_messages', sent.id))['delivery']).toBe('bounced');
        expect(await mail.noticed('<eob_job_01JF3Q8Z5X7Y2K4M6N8P0R2T4V@hearth.example>', 'bounced', 'notice', T0)).toBe(false);
      });
    });

    describe('a received mail', () => {
      const handle = async (raw: Buffer, kind = 'message', rule?: MailTrustRule) => mail.handler(await read(raw, rule), event(kind));
      const last = (): DeskIntakeInput => taken.at(-1)!;

      it('a reply carrying its ticket\'s token attaches to the ticket, even at unknown trust', async () => {
        const id = await ticket({ address_state: 'unverified' });
        const to = await mail.keys.replyAddress({ desk: reader, ticket: String(id), epoch: 0, mailbox: BOX });
        expect(to).not.toBeNull();
        expect(await handle(customerMail({ to: to!, id: '<CAF1+a1@mail.gmail.com>' }))).toEqual({ outcome: 'processed' });
        expect(last().decision).toMatchObject({ act: 'attach', ticket: String(id), via: 'token', confirms: true });
        expect(last().keys.messageId).toBe(await mail.keys.messageKey('<CAF1+a1@mail.gmail.com>'));
      });

      it('a token from before a rotation opens nothing: a new ticket, marked as stale', async () => {
        const id = await ticket();
        const to = await mail.keys.replyAddress({ desk: reader, ticket: String(id), epoch: 0, mailbox: BOX });
        await mail.links.rotateTicketLinks({ ...(await mail.target(reader))!, key: reader }, { ticketId: String(id), at: T0 });
        await handle(customerMail({ to: to!, id: '<CAF1+a2@mail.gmail.com>' }));
        expect(last().decision).toMatchObject({ act: 'new', staleToken: true, acknowledge: false });
      });

      it('a reply matched by our Message-ID alone is held while the sender is not proved, and attaches on a pass', async () => {
        const id = await ticket();
        const ours = await message(id);
        await handle(customerMail({ id: '<CAF1+a3@mail.gmail.com>', inReplyTo: ours.messageId, references: [ours.messageId] }));
        expect(last().decision).toEqual({ act: 'hold', reason: 'not-verified', ticket: String(id), sender: 'ticket' });
        // A stranger with the thread's Message-ID is held the same, and is nobody's customer for it.
        await handle(customerMail({ from: 'stranger@else.example', id: '<CAF1+a3b@mail.gmail.com>', inReplyTo: ours.messageId }));
        expect(last().decision).toEqual({ act: 'hold', reason: 'not-verified', ticket: String(id), sender: 'other' });
        await handle(customerMail({ id: '<CAF1+a4@mail.gmail.com>', inReplyTo: ours.messageId, pass: true }), 'message', GMAIL);
        expect(last().decision).toMatchObject({ act: 'attach', ticket: String(id), via: 'message-id' });
      });

      it('a merged ticket is followed to the one it was merged into', async () => {
        const survivor = await ticket();
        const merged = await ticket({ merged_into: String(survivor), state: 'closed' });
        const to = await mail.keys.replyAddress({ desk: reader, ticket: String(merged), epoch: 0, mailbox: BOX });
        await handle(customerMail({ to: to!, id: '<CAF1+a5@mail.gmail.com>' }));
        expect(last().decision).toMatchObject({ act: 'attach', ticket: String(survivor), mergedFrom: String(merged) });
      });

      it('a mail seen before is dropped; the same Message-ID with other words is held', async () => {
        const id = await ticket();
        const raw = customerMail({ id: '<CAF1+dup@mail.gmail.com>', pass: true });
        const reading = await read(raw, GMAIL);
        const { dedupeKeyOf } = await import('../src/desk/mail/inbound.js');
        await message(id, { side: 'customer', message_id: '<CAF1+dup@mail.gmail.com>', dedupe_key: dedupeKeyOf(reading) });
        expect(await mail.handler(reading, event())).toEqual({ outcome: 'ignored', reason: 'same-mail' });
        await handle(customerMail({ id: '<CAF1+dup@mail.gmail.com>', body: 'Something else entirely.', pass: true }), 'message', GMAIL);
        expect(last().decision).toMatchObject({ act: 'hold', reason: 'same-id-different-text' });
      });

      it('only the header block of a mail too large to read: held for a person', async () => {
        const before = taken.length;
        await handle(crlf(['From: Marta Kovac <marta.kovac@lumen.example>', `To: ${BOX}`, 'Subject: Photos', 'Message-ID: <big@lumen.example>', '', '']), 'too-large');
        expect(taken.length).toBe(before + 1);
        expect(last().decision).toEqual({ act: 'hold', reason: 'too-large', ticket: null, sender: null });
      });

      it("a machine's mail too large to read is ignored as any machine's mail is, and tells nobody", async () => {
        const before = taken.length;
        expect(await handle(crlf(['From: Robot <robot@lumen.example>', `To: ${BOX}`, 'Subject: Report', 'Auto-Submitted: auto-generated', 'Message-ID: <big2@lumen.example>', '', '']), 'too-large')).toEqual({ outcome: 'ignored', reason: 'automatic' });
        expect(await handle(crlf([`From: Help <support@hearth.example>`, `To: ${BOX}`, 'Subject: Loop', 'Message-ID: <big3@hearth.example>', '', '']), 'too-large')).toEqual({ outcome: 'ignored', reason: 'our-own' });
        expect(taken.length).toBe(before);
      });

      it('a bounce is read before the loop guard, and believed only for a Message-ID we stored', async () => {
        const id = await ticket();
        const ours = await message(id);
        expect(await handle(bounce(ours.messageId))).toEqual({ outcome: 'processed' });
        expect((await one('ticket_messages', ours.id))['delivery']).toBe('bounced');
        expect((await one('tickets', id))['state']).toBe('open');
        expect(await handle(bounce(mintMessageId('hearth.example')))).toEqual({ outcome: 'ignored', reason: 'report-unmatched' });
      });

      it("a Cc's copy that bounced moves nothing of the reply; a bounce must name the address the mail went to", async () => {
        const id = await ticket();
        const ours = await message(id);
        // A Cc's copy (whether its bounce is real or the Cc wrote it): the customer's reply stays as it is.
        const copy = ccCopyMessageId(ours.messageId, await mail.keys.addressKey('jonas@lumen.example'));
        expect(await handle(bounce(copy, 'jonas@lumen.example'))).toEqual({ outcome: 'ignored', reason: 'report-cc' });
        expect(await handle(bounce(copy))).toEqual({ outcome: 'ignored', reason: 'report-cc' });
        // A report of the reply's Message-ID about somebody else's address moves nothing either.
        expect(await handle(bounce(ours.messageId, 'jonas@lumen.example'))).toEqual({ outcome: 'ignored', reason: 'report-unmatched' });
        expect((await one('ticket_messages', ours.id))['delivery']).toBe('accepted');
        expect((await one('tickets', id))['state']).toBe('waiting');
        // For the ticket's own address, in its `+tag` spelling too, it is the reply's bounce.
        expect(await handle(bounce(ours.messageId, 'marta.kovac+shop@lumen.example'))).toEqual({ outcome: 'processed' });
        expect((await one('ticket_messages', ours.id))['delivery']).toBe('bounced');
      });

      it('a sender opens at most ten tickets an hour, however they spell their address; the next waits, unspent', async () => {
        const before = taken.length;
        for (let n = 0; n < 10; n += 1) {
          const from = n % 2 === 0 ? `flood+${String(n)}@burst.example` : 'flood@burst.example';
          expect(await handle(customerMail({ from, id: `<burst${String(n)}@burst.example>`, body: `Request ${String(n)}` }))).toEqual({ outcome: 'processed' });
        }
        expect(taken.slice(before).every((input) => input.decision.act === 'new')).toBe(true);
        const error = await handle(customerMail({ from: 'flood+11@burst.example', id: '<burst11@burst.example>', body: 'Request 11' })).catch((caught: unknown) => caught);
        expect(error).toBeInstanceOf(InboundDeferError);
        expect((error as InboundDeferError).reason).toBe('sender-cap');
        expect(taken.length).toBe(before + 10);
        // Another sender is counted on their own.
        expect(await handle(customerMail({ from: 'calm@burst.example', id: '<calm1@burst.example>' }))).toEqual({ outcome: 'processed' });
      });

      it('auto-replies, lists and our own mail come back to nothing', async () => {
        expect(await handle(customerMail({ id: '<ooo@lumen.example>', extra: ['Auto-Submitted: auto-replied'] }))).toMatchObject({ outcome: 'ignored', reason: 'automatic' });
        expect(await handle(customerMail({ id: '<list@lumen.example>', extra: ['List-Id: <news.lumen.example>'] }))).toMatchObject({ outcome: 'ignored' });
        expect(await handle(customerMail({ from: 'support@hearth.example', id: '<loop@hearth.example>' }))).toEqual({ outcome: 'ignored', reason: 'our-own' });
      });

      it("a Cc is planned, never our own address or a reply token; a pass keeps it", async () => {
        const to = BOX;
        await handle(customerMail({ to, cc: ['jonas@lumen.example', 'help+x@hearth.example', 'Support <support@hearth.example>'], id: '<cc1@lumen.example>', pass: true }), 'message', GMAIL);
        expect(last().decision).toMatchObject({ act: 'new', acknowledge: true, cc: { keep: ['jonas@lumen.example'], pending: [] } });
      });

      it("waits while an older mail from the same sender is still to be acted on", async () => {
        const waiting = createDeskMailWiring({
          meta: s.meta,
          secret: 'a-test-secret-of-some-length-0123456789',
          manager: s.manager,
          viewFor: (connectionId) => factsViewFor(s.meta, connectionId),
          mailboxes: { byAccount: async () => ({ reader, address: BOX, plusAddressing: 'yes' }) as never, list: async () => [] },
          addressSecret: addressKey('x'),
          ownAddresses: async () => [BOX],
          earlierWaiting: async () => true,
        });
        waiting.joinIntake({ take: async () => ({ outcome: 'processed' }) });
        const error = await waiting.handler(await read(customerMail({ id: '<later@lumen.example>' })), event()).catch((caught: unknown) => caught);
        expect(error).toBeInstanceOf(InboundDeferError);
        expect((error as InboundDeferError).reason).toBe('earlier-first');
      });

      it('reads a Resend account that names the desk, its replies to the plain address', async () => {
        const viaResend = createDeskMailWiring({
          meta: s.meta,
          secret: 'a-test-secret-of-some-length-0123456789',
          manager: s.manager,
          viewFor: (connectionId) => factsViewFor(s.meta, connectionId),
          mailboxes: { byAccount: async () => null, list: async () => [] },
          resend: {
            byAccount: async (account) => (account === 'rs-1' ? ({ reader, address: BOX } as never) : account === 'rs-2' ? ({ reader, address: null } as never) : null),
            get: async () => ({ reader, address: BOX }) as never,
          },
          addressSecret: addressKey('x'),
          ownAddresses: async () => [BOX],
        });
        expect(await viaResend.inboxOf('resend', 'rs-1')).toEqual({ reader, address: BOX, replyAddressing: 'plain' });
        expect(await viaResend.inboxOf('resend', 'rs-2')).toBeNull();
        expect(await viaResend.inboxOf('imap', 'rs-1')).toBeNull();
        expect(await viaResend.inboxOf('graph', 'rs-1')).toBeNull();
      });

      it('waits, unspent, until the intake joins, and while no desk reads the mailbox', async () => {
        const bare = createDeskMailWiring({
          meta: s.meta,
          secret: 'a-test-secret-of-some-length-0123456789',
          manager: s.manager,
          viewFor: (connectionId) => factsViewFor(s.meta, connectionId),
          mailboxes: { byAccount: async () => ({ reader: null, address: BOX, plusAddressing: 'unknown' }) as never, list: async () => [] },
          addressSecret: addressKey('x'),
          ownAddresses: async () => [BOX],
        });
        await expect(bare.handler(await read(customerMail({ id: '<w1@lumen.example>' })), event())).rejects.toBeInstanceOf(InboundDeferError);
      });
    });

    describe('links and proof of an address', () => {
      it('a confirm link proves the address once, and stops once the address changed', async () => {
        const desk = { ...(await mail.target(reader))!, key: reader };
        const id = await ticket({ address_state: 'unverified' });
        const token = await mail.links.startConfirm(desk, { keyId, ticketId: String(id), at: T0 });
        expect(token).not.toBeNull();
        expect(await mail.links.peekConfirm({ keyId, token: token!, at: T0 + 1 })).toBe(true);
        expect(await mail.links.peekConfirm({ keyId: otherKey, token: token!, at: T0 + 1 })).toBe(false);
        expect(await mail.links.takeConfirm(mail.target, { keyId, token: token!, at: T0 + 2 })).toBe('confirmed');
        expect((await one('tickets', id))['address_state']).toBe('confirmed');
        expect(await mail.links.takeConfirm(mail.target, { keyId, token: token!, at: T0 + 3 })).toBe('expired');

        const moved = await ticket({ address_state: 'unverified' });
        const second = await mail.links.startConfirm(desk, { keyId, ticketId: String(moved), at: T0 });
        await db.updateTable(real('tickets') as never).set({ email: 'someone.else@lumen.example' } as never).where(sql.ref('id'), '=', moved as never).execute();
        expect(await mail.links.takeConfirm(mail.target, { keyId, token: second!, at: T0 + 2 })).toBe('expired');
        expect(await mail.links.takeConfirm(mail.target, { keyId, token: second!, at: T0 + 25 * 60 * 60_000 })).toBe('expired');
      });

      it('one of our own addresses is never proved, in any spelling', async () => {
        const desk = { ...(await mail.target(reader))!, key: reader };
        const id = await ticket({ email: 'Help+r12.abc@hearth.example', address_state: 'unverified' });
        expect(await mail.links.startConfirm(desk, { keyId, ticketId: String(id), at: T0 })).toBeNull();
        expect(isOwnAddress('h.e.l.p+x@gmail.com', ['help@gmail.com'])).toBe(true);
        expect(isOwnAddress('marta@lumen.example', [BOX])).toBe(false);
      });

      it('a new confirm link ends the one before; at most three a ticket and five a mailbox in a day', async () => {
        const desk = { ...(await mail.target(reader))!, key: reader };
        const id = await ticket({ email: 'cap@lumen.example', address_state: 'unverified' });
        const first = await mail.links.startConfirm(desk, { keyId, ticketId: String(id), at: T0 });
        const second = await mail.links.startConfirm(desk, { keyId, ticketId: String(id), at: T0 + 1 });
        expect(await mail.links.peekConfirm({ keyId, token: first!, at: T0 + 2 })).toBe(false);
        expect(await mail.links.peekConfirm({ keyId, token: second!, at: T0 + 2 })).toBe(true);
        await mail.links.startConfirm(desk, { keyId, ticketId: String(id), at: T0 + 2 });
        await expect(mail.links.startConfirm(desk, { keyId, ticketId: String(id), at: T0 + 3 })).rejects.toMatchObject({ statusCode: 429, code: 'DESK_CONFIRM_LIMIT', details: { per: 'ticket' } });
        // One mailbox, in any `+tag` spelling, on any ticket: five a day.
        for (const n of [1, 2]) {
          const other = await ticket({ email: `cap+${String(n)}@lumen.example`, address_state: 'unverified' });
          expect(await mail.links.startConfirm(desk, { keyId, ticketId: String(other), at: T0 + 10 })).not.toBeNull();
        }
        const last = await ticket({ email: 'CAP+3@lumen.example', address_state: 'unverified' });
        await expect(mail.links.startConfirm(desk, { keyId, ticketId: String(last), at: T0 + 11 })).rejects.toMatchObject({ code: 'DESK_CONFIRM_LIMIT', details: { per: 'address' } });
        // The next day, again.
        expect(await mail.links.startConfirm(desk, { keyId, ticketId: String(id), at: T0 + 25 * 60 * 60_000 })).not.toBeNull();
      });

      it('a rotation makes every link again; an erase stops the personal link', async () => {
        const desk = { ...(await mail.target(reader))!, key: reader };
        const id = await ticket({ link_code: 'OLDCODE0000000000000', address_state: 'unverified' });
        const token = await mail.links.startConfirm(desk, { keyId, ticketId: String(id), at: T0 });
        await mail.links.stampLinkExpiry(desk, String(id), T0);
        expect((await one('tickets', id))['link_expires_at']).not.toBeNull();
        await mail.links.rotateTicketLinks(desk, { ticketId: String(id), at: T0, stop: true });
        const after = await one('tickets', id);
        expect(after['link_code']).not.toBe('OLDCODE0000000000000');
        expect(String(after['link_code'])).toHaveLength(20);
        expect(Number(after['epoch'])).toBe(1);
        expect([true, 1].includes(after['link_stopped'] as never)).toBe(true);
        // Ended now, never emptied: an empty end would leave the link open for ever.
        expect((await deskMailRows(desk).ticket(String(id)))?.linkExpiresAt).toBe(T0);
        expect(await mail.links.peekConfirm({ keyId, token: token!, at: T0 + 1 })).toBe(false);
      });
    });

    describe('what a desk mail goes out with', () => {
      it('its stored Message-ID, the thread, a reply token once plus-addresses arrive; one copy per Cc', async () => {
        const id = await ticket();
        const first = '<CAF1+first@mail.gmail.com>';
        const ids = [first, ...Array.from({ length: 12 }, (_, at) => `<m${String(at)}@hearth.example>`)];
        const messageId = mintMessageId('hearth.example');
        const input = { desk: reader, connectionId: s.connectionId, app: 'helpdesk', messagesTable: s.t('ticket_messages'), message: { id: '7', messageId }, ticket: { id: String(id), epoch: 0 }, thread: ids, to: 'marta.kovac@lumen.example', cc: ['jonas@lumen.example', 'MARTA.KOVAC@lumen.example'], inbox: { address: BOX, replyAddressing: 'plus' as const }, automatic: false };
        const plans = await deskSendPlan(mail.keys, input);
        expect(plans).toHaveLength(2);
        const [main, copy] = plans as [(typeof plans)[0], (typeof plans)[0]];
        expect(main.thread.messageId).toBe(messageId);
        expect(main.thread.inReplyTo).toBe(ids.at(-1));
        expect(main.thread.references).toEqual([first, ...ids.slice(-10)]);
        expect(readReplyToken(main.replyTo, BOX)?.ticket).toBe(String(id));
        expect(main.report).toEqual({ app: 'helpdesk', connectionId: s.connectionId, table: s.t('ticket_messages'), pk: { id: '7' } });
        expect(copy).toMatchObject({ to: 'jonas@lumen.example', replyTo: BOX, ccCopy: true });
        expect(copy.report).toBeUndefined();
        expect(copy.thread.messageId).toBe(ccCopyMessageId(messageId, await mail.keys.addressKey('jonas@lumen.example')));
        const plain = await deskSendPlan(mail.keys, { ...input, cc: [], inbox: { address: BOX, replyAddressing: 'plain' }, automatic: true });
        expect(plain[0]).toMatchObject({ replyTo: BOX, autoSubmitted: true });
      });
    });
  });
}

describe("a mail service's notices", () => {
  it('tell the desk of each hard bounce that names a Message-ID, and of nothing else', async () => {
    const told: string[] = [];
    const events = [
      { address: 'a@b.example', kind: 'bounce', permanent: true, relayEventId: null, messageId: '<edm.a@hearth.example>' },
      { address: 'a@b.example', kind: 'bounce', permanent: false, relayEventId: null, messageId: '<edm.b@hearth.example>' },
      { address: 'a@b.example', kind: 'complaint', permanent: true, relayEventId: null, messageId: '<edm.c@hearth.example>' },
      { address: 'a@b.example', kind: 'bounce', permanent: true, relayEventId: null },
    ] as never[];
    expect(await markDeskBounces(events, async (messageId) => (told.push(messageId), true), T0)).toBe(1);
    expect(told).toEqual(['<edm.a@hearth.example>']);
  });
});

describe('the thread on the wire', () => {
  it('the transport is handed In-Reply-To, References and Auto-Submitted as fields, never raw text', () => {
    const options = mailOptionsOf({ to: 'a@b.example', subject: 's', html: '<p>x</p>', text: 'x', messageId: '<edm.x@hearth.example>', inReplyTo: '<p@q.example>', references: ['<o@q.example>', '<p@q.example>'], autoSubmitted: true }, BOX);
    expect(options).toMatchObject({ messageId: '<edm.x@hearth.example>', inReplyTo: '<p@q.example>', references: ['<o@q.example>', '<p@q.example>'], headers: { 'Auto-Submitted': 'auto-generated' } });
    expect(mailOptionsOf({ to: 'a@b.example', subject: 's', html: '', text: '' }, BOX)).not.toHaveProperty('headers');
  });

  it("the line above a desk mail's words is the one the reader cuts at", () => {
    const line = replyAboveLine('Schreiben Sie Ihre Antwort über dieser Zeile');
    expect(line).toBe('##- Schreiben Sie Ihre Antwort über dieser Zeile -##');
    const answer = ['Danke, passt so.', '', `> ${line}`, '> Hallo Marta, wir senden einen neuen.'].join('\n');
    expect(trimReply(answer)).toEqual({ reply: 'Danke, passt so.', cut: 'marker' });
  });
});
