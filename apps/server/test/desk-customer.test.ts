// SPDX-License-Identifier: MIT
/**
 * A DESK'S CUSTOMER SIDE, on SQLite, Postgres and MySQL: the web form (a
 * guest's request waits for its press, a signed-in customer's is worked at
 * once, and what a stranger may not name is refused), the requests a customer
 * reads and the thread they see, their reply (Waiting comes back to Open, a
 * closed request is followed up), "This solved it" and "Reopen"; a ticket's
 * link reading its own request alone; the help centre's word-by-word search,
 * its counted misses, its popular articles; and an erased person's links.
 */
import { publicKeysRepo, publicScopesRepo, viewDaysRepo } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { deskManifest, helpDeskTables } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { bindWriteValue } from '../src/crud/write-values.js';
import { trustedDigestKey } from '../src/desk/trusted.js';
import { createDeskCustomerDoor, type DeskCustomerDoor } from '../src/desk/customer.js';
import { createDeskEraseLinks } from '../src/desk/erase-links.js';
import { createDeskHelp, HELP_MISS_KEEP_DAYS, missQueryOf, type DeskHelp } from '../src/desk/help.js';
import { createDeskIntake, type DeskIntakeVerb } from '../src/desk/intake.js';
import { createDeskMailWiring, type DeskMailWiring } from '../src/desk/mail/wiring.js';
import type { DeskTarget } from '../src/desk/mail/rows.js';
import { dayIn } from '../src/views/counter.js';
import { addressKey } from '../src/public-api/claim-code.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

