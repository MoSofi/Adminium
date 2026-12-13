// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A WEBSITE CHAT AND A SUPPORT DESK, ON THE REAL SERVER: a live chat add-on
 * attached to a help desk app, on SQLite, Postgres and MySQL.
 *
 *  - the apps a chat may become a row of: the desk takes chats as tickets,
 *    chosen, with its active topics; the subject offered is the chat's first
 *    words;
 *  - "Make a ticket" and "Add to a ticket": only for an active agent of the
 *    desk whose account is here, who reads its tickets; the desk makes it
 *    (source chat, nobody's customer, the address not confirmed, theirs to
 *    answer, no clock); the chat's lines are kept on it, staff-only, never a
 *    system line, and later lines follow; the chat is linked, once;
 *  - its replies are never mailed while the ticket's address is unconfirmed;
 *  - the link as it stands: here, or not readable;
 *  - "Add to a ticket": the search finds open tickets the person reaches,
 *    a personal column only for someone who reads it; the ticket's customer
 *    and address stay; a closed ticket is refused;
 *  - close with "We've passed this to our support team": the visitor reads it;
 *  - hand-over: only to a colleague who may answer it, with a staff-only line;
 *  - the inbox read on the server: its order, its counts, its pages, and a
 *    search that never matches what a mask hides;
 *  - a question left outside hours becomes a ticket of the desk;
 *  - the keeping sweep copies a linked chat's missing lines before it goes.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { permissionsRepo, rolesRepo, settingsRepo, usersRepo } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { chatAddOn } from '../../../packages/manifest/test/chat-fixture.js';
import { deskManifest } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import { recordDeciderTrust } from '../src/add-ons/decider-trust.js';
import type { ChatAnswerer } from '../src/chat/answering.js';
import type { LiveChat } from '../src/chat/catalog.js';
import { sweepChatTranscripts } from '../src/chat/transcripts.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { solveProof } from '../src/public-api/proof.js';
import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const HOST = 'chat.hearth.example';
const ORIGIN = `https://${HOST}`;
const ALL_DAY = { sun: [['00:00', '24:00']], mon: [['00:00', '24:00']], tue: [['00:00', '24:00']], wed: [['00:00', '24:00']], thu: [['00:00', '24:00']], fri: [['00:00', '24:00']], sat: [['00:00', '24:00']] };

