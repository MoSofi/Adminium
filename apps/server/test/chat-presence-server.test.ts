// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHETHER SOMEONE IS THERE TO ANSWER A CHAT, ON THE REAL SERVER, on SQLite,
 * Postgres and MySQL: a live chat add-on whose settings carry
 * `needs_someone`, and one made before the column.
 *
 *  - the setting off, or no such column: config, start and poll say no
 *    `here`, and nobody's presence is read;
 *  - on: `here` is false with nobody's switch on, and stays false for an
 *    answerer whose switch is on but who is away; true once a dashboard page
 *    of theirs is open, or a request of theirs is under ten minutes old;
 *    `open` stays the hours, and with nobody there the answerer still takes
 *    the chat;
 *  - a person whose grant to answer is taken away, or who is suspended, is
 *    not counted, switch on or not;
 *  - the routes: a reader reads who is there and may not switch; an answerer
 *    switches only themselves, audited; someone who reads no conversation is
 *    refused both;
 *  - the boundaries, on the same store: a request ten minutes old counts, one
 *    a moment older does not; a page closed under ten minutes ago counts; a
 *    second-factor challenge is no request; "someone is there" is kept 15 s
 *    and read again at once when a switch moves.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { permissionsRepo, rolesRepo, settingsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { chatAddOn } from '../../../packages/manifest/test/chat-fixture.js';
import { recordDeciderTrust } from '../src/add-ons/decider-trust.js';
import { NEVER_ARCHIVED_TABLES } from '../src/archive/policy.js';
import type { ChatAi } from '../src/chat/ai.js';
import type { ChatAnswerer } from '../src/chat/answering.js';
import type { LiveChat } from '../src/chat/catalog.js';
import { createChatPresence, HERE_WITHIN_MS, SOMEONE_CACHE_MS } from '../src/chat/presence.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { solveProof } from '../src/public-api/proof.js';
import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const HOST = 'chat.meridian.example';
const ORIGIN = `https://${HOST}`;
const ALL_DAY = { sun: [['00:00', '24:00']], mon: [['00:00', '24:00']], tue: [['00:00', '24:00']], wed: [['00:00', '24:00']], thu: [['00:00', '24:00']], fri: [['00:00', '24:00']], sat: [['00:00', '24:00']] };
const MIN = 60_000;

/** The chat fixture with the settings column Live chat 1.0.50 adds. */
function chatWithPresence(): Record<string, unknown> {
  const doc = chatAddOn() as Doc;
  const settings = (doc['requiredSchema'].tables as Doc[]).find((table) => table['ref'] === 'chat_settings')!;
  settings['columns'] = [...(settings['columns'] as Doc[]), { ref: 'needs_someone', type: 'bool', default: false }];
  return doc;
}

describe.each(LEGS)('who is there to answer a chat — %s', (dialect, available) => {
  let h: Harness;
  let composed: ComposedServer;
  let root: string;
  const tables: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  let seq = 0;
  let signIns = 0;
  const ai: ChatAi = { usable: true, service: 'Anthropic' };
  const answerer: ChatAnswerer = { pick: async () => ({ kind: 'hand-over', outcome: 'hand-over' }) };

  const table = (addOn: string, ref: string) => tables[`${addOn}:${ref}`]!;
  const nextIp = () => {
    seq += 1;
    return `198.51.${String(Math.floor(seq / 200))}.${String(seq % 200)}`;
  };
  const door = (method: 'GET' | 'POST', url: string, opts: { payload?: unknown; headers?: Record<string, string>; ip?: string } = {}) =>
    composed.app.inject({ method, url, remoteAddress: opts.ip ?? '203.0.113.50', headers: { host: HOST, origin: ORIGIN, ...(opts.headers ?? {}) }, ...(opts.payload === undefined ? {} : { payload: opts.payload as Doc }) });
  const as = (who: string, method: 'GET' | 'POST', url: string, payload?: unknown) =>
    composed.app.inject({ method, url, headers: { cookie: cookies[who]! }, ...(payload === undefined ? {} : { payload: payload as Doc }) });
  const proof = async (addOn: string): Promise<string> => {
    const challenge = (await door('POST', `/x/chat/api/${addOn}/challenge`, { payload: {} })).json() as Doc;
    return `${challenge.id as string}.${solveProof(challenge.salt as string, challenge.difficulty as number)}`;
  };
  const config = async (addOn = 'live-chat'): Promise<Doc> => {
    const read = await door('GET', `/x/chat/api/${addOn}/config?lang=en-US`);
    expect(read.statusCode, read.body).toBe(200);
    return read.json() as Doc;
  };
  const start = async (addOn = 'live-chat'): Promise<Doc> => {
    const answer = await door('POST', `/x/chat/api/${addOn}/start`, { payload: { language: 'en-US', body: 'Is anyone there?' }, headers: { 'x-adminium-proof': await proof(addOn) }, ip: nextIp() });
    expect(answer.statusCode, answer.body).toBe(200);
    return answer.json() as Doc;
  };
  const poll = async (token: string, addOn = 'live-chat'): Promise<Doc> => (await door('GET', `/x/chat/api/${addOn}/messages?after=0`, { headers: { 'x-adminium-chat': token } })).json() as Doc;
  const chatOf = async (addOn = 'live-chat'): Promise<LiveChat> => (await composed.chat.catalog.forStaff(addOn))!;
  /** The chat's settings row changed, and read again at once. */
  const settingsSet = async (values: Record<string, unknown>, addOn = 'live-chat'): Promise<void> => {
    const { db } = await h.manager.data(h.connectionId);
    await db.updateTable(table(addOn, 'chat_settings') as never).set(values as never).execute();
    composed.chat.catalog.forget();
    composed.chat.presence.forget();
  };
  const yes = (value: boolean) => (dialect === 'postgres' ? value : value ? 1 : 0);
  /** Every session of a person last made a request `minutes` ago; nothing of theirs is open. */
  const awayFor = async (who: string, minutes: number): Promise<void> => {
    await h.meta.db.updateTable('adminium_sessions').set({ lastSeenAt: Date.now() - minutes * MIN }).where('userId', '=', ids[who]!).execute();
    composed.chat.presence.forget();
  };
  const hub = () => composed.app.realtime;

  async function person(key: string, name: string, grants: string[]): Promise<void> {
    const user = await usersRepo(h.meta).create({ email: `${key}@meridian.example`, name, passwordHash: await adminPasswordHash() });
    ids[key] = user.id;
    const role = await rolesRepo(h.meta).create({ slug: `presence-${key}`, name: `Presence ${key}` });
    for (const row of matrixRowsFromGrants(grants).rows) await permissionsRepo(h.meta).grant(role.id, row.resourceKind, row.resourceRef, row.actions as never);
    await rolesRepo(h.meta).assignToUser(user.id, role.id);
    signIns += 1;
    const res = await composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.8.${String(Math.floor(signIns / 250))}.${String(signIns % 250)}`, payload: { email: `${key}@meridian.example`, password: ADMIN_PASSWORD } });
    expect(res.statusCode, res.body).toBe(200);
    cookies[key] = sessionCookie(res.headers['set-cookie']);
  }

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageAddOn(chatWithPresence(), { bundled: true });
    expect((await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'live-chat', version: '1.0.0', attachTo: ['dashboard'] } })).statusCode).toBe(200);
    // A chat made before the column: it never says who is there.
    await h.stageAddOn({ ...chatAddOn(), key: 'old-chat', name: 'Old chat' }, { bundled: true });
    expect((await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'old-chat', version: '1.0.0', attachTo: ['dashboard'] } })).statusCode).toBe(200);
    for (const key of ['live-chat', 'old-chat']) await recordDeciderTrust(h.meta, { key, version: '1.0.0', integrity: (await h.addOnStore.verifyTree(key, '1.0.0')).integrity });
    for (const record of await h.meta.db.selectFrom('adminium_app_tables').select(['appKey', 'ref', 'tableName']).execute()) tables[`${record.appKey}:${record.ref}`] = record.tableName;

    // Open all day, with automatic answers on: in hours, a new chat goes to the answerer.
    const { db } = await h.manager.data(h.connectionId);
    for (const addOn of ['live-chat', 'old-chat']) {
      const settingsTable = table(addOn, 'chat_settings');
      if (Number(((await h.rows(`SELECT COUNT(*) AS n FROM ${settingsTable}`)) as Doc[])[0]!['n']) === 0) await db.insertInto(settingsTable as never).values({ theme: 'light' } as never).execute();
      await db.updateTable(settingsTable as never).set({ hours: JSON.stringify(ALL_DAY), automatic: yes(true), daily_tokens: 100_000 } as never).execute();
    }

    const settings = settingsRepo(h.meta);
    await settings.set('system.publicOrigin', ORIGIN, { updatedBy: null });
    await settings.set('privacy.businessName', 'Meridian Workplace Ltd', { updatedBy: null });
    await settings.set('privacy.noticeUrl', 'https://www.meridian.example/privacy', { updatedBy: null });

    root = await mkdtemp(join(tmpdir(), 'chat-presence-'));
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
      chatSeams: { ai: async () => ai, answerer },
    });
    await composed.app.ready();
    await composed.addOnsLoaded;
    await composed.jobs.worker.stop();
    composed.jobs.scheduler.stop();

    const conn = h.connectionId;
    const live = await chatOf();
    const t = (ref: string, ...actions: string[]) => actions.map((action) => `table:${conn}:${live.view.table(table('live-chat', ref)).id}:${action}`);
    await person('avery', 'Avery Stone', t('conversations', 'read', 'update'));
    await person('sam', 'Sam Okafor', t('conversations', 'read', 'update'));
    await person('vic', 'Vic Reader', t('conversations', 'read'));
    await person('seth', 'Seth Settings', t('chat_settings', 'read', 'update'));
    // Nobody counts as there until a test says so: every session's last request long ago.
    for (const who of ['avery', 'sam', 'vic', 'seth']) await awayFor(who, 60);
  }, 300_000);

  afterAll(async () => {
    if (!available) return;
    await composed?.app.close();
    await h?.close();
    if (root !== undefined) await rm(root, { recursive: true, force: true });
  });

  it.skipIf(!available)('says no `here` while the setting is off, nor on a chat made before the column', async () => {
    await settingsSet({ needs_someone: yes(false) });
    for (const addOn of ['live-chat', 'old-chat']) {
      const read = await config(addOn);
      expect(read.open, addOn).toBe(true);
      expect('here' in read, addOn).toBe(false);
      const started = await start(addOn);
      expect('here' in started, addOn).toBe(false);
      expect('here' in (await poll(started.token as string, addOn)), addOn).toBe(false);
    }
  });

  it.skipIf(!available)('with it on: nobody there until an available answerer has a page open or a fresh request; the hours and the answerer unchanged', async () => {
    await settingsSet({ needs_someone: yes(true) });
    // Nobody's switch is on.
    expect(await config()).toMatchObject({ open: true, here: false });
    // With nobody there in hours, the answerer still takes the chat.
    const started = await start();
    expect(started).toMatchObject({ open: true, here: false, conversation: { state: 'bot' } });
    await composed.chat.door.settled();
    expect(await poll(started.token as string)).toMatchObject({ open: true, here: false });

    // Avery switches on: her own request is fresh, so she is there.
    const on = await as('avery', 'POST', '/api/v1/chat/live-chat/available', { available: true });
    expect(on.statusCode, on.body).toBe(200);
    expect((on.json() as Doc).data).toMatchObject({ mine: { available: true, here: true }, someone: true, needsSomeone: true, people: [{ id: ids['avery'], firstName: 'Avery', initials: 'AS', here: true }] });
    expect(await config()).toMatchObject({ open: true, here: true });
    expect(await poll(started.token as string)).toMatchObject({ here: true });

    // Away eleven minutes, nothing open: nobody there; then a page of hers opens.
    await awayFor('avery', 11);
    expect((await config()).here).toBe(false);
    const release = hub().holdConnection(ids['avery']!, () => undefined);
    composed.chat.presence.forget();
    expect((await config()).here).toBe(true);
    // The page closed a moment ago (a reload): still there.
    release();
    composed.chat.presence.forget();
    expect((await config()).here).toBe(true);

    // Her switch off: nobody, though she is at her desk.
    const off = await as('avery', 'POST', '/api/v1/chat/live-chat/available', { available: false });
    expect((off.json() as Doc).data).toMatchObject({ mine: { available: false, here: false }, someone: false, people: [] });
    expect((await config()).here).toBe(false);
    await awayFor('avery', 60);
  });

  it.skipIf(!available)('counts nobody whose right to answer was taken away, or who was suspended', async () => {
    await settingsSet({ needs_someone: yes(true) });
    expect((await as('sam', 'POST', '/api/v1/chat/live-chat/available', { available: true })).statusCode).toBe(200);
    expect((await config()).here).toBe(true);
    const role = (await rolesRepo(h.meta).findBySlug('presence-sam'))!;
    await rolesRepo(h.meta).removeFromUser(ids['sam']!, role.id);
    composed.chat.presence.forget();
    expect((await config()).here).toBe(false);
    await rolesRepo(h.meta).assignToUser(ids['sam']!, role.id);
    composed.chat.presence.forget();
    expect((await config()).here).toBe(true);
    await usersRepo(h.meta).updateStatus(ids['sam']!, 'suspended');
    composed.chat.presence.forget();
    expect((await config()).here).toBe(false);
    await usersRepo(h.meta).updateStatus(ids['sam']!, 'active');
    await composed.chat.presence.set(await chatOf(), ids['sam']!, false);
    await awayFor('sam', 60);
  });

  it.skipIf(!available)('lets a reader see who is there, an answerer switch only themselves, audited, and refuses who reads no chat', async () => {
    await settingsSet({ needs_someone: yes(false) });
    expect((await as('vic', 'POST', '/api/v1/chat/live-chat/available', { available: true })).statusCode).toBe(403);
    expect((await as('seth', 'GET', '/api/v1/chat/live-chat/available')).statusCode).toBe(403);
    expect((await as('seth', 'POST', '/api/v1/chat/live-chat/available', { available: true })).statusCode).toBe(403);
    expect((await as('avery', 'POST', '/api/v1/chat/live-chat/available', { available: 'yes' })).statusCode).toBe(422);
    expect((await as('avery', 'GET', '/api/v1/chat/no-such-chat/available')).statusCode).toBe(404);

    const on = await as('avery', 'POST', '/api/v1/chat/live-chat/available', { available: true });
    expect(on.statusCode, on.body).toBe(200);
    const read = await as('vic', 'GET', '/api/v1/chat/live-chat/available');
    expect(read.statusCode, read.body).toBe(200);
    // Vic reads Avery there; his own switch is off. The setting is off, so the window is told nothing.
    expect((read.json() as Doc).data).toEqual({ mine: { available: false, here: false }, people: [{ id: ids['avery'], name: 'Avery Stone', firstName: 'Avery', initials: 'AS', here: true }], someone: true, needsSomeone: false });
    expect('here' in (await config())).toBe(false);

    const audited = await h.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', 'chat.available').where('actorId', '=', ids['avery']!).execute();
    expect(audited.length).toBeGreaterThanOrEqual(1);
    const changes = audited[audited.length - 1]!.changes;
    expect(typeof changes === 'string' ? changes : JSON.stringify(changes)).toContain('"available":true');
    // Nothing of a colleague's moves: the switch is the person's own.
    expect((await composed.chat.presence.mine(await chatOf(), ids['vic']!)).available).toBe(false);
    await composed.chat.presence.set(await chatOf(), ids['avery']!, false);
    await awayFor('avery', 60);
  });

  it.skipIf(!available)('counts a request ten minutes old and not one a moment older, a page closed under ten minutes ago, and keeps its answer 15 s', async () => {
    let at = Date.now();
    let connected = false;
    let released: number | null = null;
    const presence = createChatPresence({ meta: h.meta, hub: () => ({ isConnected: () => connected, lastReleasedAt: () => released }), now: () => at });
    const chat = await chatOf();
    const last = async (when: number) => h.meta.db.updateTable('adminium_sessions').set({ lastSeenAt: when }).where('userId', '=', ids['sam']!).execute();

    await presence.set(chat, ids['sam']!, true, at);
    await last(at - HERE_WITHIN_MS);
    expect(await presence.hereNow(ids['sam']!, at)).toBe(true);
    await last(at - HERE_WITHIN_MS - 1);
    expect(await presence.hereNow(ids['sam']!, at)).toBe(false);
    released = at - HERE_WITHIN_MS + MIN;
    expect(await presence.hereNow(ids['sam']!, at)).toBe(true);
    released = at - HERE_WITHIN_MS - 1;
    expect(await presence.hereNow(ids['sam']!, at)).toBe(false);
    connected = true;
    expect(await presence.hereNow(ids['sam']!, at)).toBe(true);
    connected = false;
    released = null;

    // A second-factor challenge waiting is no request.
    const challenge = await h.meta.db.selectFrom('adminium_sessions').selectAll().where('userId', '=', ids['sam']!).executeTakeFirstOrThrow();
    await h.meta.db
      .insertInto('adminium_sessions')
      .values({ ...challenge, id: 'sess_challenge_presence_000000', tokenHash: 'c'.repeat(64), createdAt: at, lastSeenAt: at, expiresAt: at + 5 * MIN, revokedAt: null })
      .execute();
    expect(await presence.hereNow(ids['sam']!, at)).toBe(false);

    // Kept 15 s: a fresh request is not seen until then, a switch moved is seen at once.
    expect(await presence.someoneHere(chat, at)).toBe(false);
    await last(at);
    expect(await presence.someoneHere(chat, at + SOMEONE_CACHE_MS - 1)).toBe(false);
    expect(await presence.someoneHere(chat, at + SOMEONE_CACHE_MS)).toBe(true);
    at += SOMEONE_CACHE_MS;
    await presence.set(chat, ids['sam']!, false, at);
    expect(await presence.someoneHere(chat, at)).toBe(false);
    await h.meta.db.deleteFrom('adminium_sessions').where('id', '=', 'sess_challenge_presence_000000').execute();
    await awayFor('sam', 60);
  });
});

describe('the Available switch in an archive', () => {
  it('is never carried: a restore starts with nobody switched on', () => {
    expect(NEVER_ARCHIVED_TABLES).toContain('adminium_chat_available');
  });
});
