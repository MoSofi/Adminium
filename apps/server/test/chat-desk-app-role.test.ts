// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ONE ROLE FOR A DESK'S AGENT, CHATS INCLUDED.
 *
 * A support desk app that suggests the live chat gives its agents the chat's
 * page (`page:@live-chat:view`) and a hold on the chat's tables
 * (`roles[].tables`): reading the conversations and answering them, reading
 * their messages. An agent who holds that one app role finds the chat in the
 * rail, is served its page, reads the inbox, takes a chat, answers it and,
 * being an active agent of the desk, makes a ticket of it, with no second
 * role. The same role held by someone with no place at the desk answers
 * chats but makes no ticket (`DESK_NOT_AGENT`). An app role without the page
 * finds no chat in the rail and is refused its code. A role may hold no more
 * of a chat table than reading it, and answering its conversations.
 *
 * On every engine this run can reach, through the real installer and the
 * whole server, people signing in with a password.
 */
import { rolesRepo, usersRepo } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { chatAddOn } from '../../../packages/manifest/test/chat-fixture.js';
import { deskManifest, STAFF_ROLE } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import { recordDeciderTrust } from '../src/add-ons/decider-trust.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const PAGE_CODE = 'export default function LiveChat() { return null; }\n';

/** The chat add-on as it ships: its tables, and its one page in the Library. */
function chatWithPage(): Doc {
  const addOn = chatAddOn();
  addOn['addOn'] = { ...(addOn['addOn'] as Doc), hostApi: 2, pages: [{ ref: 'live-chat', title: { key: 'addon.live-chat.page.chat', fallback: 'Live chat' }, icon: 'message-circle', client: 'dist/pages/live-chat.js', nav: { group: 'library', order: 22 }, detail: true }] };
  return addOn;
}

/** The desk's agent: answers tickets, and the website's chats, from one role. */
const CHAT_AGENT = {
  key: 'chat-agent',
  name: 'Chat agent',
  permissions: ['table:@tickets:read', 'table:@ticket_messages:read', 'page:@desk-tickets:view', 'page:@live-chat:view'],
  tables: [
    { addOn: 'live-chat', table: 'conversations', actions: ['read', 'update'] },
    { addOn: 'live-chat', table: 'messages', actions: ['read'] },
    { addOn: 'live-chat', table: 'answers', actions: ['read'] },
    { addOn: 'live-chat', table: 'chat_settings', actions: ['read'] },
  ],
};