/**
 * Every leg runs on a server clock five hours east of UTC, whatever zone the
 * machine runs in: a MySQL `DATETIME` holds this process's wall time, so a
 * time this file writes in any other spelling than the engine's reads back
 * hours off, and on a machine that runs in UTC nothing would show it.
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

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk's customer side [${dialect}]`, () => {
    let s: WholeServer;
    let db: Kysely<SourceDatabase>;
    let mail: DeskMailWiring;
    let intake: DeskIntakeVerb;
    let door: DeskCustomerDoor;
    let help: DeskHelp;
    let desk: DeskTarget & { key: string };
    let clock = T0;
    let ready = true;
    const sent: { ticketId: string; token: string }[] = [];
    let keyId = '';
    let marta = '';
    let topic = 0;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    /** A moment as the engine binds it for that column (a MySQL `DATETIME` holds the server's wall time). */
    const time = (ref: string, column: string, ms: number): unknown => bindWriteValue(desk.view.table(s.t(ref)).columns.get(column)!, new Date(ms).toISOString(), dialect);
    const rows = (ref: string, where = '1 = 1'): Promise<Record<string, unknown>[]> => s.rows(`SELECT * FROM ${real(ref)} WHERE ${where} ORDER BY id`);
    const ticketOf = async (id: unknown): Promise<Record<string, unknown>> => (await rows('tickets', `id = ${String(id)}`))[0]!;
    const byCode = async (code: string): Promise<Record<string, unknown>> => (await rows('tickets', `code = '${code}'`))[0]!;
    const insert = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      if (dialect === 'mysql') return Number((await db.insertInto(real(ref) as never).values(values as never).executeTakeFirstOrThrow()).insertId);
      return Number(((await db.insertInto(real(ref) as never).values(values as never).returning('id' as never).executeTakeFirstOrThrow()) as { id: unknown }).id);
    };
    const set = (ref: string, id: unknown, values: Record<string, unknown>) => db.updateTable(real(ref) as never).set(values as never).where('id' as never, '=', id as never).execute();
    const form = (over: Partial<Parameters<DeskCustomerDoor['form']>[1]> = {}, customerId: string | null = null) =>
      door.form(desk, { subject: 'The lid is loose', body: 'The kettle lid will not stay shut.', name: 'Pia', email: 'Pia@Guest.example', topicId: null, columns: {}, language: null, retryKey: `retry-${Math.random().toString(36).slice(2)}-0000`, ...over }, { customerId, keyId });
    /** A signed-in customer's request, worked at once: its code. */
    const opened = async (subject: string): Promise<string> => {
      const made = await form({ subject }, marta);
      if (!made.ok || made.code === null) throw new Error(`not opened: ${JSON.stringify(made)}`);
      return made.code;
    };
    const asMarta = () => ({ kind: 'customer' as const, customerId: marta });

    beforeAll(async () => {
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
      intake = createDeskIntake({ meta: s.meta, addressKey: (address) => mail.keys.addressKey(address), now: () => clock });
      mail.joinIntake(intake);
      door = createDeskCustomerDoor({ meta: s.meta, digestKey: trustedDigestKey('a-test-secret-of-some-length-0123456789'), intake, links: mail.links, ownAddress: (address) => mail.ownAddress(address), mailReady: async () => ready, now: () => clock });
      door.joinConfirmMail(async ({ ticketId, token }) => void sent.push({ ticketId, token }));
      help = createDeskHelp({ meta: s.meta, now: () => clock });
      desk = { ...(await mail.target(reader))!, key: reader };
      const scope = await publicScopesRepo(s.meta).create({ connectionId: s.connectionId, side: 'customer', name: 'portal', timezone: 'Europe/Berlin', document: '{}' });
      keyId = (await publicKeysRepo(s.meta).create({ name: 'portal', prefix: 'adm_pub_deskportal', tokenHash: 'adm_pub_deskportal'.padEnd(64, 'p'), tokenEncrypted: 'sealed', scopeId: scope.id, side: 'customer' })).id;

      const team = await insert('teams', { name: 'Kettles' });
      const ana = await insert('agents', { user_id: s.ids['ana'], name: 'Ana', active: 1 });
      await insert('team_members', { team_id: String(team), agent_id: String(ana) });
      await insert('inboxes', { name: 'Help', address: BOX, team_id: String(team), priority: 'normal' });
      await insert('desk_settings', { per_person: 1, web_form_on: 1, reopen_days: 7, unconfirmed_days: 14 });
      for (const priority of ['normal', 'urgent']) await insert('sla_targets', { priority, first_min: 60, next_min: 120, resolution_min: 480 });
      topic = await insert('topics', { kind: 'question' });
      marta = String(await insert('customers', { name: 'Marta Kovac', email: 'marta.kovac@lumen.example', language: 'en-US', created_at: time('customers', 'created_at', T0 - 30 * DAY) }));
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });
    beforeEach(() => {
      clock += 60_000;
      ready = true;
    });

    describe('the web form', () => {
      it("a guest's request waits for its press: written once, its confirm mailed to the address on it alone", async () => {
        const retryKey = 'guest-form-0000-0001';
        const made = await form({ retryKey, language: 'de-DE' });
        expect(made).toMatchObject({ ok: true, created: true, waitsForConfirm: true });
        if (!made.ok) return;
        const ticket = await ticketOf(made.ticketId);
        expect(ticket).toMatchObject({ address_state: 'pending', email: 'pia@guest.example', state: 'new', language: 'de-DE' });
        expect(sent.map((one) => one.ticketId)).toEqual([made.ticketId]);
        // Sent again by the page: the same request, and no second mail.
        expect(await form({ retryKey })).toMatchObject({ ok: true, created: false, ticketId: made.ticketId });
        expect(sent).toHaveLength(1);
        await door.confirmAgain(desk, retryKey, keyId);
        expect(sent).toHaveLength(2);
        // A key nobody sent sends nothing.
        await door.confirmAgain(desk, 'nobody-sent-this-key', keyId);
        expect(sent).toHaveLength(2);
      });

      it('"Wrong address?" closes the waiting request and ends its links; then nothing is sent for it', async () => {
        const retryKey = 'guest-form-0000-0002';
        const made = await form({ retryKey, email: 'typo@guest.example' });
        if (!made.ok) throw new Error('refused');
        const before = await ticketOf(made.ticketId);
        expect(await door.withdraw(desk, retryKey)).toBe(true);
        const after = await ticketOf(made.ticketId);
        expect(after['state']).toBe('closed');
        expect([1, true, '1']).toContain(after['link_stopped']);
        expect(after['link_code']).not.toBe(before['link_code']);
        expect(await door.withdraw(desk, retryKey)).toBe(false);
        const count = sent.length;
        await door.confirmAgain(desk, retryKey, keyId);
        expect(sent).toHaveLength(count);
      });

      it('a guest is refused before anything is written when no mail can carry the confirm', async () => {
        ready = false;
        const before = (await rows('tickets')).length;
        expect(await form()).toEqual({ ok: false, reason: 'mail' });
        expect((await rows('tickets')).length).toBe(before);
      });

      it('refuses what a stranger may not name: the desk\'s own address, a bad one, a language, a topic, a column the desk keeps', async () => {
        expect(await form({ email: BOX.toUpperCase() })).toEqual({ ok: false, reason: 'address' });
        expect(await form({ email: 'not an address' })).toEqual({ ok: false, reason: 'address' });
        expect(await form({ email: null })).toEqual({ ok: false, reason: 'address' });
        // One bare address: never a name around one, a list, or a quoted or commented part.
        for (const email of ['Pia <pia@guest.example>', 'pia@guest.example, ana@guest.example', 'pia@guest.example;ana@guest.example', '"pia"@guest.example', 'pia(x)@guest.example', 'pia@guest.example>', `<${BOX}>`, 'pia:x@guest.example']) {
          expect(await form({ email }), email).toEqual({ ok: false, reason: 'address' });
        }
        expect(await form({ language: 'xx-XX' })).toEqual({ ok: false, reason: 'language' });
        expect(await form({ topicId: '999999' })).toEqual({ ok: false, reason: 'topic' });
        for (const column of ['state', 'code', 'assignee_id', 'link_code', 'nope', 'Bad-Name']) {
          expect(await form({ columns: { [column]: 'x' } }), column).toEqual({ ok: false, reason: 'column' });
        }
        expect(await form({ columns: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`c${i}`, 1])) })).toEqual({ ok: false, reason: 'column' });
        expect(await form({ topicId: String(topic) })).toMatchObject({ ok: true });
      });

      it('says when the desk takes no requests from its form', async () => {
        await db.updateTable(real('desk_settings') as never).set({ web_form_on: 0 } as never).execute();
        try {
          expect(await form({}, marta)).toEqual({ ok: false, reason: 'off' });
        } finally {
          await db.updateTable(real('desk_settings') as never).set({ web_form_on: 1 } as never).execute();
        }
      });

      it("a signed-in customer's request is worked at once, from their own address whatever was typed", async () => {
        const made = await form({ subject: 'Signed in', email: 'someone.else@lumen.example' }, marta);
        expect(made).toMatchObject({ ok: true, created: true, waitsForConfirm: false });
        if (!made.ok) return;
        expect(made.code).toMatch(/^T-\d+$/);
        const ticket = await ticketOf(made.ticketId);
        expect(ticket).toMatchObject({ address_state: 'confirmed', email: 'marta.kovac@lumen.example', customer_id: expect.anything() });
        expect(String(ticket['customer_id'])).toBe(marta);
      });
    });

    describe('their requests', () => {
      it('lists their own open-to-them requests, newest first, and leaves out a merged one and a guest\'s', async () => {
        const first = await opened('Mine, first');
        clock += 60_000;
        const second = await opened('Mine, second');
        const merged = await opened('Merged away');
        await set('tickets', (await byCode(merged))['id'], { merged_into: String((await byCode(first))['id']) });
        const lines = await door.requests(desk, asMarta());
        const codes = lines.map((line) => line.code);
        expect(codes).toContain(first);
        expect(codes.indexOf(second)).toBeLessThan(codes.indexOf(first));
        expect(codes).not.toContain(merged);
        expect(lines.every((line) => line.state !== undefined && ['new', 'open', 'waiting', 'solved', 'closed'].includes(line.state))).toBe(true);
        // Somebody else sees none of them.
        expect(await door.requests(desk, { kind: 'customer', customerId: '424242' })).toEqual([]);
      });

      it("shows the public thread: the agent's shown name, never a note", async () => {
        const code = await opened('A thread');
        const ticket = await byCode(code);
        const ana = (await rows('agents'))[0]!;
        await insert('ticket_messages', { ticket_id: String(ticket['id']), side: 'agent', author_id: String(ana['id']), body: 'We are sending a new lid.', source: 'staff', created_at: time('ticket_messages', 'created_at', clock + 1000) });
        await insert('ticket_notes', { ticket_id: String(ticket['id']), author_id: String(ana['id']), body: 'Second lid this month.', created_at: time('ticket_notes', 'created_at', clock + 2000) });
        const thread = await door.request(desk, asMarta(), code);
        expect(thread?.messages.map((message) => [message.side, message.author, message.body])).toEqual([
          ['customer', null, 'The kettle lid will not stay shut.'],
          ['agent', 'Ana', 'We are sending a new lid.'],
        ]);
        expect(JSON.stringify(thread)).not.toContain('Second lid');
        expect(await door.request(desk, { kind: 'customer', customerId: '424242' }, code)).toBeNull();
      });

      it("a ticket's link reads its own request and no other", async () => {
        const mine = await opened('Through the link');
        const other = await opened('Not through the link');
        const link = { kind: 'link' as const, ticketId: String((await byCode(mine))['id']) };
        expect((await door.requests(desk, link)).map((line) => line.code)).toEqual([mine]);
        expect(await door.request(desk, link, mine)).not.toBeNull();
        expect(await door.request(desk, link, other)).toBeNull();
        expect(await door.reply(desk, link, other, { body: 'Hi', retryKey: 'link-reply-00000001' })).toEqual({ ok: false, reason: 'gone' });
      });
    });

    describe('their reply, "This solved it" and "Reopen"', () => {
      it('a reply joins the thread once and brings Waiting back to Open', async () => {
        const code = await opened('Waiting on me');
        const ticket = await byCode(code);
        await set('tickets', ticket['id'], { state: 'waiting', customer_state: 'waiting' });
        const retryKey = 'portal-reply-000001';
        const replied = await door.reply(desk, asMarta(), code, { body: 'Here is the photo.', retryKey });
        expect(replied).toEqual({ ok: true, value: { code, followsUp: null, created: true } });
        expect(await door.reply(desk, asMarta(), code, { body: 'Here is the photo.', retryKey })).toMatchObject({ ok: true, value: { created: false } });
        const messages = await rows('ticket_messages', `ticket_id = '${String(ticket['id'])}'`);
        expect(messages.filter((message) => message['body'] === 'Here is the photo.')).toHaveLength(1);
        expect(messages.at(-1)).toMatchObject({ side: 'customer', source: 'portal' });
        expect((await ticketOf(ticket['id']))['state']).toBe('open');
      });

      it('"This solved it" solves it; "Reopen" opens it again inside the window, and not after', async () => {
        const code = await opened('Solve me');
        expect(await door.solve(desk, asMarta(), code)).toEqual({ ok: true, value: { state: 'solved' } });
        expect(await door.solve(desk, asMarta(), code)).toEqual({ ok: false, reason: 'state' });
        const [line] = (await door.requests(desk, asMarta())).filter((one) => one.code === code);
        expect(line).toMatchObject({ state: 'solved', canSolve: false, replyFollowsUp: false });
        expect(line!.reopenUntil).not.toBeNull();
        expect(await door.reopen(desk, asMarta(), code)).toEqual({ ok: true, value: { state: 'open' } });
        await door.solve(desk, asMarta(), code);
        clock += 8 * DAY;
        expect(await door.reopen(desk, asMarta(), code)).toEqual({ ok: false, reason: 'state' });
        expect((await door.requests(desk, asMarta())).find((one) => one.code === code)?.replyFollowsUp).toBe(true);
      });

      it('a reply to a closed request opens a follow-up that names it', async () => {
        const code = await opened('Closed already');
        const ticket = await byCode(code);
        await set('tickets', ticket['id'], { state: 'closed', customer_state: 'closed', closed_at: time('tickets', 'closed_at', clock - DAY) });
        const replied = await door.reply(desk, asMarta(), code, { body: 'It broke again.', retryKey: 'portal-reply-000002' });
        if (!replied.ok) throw new Error('refused');
        expect(replied.value.created).toBe(true);
        expect(replied.value.code).not.toBe(code);
        expect(replied.value.followsUp).toBe(code);
        const follow = await byCode(replied.value.code!);
        expect(String(follow['follow_up_of'])).toBe(String(ticket['id']));
        expect(String(follow['customer_id'])).toBe(marta);
        expect((await door.requests(desk, asMarta())).find((one) => one.code === replied.value.code)?.followsUp).toBe(code);
      });
    });

    describe('the help centre', () => {
      let doorbell = 0;
      const article = (values: Record<string, unknown>) =>
        insert('kb_articles', { title: 'Untitled', summary: null, body: '', visibility: 'public', language: 'en-US', published_at: time('kb_articles', 'published_at', T0 - DAY), ...values });

      beforeAll(async () => {
        doorbell = await article({ title: 'Doorbell goes offline', summary: 'Every night at ten', body: 'If the doorbell goes offline every night, move the router.', slug: 'doorbell-offline' });
        await article({ title: 'Doorbell offline (draft)', body: 'doorbell offline night', visibility: 'draft' });
        await article({ title: 'Doorbell offline (internal)', body: 'doorbell offline night', visibility: 'internal' });
        await article({ title: 'Doorbell offline (later)', body: 'doorbell offline night', published_at: time('kb_articles', 'published_at', T0 + 365 * DAY) });
        await article({ title: 'Türklingel offline', body: 'Die Türklingel ist nachts offline.', language: 'de-DE' });
        await article({ title: '100% off', body: 'Discounts for the doorbell.' });
      });

      it('finds an article that holds every word, in any order and case, and only a public one published by now', async () => {
        const found = await help.search(desk, { query: 'NIGHT offline  doorbell', language: null });
        expect(found.map((line) => line.id)).toEqual([String(doorbell)]);
        expect(found[0]).toMatchObject({ title: 'Doorbell goes offline', summary: 'Every night at ten', slug: 'doorbell-offline', language: 'en-US' });
        expect((await help.search(desk, { query: 'offline', language: 'de-DE' })).map((line) => line.title)).toEqual(['Türklingel offline']);
        // `%` and `_` are found as typed.
        expect((await help.search(desk, { query: '100%', language: null })).map((line) => line.title)).toEqual(['100% off']);
        expect(await help.search(desk, { query: '1_0', language: null })).toEqual([]);
        expect(await help.search(desk, { query: 'a', language: null })).toEqual([]);
      });

      it('counts a missed search on the server, once per query and language, and never keeps a personal one', async () => {
        const misses = () => rows('kb_misses');
        await help.search(desk, { query: 'Descale  the KETTLE', language: null });
        await help.search(desk, { query: 'descale the kettle', language: null });
        await help.search(desk, { query: 'descale the kettle', language: 'de-DE' });
        const kept = await misses();
        expect(kept.filter((one) => one['query'] === 'descale the kettle').map((one) => [one['language'], Number(one['count'])])).toEqual([
          ['en-US', 2],
          ['de-DE', 1],
        ]);
        await help.search(desk, { query: 'order 12345678 lost', language: null });
        await help.search(desk, { query: 'marta@lumen.example', language: null });
        const after = await misses();
        expect(after.some((one) => String(one['query']).includes('12345678') || String(one['query']).includes('@'))).toBe(false);
        expect(Number(after.find((one) => one['query'] === '' && one['language'] === 'en-US')?.['count'])).toBe(2);
        expect(missQueryOf(['x'.repeat(200)])).toHaveLength(80);
      });

      it('keeps no search that looks like somebody’s details, in any of their spellings', () => {
        for (const query of ['call me on 0176 123 4567', '+49 (30) 1234-56', 'marta at lumen dot example', 'see www.lumen.example', 'shop.lumen.com order', 'https://x.example/a', 'de89370400440532013000', 'token a1b2c3d4e5f6g7h8i9j0', 'my password is kettle', 'reisepass verloren']) {
          expect(missQueryOf(query.toLowerCase().split(/\s+/)), query).toBe('');
        }
        expect(missQueryOf(['descale', 'the', 'kettle', '2024'])).toBe('descale the kettle 2024');
      });

      it('counts one visitor’s same miss once a day, and at most the desk’s day of misses', async () => {
        // The day starts from nothing counted: the searches before this one were counted by the same marks.
        await s.meta.db.deleteFrom('adminium_form_marks').where('purpose', 'in', ['desk-help-miss', 'desk-help-seen']).execute();
        const capped = createDeskHelp({ meta: s.meta, missesPerDay: 3, now: () => clock });
        const count = async (query: string) => Number((await rows('kb_misses')).find((one) => one['query'] === query && one['language'] === 'en-US')?.['count'] ?? 0);
        await capped.search(desk, { query: 'lid squeaks', language: null, who: 'visitor-a' });
        await capped.search(desk, { query: 'lid squeaks', language: null, who: 'visitor-a' });
        expect(await count('lid squeaks')).toBe(1);
        await capped.search(desk, { query: 'lid squeaks', language: null, who: 'visitor-b' });
        expect(await count('lid squeaks')).toBe(2);
        // The desk's three for the day are counted: a fourth miss is not, from anybody.
        await capped.search(desk, { query: 'spout drips', language: null, who: 'visitor-c' });
        await capped.search(desk, { query: 'spout drips', language: null, who: 'visitor-d' });
        expect(await count('spout drips')).toBe(1);
        // A day later, again.
        clock += DAY + 1;
        await capped.search(desk, { query: 'lid squeaks', language: null, who: 'visitor-a' });
        expect(await count('lid squeaks')).toBe(3);
      });

      it('sweeps the misses nobody searched again for ninety days', async () => {
        await insert('kb_misses', { query: 'an old one', language: 'en-US', count: 3, last_at: time('kb_misses', 'last_at', clock - (HELP_MISS_KEEP_DAYS + 1) * DAY) });
        expect(await help.sweep(desk)).toBe(1);
        expect((await rows('kb_misses')).some((one) => one['query'] === 'an old one')).toBe(false);
        expect((await rows('kb_misses')).length).toBeGreaterThan(0);
      });

      it('names the most read articles, over a floor, from the counted views alone: never one it would not show', async () => {
        const installId = 'install-of-the-portal';
        const place = s.t('kb_articles');
        const draft = (await rows('kb_articles', "visibility = 'draft'"))[0]!;
        const quiet = (await rows('kb_articles', "language = 'de-DE'"))[0]!;
        const day = dayIn('UTC', clock);
        const views = viewDaysRepo(s.meta);
        await views.add({ installId, kind: 'row-view', thing: String(doorbell), place, day, views: 9 });
        await views.add({ installId, kind: 'row-view', thing: String(draft['id']), place, day, views: 50 });
        await views.add({ installId, kind: 'row-view', thing: String(quiet['id']), place, day, views: 2 });
        // Another install's views are its own.
        await views.add({ installId: 'another-install', kind: 'row-view', thing: String(quiet['id']), place, day, views: 99 });
        expect((await help.popular(desk, { installId, counting: true, language: null })).map((line) => line.id)).toEqual([String(doorbell)]);
        expect(await help.popular(desk, { installId, counting: false, language: null })).toEqual([]);
        expect(await help.popular(desk, { installId: null, counting: true, language: null })).toEqual([]);
        expect(await help.popular(desk, { installId, counting: true, language: 'de-DE' })).toEqual([]);
      });
    });

    it("an erased customer's tickets keep no link that opens anything", async () => {
      const code = await opened('Before the erase');
      const before = await byCode(code);
      const erase = createDeskEraseLinks({ viewFor: (connectionId) => factsViewFor(s.meta, connectionId), target: (readerKey) => mail.target(readerKey), links: mail.links });
      const stopped = await erase.onErased([{ connectionId: s.connectionId, table: desk.view.table(desk.rule.tables.customers).id, key: marta }], clock);
      expect(stopped).toBeGreaterThan(0);
      const after = await byCode(code);
      expect([1, true, '1']).toContain(after['link_stopped']);
      expect(after['link_code']).not.toBe(before['link_code']);
      // A row of no desk's table stops nothing.
      expect(await erase.onErased([{ connectionId: s.connectionId, table: s.t('topics'), key: String(topic) }], clock)).toBe(0);
    });
  });
}
