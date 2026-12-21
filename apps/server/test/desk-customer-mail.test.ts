// SPDX-License-Identifier: MIT
/**
 * THE MAILS A DESK SENDS A CUSTOMER BY ITSELF, on SQLite, Postgres and MySQL:
 * a guest's form is refused while the server has no sender that works or the
 * customer side no address, and taken once both are there, its confirm mail
 * going out in the request's language with the business's name and the link,
 * as the desk's own automatic mail; the link it carries confirms the request.
 * A new personal link goes only to a proved address, with a new code: the
 * old link stays shut. A sign-in that stopped sending is no sender.
 */
import { jobsRepo, publicKeysRepo, publicScopesRepo, settingsRepo, type EnqueueJobInput, type Job } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { deskManifest, helpDeskTables } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import { encryptSecret } from '../src/config/secrets.js';
import { readInstant } from '../src/crud/moments.js';
import { bindWriteValue } from '../src/crud/write-values.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { trustedDigestKey } from '../src/desk/trusted.js';
import { createDeskCustomerDoor, type DeskCustomerDoor } from '../src/desk/customer.js';
import { createDeskIntake } from '../src/desk/intake.js';
import { createDeskCustomerMail, deskMailLocale, type DeskCustomerMail } from '../src/desk/mail/customer-mail.js';
import { DESK_LINK_TTL_MS } from '../src/desk/mail/links.js';
import type { DeskTarget } from '../src/desk/mail/rows.js';
import { createDeskMailWiring, type DeskMailWiring } from '../src/desk/mail/wiring.js';
import { emailSecretKey } from '../src/email/config.js';
import { emailSenderReady } from '../src/email/send-ready.js';
import { EMAIL_SEND_JOB_KIND, resetEmailRuntime } from '../src/email/send.js';
import type { OutboundEmail } from '../src/email/types.js';
import { registerEmailSendHandler } from '../src/jobs/email-send.js';
import { createJobRegistry } from '../src/jobs/registry.js';
import { addressKey } from '../src/public-api/claim-code.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

/**
 * Every leg runs on a server clock five hours east of UTC, whatever zone the
 * machine runs in: a MySQL `DATETIME` holds this process's wall time, so a
 * link's end written or read in any other spelling than the engine's is hours
 * off, and on a machine that runs in UTC nothing would show it.
 */
const ZONE_BEFORE = process.env['TZ'];
process.env['TZ'] = 'Asia/Karachi';
afterAll(() => {
  if (ZONE_BEFORE === undefined) delete process.env['TZ'];
  else process.env['TZ'] = ZONE_BEFORE;
});