describe.each(LEGS)('a desk agent answers chats from one app role — %s', (dialect, available) => {
  let h: Harness;
  let served: Served;
  let db: Kysely<SourceDatabase>;
  let signIns = 0;
  const tables: Record<string, string> = {};
  const people: Record<'agent' | 'plain' | 'newcomer', { cookie: string; id: string }> = {} as never;

  const person = async (email: string, slug: string) => {
    const user = await usersRepo(h.meta).create({ email, name: email.split('@')[0]!, passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(user.id, (await rolesRepo(h.meta).findBySlug(slug))!.id);
    signIns += 1;
    const res = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.7.${String(signIns >> 8)}.${String(signIns & 255)}`, payload: { email, password: ADMIN_PASSWORD } });
    expect(res.statusCode, res.body).toBe(200);
    return { cookie: sessionCookie(res.headers['set-cookie']), id: user.id };
  };
  const call = (who: { cookie: string }, method: 'GET' | 'POST', url: string, payload?: Doc) => served.composed.app.inject({ method, url: `/api/v1${url}`, headers: { cookie: who.cookie }, ...(payload === undefined ? {} : { payload }) });
  const railPages = async (who: { cookie: string }) => {
    const res = await call(who, 'GET', '/bootstrap');
    expect(res.statusCode, res.body).toBe(200);
    return ((res.json() as Doc).data.addOnNav?.pages ?? []).filter((page: Doc) => page.addOnKey === 'live-chat').map((page: Doc) => page.ref as string);
  };
  const insertInto = async (name: string, values: Doc): Promise<string> => {
    if (dialect === 'mysql') return String((await db.insertInto(name as never).values(values as never).executeTakeFirstOrThrow()).insertId);
    return String(((await db.insertInto(name as never).values(values as never).returning('id' as never).executeTakeFirstOrThrow()) as { id: unknown }).id);
  };
  /** A conversation waiting for a person, as the visitor's window leaves one. */
  const waiting = async (): Promise<string> => {
    const name = tables['live-chat:conversations']!;
    const at = dialect === 'sqlite' ? new Date().toISOString() : new Date();
    const values = { started_at: at, last_message_at: at, state: 'waiting', language: 'en-US', name: 'Marta Kovac', email: 'marta@lumen.example', outside_hours: dialect === 'sqlite' ? 0 : false, automatic_count: 0 };
    return insertInto(name, values);
  };

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageAddOn(chatWithPage(), { bundled: true, files: { 'dist/pages/live-chat.js': PAGE_CODE } });
    await h.stageApp(deskManifest({ roles: [STAFF_ROLE, CHAT_AGENT], extra: { addOns: { suggests: [{ key: 'live-chat', range: '*', reason: { 'en-US': 'Chats become tickets.' } }] } } }));
    const installed = await h.install('helpdesk', '0.1.0', { addOns: [{ key: 'live-chat', version: '1.0.0' }] });
    expect(installed.statusCode, installed.body).toBe(200);
    await recordDeciderTrust(h.meta, { key: 'live-chat', version: '1.0.0', integrity: (await h.addOnStore.verifyTree('live-chat', '1.0.0')).integrity });
    for (const record of await h.meta.db.selectFrom('adminium_app_tables').select(['appKey', 'ref', 'tableName']).execute()) tables[`${record.appKey}:${record.ref}`] = record.tableName;
    db = (await h.manager.data(h.connectionId)).db as Kysely<SourceDatabase>;
    served = await servePublic(h as never, null, { ADMINIUM_DATA_DIR: h.dataDir });
    await served.composed.addOnsLoaded;
    people.agent = await person('agent@hearth.example', 'helpdesk-chat-agent');
    people.plain = await person('plain@hearth.example', 'helpdesk-agent');
    people.newcomer = await person('new@hearth.example', 'helpdesk-chat-agent');
    // The role lets them answer chats; working at the desk is being one of its agents.
    await insertInto(tables['helpdesk:agents']!, { user_id: people.agent.id, name: 'Agent', active: 1 });
  }, 240_000);

  afterAll(async () => {
    if (!available) return;
    await served?.close();
    await h?.close();
  });

  it.skipIf(!available)("is in the rail of the agent whose app role grants the chat's page, and served to them", async () => {
    expect(await railPages(people.agent)).toEqual(['live-chat']);
    const code = await call(people.agent, 'GET', '/add-ons/live-chat/pages/live-chat/bundle');
    expect(code.statusCode, code.body).toBe(200);
    expect(code.body).toBe(PAGE_CODE);
  });

  it.skipIf(!available)("is in no rail of a role without the page, and its code is refused", async () => {
    expect(await railPages(people.plain)).toEqual([]);
    expect((await call(people.plain, 'GET', '/add-ons/live-chat/pages/live-chat/bundle')).statusCode).toBe(403);
    expect((await call(people.plain, 'GET', '/chat/live-chat/inbox')).statusCode).toBe(403);
  });

  it.skipIf(!available)('reads the inbox, takes a chat, answers it and makes a ticket of it, from that one role', async () => {
    const id = await waiting();
    const inbox = await call(people.agent, 'GET', '/chat/live-chat/inbox?filter=waiting');
    expect(inbox.statusCode, inbox.body).toBe(200);
    expect((inbox.json() as Doc).data.ids).toContain(id);
    const take = await call(people.agent, 'POST', `/chat/live-chat/conversations/${id}/take`, {});
    expect(take.statusCode, take.body).toBe(200);
    const reply = await call(people.agent, 'POST', `/chat/live-chat/conversations/${id}/reply`, { body: 'Let me look into it.' });
    expect(reply.statusCode, reply.body).toBe(200);
    const targets = await call(people.agent, 'GET', `/chat/live-chat/targets?conversation=${id}`);
    expect(targets.statusCode, targets.body).toBe(200);
    expect((targets.json() as Doc).data.targets).toEqual([expect.objectContaining({ app: 'helpdesk', kind: 'ticket', chosen: true, canMake: true, canAdd: true })]);
    // The same role without a place at the desk answers the chat, but makes no ticket of it.
    const newcomer = await call(people.newcomer, 'GET', `/chat/live-chat/targets?conversation=${id}`);
    expect((newcomer.json() as Doc).data.targets[0]).toMatchObject({ canMake: false, canAdd: false });
    const refused = await call(people.newcomer, 'POST', `/chat/live-chat/conversations/${id}/ticket`, { subject: 'The kettle lid' });
    expect([refused.statusCode, (refused.json() as Doc).error?.code]).toEqual([403, 'DESK_NOT_AGENT']);
    const made = await call(people.agent, 'POST', `/chat/live-chat/conversations/${id}/ticket`, { subject: 'The kettle lid' });
    expect(made.statusCode, made.body).toBe(200);
    expect((made.json() as Doc).data.ticket.ticketId).toEqual(expect.any(String));
  });
});
