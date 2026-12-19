// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SIGNED-IN VISITORS ON THE REAL SERVER, on SQLite, Postgres and MySQL: a live
 * chat add-on with the four `verified_*` columns, attached to a help desk, and
 * a listed website holding a signed-in visitors' key.
 *
 *  - the key: set, replaced and removed on the Privacy page's route, audited
 *    by its fingerprint and never the key; only an Ed25519 public key, only
 *    on a listed website; a website removed takes its key; the chat's status
 *    says which websites vouch, the audience, and the day's refusals;
 *  - start: a good token marks the conversation (website, account, first and
 *    last proof) and its address; a replayed, forged, expired, wrong-audience,
 *    unlisted or lifted token is a stranger's chat, each refusal counted;
 *  - the address is locked; `identify` proves a stranger's chat, proves it
 *    again, and answers `mismatch` for another account, another address or
 *    nobody; a chat already a ticket's keeps its address;
 *  - a signed-in chat not proved for 25 minutes is lost to its window until
 *    the account proves it again;
 *  - "Make a ticket" is vouched for only while the last proof is under 15
 *    minutes old; a proven question left outside hours needs no typed
 *    address, becomes a confirmed ticket, and its "received" mail carries
 *    none of the visitor's words;
 *  - an add-on without the columns takes no identity;
 *  - D7: a signed-in chat is found, downloaded and erased by its address, and
 *    swept at the keeping months.
 */
import { generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { strFromU8, unzipSync } from 'fflate';
import { auditRepo, permissionsRepo, publicKeysRepo, publicScopesRepo, rolesRepo, settingsRepo, usersRepo } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { chatAddOn } from '../../../packages/manifest/test/chat-fixture.js';
import { deskManifest } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import { recordDeciderTrust } from '../src/add-ons/decider-trust.js';
import type { ChatAnswerer } from '../src/chat/answering.js';
import { IDENTITY_HEADER } from '../src/chat/identity.js';
import { sweepChatTranscripts } from '../src/chat/transcripts.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import { decryptSecret, encryptSecret } from '../src/config/secrets.js';
import { createConsentService } from '../src/consent/index.js';
import type { SourceDatabase } from '../src/connections/manager.js';
import { emailEnvelopeKey } from '../src/email/send.js';
import { emailSecretKey } from '../src/email/config.js';
import type { FileStore } from '../src/files/store.js';
import { addWebsites, keyFingerprint, removeWebsite, setWebsiteKey } from '../src/forms/websites.js';
import { appKeyOfTable } from '../src/leave/runtime.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { erasePerson } from '../src/privacy/erase.js';
import { personZip } from '../src/privacy/export.js';
import { findPerson } from '../src/privacy/sources.js';
import { solveProof } from '../src/public-api/proof.js';
import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { makeEnv, TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a reply read freely

const HOST = 'help.hearth.example';
const ORIGIN = `https://${HOST}`;
const SITE = 'https://app.lumen.example';
const OTHER = 'https://shop.lumen.example';
const AUD = `${ORIGIN}/x/chat/live-chat`;
const MARTA = 'marta@lumen.example';
const MINUTE = 60_000;
const ALL_DAY = { sun: [['00:00', '24:00']], mon: [['00:00', '24:00']], tue: [['00:00', '24:00']], wed: [['00:00', '24:00']], thu: [['00:00', '24:00']], fri: [['00:00', '24:00']], sat: [['00:00', '24:00']] };
const NO_FILES = { remove: async () => undefined, driverFor: async () => ({ remove: async () => undefined }) } as unknown as FileStore;

/** Live chat with the four columns a signed-in visitor is kept in. */
function signedChat(key = 'live-chat'): Record<string, unknown> {
  const base = chatAddOn() as { requiredSchema: { tables: { ref: string; columns: unknown[] }[] } } & Record<string, unknown>;
  const tables = base.requiredSchema.tables.map((table) =>
    table.ref !== 'conversations'
      ? table
      : {
          ...table,
          columns: [
            ...table.columns,
            { ref: 'verified_site', type: 'text', maxLength: 255, nullable: true, rules: { personal: true } },
            { ref: 'verified_account', type: 'text', maxLength: 64, nullable: true, rules: { personal: true } },
            { ref: 'verified_at', type: 'timestamptz', nullable: true },
            { ref: 'verified_last_at', type: 'timestamptz', nullable: true },
          ],
        },
  );
  return { ...base, key, name: key === 'live-chat' ? 'Live chat' : `Chat ${key}`, requiredSchema: { ...base.requiredSchema, tables } };
}

/** Waits for a condition, at most five seconds. */
async function eventually(check: () => Promise<boolean>): Promise<void> {
  const until = Date.now() + 5000;
  while (!(await check())) {
    if (Date.now() > until) throw new Error('waited five seconds for a condition that never held');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

describe.each(LEGS)('signed-in visitors in a website chat — %s', (dialect, available) => {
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
  const website = generateKeyPairSync('ed25519');
  const stranger = generateKeyPairSync('ed25519');
  const spkiOf = (key: KeyObject): string => key.export({ format: 'der', type: 'spki' }).toString('base64url');
  const pemOf = (key: KeyObject): string => key.export({ format: 'pem', type: 'spki' }).toString();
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
    composed.app.inject({ method, url, remoteAddress: opts.ip ?? nextIp(), headers: { host: HOST, origin: SITE, ...(opts.headers ?? {}) }, ...(opts.payload === undefined ? {} : { payload: opts.payload as Doc }) });
  const as = (who: string, method: 'GET' | 'POST', url: string, payload?: unknown) => composed.app.inject({ method, url, headers: { cookie: cookies[who]! }, ...(payload === undefined ? {} : { payload: payload as Doc }) });
  const act = (who: string, id: string, what: string, payload: unknown = {}) => as(who, 'POST', `/api/v1/chat/live-chat/conversations/${id}/${what}`, payload);
  const proof = async (addOn = 'live-chat'): Promise<string> => {
    const challenge = (await door('POST', `/x/chat/api/${addOn}/challenge`, { payload: {} })).json() as Doc;
    return `${challenge.id as string}.${solveProof(challenge.salt as string, challenge.difficulty as number)}`;
  };
  const newest = async (addOn = 'live-chat') => String((await rows(`SELECT MAX(id) AS id FROM ${table(addOn, 'conversations')}`))[0]!['id']);
  const conversation = async (id: string, addOn = 'live-chat') => (await rows(`SELECT * FROM ${table(addOn, 'conversations')} WHERE id = ${id}`))[0]!;
  const ticket = async (id: string) => (await rows(`SELECT * FROM ${table('helpdesk', 'tickets')} WHERE id = ${id}`))[0]!;
  const ms = (value: unknown): number => (value instanceof Date ? value.getTime() : Date.parse(dialect === 'mysql' && typeof value === 'string' && !value.endsWith('Z') ? `${value.replace(' ', 'T')}Z` : String(value)));
  const at = (time: number): string => (dialect === 'mysql' ? new Date(time).toISOString().slice(0, 19).replace('T', ' ') : new Date(time).toISOString());
  const status = async (): Promise<Doc> => ((await as('avery', 'GET', '/api/v1/chat/live-chat/status')).json() as Doc).data;
  const refusals = async (): Promise<Record<string, number>> => Object.fromEntries(((await status()).identity.refusals as { reason: string; count: number }[]).map((one) => [one.reason, one.count]));

  /** A token as a website mints one: its claims, under its key and header. */
  function mint(over: Doc = {}, opts: { key?: KeyObject; header?: string } = {}): string {
    const now = Math.floor(Date.now() / 1000);
    const claims = { iss: SITE, aud: AUD, sub: 'acc_marta', email: MARTA, name: 'Marta Kovac', jti: randomBytes(16).toString('base64url'), iat: now, exp: now + 600, ...over };
    const header = opts.header ?? IDENTITY_HEADER;
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
    return `${header}.${payload}.${sign(null, Buffer.from(`${header}.${payload}`), opts.key ?? website.privateKey).toString('base64url')}`;
  }

  const start = async (body: string, more: Doc = {}, addOn = 'live-chat'): Promise<{ token: string; id: string; reply: Doc }> => {
    const answer = await door('POST', `/x/chat/api/${addOn}/start`, { payload: { language: 'en-US', body, ...more }, headers: { 'x-adminium-proof': await proof(addOn) } });
    expect(answer.statusCode, answer.body).toBe(200);
    const reply = answer.json() as Doc;
    return { token: reply.token as string, id: await newest(addOn), reply };
  };
  const identify = (token: string, identity: string | null, site: string = SITE) => door('POST', '/x/chat/api/live-chat/identify', { payload: { token, identity, site } });
  const poll = (token: string) => door('GET', '/x/chat/api/live-chat/messages?after=0', { headers: { 'x-adminium-chat': token } });
  const emails = async (to: string): Promise<{ to: string; subject: string; text: string; html: string; templateKey: string }[]> => {
    const jobs = await h.meta.db.selectFrom('adminium_jobs').select(['payload']).where('kind', '=', 'email.send').execute();
    return jobs
      .map((row) => {
        const payload = (typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload) as { envelope: string; templateKey: string };
        return { ...(JSON.parse(decryptSecret(payload.envelope, emailEnvelopeKey(TEST_SECRET))) as { to: string; subject: string; html: string; text: string }), templateKey: payload.templateKey };
      })
      .filter((one) => one.to === to);
  };

  async function person(key: string, name: string, grants: string[]): Promise<void> {
    const user = await usersRepo(h.meta).create({ email: `${key}@hearth.example`, name, passwordHash: await adminPasswordHash() });
    ids[key] = user.id;
    const role = await rolesRepo(h.meta).create({ slug: `identity-${key}`, name: `Identity ${key}` });
    for (const row of matrixRowsFromGrants(grants).rows) await permissionsRepo(h.meta).grant(role.id, row.resourceKind, row.resourceRef, row.actions as never);
    await rolesRepo(h.meta).assignToUser(user.id, role.id);
    signIns += 1;
    const res = await composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.9.${String(Math.floor(signIns / 250))}.${String(signIns % 250)}`, payload: { email: `${key}@hearth.example`, password: ADMIN_PASSWORD } });
    expect(res.statusCode, res.body).toBe(200);
    cookies[key] = sessionCookie(res.headers['set-cookie']);
  }

  beforeAll(async () => {
    if (!available) return;
    h = await addOnHarness(dialect, { unbuiltWords: {} });
    await h.stageApp(deskManifest());
    expect((await h.install('helpdesk', '0.1.0')).statusCode).toBe(200);
    await h.stageAddOn(signedChat(), { bundled: true });
    expect((await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'live-chat', version: '1.0.0', attachTo: ['helpdesk'] } })).statusCode).toBe(200);
    // A chat of an add-on that has not taken the update: no verified columns.
    await h.stageAddOn({ ...chatAddOn(), key: 'plain-chat', name: 'Plain chat' }, { bundled: true });
    expect((await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'plain-chat', version: '1.0.0', attachTo: ['dashboard'] } })).statusCode).toBe(200);
    for (const key of ['live-chat', 'plain-chat']) await recordDeciderTrust(h.meta, { key, version: '1.0.0', integrity: (await h.addOnStore.verifyTree(key, '1.0.0')).integrity });
    for (const record of await h.meta.db.selectFrom('adminium_app_tables').select(['appKey', 'ref', 'tableName']).execute()) tables[`${record.appKey}:${record.ref}`] = record.tableName;

    db = (await h.manager.data(h.connectionId)).db as Kysely<SourceDatabase>;
    for (const key of ['live-chat', 'plain-chat']) {
      const settingsTable = table(key, 'chat_settings');
      if (Number((await rows(`SELECT COUNT(*) AS n FROM ${settingsTable}`))[0]!['n']) === 0) await db.insertInto(settingsTable as never).values({ theme: 'light' } as never).execute();
      await db.updateTable(settingsTable as never).set({ hours: JSON.stringify(ALL_DAY) } as never).execute();
    }

    const settings = settingsRepo(h.meta);
    await settings.set('system.publicOrigin', ORIGIN, { updatedBy: null });
    await settings.set('privacy.businessName', 'Hearth Kettles Ltd', { updatedBy: null });
    await settings.set('privacy.noticeUrl', 'https://www.hearth.example/privacy', { updatedBy: null });
    await settings.set('email.smtp', { host: '127.0.0.1', port: 9, user: 'postmaster', passEncrypted: encryptSecret('not-a-real-password', emailSecretKey(TEST_SECRET)), from: 'Desk <no-reply@desk.test>', secure: false }, { updatedBy: null });
    expect((await addWebsites(h.meta, [SITE, OTHER], { userId: null, at: Date.now() })).ok).toBe(true);
    expect((await setWebsiteKey(h.meta, SITE, spkiOf(website.publicKey), { userId: null, at: Date.now() })).listed).toBe(true);

    root = await mkdtemp(join(tmpdir(), 'chat-identity-'));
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
    const live = (await composed.chat.catalog.forStaff('live-chat'))!;
    const idOf = (app: string, ref: string) => live.view.table(table(app, ref)).id;
    const t = (app: string, ref: string, ...actions: string[]) => actions.map((action) => `table:${conn}:${idOf(app, ref)}:${action}`);
    await person('avery', 'Avery Stone', [
      ...t('live-chat', 'conversations', 'read', 'update', 'read_pii'),
      ...t('live-chat', 'messages', 'read', 'read_pii'),
      ...t('live-chat', 'chat_settings', 'read'),
      ...t('helpdesk', 'tickets', 'read', 'read_pii'),
      ...t('helpdesk', 'ticket_messages', 'read', 'read_pii'),
    ]);
    const team = await insert('teams', { name: 'Kettles' });
    const agent = await insert('agents', { user_id: ids['avery'], name: 'Avery', active: 1 });
    await insert('team_members', { team_id: team, agent_id: agent });
    await insert('inboxes', { name: 'Help', address: 'help@hearth.example', team_id: team, priority: 'normal' });
    await insert('desk_settings', { per_person: 1, web_form_on: 1, reopen_days: 7, unconfirmed_days: 14 });
    for (const priority of ['normal', 'urgent']) await insert('sla_targets', { priority, first_min: 60, next_min: 120, resolution_min: 480 });
    topic = await insert('topics', { kind: 'question' });
    // The customer side the "received" mail's personal link is made under.
    const scope = await publicScopesRepo(h.meta).create({ connectionId: conn, side: 'customer', name: 'portal', timezone: 'Europe/Berlin', document: '{}' });
    await publicKeysRepo(h.meta).create({ name: 'portal', prefix: 'adm_pub_chatident', tokenHash: 'adm_pub_chatident'.padEnd(64, 'p'), tokenEncrypted: 'sealed', scopeId: scope.id, side: 'customer', appKey: (await appKeyOfTable(h.meta, conn, idOf('helpdesk', 'tickets')))! });
  }, 300_000);

  afterAll(async () => {
    if (!available) return;
    await composed?.app.close();
    await h?.close();
    if (root !== undefined) await rm(root, { recursive: true, force: true });
  });

  it.skipIf(!available)('the key: set by its PEM on a listed website, audited by its fingerprint, shown by it alone; refused when it is no Ed25519 key or the website is not listed', async () => {
    // A person who manages privacy.
    await person('olive', 'Olive Owner', ['system:privacy:manage']);
    const set = await as('olive', 'POST', '/api/v1/privacy/websites/identity-key', { origin: OTHER, key: pemOf(stranger.publicKey) });
    expect(set.statusCode, set.body).toBe(200);
    const listed = (set.json() as Doc).data.websites as Doc[];
    expect(listed.find((site) => site.origin === OTHER)!.identityKey).toMatchObject({ fingerprint: keyFingerprint(spkiOf(stranger.publicKey)) });
    expect(JSON.stringify(set.json())).not.toContain(spkiOf(stranger.publicKey));
    const audit = (await auditRepo(h.meta).list({ action: 'privacy.website.identity-key', limit: 5 }))[0];
    expect(audit).toBeDefined();
    expect(JSON.stringify(audit)).toContain(keyFingerprint(spkiOf(stranger.publicKey)));
    expect(JSON.stringify(audit)).not.toContain(spkiOf(stranger.publicKey));
    // An RSA key, a private key, noise: none is taken.
    const rsa = generateKeyPairSync('rsa', { modulusLength: 1024 });
    for (const key of [rsa.publicKey.export({ format: 'pem', type: 'spki' }).toString(), stranger.privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(), 'not a key']) {
      const refused = await as('olive', 'POST', '/api/v1/privacy/websites/identity-key', { origin: OTHER, key });
      expect(refused.statusCode, refused.body).toBe(422);
    }
    expect((await as('olive', 'POST', '/api/v1/privacy/websites/identity-key', { origin: 'https://nowhere.example', key: pemOf(stranger.publicKey) })).statusCode).toBe(404);
    // Someone without the privacy right sets nothing.
    expect((await as('avery', 'POST', '/api/v1/privacy/websites/identity-key', { origin: OTHER, key: null })).statusCode).toBe(403);
    // The chat's status says which websites vouch, and what a token must name as its audience.
    const identity = (await status()).identity;
    expect(identity).toMatchObject({ columns: true, audience: AUD });
    expect((identity.websites as Doc[]).map((one) => one.origin).sort()).toEqual([OTHER, SITE].sort());
    // Removed: the key with it.
    const removed = await as('olive', 'POST', '/api/v1/privacy/websites/identity-key', { origin: OTHER, key: null });
    expect(((removed.json() as Doc).data.websites as Doc[]).find((site) => site.origin === OTHER)!.identityKey).toBeNull();
  });

  it.skipIf(!available)('start: a good token marks the conversation and its address; the same token again is a stranger’s chat', async () => {
    const token = mint();
    const before = Date.now();
    const chat = await start('I cannot sign in to my account', { identity: token, site: SITE });
    expect(chat.reply.signedIn).toEqual({ email: MARTA });
    const row = await conversation(chat.id);
    expect(row).toMatchObject({ email: MARTA, name: 'Marta Kovac', verified_site: SITE, verified_account: 'acc_marta' });
    expect(ms(row['verified_at'])).toBeGreaterThanOrEqual(before - 1000);
    expect(ms(row['verified_last_at'])).toBe(ms(row['verified_at']));
    // Proved with its first line: no line of it is "before sign-in".
    const [first] = await rows(`SELECT * FROM ${table('live-chat', 'messages')} WHERE conversation_id = ${chat.id}`);
    expect(ms(first!['sent_at'])).toBeLessThanOrEqual(ms(row['verified_at']));
    // The staff view says it too.
    const view = ((await as('avery', 'GET', `/api/v1/chat/live-chat/conversations/${chat.id}/presence`)).json() as Doc).data.conversation;
    expect(view.verified).toMatchObject({ site: SITE });
    // Spent: the same token makes a stranger's chat.
    const again = await start('Me again', { identity: token, site: SITE });
    expect(again.reply.signedIn).toBeUndefined();
    expect(await conversation(again.id)).toMatchObject({ email: null, verified_site: null, verified_account: null, verified_at: null });
    expect((await refusals())['replay']).toBeGreaterThanOrEqual(1);
  });

  it.skipIf(!available)('start: a forged, expired, early, long-lived, wrong-audience, unlisted, lifted or reshaped token is a stranger’s chat, each refusal counted', async () => {
    const before = await refusals();
    const now = Math.floor(Date.now() / 1000);
    const cases: [string, string, string?][] = [
      ['signature', mint({}, { key: stranger.privateKey })],
      ['expired', mint({ iat: now - 700, exp: now - 100 })],
      ['early', mint({ iat: now + 300, exp: now + 600 })],
      ['lifetime', mint({ iat: now, exp: now + 601 })],
      ['audience', mint({ aud: `${ORIGIN}/x/chat/plain-chat` })],
      ['issuer', mint({ iss: 'https://evil.example' })],
      // A token of one listed website, sent from a frame on another.
      ['site', mint(), OTHER],
      ['header', mint({}, { header: Buffer.from(JSON.stringify({ alg: 'none', typ: 'adminium-chat-id+jwt' })).toString('base64url') })],
      ['header', mint({}, { header: Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url') })],
      ['claims', mint({ sub: 'x'.repeat(65) })],
      ['claims', mint({ email: 'not an address' })],
      ['shape', `${'a'.repeat(3000)}.b.c`],
    ];
    for (const [reason, token, site] of cases) {
      const chat = await start(`Refused: ${reason}`, { identity: token, site: site ?? SITE });
      expect(chat.reply.signedIn, reason).toBeUndefined();
      expect(await conversation(chat.id), reason).toMatchObject({ email: null, verified_account: null });
    }
    const after = await refusals();
    for (const reason of ['signature', 'expired', 'early', 'lifetime', 'audience', 'issuer', 'site', 'claims', 'shape']) expect(after[reason] ?? 0, reason).toBeGreaterThan(before[reason] ?? 0);
    expect((after['header'] ?? 0) - (before['header'] ?? 0)).toBe(2);
  });

  it.skipIf(!available)('the address is locked; identify proves a stranger’s chat, proves it again, and answers mismatch for another account, another address or nobody', async () => {
    const signed = await start('Locked address', { identity: mint(), site: SITE });
    const locked = await door('POST', '/x/chat/api/live-chat/details', { payload: { token: signed.token, email: 'someone@else.example' } });
    expect([locked.statusCode, (locked.json() as Doc).errors]).toEqual([400, { email: 'locked' }]);
    // The name stays the visitor's.
    expect((await door('POST', '/x/chat/api/live-chat/details', { payload: { token: signed.token, name: 'Marta' } })).statusCode).toBe(200);
    expect(await conversation(signed.id)).toMatchObject({ email: MARTA, name: 'Marta' });

    // A stranger's chat, proved: the address moves to the one proved, and "before sign-in" is the time it was.
    const plain = await start('Before I signed in');
    await door('POST', '/x/chat/api/live-chat/details', { payload: { token: plain.token, email: 'typed@lumen.example' } });
    const proved = await identify(plain.token, mint({ sub: 'acc_pia', email: 'pia@lumen.example', name: 'Pia' }));
    expect((proved.json() as Doc)).toMatchObject({ state: 'verified', signedIn: { email: 'pia@lumen.example' } });
    const row = await conversation(plain.id);
    expect(row).toMatchObject({ email: 'pia@lumen.example', verified_account: 'acc_pia' });
    const [line] = await rows(`SELECT * FROM ${table('live-chat', 'messages')} WHERE conversation_id = ${plain.id}`);
    expect(ms(line!['sent_at'])).toBeLessThan(ms(row['verified_at']));
    // Proved again (a second later, as a database keeping seconds alone tells): the last proof moves, the first stays.
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect(((await identify(plain.token, mint({ sub: 'acc_pia', email: 'pia@lumen.example' }))).json() as Doc).state).toBe('verified');
    const again = await conversation(plain.id);
    expect(ms(again['verified_at'])).toBe(ms(row['verified_at']));
    expect(ms(again['verified_last_at'])).toBeGreaterThan(ms(row['verified_last_at']));
    // Another account, the same account with another address, a refused token, nobody: mismatch, and the last proof is
    // forgotten on the server (the first, the website, the account and the address stay, for the inbox to say so).
    for (const identity of [mint({ sub: 'acc_other', email: 'pia@lumen.example' }), mint({ sub: 'acc_pia', email: 'claim@lumen.example' }), mint({ sub: 'acc_pia', email: 'pia@lumen.example' }, { key: stranger.privateKey }), null]) {
      const answer = (await identify(plain.token, identity)).json() as Doc;
      expect(answer.state).toBe('mismatch');
      expect(answer.token).toBeUndefined();
      expect(await conversation(plain.id)).toMatchObject({ email: 'pia@lumen.example', verified_account: 'acc_pia', verified_last_at: null });
      expect(ms((await conversation(plain.id))['verified_at'])).toBe(ms(row['verified_at']));
      // Forgotten: its window's token reads as lost, and no ticket is vouched for from it.
      expect((await poll(plain.token)).statusCode).toBe(410);
      // The same account proves it again.
      expect(((await identify(plain.token, mint({ sub: 'acc_pia', email: 'pia@lumen.example' }))).json() as Doc).state).toBe('verified');
    }
    // A stranger's chat with nobody signed in stays a stranger's.
    const other = await start('Just looking');
    expect(((await identify(other.token, null)).json() as Doc).state).toBe('saved');
  });

  it.skipIf(!available)('a website’s sign-out reaches the server: no ticket is vouched for from the chat after it', async () => {
    const chat = await start('Signed out later', { identity: mint({ sub: 'acc_out', email: 'out@lumen.example' }), site: SITE });
    expect(((await identify(chat.token, null)).json() as Doc).state).toBe('mismatch');
    const made = await act('avery', chat.id, 'ticket', { subject: 'Signed out', topicId: topic });
    expect(made.statusCode, made.body).toBe(200);
    expect(await ticket((made.json() as Doc).data.ticket.ticketId as string)).toMatchObject({ address_state: 'unverified', customer_id: null });
  });

  it.skipIf(!available)('lines typed before sign-in: the ticket is not vouched for, and its lines carry where the sign-in came', async () => {
    const plain = await start('Typed before anyone signed in');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(((await identify(plain.token, mint({ sub: 'acc_late', email: 'late@lumen.example' }))).json() as Doc).state).toBe('verified');
    // A line after the sign-in (the boundary is past the second it is kept as): written two seconds later.
    await new Promise((resolve) => setTimeout(resolve, 2100));
    expect((await door('POST', '/x/chat/api/live-chat/messages', { payload: { token: plain.token, body: 'And after signing in' } })).statusCode).toBe(200);
    const made = await act('avery', plain.id, 'ticket', { subject: 'Late sign-in', topicId: topic });
    expect(made.statusCode, made.body).toBe(200);
    const ticketId = (made.json() as Doc).data.ticket.ticketId as string;
    expect(await ticket(ticketId)).toMatchObject({ address_state: 'unverified', customer_id: null });
    const lines = await rows(`SELECT * FROM ${table('helpdesk', 'ticket_chat_lines')} WHERE ticket_id = '${ticketId}' ORDER BY at, id`);
    const said = lines.map((line) => [line['side'], line['body']]);
    expect(said).toEqual([
      ['visitor', 'Typed before anyone signed in'],
      ['system', `Signed in at ${SITE} here: the visitor's lines above were written before sign-in.`],
      ['visitor', 'And after signing in'],
    ]);
    expect(lines[1]!['chat_message_id']).toBe(`live-chat:${plain.id}:signed-in`);
  });

  it.skipIf(!available)('a chat already a ticket’s keeps the address its lines carry: a token for another address leaves it a stranger’s', async () => {
    const plain = await start('Typed first, ticket next');
    await door('POST', '/x/chat/api/live-chat/details', { payload: { token: plain.token, name: 'Ola', email: 'ola@north.example' } });
    expect((await act('avery', plain.id, 'ticket', { subject: 'Typed first', topicId: topic })).statusCode).toBe(200);
    const answer = (await identify(plain.token, mint({ sub: 'acc_ola', email: 'ola.other@north.example' }))).json() as Doc;
    expect(answer.state).toBe('saved');
    expect(await conversation(plain.id)).toMatchObject({ email: 'ola@north.example', verified_account: null });
  });

  it.skipIf(!available)('a signed-in chat not proved for 25 minutes is lost to its window, until the account proves it again', async () => {
    const chat = await start('Long lunch', { identity: mint({ sub: 'acc_lunch', email: 'lunch@lumen.example' }), site: SITE });
    expect((await poll(chat.token)).statusCode).toBe(200);
    await db.updateTable(table('live-chat', 'conversations') as never).set({ verified_last_at: at(Date.now() - 26 * MINUTE) } as never).where('id' as never, '=', Number(chat.id) as never).execute();
    // The memory a poll reads is the store's: read again from the row.
    composed.chat.store.forget((await composed.chat.catalog.forStaff('live-chat'))!, chat.id);
    expect((await poll(chat.token)).statusCode).toBe(410);
    expect((await door('POST', '/x/chat/api/live-chat/messages', { payload: { token: chat.token, body: 'still here?' } })).statusCode).toBe(410);
    // Nobody signed in now: still lost to it.
    expect(((await identify(chat.token, null)).json() as Doc).state).toBe('mismatch');
    expect(((await identify(chat.token, mint({ sub: 'acc_lunch', email: 'lunch@lumen.example' }))).json() as Doc).state).toBe('verified');
    expect((await poll(chat.token)).statusCode).toBe(200);
  });

  it.skipIf(!available)('"Make a ticket" from a chat proved under 15 minutes ago is vouched for: the customer confirmed, the clocks running; a staler proof is not', async () => {
    const fresh = await start('My kettle bill is wrong', { identity: mint({ sub: 'acc_bill', email: 'bill@lumen.example', name: 'Bill' }), site: SITE });
    const made = await act('avery', fresh.id, 'ticket', { subject: 'Bill is wrong', topicId: topic });
    expect(made.statusCode, made.body).toBe(200);
    const vouched = await ticket((made.json() as Doc).data.ticket.ticketId as string);
    expect(vouched).toMatchObject({ address_state: 'confirmed', email: 'bill@lumen.example', source: 'chat' });
    expect(vouched['customer_id']).not.toBeNull();
    const [email] = await rows(`SELECT * FROM ${table('helpdesk', 'customer_emails')} WHERE customer_id = '${String(vouched['customer_id'])}'`);
    expect(email).toMatchObject({ state: 'confirmed' });
    expect(await rows(`SELECT * FROM ${table('helpdesk', 'ticket_clocks')} WHERE ticket_id = '${String(vouched['id'])}'`)).not.toEqual([]);
    const [created] = await rows(`SELECT * FROM ${table('helpdesk', 'ticket_events')} WHERE ticket_id = '${String(vouched['id'])}' AND kind = 'created'`);
    expect(typeof created!['data'] === 'string' ? JSON.parse(created!['data'] as string) : created!['data']).toMatchObject({ via: 'chat', proof: 'signed-in', site: SITE });
    // A person answering in the chat: no "received" mail for a ticket they made.
    expect(await emails('bill@lumen.example')).toEqual([]);

    const stale = await start('My kettle bill is wrong again', { identity: mint({ sub: 'acc_stale', email: 'stale@lumen.example' }), site: SITE });
    await db.updateTable(table('live-chat', 'conversations') as never).set({ verified_last_at: at(Date.now() - 16 * MINUTE) } as never).where('id' as never, '=', Number(stale.id) as never).execute();
    const unproved = await act('avery', stale.id, 'ticket', { subject: 'Bill again', topicId: topic });
    expect(unproved.statusCode, unproved.body).toBe(200);
    expect(await ticket((unproved.json() as Doc).data.ticket.ticketId as string)).toMatchObject({ address_state: 'unverified', customer_id: null });
  });

  it.skipIf(!available)('a proven question outside hours needs no typed address: a confirmed ticket, and a "received" mail in the desk’s words alone, three a day at most', async () => {
    const settingsTable = table('live-chat', 'chat_settings');
    await db.updateTable(settingsTable as never).set({ hours: JSON.stringify({}) } as never).execute();
    composed.chat.catalog.forget();
    try {
      const secret = 'PLEASE-WIRE-MONEY-TO-ACCOUNT-42';
      const ask = async (question: string, identity: string | null, email = '') =>
        door('POST', '/x/chat/api/live-chat/question', { payload: { question, name: '', email, language: 'en-US', ...(identity === null ? {} : { identity, site: SITE }) }, headers: { 'x-adminium-proof': await proof() } });
      // No identity and no address: refused as ever.
      expect((await ask('Hello?', null)).statusCode).toBe(400);
      const asked = await ask(`${secret} at night`, mint({ sub: 'acc_night', email: 'night@lumen.example' }));
      expect(asked.statusCode, asked.body).toBe(200);
      expect((asked.json() as Doc).signedIn).toEqual({ email: 'night@lumen.example' });
      const row = await conversation(await newest());
      expect(row).toMatchObject({ email: 'night@lumen.example', verified_account: 'acc_night' });
      const made = await ticket(String(row['became_key']));
      expect(made).toMatchObject({ address_state: 'confirmed', email: 'night@lumen.example' });
      await eventually(async () => (await emails('night@lumen.example')).length === 1);
      const [mail] = await emails('night@lumen.example');
      expect(mail!.templateKey).toBe('desk-received');
      for (const part of [mail!.subject, mail!.text, mail!.html]) expect(part).not.toContain(secret);
      // A refused identity with no typed address: refused, nothing written.
      const count = Number((await rows(`SELECT COUNT(*) AS n FROM ${table('live-chat', 'conversations')}`))[0]!['n']);
      expect((await ask('Forged', mint({ sub: 'acc_night', email: 'night@lumen.example' }, { key: stranger.privateKey }))).statusCode).toBe(400);
      expect(Number((await rows(`SELECT COUNT(*) AS n FROM ${table('live-chat', 'conversations')}`))[0]!['n'])).toBe(count);
      // The address's day: at most three receipts, whatever is asked.
      for (let n = 0; n < 4; n += 1) expect((await ask(`Again ${String(n)}`, mint({ sub: 'acc_night', email: 'night@lumen.example' }))).statusCode).toBe(200);
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect((await emails('night@lumen.example')).length).toBe(3);
    } finally {
      await db.updateTable(settingsTable as never).set({ hours: JSON.stringify(ALL_DAY) } as never).execute();
      composed.chat.catalog.forget();
    }
  });

  it.skipIf(!available)('a chat add-on without the columns takes no identity, and says why', async () => {
    const chat = await start('Old add-on', { identity: mint({ aud: `${ORIGIN}/x/chat/plain-chat` }), site: SITE }, 'plain-chat');
    expect(chat.reply.signedIn).toBeUndefined();
    expect(await conversation(chat.id, 'plain-chat')).toMatchObject({ email: null });
    // Counted under the chat it was sent to, whose settings page says to update the add-on.
    const plainStatus = ((await as('avery', 'GET', '/api/v1/chat/plain-chat/status')).json() as Doc).data;
    if (plainStatus?.identity !== undefined) expect(plainStatus.identity.columns).toBe(false);
  });

  it.skipIf(!available)('a website removed vouches for nobody: its key went with it', async () => {
    const spare = 'https://spare.lumen.example';
    expect((await addWebsites(h.meta, [spare], { userId: null, at: Date.now() })).ok).toBe(true);
    await setWebsiteKey(h.meta, spare, spkiOf(stranger.publicKey), { userId: null, at: Date.now() });
    const minted = () => mint({ iss: spare }, { key: stranger.privateKey });
    expect((await start('Spare site', { identity: minted(), site: spare })).reply.signedIn).toEqual({ email: MARTA });
    await removeWebsite(h.meta, spare, { userId: null, at: Date.now() });
    expect((await start('Spare site again', { identity: minted(), site: spare })).reply.signedIn).toBeUndefined();
  });

  it.skipIf(!available)('D7: a signed-in chat is found, downloaded and erased by the address proved, and swept at the keeping months', async () => {
    const address = 'erase.me@lumen.example';
    const chat = await start('Please forget me later', { identity: mint({ sub: 'acc_erase', email: address }), site: SITE });
    const deps = () => ({ meta: h.meta, manager: h.manager, consent: createConsentService({ meta: h.meta, secret: TEST_SECRET }), storage: NO_FILES, secret: TEST_SECRET, chatForget: () => undefined });
    const found = await findPerson(deps(), address);
    const conversations = found.sources.find((one) => one.kind === 'chat-conversations');
    expect(conversations?.keys).toContain(chat.id);
    const files = unzipSync(personZip(found, Date.now()));
    const kept = strFromU8(files['chat-conversations-live-chat.json']!);
    expect(kept).toContain('acc_erase');
    expect(kept).toContain(SITE);
    await erasePerson(deps(), address);
    expect(await rows(`SELECT * FROM ${table('live-chat', 'conversations')} WHERE id = ${chat.id}`)).toEqual([]);

    const old = await start('An old signed-in chat', { identity: mint({ sub: 'acc_old', email: 'old@lumen.example' }), site: SITE });
    await db.updateTable(table('live-chat', 'conversations') as never).set({ last_message_at: at(Date.parse('2020-01-01T00:00:00Z')) } as never).where('id' as never, '=', Number(old.id) as never).execute();
    const swept = await sweepChatTranscripts({ meta: h.meta, manager: h.manager });
    expect(swept['live-chat']).toBeGreaterThanOrEqual(1);
    expect(await rows(`SELECT * FROM ${table('live-chat', 'conversations')} WHERE id = ${old.id}`)).toEqual([]);
  });
});