const T0 = Date.parse('2026-12-15T09:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const BOX = 'help@hearth.example';
const SECRET = 'a-test-secret-of-some-length-0123456789';
const ORIGIN = 'https://desk.hearth.example';
const SMTP = { host: 'localhost', port: 587, user: 'postmaster', passEncrypted: encryptSecret('not-a-real-password', emailSecretKey(SECRET)), from: 'Hearth <desk@hearth.example>', secure: false };

describe('the language a desk writes its own mail in', () => {
  it("is the ticket's, as the mail layer names it, else US English", () => {
    expect(deskMailLocale('de-DE')).toBe('de_DE');
    expect(deskMailLocale('zh-TW')).toBe('zh_TW');
    for (const other of [null, '', 'xx-XX', 'de', 42]) expect(deskMailLocale(other)).toBe('en_US');
  });
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk's own mail to its customers [${dialect}]`, () => {
    let s: WholeServer;
    let db: Kysely<SourceDatabase>;
    let mail: DeskMailWiring;
    let door: DeskCustomerDoor;
    let customerMail: DeskCustomerMail;
    let desk: DeskTarget & { key: string };
    let clock = T0;
    let keyId = '';
    const queued: Job[] = [];
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const ticketOf = async (id: unknown): Promise<Record<string, unknown>> => (await s.rows(`SELECT * FROM ${real('tickets')} WHERE id = ${String(id)}`))[0]!;
    const ticketCount = async (): Promise<number> => Number((await s.rows(`SELECT count(*) AS n FROM ${real('tickets')}`))[0]!['n']);
    /** A stored time, read as the desk reads it on each engine. */
    const msOf = (value: unknown): number => readInstant(value)?.getTime() ?? Number.NaN;
    /** A moment as the engine binds it for that column (a MySQL `DATETIME` holds the server's wall time). */
    const time = (ref: string, column: string, ms: number): unknown => bindWriteValue(desk.view.table(s.t(ref)).columns.get(column)!, new Date(ms).toISOString(), dialect);
    const insert = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      if (dialect === 'mysql') return Number((await db.insertInto(real(ref) as never).values(values as never).executeTakeFirstOrThrow()).insertId);
      return Number(((await db.insertInto(real(ref) as never).values(values as never).returning('id' as never).executeTakeFirstOrThrow()) as { id: unknown }).id);
    };
    /** A guest's request, from an address of its own: one mailbox is sent five confirm mails a day at most. */
    const guestForm = (retryKey: string, language: string | null = null) =>
      door.form(desk, { subject: 'The lid is loose', body: 'The kettle lid will not stay shut.', name: 'Pia', email: `pia${retryKey.slice(-4)}@guest.example`, topicId: null, columns: {}, language, retryKey }, { customerId: null, keyId });
    /** What a queued mail leaves as: the send job run once, through a transport that keeps it. */
    const delivered = async (job: Job): Promise<OutboundEmail> => {
      const out: OutboundEmail[] = [];
      const registry = createJobRegistry();
      registerEmailSendHandler(registry, { meta: s.meta, secret: SECRET, createTransport: () => ({ send: async (message) => void out.push(message) }) });
      const handler = registry.get(EMAIL_SEND_JOB_KIND)!;
      const ctx = { jobId: job.id, kind: EMAIL_SEND_JOB_KIND, attempt: 1, maxAttempts: 5, signal: new AbortController().signal, progress: () => undefined, log: () => undefined };
      await handler.run(handler.schema.parse(job.payload) as never, ctx as never);
      expect(out).toHaveLength(1);
      return out[0]!;
    };
    /** The token or code a mail's link carries, after its page's path. */
    const linkIn = (text: string, path: string): string => {
      const found = new RegExp(`${ORIGIN.replaceAll('.', '\\.')}\\S*${path}#([A-Za-z0-9_-]+)`).exec(text);
      if (found === null) throw new Error(`no ${path} link in: ${text}`);
      return found[1]!;
    };

    beforeAll(async () => {
      resetEmailRuntime();
      s = await wholeServer(dialect, deskManifest({ tables: helpDeskTables() }), { people: { ana: ['agent'] } });
      db = (await s.manager.data(s.connectionId)).db as Kysely<SourceDatabase>;
      const reader = `desk:${s.connectionId}:${s.t('tickets')}`;
      mail = createDeskMailWiring({
        meta: s.meta,
        secret: SECRET,
        manager: s.manager,
        viewFor: (connectionId) => factsViewFor(s.meta, connectionId),
        mailboxes: { byAccount: async () => null, list: async () => [{ reader, address: BOX } as never] },
        addressSecret: addressKey(SECRET),
        ownAddresses: async () => [BOX],
        now: () => clock,
      });
      const intake = createDeskIntake({ meta: s.meta, addressKey: (address) => mail.keys.addressKey(address), now: () => clock });
      mail.joinIntake(intake);
      customerMail = createDeskCustomerMail({
        meta: s.meta,
        secret: SECRET,
        enqueue: async (input: EnqueueJobInput) => {
          const job = await jobsRepo(s.meta).enqueue(input);
          queued.push(job);
          return job;
        },
      });
      mail.joinLinkMail(customerMail.link);
      door = createDeskCustomerDoor({ meta: s.meta, digestKey: trustedDigestKey('a-test-secret-of-some-length-0123456789'), intake, links: mail.links, ownAddress: (address) => mail.ownAddress(address), mailReady: (target) => customerMail.ready(target), now: () => clock });
      door.joinConfirmMail(customerMail.confirm);
      desk = { ...(await mail.target(reader))!, key: reader };
      const scope = await publicScopesRepo(s.meta).create({ connectionId: s.connectionId, side: 'customer', name: 'portal', timezone: 'Europe/Berlin', document: '{}' });
      keyId = (await publicKeysRepo(s.meta).create({ name: 'portal', prefix: 'adm_pub_deskmail', tokenHash: 'adm_pub_deskmail'.padEnd(64, 'p'), tokenEncrypted: 'sealed', scopeId: scope.id, side: 'customer' })).id;
      const team = await insert('teams', { name: 'Kettles' });
      await insert('inboxes', { name: 'Help', address: BOX, team_id: String(team), priority: 'normal' });
      await insert('desk_settings', { per_person: 0, web_form_on: 1, reopen_days: 7, unconfirmed_days: 14 });
    }, 180_000);
    afterAll(async () => {
      resetEmailRuntime();
      await s?.close();
    });
    beforeEach(() => {
      clock += 60_000;
    });

    it("refuses a guest's form while no mail can go, and writes nothing", async () => {
      const before = await ticketCount();
      // No sender at all.
      expect(await guestForm('mail-form-0000-0001')).toEqual({ ok: false, reason: 'mail' });
      // A sender, and no address for the link to open.
      await settingsRepo(s.meta).set('email.smtp', SMTP as never);
      expect(await customerMail.ready(desk)).toBe(false);
      expect(await guestForm('mail-form-0000-0002')).toEqual({ ok: false, reason: 'mail' });
      expect(await ticketCount()).toBe(before);
      expect(queued).toEqual([]);
    });

    it("takes it once both are there: the confirm mail goes in the request's language, and its link confirms the request", async () => {
      await settingsRepo(s.meta).set('system.publicOrigin', ORIGIN);
      expect(await customerMail.ready(desk)).toBe(true);
      const made = await guestForm('mail-form-0000-0003', 'de-DE');
      expect(made).toMatchObject({ ok: true, created: true, waitsForConfirm: true });
      if (!made.ok) return;
      expect(queued).toHaveLength(1);
      const sent = await delivered(queued[0]!);
      expect(sent.to).toBe('pia0003@guest.example');
      expect(sent.subject).toMatch(/^Bestätigen Sie Ihre Adresse für die Anfrage /);
      expect(sent.autoSubmitted).toBe(true);
      expect(sent.messageId).toMatch(/^<edm\.[a-z0-9]+@hearth\.example>$/);
      expect(sent.from).toContain('desk@hearth.example');
      // Nothing of the request: the address is a stranger's typing until it is pressed.
      for (const words of ['The lid is loose', 'kettle']) {
        expect(sent.subject).not.toContain(words);
        expect(sent.text).not.toContain(words);
        expect(sent.html).not.toContain(words);
      }
      // It names the request by its code, which is the desk's and not the guest's words.
      expect(sent.subject).toContain(made.code ?? '');
      expect(sent.html).toContain(`<a href="${ORIGIN}`);
      const token = linkIn(sent.text, '/confirm');
      expect(await mail.links.takeConfirm(async () => desk, { keyId, token, at: clock })).toBe('confirmed');
      expect((await ticketOf(made.ticketId))['address_state']).toBe('confirmed');
    });

    it('"Send it again" is the same mail while the first waits to go, and a new one once it went', async () => {
      const made = await guestForm('mail-form-0000-0004');
      if (!made.ok) throw new Error('refused');
      const first = queued.at(-1)!;
      await door.confirmAgain(desk, 'mail-form-0000-0004', keyId);
      // Pressed twice in a row: one mail, whose link still works.
      expect(queued.at(-1)!.id).toBe(first.id);
      await s.meta.db.updateTable('adminium_jobs').set({ status: 'succeeded', finishedAt: clock, dedupeKey: null }).where('id', '=', first.id).execute();
      await door.confirmAgain(desk, 'mail-form-0000-0004', keyId);
      expect(queued.at(-1)!.id).not.toBe(first.id);
      const sent = await delivered(queued.at(-1)!);
      expect(sent.subject).toMatch(/^Confirm your address for request /);
      expect(sent.text).toContain('24 hours');
    });

    it('a new personal link goes to the proved address alone, with a new code; the old one stays shut', async () => {
      const made = await guestForm('mail-form-0000-0005', 'fr-FR');
      if (!made.ok) throw new Error('refused');
      const first = queued.at(-1)!;
      const token = linkIn((await delivered(first)).text, '/confirm');
      // The code its first mail would carry (made with it, by the reply that sends it).
      const firstCode = 'K7Q2X9WD4M8T3VNC5RZB';
      await db.updateTable(real('tickets') as never).set({ link_code: firstCode } as never).where('id' as never, '=', made.ticketId as never).execute();
      // Not proved yet: nothing is sent for it.
      const count = queued.length;
      await mail.linkRoutes.renew({ connectionId: s.connectionId, keyId, code: firstCode, at: clock });
      expect(queued).toHaveLength(count);
      expect(await mail.links.takeConfirm(async () => desk, { keyId, token, at: clock })).toBe('confirmed');
      await db.updateTable(real('tickets') as never).set({ link_expires_at: time('tickets', 'link_expires_at', clock - DAY) } as never).where('id' as never, '=', made.ticketId as never).execute();
      const old = String((await ticketOf(made.ticketId))['link_code']);
      expect(old).toBe(firstCode);
      await mail.linkRoutes.renew({ connectionId: s.connectionId, keyId, code: old, at: clock });
      expect(queued).toHaveLength(count + 1);
      const renewed = await ticketOf(made.ticketId);
      const code = String(renewed['link_code']);
      expect(code).not.toBe(old);
      const endsAt = msOf(renewed['link_expires_at']);
      expect(endsAt).toBeGreaterThan(clock + DESK_LINK_TTL_MS - DAY);
      const sent = await delivered(queued.at(-1)!);
      expect(sent.to).toBe('pia0005@guest.example');
      expect(sent.subject).toBe(`Un nouveau lien vers votre demande ${made.code ?? ''}`);
      expect(linkIn(sent.text, '/request')).toBe(code);
      expect(sent.autoSubmitted).toBe(true);
      // The old code asks for nothing more: it names no ticket now.
      await mail.linkRoutes.renew({ connectionId: s.connectionId, keyId, code: old, at: clock });
      expect(queued).toHaveLength(count + 1);
    });

    it('the press opens the request for whoever pressed: a code made when there is none, one there kept and opened, none for a stopped link', async () => {
      const made = await guestForm('mail-form-0000-0007');
      if (!made.ok) throw new Error('refused');
      const token = linkIn((await delivered(queued.at(-1)!)).text, '/confirm');
      expect((await ticketOf(made.ticketId))['link_code']).toBeNull();
      const pressed = await mail.links.takeConfirmOpening(async () => desk, { keyId, token, at: clock });
      expect(pressed.outcome).toBe('confirmed');
      const code = pressed.opened!.linkCode;
      expect(code).toMatch(/^[0-9A-Z]{20}$/);
      const opened = await ticketOf(made.ticketId);
      expect(opened['link_code']).toBe(code);
      expect(msOf(opened['link_expires_at'])).toBe(clock + DESK_LINK_TTL_MS);
      // Pressed again: spent, and nothing opens.
      expect(await mail.links.takeConfirmOpening(async () => desk, { keyId, token, at: clock })).toEqual({ outcome: 'expired', opened: null });

      // A request with a code already (a mail carried it): the same code, its 30 days from the press.
      const second = await guestForm('mail-form-0000-0008');
      if (!second.ok) throw new Error('refused');
      const secondToken = linkIn((await delivered(queued.at(-1)!)).text, '/confirm');
      await db.updateTable(real('tickets') as never).set({ link_code: 'K7Q2X9WD4M8T3VNC5RZC', link_expires_at: time('tickets', 'link_expires_at', clock - DAY) } as never).where('id' as never, '=', second.ticketId as never).execute();
      const kept = await mail.links.takeConfirmOpening(async () => desk, { keyId, token: secondToken, at: clock });
      expect(kept.opened?.linkCode).toBe('K7Q2X9WD4M8T3VNC5RZC');
      expect((await ticketOf(second.ticketId))['link_code']).toBe('K7Q2X9WD4M8T3VNC5RZC');
      expect(msOf((await ticketOf(second.ticketId))['link_expires_at'])).toBe(clock + DESK_LINK_TTL_MS);

      // A link stopped for good stays stopped: the address is proved, and nothing opens.
      const third = await guestForm('mail-form-0000-0009');
      if (!third.ok) throw new Error('refused');
      const thirdToken = linkIn((await delivered(queued.at(-1)!)).text, '/confirm');
      await db.updateTable(real('tickets') as never).set({ link_stopped: 1 } as never).where('id' as never, '=', third.ticketId as never).execute();
      expect(await mail.links.takeConfirmOpening(async () => desk, { keyId, token: thirdToken, at: clock })).toEqual({ outcome: 'confirmed', opened: null });
      expect((await ticketOf(third.ticketId))['address_state']).toBe('confirmed');
      expect((await ticketOf(third.ticketId))['link_code']).toBeNull();
    });

    it('a sign-in that stopped sending is no sender; one that goes is', async () => {
      await settingsRepo(s.meta).set('email.smtp', { ...SMTP, passEncrypted: '', host: 'graph.microsoft.com', user: 'desk@hearth.example', signIn: 'microsoft' } as never);
      const grant = { id: 'msg_01JZ8K3M4N5P6Q7R8S9T0VWXYZ', provider: 'microsoft', account: 'desk@hearth.example', subject: 'desk-subject', sealedTokens: 'sealed', signInEndsAt: null, error: 'signed-out', errorAt: clock, createdBy: null, createdAt: clock, updatedAt: clock };
      await s.meta.db.insertInto('adminium_mail_send_grants').values(grant as never).execute();
      expect(await emailSenderReady(s.meta, SECRET)).toBe(false);
      expect(await customerMail.ready(desk)).toBe(false);
      await s.meta.db.updateTable('adminium_mail_send_grants').set({ error: null, errorAt: null } as never).where('id', '=', grant.id).execute();
      expect(await emailSenderReady(s.meta, SECRET)).toBe(true);
      // No secret, or a stored value it cannot read: no sender, and never a throw.
      expect(await emailSenderReady(s.meta, '')).toBe(false);
      await settingsRepo(s.meta).set('email.smtp', SMTP as never);
      expect(await emailSenderReady(s.meta, 'another-secret-of-some-length-987654321')).toBe(false);
    });
  });
}
