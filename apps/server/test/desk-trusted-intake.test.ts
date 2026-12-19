// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S TRUSTED DOOR, on SQLite, Postgres and MySQL, through the whole
 * server: another service opens a request with a key whose role holds the
 * desk's `intake` right alone.
 *
 *  - A person it signed in is worked at once: their customer found or made and
 *    confirmed, the clocks running, the team's next person picked, the desk's
 *    "received" mail sent in the desk's words alone, and the caller's facts
 *    kept as a note of theirs, which an erase of them takes whole.
 *  - A guest is the web form's guest: the request waits for its press, and its
 *    confirm mail goes under the customer side's key; "send it again" goes by
 *    the same event. With no mail, or no customer side, nothing is written.
 *  - An event's repeat writes nothing more and answers the first; with other
 *    words it is refused; two at once make one request. An event id of 128
 *    characters fits a message's 64-character retry key.
 *  - Only a key passes, never a person or a key of Super Admin; a key without
 *    the right, a table that is no desk, are one answer of the door's own.
 *  - A day's number per mailbox and per key, and the hour's bucket per key.
 *  - The desk's own web form switched off does not close it.
 */
import { apiKeysRepo, auditRepo, permissionsRepo, publicChallengesRepo, publicKeysRepo, publicScopesRepo, rolesRepo, settingsRepo } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { DESK_TRUSTED_PURPOSE, trustedKeySubject } from '../src/desk/mail/links.js';
import { DESK_TRUSTED_PER_ADDRESS_DAY, DESK_TRUSTED_PER_KEY_DAY } from '../src/desk/trusted.js';
import { grantKeyOn } from '../src/installs/resolve.js';
import { appKeyOfTable } from '../src/leave/runtime.js';
import { generateApiKey } from '../src/rbac/api-keys.js';
import { customersWithPhone, DESK_PEOPLE } from './desk-customers.helpers.js';
import { LEGS, said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

const BOX = 'help@hearth.example';
const MARKER = "[Removed at the customer's request]";
/** As Support Desk declares them: a message's retry key holds 64 characters, and a topic has a name and its switches. */
const tables = () =>
  customersWithPhone().map((table) => {
    if (table['ref'] === 'ticket_messages') return { ...table, columns: (table['columns'] as { ref: string }[]).map((column) => (column.ref === 'retry_key' ? { ...column, maxLength: 64 } : column)) };
    if (table['ref'] === 'topics') return { ...table, columns: [...(table['columns'] as unknown[]), { ref: 'name', type: 'text', maxLength: 120, nullable: true }, { ref: 'active', type: 'int', nullable: true }, { ref: 'public', type: 'int', nullable: true }] };
    return table;
  });

type Answer = { created: boolean; waitsForConfirm: boolean; code: string | null };

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk's trusted door [${dialect}]`, () => {
    let s: WholeServer;
    let db: Kysely<SourceDatabase>;
    let serial = 0;
    const keys: Record<string, { id: string; key: string }> = {};
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const rows = (ref: string, where = '1 = 1'): Promise<Record<string, unknown>[]> => s.rows(`SELECT * FROM ${real(ref)} WHERE ${where} ORDER BY id`);
    const insert = async (ref: string, values: Record<string, unknown>): Promise<number> => {
      if (dialect === 'mysql') return Number((await db.insertInto(real(ref) as never).values(values as never).executeTakeFirstOrThrow()).insertId);
      return Number(((await db.insertInto(real(ref) as never).values(values as never).returning('id' as never).executeTakeFirstOrThrow()) as { id: unknown }).id);
    };
    const url = (table = s.t('tickets')): string => `/api/v1/desk/${s.connectionId}/${encodeURIComponent(table)}/requests`;
    const send = (key: string, payload: unknown, path = url()): Promise<Reply> => s.app.inject({ method: 'POST', url: path, headers: { authorization: `Bearer ${keys[key]!.key}` }, payload: payload as never });
    const answer = (reply: Reply): Answer => (reply.json() as { data: Answer }).data;
    const reason = (reply: Reply): unknown => (reply.json() as { error: { details?: { reason?: unknown } } }).error.details?.reason;
    const event = (): string => `evt_${dialect}_${String((serial += 1)).padStart(4, '0')}_${'x'.repeat(16)}`;
    const ticketOf = async (code: string): Promise<Record<string, unknown>> => (await rows('tickets', `code = '${code}'`))[0]!;
    const created = async (ticket: unknown): Promise<Record<string, unknown>> => {
      const [line] = await rows('ticket_events', `ticket_id = '${String(ticket)}' AND kind = 'created'`);
      return (typeof line!['data'] === 'string' ? JSON.parse(line!['data']) : line!['data']) as Record<string, unknown>;
    };
    const signedIn = (over: Record<string, unknown> = {}) => ({
      eventId: event(),
      proof: 'signed-in',
      email: 'marta.kovac@lumen.example',
      name: 'Marta Kovac',
      subject: 'My deploy is stuck at building',
      body: 'Since this morning every deploy stops at the build step.',
      facts: { account: 'acc_7Q2X9WD4', plan: 'Pro', deployments: 3 },
      ...over,
    });
    const guest = (over: Record<string, unknown> = {}) => ({ eventId: event(), proof: 'none', email: `pia${String(serial)}@guest.example`, subject: 'A question before I sign up', body: 'Can I bring my own domain?', ...over });

    /** A key made from a role holding these desk rights of the install, or Super Admin's. */
    async function keyOf(name: string, rights: readonly string[] | 'super-admin'): Promise<void> {
      const roles = rolesRepo(s.meta);
      let roleId: string;
      if (rights === 'super-admin') roleId = (await roles.findBySlug('super-admin'))!.id;
      else {
        const role = await roles.create({ slug: `desk-${name}`, name: `Desk ${name}` });
        const grantKey = await grantKeyOn(s.meta, (await appKeyOfTable(s.meta, s.connectionId, s.t('tickets')))!, s.connectionId);
        for (const right of rights) await permissionsRepo(s.meta).grant(role.id, 'app', `desk-${right}/${grantKey}`, { staff: true });
        roleId = role.id;
      }
      const made = generateApiKey();
      const row = await apiKeysRepo(s.meta).create({ name: name === 'intake' ? 'adminium.app' : name, prefix: made.prefix, tokenHash: made.tokenHash, roleId, createdBy: s.ids['owner']! });
      keys[name] = { id: row.id, key: made.key };
    }

    beforeAll(async () => {
      s = await wholeServer(dialect, deskManifest({ tables: tables(), extra: { people: DESK_PEOPLE } }), { people: { ana: ['agent'] }, smtp: true });
      db = (await s.manager.data(s.connectionId)).db as Kysely<SourceDatabase>;
      const team = await insert('teams', { name: 'Platform' });
      const agent = await insert('agents', { user_id: s.ids['ana'], name: 'Ana', active: 1 });
      await insert('team_members', { team_id: String(team), agent_id: String(agent) });
      const inbox = await insert('inboxes', { name: 'Help', address: BOX, team_id: String(team), priority: 'normal' });
      // The desk's own web form is off: the trusted door is another door.
      await insert('desk_settings', { per_person: 0, web_form_on: 0, reopen_days: 7, unconfirmed_days: 14 });
      await insert('sla_targets', { priority: 'normal', first_min: 60, next_min: 120, resolution_min: 480 });
      await insert('routing_rules', { position: 1, active: 1, when_match: JSON.stringify([{ field: 'inbox', op: 'is', value: String(inbox) }]), then_spread: 1 });
      await insert('topics', { name: 'Expert help', active: 1, public: 0 });
      await insert('topics', { name: 'Retired', active: 0 });
      // The customer side the confirm link and the personal link are made under.
      const scope = await publicScopesRepo(s.meta).create({ connectionId: s.connectionId, side: 'customer', name: 'portal', timezone: 'Europe/Berlin', document: '{}' });
      const app = (await appKeyOfTable(s.meta, s.connectionId, s.t('tickets')))!;
      await publicKeysRepo(s.meta).create({ name: 'portal', prefix: 'adm_pub_desktrust', tokenHash: 'adm_pub_desktrust'.padEnd(64, 'p'), tokenEncrypted: 'sealed', scopeId: scope.id, side: 'customer', appKey: app });
      await settingsRepo(s.meta).set('system.publicOrigin', 'https://help.hearth.example', { updatedBy: null });
      await keyOf('intake', ['intake']);
      await keyOf('bucket', ['intake']);
      await keyOf('daily', ['intake']);
      await keyOf('assign', ['assign']);
      await keyOf('wide', ['intake', 'assign']);
      await keyOf('none', []);
      await keyOf('super', 'super-admin');
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it("works a signed-in person's request at once, and keeps their facts as a note of theirs", async () => {
      // An event id as long as the door takes: its retry key still fits the message's 64 characters.
      const sent = signedIn({ eventId: `evt_${'a'.repeat(124)}` });
      const reply = await send('intake', sent);
      expect(reply.statusCode, reply.body).toBe(201);
      expect(Object.keys((reply.json() as { data: Record<string, unknown> }).data).sort()).toEqual(['code', 'created', 'waitsForConfirm']);
      const made = answer(reply);
      expect(made).toMatchObject({ created: true, waitsForConfirm: false });
      expect(made.code).toMatch(/^T-\d+$/);

      const ticket = await ticketOf(made.code!);
      expect(ticket).toMatchObject({ source: 'web', address_state: 'confirmed', email: 'marta.kovac@lumen.example', subject: sent.subject });
      expect(ticket['customer_id']).not.toBeNull();
      expect(ticket['unconfirmed_until']).toBeNull();
      expect(ticket['assignee_id']).not.toBeNull();
      expect((await rows('ticket_clocks', `ticket_id = '${String(ticket['id'])}'`)).map((row) => row['name']).sort()).toEqual(['first', 'resolution']);
      const [address] = await rows('customer_emails', `customer_id = '${String(ticket['customer_id'])}'`);
      expect(address).toMatchObject({ state: 'confirmed' });
      const [message] = await rows('ticket_messages', `ticket_id = '${String(ticket['id'])}' AND side = 'customer'`);
      expect(String(message!['retry_key'])).toMatch(/^k:[A-Za-z0-9_-]{43}$/);

      // The facts: a note of the requester's own, from the key that sent them.
      const [note] = await rows('ticket_notes', `ticket_id = '${String(ticket['id'])}'`);
      expect(note!['author_id']).toBeNull();
      expect(String(note!['body'])).toBe('From adminium.app\nAccount: acc_7Q2X9WD4\nPlan: Pro\nDeployments: 3');
      expect(note!['address']).toBe('marta.kovac@lumen.example');
      expect(note!['address_key']).not.toBeNull();
      expect(await created(ticket['id'])).toMatchObject({ via: 'intake', key: keys['intake']!.id, label: 'adminium.app', proof: 'signed-in', facts: String(note!['id']) });

      // Told once, in the desk's own words: nothing the caller typed rides in the mail.
      const mails = (await s.emails()).filter((one) => one.to === 'marta.kovac@lumen.example');
      expect(mails.map((one) => one.templateKey)).toEqual(['desk-received']);
      expect(mails[0]!.subject).toContain(made.code);
      for (const part of [mails[0]!.subject, mails[0]!.text, mails[0]!.html]) {
        expect(part).not.toContain('deploy is stuck');
        expect(part).not.toContain('every deploy stops');
      }

      // Audited as the key, with nothing of the person.
      const audit = (await auditRepo(s.meta).list({ action: 'desk.intake' })).find((entry) => entry.actorId === keys['intake']!.id);
      expect(audit).toMatchObject({ actorKind: 'api-key', category: 'data' });
      expect(JSON.stringify(audit)).not.toContain('marta');

      // The same event again writes nothing and sends nothing; with other words it is refused.
      const again = await send('intake', sent);
      expect(again.statusCode, again.body).toBe(200);
      expect(answer(again)).toEqual({ ...made, created: false });
      expect(await rows('tickets', `email = 'marta.kovac@lumen.example'`)).toHaveLength(1);
      expect((await s.emails()).filter((one) => one.to === 'marta.kovac@lumen.example')).toEqual([]);
      const reused = await send('intake', { ...sent, body: 'Something else entirely.' });
      expect(said(reused)).toBe('409 DESK_INTAKE_REFUSED');
      expect(reason(reused)).toBe('event');
    });

    it("takes a guest's request as the web form's guest: it waits for its press, and its confirm mail goes again by the same event", async () => {
      const sent = guest();
      const reply = await send('intake', sent);
      expect(reply.statusCode, reply.body).toBe(201);
      expect(answer(reply)).toEqual({ created: true, waitsForConfirm: true, code: null });
      const [ticket] = await rows('tickets', `email = '${sent.email}'`);
      expect(ticket).toMatchObject({ address_state: 'pending', assignee_id: null, customer_id: null });
      expect(ticket!['unconfirmed_until']).not.toBeNull();
      expect(await rows('ticket_clocks', `ticket_id = '${String(ticket!['id'])}'`)).toEqual([]);
      expect(await rows('ticket_notes', `ticket_id = '${String(ticket!['id'])}'`)).toEqual([]);
      expect(await created(ticket!['id'])).toMatchObject({ via: 'intake', proof: 'none' });
      expect((await s.emails()).filter((one) => one.to === sent.email).map((one) => one.templateKey)).toEqual(['desk-confirm']);
      // The first confirm mail went, as a sent mail's job is kept: no longer the one a second is the same mail as.
      await s.meta.db.updateTable('adminium_jobs').set({ status: 'succeeded', dedupeKey: null }).where('dedupeKey', 'like', 'desk-confirm:%').execute();
      // A repeat sends nothing; a repeat that asks for it sends the confirm mail again.
      expect(answer(await send('intake', sent))).toEqual({ created: false, waitsForConfirm: true, code: null });
      expect((await s.emails()).filter((one) => one.to === sent.email)).toEqual([]);
      expect(answer(await send('intake', { ...sent, resend: true }))).toEqual({ created: false, waitsForConfirm: true, code: null });
      expect((await s.emails()).filter((one) => one.to === sent.email).map((one) => one.templateKey)).toEqual(['desk-confirm']);
      expect(await rows('tickets', `email = '${sent.email}'`)).toHaveLength(1);
    });

    it('two sends of one event at once make one request, and both answer it', async () => {
      const sent = signedIn({ email: 'twice@lumen.example' });
      const [one, two] = await Promise.all([send('intake', sent), send('intake', sent)]);
      expect([one!.statusCode, two!.statusCode].sort()).toEqual([200, 201]);
      expect(answer(one!).code).toBe(answer(two!).code);
      expect(await rows('tickets', `email = 'twice@lumen.example'`)).toHaveLength(1);
    });

    it('refuses what it cannot take, and writes nothing', async () => {
      const before = (await rows('tickets')).length;
      const refused = async (payload: unknown, status: string, why: unknown) => {
        const reply = await send('intake', payload);
        expect(said(reply), reply.body).toBe(status);
        if (why !== undefined) expect(reason(reply)).toBe(why);
      };
      await refused(guest({ facts: { account: 'acc_1' } }), '400 DESK_INTAKE_REFUSED', 'facts');
      await refused(signedIn({ email: 'not-an-address' }), '400 DESK_INTAKE_REFUSED', 'address');
      await refused(signedIn({ email: 'one@lumen.example, two@lumen.example' }), '400 DESK_INTAKE_REFUSED', 'address');
      await refused(signedIn({ topicId: '999999' }), '400 DESK_INTAKE_REFUSED', 'topic');
      const [retired] = await rows('topics', `name = 'Retired'`);
      await refused(signedIn({ topicId: String(retired!['id']) }), '400 DESK_INTAKE_REFUSED', 'topic');
      await refused(signedIn({ language: 'xx-XX' }), '422 VALIDATION_FAILED', undefined);
      await refused(signedIn({ facts: { account: 'acc 1; drop' } }), '422 VALIDATION_FAILED', undefined);
      await refused(signedIn({ eventId: 'short' }), '422 VALIDATION_FAILED', undefined);
      // A guest's request needs its confirm mail: with mail off it is not taken. A signed-in one still is.
      await s.mailOff(async () => {
        await refused(guest(), '409 DESK_INTAKE_REFUSED', 'mail');
        expect((await send('intake', signedIn({ email: 'mail.off@lumen.example' }))).statusCode).toBe(201);
      });
      // No customer side at all: nothing could ever be confirmed or opened.
      const live = await s.meta.db.selectFrom('adminium_public_keys').select(['id']).where('side', '=', 'customer').execute();
      await s.meta.db.updateTable('adminium_public_keys').set({ revokedAt: Date.now() }).where('side', '=', 'customer').execute();
      try {
        await refused(signedIn(), '409 DESK_INTAKE_REFUSED', 'mail');
        await refused(guest(), '409 DESK_INTAKE_REFUSED', 'mail');
        expect((await s.app.inject({ method: 'GET', url: url(), headers: { authorization: `Bearer ${keys['intake']!.key}` } })).json()).toEqual({ data: { signedIn: false, guest: false } });
      } finally {
        await s.meta.db.updateTable('adminium_public_keys').set({ revokedAt: null }).where('id', 'in', live.map((row) => row.id)).execute();
      }
      // An active topic the public form does not offer is the caller's to name.
      const [expert] = await rows('topics', `name = 'Expert help'`);
      expect((await send('intake', signedIn({ email: 'topic@lumen.example', topicId: String(expert!['id']) }))).statusCode).toBe(201);
      expect((await rows('tickets')).length).toBe(before + 2);
    });

    it('lets only a key with the right through, and says so apart from an engine that has no door', async () => {
      expect(said(await s.app.inject({ method: 'POST', url: url(), payload: signedIn() }))).toBe('401 UNAUTHENTICATED');
      const session = await s.app.inject({ method: 'GET', url: url(), headers: { cookie: s.cookie['owner']! } });
      expect(said(session)).toBe('403 FORBIDDEN');
      expect(reason(session)).toBe('DESK_INTAKE_KEY_ONLY');
      const superKey = await send('super', signedIn());
      expect(said(superKey)).toBe('403 FORBIDDEN');
      expect(reason(superKey)).toBe('DESK_INTAKE_SUPER_ADMIN');
      // The intake right and nothing else: a key that holds more is refused, one that holds nothing finds no desk.
      for (const key of ['assign', 'wide']) {
        const wide = await send(key, signedIn());
        expect(said(wide)).toBe('403 FORBIDDEN');
        expect(reason(wide)).toBe('DESK_INTAKE_KEY_TOO_WIDE');
      }
      expect(said(await send('none', signedIn()))).toBe('404 DESK_INTAKE_NOT_HERE');
      expect(said(await send('intake', signedIn(), url(s.t('teams'))))).toBe('404 DESK_INTAKE_NOT_HERE');
      expect(said(await send('intake', signedIn(), `/api/v1/desk/conn_nowhere/${encodeURIComponent(s.t('tickets'))}/requests`))).toBe('404 DESK_INTAKE_NOT_HERE');
      // The key reads nothing of the desk.
      const headers = { authorization: `Bearer ${keys['intake']!.key}` };
      const queue = await s.app.inject({ method: 'GET', url: `/api/v1/desk/${s.connectionId}/${encodeURIComponent(s.t('tickets'))}/queue`, headers });
      expect([401, 403]).toContain(queue.statusCode);
      const rowsRead = await s.app.inject({ method: 'GET', url: `/api/v1/data/${s.connectionId}/${encodeURIComponent(s.t('tickets'))}`, headers });
      expect([403, 404]).toContain(rowsRead.statusCode);
      // The start-up check: both kinds are taken now.
      const ready = await s.app.inject({ method: 'GET', url: url(), headers });
      expect(ready.statusCode, ready.body).toBe(200);
      expect(ready.json()).toEqual({ data: { signedIn: true, guest: true } });
    });

    it('holds a mailbox to a few signed-in requests a day, and a key to its day and its hour', async () => {
      // One mailbox however it is spelled: the plus part and the case are the same person.
      for (let n = 0; n < DESK_TRUSTED_PER_ADDRESS_DAY; n += 1) expect((await send('intake', signedIn({ email: `Rui+${String(n)}@Lumen.example` }))).statusCode).toBe(201);
      const over = await send('intake', signedIn({ email: 'rui@lumen.example' }));
      expect(said(over)).toBe('429 DESK_INTAKE_REFUSED');
      expect(reason(over)).toBe('address');
      expect(await rows('tickets', `email = 'rui@lumen.example'`)).toEqual([]);

      // A key's day: its marks are counted where every instance reads them.
      const portal = (await s.meta.db.selectFrom('adminium_public_keys').select(['id']).where('side', '=', 'customer').executeTakeFirstOrThrow()).id;
      const challenges = publicChallengesRepo(s.meta);
      for (let n = 0; n < DESK_TRUSTED_PER_KEY_DAY; n += 1) {
        await challenges.create({ keyId: portal, ref: 'desk-intake', destinationHash: '-', codeHash: '-', expiresAt: Date.now(), sessionId: null, purpose: DESK_TRUSTED_PURPOSE, subject: trustedKeySubject(keys['daily']!.id) });
      }
      const day = await send('daily', guest());
      expect(said(day)).toBe('429 DESK_INTAKE_REFUSED');
      expect(reason(day)).toBe('key');
      // Another key's day is its own.
      expect((await send('intake', guest())).statusCode).toBe(201);

      // The hour's bucket, by key: what it refuses is refused before it is read.
      for (let n = 0; n < 120; n += 1) await send('bucket', { eventId: 'short' });
      expect((await send('bucket', guest())).statusCode).toBe(429);
      expect((await send('intake', guest())).statusCode).toBe(201);
    });

    it('counts an event once, however often it is sent and however many at once', async () => {
      const first = signedIn({ email: 'sol@lumen.example' });
      for (let n = 0; n < 5; n += 1) expect((await send('intake', first)).statusCode).toBe(n === 0 ? 201 : 200);
      const second = signedIn({ email: 'sol@lumen.example' });
      const twice = await Promise.all([send('intake', second), send('intake', second)]);
      expect(twice.map((one) => one.statusCode).sort()).toEqual([200, 201]);
      // Two events counted of three: a third is taken, a fourth is past the day's number.
      expect((await send('intake', signedIn({ email: 'sol@lumen.example' }))).statusCode).toBe(201);
      const fourth = signedIn({ email: 'sol@lumen.example' });
      expect(said(await send('intake', fourth))).toBe('429 DESK_INTAKE_REFUSED');
      // A refused event is refused again when it is sent again: its refusal left no mark it could slip past.
      expect(said(await send('intake', fourth))).toBe('429 DESK_INTAKE_REFUSED');
      expect(await rows('tickets', `email = 'sol@lumen.example'`)).toHaveLength(3);
    });

    it('counts one mailbox however its domain is spelled, and refuses a character nobody sees', async () => {
      for (const email of ['x@bücher.de', 'x@xn--bcher-kva.de', 'X@BÜCHER.de']) expect((await send('intake', signedIn({ email }))).statusCode).toBe(201);
      expect(reason(await send('intake', signedIn({ email: 'x@xn--bcher-kva.de' })))).toBe('address');
      // One address on the tickets, as the DNS spells it.
      expect(await rows('tickets', `email = 'x@xn--bcher-kva.de'`)).toHaveLength(3);
      for (const email of ['x@a.example\u200b', 'x\u200d@a.example', 'x@a.exa\u202emple']) {
        const refused = await send('intake', signedIn({ email }));
        expect(said(refused), email).toBe('400 DESK_INTAKE_REFUSED');
        expect(reason(refused)).toBe('address');
      }
    });

    it('answers an honest retry after its request was merged away or is gone: written, with no code', async () => {
      const first = signedIn({ email: 'moved@lumen.example' });
      const second = signedIn({ email: 'moved@lumen.example' });
      const a = await ticketOf(answer(await send('intake', first)).code!);
      const b = await ticketOf(answer(await send('intake', second)).code!);
      // One after them, so a key SQLite would hand out again is never B's.
      expect((await send('intake', signedIn({ email: 'after@lumen.example' }))).statusCode).toBe(201);
      // A merges into B, as the desk's merge moves rows: the message goes, and keeps where it came from.
      await db.updateTable(real('ticket_messages') as never).set({ ticket_id: String(b['id']), merged_from: String(a['id']) } as never).where('ticket_id' as never, '=', String(a['id']) as never).execute();
      await db.updateTable(real('tickets') as never).set({ merged_into: String(b['id']) } as never).where('id' as never, '=', a['id'] as never).execute();
      const merged = await send('intake', first);
      expect(merged.statusCode, merged.body).toBe(200);
      expect(answer(merged)).toEqual({ created: false, waitsForConfirm: false, code: null });
      // B's own retry still answers B.
      expect(answer(await send('intake', second))).toEqual({ created: false, waitsForConfirm: false, code: b['code'] });
      // B gone: its retry is answered all the same, never with an error.
      await db.deleteFrom(real('tickets') as never).where('id' as never, '=', b['id'] as never).execute();
      for (const sent of [first, second]) {
        const gone = await send('intake', sent);
        expect(gone.statusCode, gone.body).toBe(200);
        expect(answer(gone)).toEqual({ created: false, waitsForConfirm: false, code: null });
      }
    });

    it("an erase of the person takes their facts with their words: no account id is left on the ticket", async () => {
      const sent = signedIn({ email: 'bram@example.net', name: 'Bram de Vries', facts: { account: 'acc_ERASEME01', plan: 'Team', deployments: 12 } });
      const reply = await send('intake', sent);
      expect(reply.statusCode, reply.body).toBe(201);
      const ticket = await ticketOf(answer(reply).code!);
      const erased = await s.send('owner', 'POST', '/api/v1/privacy/erase', { address: 'bram@example.net', confirm: 'bram@example.net' });
      expect(erased.statusCode, erased.body).toBe(200);
      const [note] = await rows('ticket_notes', `ticket_id = '${String(ticket['id'])}'`);
      expect(note).toMatchObject({ body: MARKER, address: null, address_key: null });
      const left = JSON.stringify([await rows('tickets', `id = ${String(ticket['id'])}`), await rows('ticket_notes', `ticket_id = '${String(ticket['id'])}'`), await rows('ticket_messages', `ticket_id = '${String(ticket['id'])}'`)]);
      expect(left).not.toContain('acc_ERASEME01');
      expect(left).not.toContain('bram@example.net');
      // No digest of their words is left on its history either: the same event again is told it was another.
      expect((await created(ticket['id']))['digest']).toBeNull();
      const again = await send('intake', sent);
      expect(said(again)).toBe('409 DESK_INTAKE_REFUSED');
      expect(reason(again)).toBe('event');
    });

    it("writes a key's last use at most once a minute, from one look-up", async () => {
      const at = Date.now() - 30_000;
      await s.meta.db.updateTable('adminium_api_keys').set({ lastUsedAt: at }).where('id', '=', keys['intake']!.id).execute();
      await s.app.inject({ method: 'GET', url: url(), headers: { authorization: `Bearer ${keys['intake']!.key}` } });
      expect((await apiKeysRepo(s.meta).findById(keys['intake']!.id))?.lastUsedAt).toBe(at);
    });
  });
}