/** Waits for a condition, at most five seconds. */
async function eventually(check: () => Promise<boolean>): Promise<void> {
  const until = Date.now() + 5000;
  while (!(await check())) {
    if (Date.now() > until) throw new Error('waited five seconds for a condition that never held');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

describe.each(LEGS)('a website chat and a support desk — %s', (dialect, available) => {
  let h: Harness;
  let composed: ComposedServer;
  let root: string;
  let db: Kysely<SourceDatabase>;
  const tables: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  let seq = 0;
  let signIns = 0;
  let topic = '';
  const answerer: ChatAnswerer = { pick: async () => ({ kind: 'hand-over', outcome: 'hand-over' }) };

  const table = (app: string, ref: string) => tables[`${app}:${ref}`]!;
  const rows = (statement: string) => h.rows(statement) as Promise<Doc[]>;
  const insert = async (ref: string, values: Doc): Promise<string> => {
    const name = table('helpdesk', ref);
    if (dialect === 'mysql') return String((await db.insertInto(name as never).values(values as never).executeTakeFirstOrThrow()).insertId);
    return String(((await db.insertInto(name as never).values(values as never).returning('id' as never).executeTakeFirstOrThrow()) as { id: unknown }).id);
  };
  const nextIp = () => {
    seq += 1;
    return `198.51.${String(Math.floor(seq / 200))}.${String(seq % 200)}`;
  };
  const door = (method: 'GET' | 'POST', url: string, opts: { payload?: unknown; headers?: Record<string, string>; ip?: string } = {}) =>
    composed.app.inject({ method, url, remoteAddress: opts.ip ?? '203.0.113.50', headers: { host: HOST, origin: ORIGIN, ...(opts.headers ?? {}) }, ...(opts.payload === undefined ? {} : { payload: opts.payload as Doc }) });
  const as = (who: string, method: 'GET' | 'POST', url: string, payload?: unknown) => composed.app.inject({ method, url, headers: { cookie: cookies[who]! }, ...(payload === undefined ? {} : { payload: payload as Doc }) });
  const act = (who: string, id: string, what: string, payload: unknown = {}) => as(who, 'POST', `/api/v1/chat/live-chat/conversations/${id}/${what}`, payload);
  const proof = async (): Promise<string> => {
    const challenge = (await door('POST', '/x/chat/api/live-chat/challenge', { payload: {} })).json() as Doc;
    return `${challenge.id as string}.${solveProof(challenge.salt as string, challenge.difficulty as number)}`;
  };
  const started = async (body: string): Promise<{ token: string; cursor: string; id: string }> => {
    const answer = await door('POST', '/x/chat/api/live-chat/start', { payload: { language: 'en-US', body }, headers: { 'x-adminium-proof': await proof() }, ip: nextIp() });
    expect(answer.statusCode, answer.body).toBe(200);
    const doc = answer.json() as Doc;
    const id = String((await rows(`SELECT MAX(id) AS id FROM ${table('live-chat', 'conversations')}`))[0]!['id']);
    return { token: doc.token as string, cursor: doc.cursor as string, id };
  };
  const details = (token: string, name: string, email: string) => door('POST', '/x/chat/api/live-chat/details', { payload: { token, name, email } });
  const visitorSays = (token: string, body: string) => door('POST', '/x/chat/api/live-chat/messages', { payload: { token, body } });
  const poll = (token: string, after = '0') => door('GET', `/x/chat/api/live-chat/messages?after=${after}`, { headers: { 'x-adminium-chat': token } });
  const chatOf = async (): Promise<LiveChat> => (await composed.chat.catalog.forStaff('live-chat'))!;
  const conversation = async (id: string) => (await rows(`SELECT * FROM ${table('live-chat', 'conversations')} WHERE id = ${id}`))[0]!;
  const ticket = async (id: string) => (await rows(`SELECT * FROM ${table('helpdesk', 'tickets')} WHERE id = ${id}`))[0]!;
  const lines = async (ticketId: string) => rows(`SELECT * FROM ${table('helpdesk', 'ticket_chat_lines')} WHERE ticket_id = '${ticketId}' ORDER BY id`);

  async function person(key: string, name: string, grants: string[]): Promise<void> {
    const user = await usersRepo(h.meta).create({ email: `${key}@hearth.example`, name, passwordHash: await adminPasswordHash() });
    ids[key] = user.id;
    const role = await rolesRepo(h.meta).create({ slug: `desk-chat-${key}`, name: `Desk chat ${key}` });
    for (const row of matrixRowsFromGrants(grants).rows) await permissionsRepo(h.meta).grant(role.id, row.resourceKind, row.resourceRef, row.actions as never);
    await rolesRepo(h.meta).assignToUser(user.id, role.id);
    signIns += 1;
    const res = await composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.8.${String(Math.floor(signIns / 250))}.${String(signIns % 250)}`, payload: { email: `${key}@hearth.example`, password: ADMIN_PASSWORD } });
    expect(res.statusCode, res.body).toBe(200);
    cookies[key] = sessionCookie(res.headers['set-cookie']);
  }

  /** A chat made into a ticket by Avery: the conversation, and the ticket's key. */
  async function madeTicket(first: string, subject = first): Promise<{ chat: { token: string; cursor: string; id: string }; ticketId: string }> {
    const chat = await started(first);
    await details(chat.token, 'Marta Kovac', 'marta@lumen.example');
    expect((await act('avery', chat.id, 'reply', { body: 'Let me look into it.' })).statusCode).toBe(200);
    const made = await act('avery', chat.id, 'ticket', { subject, topicId: topic });
    expect(made.statusCode, made.body).toBe(200);
    return { chat, ticketId: (made.json() as Doc).data.ticket.ticketId as string };
  }

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(deskManifest());
    expect((await h.install('helpdesk', '0.1.0')).statusCode).toBe(200);
    await h.stageAddOn(chatAddOn(), { bundled: true });
    expect((await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'live-chat', version: '1.0.0', attachTo: ['helpdesk'] } })).statusCode).toBe(200);
    await recordDeciderTrust(h.meta, { key: 'live-chat', version: '1.0.0', integrity: (await h.addOnStore.verifyTree('live-chat', '1.0.0')).integrity });
    for (const record of await h.meta.db.selectFrom('adminium_app_tables').select(['appKey', 'ref', 'tableName']).execute()) tables[`${record.appKey}:${record.ref}`] = record.tableName;

    db = (await h.manager.data(h.connectionId)).db as Kysely<SourceDatabase>;
    const settingsTable = table('live-chat', 'chat_settings');
    if (Number((await rows(`SELECT COUNT(*) AS n FROM ${settingsTable}`))[0]!['n']) === 0) await db.insertInto(settingsTable as never).values({ theme: 'light' } as never).execute();
    await db.updateTable(settingsTable as never).set({ hours: JSON.stringify(ALL_DAY) } as never).execute();

    const settings = settingsRepo(h.meta);
    await settings.set('system.publicOrigin', ORIGIN, { updatedBy: null });
    await settings.set('privacy.businessName', 'Hearth Kettles Ltd', { updatedBy: null });
    await settings.set('privacy.noticeUrl', 'https://www.hearth.example/privacy', { updatedBy: null });

    root = await mkdtemp(join(tmpdir(), 'chat-tickets-'));
    await mkdir(join(root, 'dist', 'x'), { recursive: true });
    await writeFile(join(root, 'dist', 'index.html'), '<!doctype html><html><body></body></html>');
    await writeFile(join(root, 'dist', 'x', 'index.html'), '<!doctype html><html><body><noscript>x</noscript></body></html>');
    const runService = createRunService({ meta: h.meta });
    composed = await composeServer({
      env: makeEnv({ ADMINIUM_DATA_DIR: h.dataDir, HOST: '127.0.0.1', ADMINIUM_SECRET: TEST_SECRET }),
      metaStore: { meta: h.meta, url: 'sqlite::memory:', engine: 'sqlite', source: 'embedded', close: async () => Promise.resolve() },
      manager: h.manager,
      runService,
      applyService: createApplyService({ meta: h.meta, runService }),
      allowed: null,
      staticRoot: join(root, 'dist'),
      logger: false,
      telemetry: false,
      chatSeams: { ai: async () => ({ usable: false, service: null }), answerer },
    });
    await composed.app.ready();
    await composed.addOnsLoaded;
    await composed.jobs.worker.stop();
    composed.jobs.scheduler.stop();

    const conn = h.connectionId;
    const live = await chatOf();
    const idOf = (app: string, ref: string) => live.view.table(table(app, ref)).id;
    const t = (app: string, ref: string, ...actions: string[]) => actions.map((action) => `table:${conn}:${idOf(app, ref)}:${action}`);
    const answer = [...t('live-chat', 'conversations', 'read', 'update'), ...t('live-chat', 'messages', 'read')];
    await person('avery', 'Avery Stone', [...answer, ...t('live-chat', 'conversations', 'read_pii'), ...t('live-chat', 'messages', 'read_pii'), ...t('helpdesk', 'tickets', 'read', 'read_pii'), ...t('helpdesk', 'ticket_messages', 'read', 'read_pii')]);
    await person('sam', 'Sam Okafor', [...answer, ...t('helpdesk', 'tickets', 'read')]);
    await person('vic', 'Vic Reader', [...t('live-chat', 'conversations', 'read'), ...t('live-chat', 'messages', 'read')]);
    await person('nora', 'Nora Field', [...answer]);
    await person('rita', 'Rita Reads', [...answer, ...t('helpdesk', 'tickets', 'read')]);
    await person('ines', 'Ines Former', [...answer, ...t('helpdesk', 'tickets', 'read')]);
    await person('sue', 'Sue Away', [...answer, ...t('helpdesk', 'tickets', 'read')]);

    const team = await insert('teams', { name: 'Kettles' });
    const agent = await insert('agents', { user_id: ids['avery'], name: 'Avery', active: 1 });
    await insert('team_members', { team_id: team, agent_id: agent });
    // A lead of the desk, who merges: an agent of the team with the merge right.
    await person('lee', 'Lee Lead', [...answer, ...t('helpdesk', 'tickets', 'read', 'read_pii'), ...t('helpdesk', 'ticket_messages', 'read', 'read_pii'), 'desk:helpdesk:merge']);
    await insert('team_members', { team_id: team, agent_id: await insert('agents', { user_id: ids['lee'], name: 'Lee', active: 1 }) });
    await insert('agents', { user_id: ids['sam'], name: 'Sam', active: 1 });
    await insert('agents', { user_id: ids['ines'], name: 'Ines', active: 0 });
    await insert('agents', { user_id: ids['sue'], name: 'Sue', active: 1 });
    // An agent who reads only the normal-priority tickets.
    await person('tara', 'Tara Normal', [...answer]);
    const normal = await rolesRepo(h.meta).create({ slug: 'desk-chat-tara-tickets', name: 'Normal tickets' });
    await permissionsRepo(h.meta).grant(normal.id, 'table', `${conn}/${idOf('helpdesk', 'tickets')}`, { read: true, create: false, update: false, delete: false, export: false, import: false, rowLimit: { read: { reach: 'all', while: { column: 'priority', in: ['normal'] } } } } as never);
    await rolesRepo(h.meta).assignToUser(ids['tara']!, normal.id);
    await insert('agents', { user_id: ids['tara'], name: 'Tara', active: 1 });
    await insert('inboxes', { name: 'Help', address: 'help@hearth.example', team_id: team, priority: 'normal' });
    await insert('desk_settings', { per_person: 1, web_form_on: 1, reopen_days: 7, unconfirmed_days: 14 });
    for (const priority of ['normal', 'urgent']) await insert('sla_targets', { priority, first_min: 60, next_min: 120, resolution_min: 480 });
    topic = await insert('topics', { kind: 'question' });
  }, 300_000);

  afterAll(async () => {
    if (!available) return;
    await composed?.app.close();
    await h?.close();
    if (root !== undefined) await rm(root, { recursive: true, force: true });
  });

  it.skipIf(!available)('the apps a chat may become a row of: the desk, as tickets, chosen, with its active topics and the chat’s first words', async () => {
    const chat = await started('The kettle lid is loose and it leaks when I pour');
    const read = await as('avery', 'GET', `/api/v1/chat/live-chat/targets?conversation=${chat.id}`);
    expect(read.statusCode, read.body).toBe(200);
    const data = (read.json() as Doc).data;
    expect(data.subject).toBe('The kettle lid is loose and it leaks when I pour');
    expect(data.targets).toEqual([expect.objectContaining({ app: 'helpdesk', appName: 'Help desk', kind: 'ticket', chosen: true, canMake: true, canAdd: true, topics: [{ id: topic, name: '', teamId: null }] })]);
    // A desk's tickets change only through its door: whoever works them makes and adds; one who does not, neither.
    const nora = ((await as('nora', 'GET', '/api/v1/chat/live-chat/targets')).json() as Doc).data;
    expect(nora.targets[0]).toMatchObject({ canMake: false, canAdd: false });
    expect((await as('vic', 'GET', '/api/v1/chat/live-chat/targets')).statusCode).toBe(200);
  });

  it.skipIf(!available)('only an active agent of the desk makes a ticket or adds a chat to one: reading tickets is not enough', async () => {
    const { ticketId } = await madeTicket('The base of my kettle sparks');
    const chat = await started('The handle came off');
    for (const who of ['rita', 'ines']) {
      const targets = ((await as(who, 'GET', '/api/v1/chat/live-chat/targets')).json() as Doc).data;
      expect(targets.targets[0], who).toMatchObject({ canMake: false, canAdd: false });
      for (const [what, payload] of [['ticket', { subject: 'Handle came off' }], ['add', { ticketId }]] as const) {
        const refused = await act(who, chat.id, what, payload);
        expect([refused.statusCode, (refused.json() as Doc).error?.code], `${who} ${what}`).toEqual([403, 'DESK_NOT_AGENT']);
      }
    }
    expect((await conversation(chat.id))['became_key']).toBeNull();
    // An agent whose account is suspended works at the desk no more, as the next-person pick reads it.
    const live = await chatOf();
    const desk = (await composed.chat.tickets!.chosen(live)).chosen as Extract<Awaited<ReturnType<NonNullable<typeof composed.chat.tickets>['chosen']>>['chosen'], { kind: 'ticket' }>;
    expect(await composed.chat.tickets!.agent(desk, ids['sue']!)).toBe(true);
    await usersRepo(h.meta).updateStatus(ids['sue']!, 'suspended');
    expect(await composed.chat.tickets!.agent(desk, ids['sue']!)).toBe(false);
    expect(await composed.chat.tickets!.agent(desk, ids['avery']!)).toBe(true);
  });

  it.skipIf(!available)('make a ticket: the desk makes it, nobody’s customer and unconfirmed, the maker’s; the lines are kept, staff-only; linked once', async () => {
    const chat = await started('My kettle will not switch off');
    await details(chat.token, 'Marta Kovac', 'marta@lumen.example');
    expect((await act('nora', chat.id, 'ticket', { subject: 'Kettle will not switch off' })).statusCode).toBe(403);
    expect((await act('vic', chat.id, 'ticket', { subject: 'Kettle will not switch off' })).statusCode).toBe(403);
    expect((await act('avery', chat.id, 'reply', { body: 'Sorry to hear that. Which model is it?' })).statusCode).toBe(200);
    expect((await act('avery', chat.id, 'ticket', { subject: '   ' })).statusCode).toBe(422);
    expect((await act('avery', chat.id, 'ticket', { subject: 'Kettle', topicId: '999999' })).statusCode).toBe(422);
    const made = await act('avery', chat.id, 'ticket', { subject: 'Kettle will not switch off', topicId: topic });
    expect(made.statusCode, made.body).toBe(200);
    const data = (made.json() as Doc).data;
    expect(data.ticket).toMatchObject({ lines: 2, connectionId: h.connectionId });
    const stored = await ticket(data.ticket.ticketId as string);
    expect(stored).toMatchObject({ subject: 'Kettle will not switch off', source: 'chat', address_state: 'unverified', email: 'marta@lumen.example', name: 'Marta Kovac', customer_id: null });
    expect(String(stored['topic_id'])).toBe(topic);
    expect(stored['assignee_id']).not.toBeNull();
    const kept = await lines(data.ticket.ticketId as string);
    expect(kept.map((row) => [row['side'], row['body']])).toEqual([
      ['visitor', 'My kettle will not switch off'],
      ['agent', 'Sorry to hear that. Which model is it?'],
    ]);
    // No public message: the chat's lines are never mailed, nor read in a portal.
    expect(await rows(`SELECT * FROM ${table('helpdesk', 'ticket_messages')} WHERE ticket_id = '${String(data.ticket.ticketId)}'`)).toEqual([]);
    const linked = await conversation(chat.id);
    expect(linked['became_key']).toBe(String(data.ticket.ticketId));
    // The visitor never reads the "ticket" line.
    const seen = ((await poll(chat.token, chat.cursor)).json() as Doc).messages as Doc[];
    expect(seen.map((one) => one.event ?? one.kind)).not.toContain('ticket');
    // Twice: the first link stands.
    const again = await act('avery', chat.id, 'ticket', { subject: 'Again' });
    expect(again.statusCode).toBe(409);
    expect((again.json() as Doc).error.details).toMatchObject({ reason: 'already', became: { key: String(data.ticket.ticketId) } });
    // A later line follows onto the ticket.
    expect((await visitorSays(chat.token, 'It is the Hearth 2000.')).statusCode).toBe(200);
    await eventually(async () => (await lines(data.ticket.ticketId as string)).length === 3);
    expect((await lines(data.ticket.ticketId as string))[2]).toMatchObject({ side: 'visitor', body: 'It is the Hearth 2000.' });
  });

  it.skipIf(!available)('a reply on a chat linked to an unconfirmed ticket is never mailed; the link reads as it stands', async () => {
    const { chat, ticketId } = await madeTicket('Where is my order?');
    await composed.chat.store.update(await chatOf(), chat.id, { lastVisitorAt: Date.now() - 10 * 60_000 });
    const replied = await act('avery', chat.id, 'reply', { body: 'It ships tomorrow.' });
    expect(replied.statusCode, replied.body).toBe(200);
    expect((replied.json() as Doc).data).toMatchObject({ presence: 'left', mailed: false, reason: 'unconfirmed' });
    const presence = (await as('avery', 'GET', `/api/v1/chat/live-chat/conversations/${chat.id}/presence`)).json() as Doc;
    expect(presence.data.mail).toMatchObject({ ready: false, reason: 'unconfirmed' });
    // The reply's line is copied onto the ticket after it stands, never awaited by the reply.
    await eventually(async () => (await lines(ticketId)).length === 3);
    const link = (await as('avery', 'GET', `/api/v1/chat/live-chat/conversations/${chat.id}/link`)).json() as Doc;
    expect(link.data.link).toMatchObject({ state: 'here', ticketId, addressState: 'unverified', mergedFrom: null, lines: 3 });
    expect(((await as('vic', 'GET', `/api/v1/chat/live-chat/conversations/${chat.id}/link`)).json() as Doc).data.link).toEqual({ state: 'no-access' });
    const none = await started('Just looking');
    expect(((await as('avery', 'GET', `/api/v1/chat/live-chat/conversations/${none.id}/link`)).json() as Doc).data.link).toBeNull();
  });

  it.skipIf(!available)('add to a ticket: found by what was typed, a personal column only for its reader; the ticket’s customer and address stay', async () => {
    const { ticketId } = await madeTicket('The spout drips', 'Dripping spout on a Hearth 2000');
    await db.updateTable(table('helpdesk', 'tickets') as never).set({ email: 'owner@lumen.example', state: 'open' } as never).where('id' as never, '=', ticketId as never).execute();
    const chat = await started('Hi again, about the spout');
    await details(chat.token, 'Marta K', 'marta@lumen.example');
    const nothing = (await as('avery', 'GET', `/api/v1/chat/live-chat/tickets?q=x&conversation=${chat.id}`)).json() as Doc;
    expect(nothing.data.candidates).toEqual([]);
    const found = (await as('avery', 'GET', `/api/v1/chat/live-chat/tickets?q=spout&conversation=${chat.id}`)).json() as Doc;
    expect(found.data.candidates).toEqual([expect.objectContaining({ ticketId, subject: 'Dripping spout on a Hearth 2000', email: 'owner@lumen.example', sameAddress: false })]);
    // By address: only for one who reads it.
    expect(((await as('avery', 'GET', '/api/v1/chat/live-chat/tickets?q=owner@lumen')).json() as Doc).data.candidates).toHaveLength(1);
    expect(((await as('sam', 'GET', '/api/v1/chat/live-chat/tickets?q=owner@lumen')).json() as Doc).data.candidates).toEqual([]);
    expect(((await as('sam', 'GET', '/api/v1/chat/live-chat/tickets?q=spout')).json() as Doc).data.candidates[0]).toMatchObject({ email: null, sameAddress: false });
    expect((await as('nora', 'GET', '/api/v1/chat/live-chat/tickets?q=spout')).statusCode).toBe(403);

    expect((await act('nora', chat.id, 'add', { ticketId })).statusCode).toBe(403);
    const added = await act('sam', chat.id, 'add', { ticketId });
    expect(added.statusCode, added.body).toBe(200);
    expect((added.json() as Doc).data.ticket).toMatchObject({ ticketId, lines: 1 });
    expect(await ticket(ticketId)).toMatchObject({ email: 'owner@lumen.example', customer_id: null });
    expect((await lines(ticketId)).map((row) => row['body'])).toContain('Hi again, about the spout');
    // Each line keeps whose chat it was: the visitor's address, never the ticket's; its key names the chat add-on.
    const added_ = (await lines(ticketId)).find((row) => row['body'] === 'Hi again, about the spout')!;
    expect(added_['address']).toBe('marta@lumen.example');
    expect(String(added_['chat_message_id'])).toMatch(new RegExp(`^live-chat:${chat.id}:\\d+$`));
    const history = await rows(`SELECT * FROM ${table('helpdesk', 'ticket_events')} WHERE ticket_id = '${ticketId}' AND kind = 'chat'`);
    expect(history).toHaveLength(2);
    // A closed ticket takes no chat.
    await db.updateTable(table('helpdesk', 'tickets') as never).set({ state: 'closed' } as never).where('id' as never, '=', ticketId as never).execute();
    const later = await started('And one more thing');
    const refused = await act('sam', later.id, 'add', { ticketId });
    expect(refused.statusCode).toBe(409);
    expect((refused.json() as Doc).error.details.reason).toBe('not-open');
    expect((await conversation(later.id))['became_key']).toBeNull();
  });

  it.skipIf(!available)('close, passed on: the visitor reads it; whatever the ticket is missing is copied', async () => {
    const { chat, ticketId } = await madeTicket('The base sparks');
    const closed = await act('avery', chat.id, 'close', { passedOn: true });
    expect(closed.statusCode, closed.body).toBe(200);
    const seen = ((await poll(chat.token, chat.cursor)).json() as Doc).messages as Doc[];
    expect(seen.map((one) => one.event).filter(Boolean)).toEqual(expect.arrayContaining(['passed-on', 'closed']));
    expect((await lines(ticketId)).every((row) => row['side'] !== 'system')).toBe(true);
    // Passed on means nothing on a chat no ticket was made of: closed alone.
    const plain = await started('Thanks, bye');
    expect((await act('avery', plain.id, 'close', { passedOn: true })).statusCode).toBe(200);
    const plainSeen = ((await poll(plain.token, plain.cursor)).json() as Doc).messages as Doc[];
    expect(plainSeen.map((one) => one.event)).not.toContain('passed-on');
  });

  it.skipIf(!available)('hand over: only to a colleague who may answer it, with a line staff alone read', async () => {
    const chat = await started('Can someone else help?');
    const people = (await as('avery', 'GET', `/api/v1/chat/live-chat/conversations/${chat.id}/people`)).json() as Doc;
    expect(people.data.people.map((one: Doc) => one.name)).toEqual(expect.arrayContaining(['Sam Okafor', 'Nora Field']));
    expect(people.data.people.map((one: Doc) => one.name)).not.toContain('Avery Stone');
    expect(people.data.people.map((one: Doc) => one.name)).not.toContain('Vic Reader');
    const refused = await act('avery', chat.id, 'hand', { to: ids['vic'] });
    expect(refused.statusCode).toBe(409);
    expect((refused.json() as Doc).error.details.reason).toBe('not-a-colleague');
    const handed = await act('avery', chat.id, 'hand', { to: ids['sam'] });
    expect(handed.statusCode, handed.body).toBe(200);
    expect((handed.json() as Doc).data).toMatchObject({ state: 'open', takenBy: { id: ids['sam'] } });
    const line = (await rows(`SELECT * FROM ${table('live-chat', 'messages')} WHERE conversation_id = ${chat.id} AND event = 'handed'`))[0]!;
    expect(line).toMatchObject({ kind: 'system', author_id: ids['avery'], answer_ref: ids['sam'] });
    const seen = ((await poll(chat.token, chat.cursor)).json() as Doc).messages as Doc[];
    expect(seen.map((one) => one.event)).not.toContain('handed');
    expect((await act('vic', chat.id, 'hand', { to: ids['sam'] })).statusCode).toBe(403);
  });

  it.skipIf(!available)('the inbox on the server: its order and counts, a page at a time, a search that never matches a mask', async () => {
    const first = await started('Inbox one: descaling');
    await details(first.token, 'Zelda Quill', 'zelda@quill.example');
    const second = await started('Inbox two: warranty');
    const page = await as('avery', 'GET', '/api/v1/chat/live-chat/inbox?filter=all&pageSize=1');
    expect(page.statusCode, page.body).toBe(200);
    const data = (page.json() as Doc).data;
    expect(data.ids).toEqual([second.id]);
    expect(data.hasMore).toBe(true);
    expect(data.counts.all).toBeGreaterThanOrEqual(2);
    const next = ((await as('avery', 'GET', '/api/v1/chat/live-chat/inbox?filter=all&pageSize=1&page=2')).json() as Doc).data;
    expect(next.ids).toEqual([first.id]);
    expect(((await as('avery', 'GET', '/api/v1/chat/live-chat/inbox?q=zelda')).json() as Doc).data.ids).toEqual([first.id]);
    expect(((await as('avery', 'GET', '/api/v1/chat/live-chat/inbox?q=descaling')).json() as Doc).data.ids).toEqual([first.id]);
    // Sam reads no personal column: the name is never matched for them.
    expect(((await as('sam', 'GET', '/api/v1/chat/live-chat/inbox?q=zelda')).json() as Doc).data.ids).toEqual([]);
    const waiting = ((await as('avery', 'GET', '/api/v1/chat/live-chat/inbox?filter=waiting')).json() as Doc).data;
    expect(waiting.ids.indexOf(first.id)).toBeLessThan(waiting.ids.indexOf(second.id));
    expect((await as('vic', 'GET', '/api/v1/chat/live-chat/inbox')).statusCode).toBe(200);
  });

  it.skipIf(!available)('a question left outside hours becomes a ticket of the desk, nobody’s yet', async () => {
    const settingsTable = table('live-chat', 'chat_settings');
    await db.updateTable(settingsTable as never).set({ hours: JSON.stringify({}) } as never).execute();
    composed.chat.catalog.forget();
    try {
      const asked = await door('POST', '/x/chat/api/live-chat/question', { payload: { question: 'Do you repair old kettles?', name: 'Ola', email: 'ola@north.example', language: 'en-US' }, headers: { 'x-adminium-proof': await proof() }, ip: nextIp() });
      expect(asked.statusCode, asked.body).toBe(200);
      const id = String((await rows(`SELECT MAX(id) AS id FROM ${table('live-chat', 'conversations')}`))[0]!['id']);
      const linked = await conversation(id);
      expect(linked['became_key']).not.toBeNull();
      const made = await ticket(String(linked['became_key']));
      expect(made).toMatchObject({ subject: 'Do you repair old kettles?', source: 'chat', address_state: 'unverified', email: 'ola@north.example', customer_id: null });
      expect((await lines(String(linked['became_key']))).map((row) => row['body'])).toEqual(['Do you repair old kettles?']);
    } finally {
      await db.updateTable(settingsTable as never).set({ hours: JSON.stringify(ALL_DAY) } as never).execute();
      composed.chat.catalog.forget();
    }
  });

  it.skipIf(!available)('a merge moves the chat linked to the ticket with its lines, and its undo moves it back; a later line follows the link', async () => {
    const merged = await madeTicket('The lid rattles');
    const kept = await madeTicket('The lid still rattles');
    const url = async (path: string) => `/api/v1/desk/${h.connectionId}/${encodeURIComponent((await chatOf()).view.table(table('helpdesk', 'tickets')).id)}/tickets/${path}`;
    const done = await as('lee', 'POST', await url(`${merged.ticketId}/merge`), { into: kept.ticketId });
    expect(done.statusCode, done.body).toBe(200);
    expect((done.json() as Doc).data.moved).toMatchObject({ chatLines: 2, chats: 1 });
    expect((await conversation(merged.chat.id))['became_key']).toBe(kept.ticketId);
    expect((await conversation(kept.chat.id))['became_key']).toBe(kept.ticketId);
    const moves = await rows(`SELECT * FROM ${table('helpdesk', 'ticket_merge_moves')} WHERE from_ticket = '${merged.ticketId}' AND table_key = 'chat'`);
    expect(moves.map((row) => row['row_id'])).toEqual([`live-chat:${merged.chat.id}`]);
    // The chat reads the ticket it is on now, and its next line is kept there.
    const link = ((await as('avery', 'GET', `/api/v1/chat/live-chat/conversations/${merged.chat.id}/link`)).json() as Doc).data.link;
    expect(link).toMatchObject({ state: 'here', ticketId: kept.ticketId, mergedFrom: null });
    expect((await visitorSays(merged.chat.token, 'It is the blue one.')).statusCode).toBe(200);
    await eventually(async () => (await lines(kept.ticketId)).some((row) => row['body'] === 'It is the blue one.'));

    const undone = await as('lee', 'POST', await url(`${merged.ticketId}/unmerge`), {});
    expect(undone.statusCode, undone.body).toBe(200);
    expect((undone.json() as Doc).data.moved).toMatchObject({ chats: 1 });
    expect((await conversation(merged.chat.id))['became_key']).toBe(merged.ticketId);
    expect((await conversation(kept.chat.id))['became_key']).toBe(kept.ticketId);
    // Its lines went home with it, the one written while merged too; the other chat's stay.
    expect((await lines(merged.ticketId)).map((row) => row['body'])).toEqual(expect.arrayContaining(['The lid rattles', 'It is the blue one.']));
    expect((await lines(kept.ticketId)).map((row) => row['body'])).not.toContain('It is the blue one.');
    expect(await rows(`SELECT * FROM ${table('helpdesk', 'ticket_merge_moves')} WHERE from_ticket = '${merged.ticketId}'`)).toEqual([]);
  });

  it.skipIf(!available)('an undo takes home only the merged chat’s lines: another add-on’s chat of the same number stays', async () => {
    const merged = await madeTicket('The whistle is quiet');
    const kept = await madeTicket('The whistle is still quiet');
    const url = async (path: string) => `/api/v1/desk/${h.connectionId}/${encodeURIComponent((await chatOf()).view.table(table('helpdesk', 'tickets')).id)}/tickets/${path}`;
    expect((await as('lee', 'POST', await url(`${merged.ticketId}/merge`), { into: kept.ticketId })).statusCode).toBe(200);
    // A line of another chat add-on whose conversation has the same number, on the ticket it went into.
    await insert('ticket_chat_lines', { ticket_id: kept.ticketId, chat_message_id: `other-chat:${merged.chat.id}:1`, side: 'visitor', body: 'Another chat’s line', address: 'pia@north.example', at: dialect === 'mysql' ? '2026-12-01 10:00:00' : '2026-12-01T10:00:00Z' });
    expect((await as('lee', 'POST', await url(`${merged.ticketId}/unmerge`), {})).statusCode).toBe(200);
    expect((await lines(kept.ticketId)).map((row) => row['body'])).toContain('Another chat’s line');
    expect((await lines(merged.ticketId)).map((row) => row['body'])).not.toContain('Another chat’s line');
  });

  it.skipIf(!available)('add to a ticket tests the reach of the ticket the lines land on: the one a merge kept', async () => {
    const reached = await madeTicket('The filter clogs');
    const beyond = await madeTicket('The filter still clogs');
    const tickets = table('helpdesk', 'tickets');
    await db.updateTable(tickets as never).set({ state: 'open', priority: 'normal' } as never).where('id' as never, '=', reached.ticketId as never).execute();
    await db.updateTable(tickets as never).set({ state: 'open', priority: 'urgent' } as never).where('id' as never, '=', beyond.ticketId as never).execute();
    await db.updateTable(tickets as never).set({ merged_into: beyond.ticketId } as never).where('id' as never, '=', reached.ticketId as never).execute();
    const chat = await started('About the filter again');
    const refused = await act('tara', chat.id, 'add', { ticketId: reached.ticketId });
    expect(refused.statusCode, refused.body).toBe(409);
    expect((refused.json() as Doc).error.details.reason).toBe('gone');
    expect((await lines(beyond.ticketId)).map((row) => row['body'])).not.toContain('About the filter again');
    expect((await conversation(chat.id))['became_key']).toBeNull();
    // A ticket out of her reach by name is not there to her.
    expect((await act('tara', chat.id, 'add', { ticketId: beyond.ticketId })).statusCode).toBe(404);
    // One who reaches the kept ticket adds it there.
    const added = await act('lee', chat.id, 'add', { ticketId: reached.ticketId });
    expect(added.statusCode, added.body).toBe(200);
    expect((await lines(beyond.ticketId)).map((row) => row['body'])).toContain('About the filter again');
  });

  it.skipIf(!available)('the keeping sweep copies a linked chat’s missing lines before it goes; a failed copy keeps the chat', async () => {
    const { chat, ticketId } = await madeTicket('Sweep me');
    // A line the ticket missed (written straight to the table), then the chat made old.
    const messages = table('live-chat', 'messages');
    await db.insertInto(messages as never).values({ conversation_id: Number(chat.id), kind: 'visitor', body: 'A line nobody copied', drafted: dialect === 'sqlite' ? 0 : false, sent_at: dialect === 'mysql' ? '2020-01-01 00:00:00' : '2020-01-01T00:00:00Z' } as never).execute();
    const old = dialect === 'mysql' ? '2020-01-01 00:00:00' : '2020-01-01T00:00:00Z';
    await db.updateTable(table('live-chat', 'conversations') as never).set({ last_message_at: old } as never).where('id' as never, '=', Number(chat.id) as never).execute();
    const kept = await sweepChatTranscripts({ meta: h.meta, manager: h.manager, keep: async () => Promise.reject(new Error('down')) });
    expect(kept['live-chat'] ?? 0).toBe(0);
    expect(await conversation(chat.id)).toBeDefined();
    const live = await chatOf();
    const swept = await sweepChatTranscripts({
      meta: h.meta,
      manager: h.manager,
      keep: async (_addOn, _connection, id) => {
        const one = await composed.chat.store.conversation(live, id);
        if (one !== null) await composed.chat.tickets!.catchUp(live, one);
      },
    });
    expect(swept['live-chat']).toBeGreaterThanOrEqual(1);
    expect((await rows(`SELECT * FROM ${table('live-chat', 'conversations')} WHERE id = ${chat.id}`))).toEqual([]);
    expect((await lines(ticketId)).map((row) => row['body'])).toContain('A line nobody copied');
  });
});
