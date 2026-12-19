// SPDX-License-Identifier: MIT
/**
 * A desk's customer routes, through the public gate: a signed-in customer
 * lists and reads their requests and answers one; a guest's form costs a human
 * check, and its request waits for its press; a ticket's own link reads that
 * request alone, and its personal columns, and those of the rows shown with
 * it; the help centre is searched word by word, with nobody signed in.
 */
import { publicKeysRepo, publicScopesRepo, publicSessionsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest, helpDeskTables, type Doc } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import { generatePublicSessionToken } from '../src/public-api/keys.js';
import { deskFormBody, deskReplyBody, deskRetryBody } from '../src/routes/public/desk.js';
import { solveProof } from '../src/public-api/proof.js';
import { installInvoicing, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

const LINK = 'K7Q2X9WD4M8T3VNC';

/** The desk with its help centre, a ticket's own link, and the portal's doors. */
function portalManifest(): Doc {
  const tables = helpDeskTables().map((table) => {
    if (table['ref'] !== 'tickets') return table;
    const columns = (table['columns'] as Doc[]).map((column) => {
      // As the app writes them: the link's code, its end (closed until the desk sets it), its stop, and the customer it is theirs by.
      if (column['ref'] === 'link_code') return { ref: 'link_code', type: 'text', maxLength: 64, nullable: true, unique: true, rules: { code: { length: 16, hiddenFromStaff: true } } };
      if (column['ref'] === 'link_expires_at') return { ref: 'link_expires_at', type: 'timestamptz', default: 'now' };
      if (column['ref'] === 'link_stopped') return { ref: 'link_stopped', type: 'bool', default: false };
      if (column['ref'] === 'customer_id') return { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true };
      return column;
    });
    return { ...table, columns };
  });
  return deskManifest({
    tables,
    extra: {
      publicKeys: { 'ticket-link': {} },
      publicAccess: [
        { table: 'customers', methods: ['GET'], select: ['name'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
        { table: 'tickets', methods: ['GET'], select: ['id', 'code', 'subject'], claimedBy: { table: 'customers', column: 'customer_id' }, level: 'verified' },
        { table: 'kb_articles', methods: ['GET'], select: ['id', 'title'] },
        { key: 'ticket-link', table: 'tickets', methods: ['GET'], select: ['id', 'code', 'subject', 'email'], claim: { by: 'token', column: 'link_code', expires: 'link_expires_at', stopped: 'link_stopped' } },
      ],
    },
  });
}

describe("a desk's customer bodies", () => {
  it('take a retry key no longer than a message keeps it: 64 characters', () => {
    const form = { subject: 'Lid', body: 'Loose.', email: 'pia@guest.example' };
    expect(deskFormBody.safeParse({ ...form, retryKey: 'k'.repeat(64) }).success).toBe(true);
    expect(deskFormBody.safeParse({ ...form, retryKey: 'k'.repeat(65) }).success).toBe(false);
    expect(deskReplyBody.safeParse({ body: 'More', retryKey: 'k'.repeat(65) }).success).toBe(false);
    expect(deskRetryBody.safeParse({ retryKey: 'k'.repeat(65) }).success).toBe(false);
    expect(deskRetryBody.safeParse({ retryKey: 'k'.repeat(16) }).success).toBe(true);
  });
});

describe("a desk's customer routes", () => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let portal: Served;
  let linkDoor: Served;
  let keys: Record<string, string> = {};
  let ip = 0;
  let marta = 0;
  let martaSession = '';
  const from = () => `10.7.0.${String((ip += 1))}`;
  const proof = async (door: Served) => {
    const res = await door.composed.app.inject({ method: 'GET', url: '/api/v1/public/challenge?purpose=write', remoteAddress: from(), headers: door.headers() });
    const found = (res.json() as { data: { id: string; salt: string; difficulty: number } }).data;
    return `${found.id}.${solveProof(found.salt, found.difficulty)}`;
  };
  const call = (door: Served, method: 'GET' | 'POST', url: string, opts: { session?: string; payload?: unknown; proof?: string } = {}) =>
    door.composed.app.inject({ method, url: `/api/v1/public${url}`, remoteAddress: from(), headers: door.headers(opts.session, opts.proof === undefined ? {} : { 'x-adminium-proof': opts.proof }), ...(opts.payload === undefined ? {} : { payload: opts.payload as never }) });
  const scopeOf = async (keyId: string) => JSON.parse((await publicScopesRepo(h.meta).findById((await publicKeysRepo(h.meta).findById(keyId))!.scopeId!))!.document) as { claim?: { ref: string } };
  const session = async (keyId: string, grant: Record<string, unknown>, kind: string, level: 'lookup' | 'verified') => {
    const minted = generatePublicSessionToken();
    await publicSessionsRepo(h.meta).create({ keyId, tokenHash: minted.tokenHash, grants: JSON.stringify(grant), expiresAt: Date.now() + 30 * 60_000, level, kind });
    return minted.token;
  };
  const insert = async (ref: string, values: Record<string, unknown>): Promise<number> => {
    const columns = Object.keys(values);
    const list = columns.map((column) => {
      const value = values[column];
      return value === null ? 'null' : typeof value === 'number' ? String(value) : `'${String(value).replace(/'/g, "''")}'`;
    });
    await h.rows(`insert into ${h.real(ref)} (${columns.join(', ')}) values (${list.join(', ')})`);
    return Number((await h.rows(`select max(id) as id from ${h.real(ref)}`))[0]!['id']);
  };

  beforeAll(async () => {
    h = await installInvoicing('sqlite', portalManifest());
    keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    portal = await servePublic(h, keys['customer']!);
    linkDoor = await servePublic(h, keys['ticket-link']!);
    const team = await insert('teams', { name: 'Kettles' });
    await insert('inboxes', { name: 'Help', address: 'help@hearth.example', team_id: String(team), priority: 'normal' });
    await insert('desk_settings', { per_person: 0, web_form_on: 1, reopen_days: 7, unconfirmed_days: 14 });
    marta = await insert('customers', { name: 'Marta Kovac', email: 'marta.kovac@lumen.example' });
    const claim = (await scopeOf(keys['customer']!)).claim!;
    martaSession = await session(keys['customer']!, { ref: claim.ref, column: 'id', value: marta }, 'link', 'verified');
    const published = new Date(Date.now() - 86_400_000).toISOString();
    await insert('kb_articles', { title: 'Doorbell goes offline', summary: 'At night', body: 'If the doorbell goes offline every night, move the router.', visibility: 'public', language: 'en-US', published_at: published });
    await insert('kb_articles', { title: 'Doorbell draft', body: 'doorbell offline night', visibility: 'draft', language: 'en-US', published_at: published });
  }, 180_000);
  afterAll(async () => {
    await linkDoor?.close();
    await portal?.close();
    await h?.close();
  });

  it('a signed-in customer sends a request, lists it, reads it and answers it', async () => {
    const sent = await call(portal, 'POST', '/desk/requests', { session: martaSession, payload: { subject: 'The lid is loose', body: 'It will not stay shut.', retryKey: 'route-form-0000-0001' } });
    expect(sent.statusCode, sent.body).toBe(200);
    const made = (sent.json() as { data: { code: string; waitsForConfirm: boolean } }).data;
    expect(made.waitsForConfirm).toBe(false);
    expect(made.code).toMatch(/^T-\d+$/);
    const list = await call(portal, 'GET', '/desk/requests', { session: martaSession });
    expect(list.statusCode, list.body).toBe(200);
    const lines = (list.json() as { data: Record<string, unknown>[] }).data;
    expect(lines.map((line) => line['code'])).toContain(made.code);
    // The ticket's key never leaves: a request is named by its code.
    expect(lines.every((line) => !('id' in line))).toBe(true);
    const one = await call(portal, 'GET', `/desk/requests/${made.code}`, { session: martaSession });
    expect(one.statusCode, one.body).toBe(200);
    expect((one.json() as { data: { messages: { body: string }[] } }).data.messages.map((message) => message.body)).toEqual(['It will not stay shut.']);
    const answered = await call(portal, 'POST', `/desk/requests/${made.code}/reply`, { session: martaSession, payload: { body: 'Here is a photo.', retryKey: 'route-reply-0000-01' } });
    expect(answered.statusCode, answered.body).toBe(200);
    expect(await call(portal, 'POST', `/desk/requests/${made.code}/solve`, { session: martaSession })).toMatchObject({ statusCode: 200 });
    expect(portal.codeOf(await call(portal, 'POST', `/desk/requests/${made.code}/solve`, { session: martaSession }))).toBe('PUBLIC_WRITE_REFUSED');
  });

  it('nobody signed in reads no request, and a request that is not theirs is not there', async () => {
    expect(portal.codeOf(await call(portal, 'GET', '/desk/requests'))).toBe('PUBLIC_CLAIM_LEVEL');
    const other = await insert('customers', { name: 'Ola', email: 'ola@lumen.example' });
    const claim = (await scopeOf(keys['customer']!)).claim!;
    const ola = await session(keys['customer']!, { ref: claim.ref, column: 'id', value: other }, 'link', 'verified');
    const [mine] = (await call(portal, 'GET', '/desk/requests', { session: martaSession })).json().data as { code: string }[];
    expect((await call(portal, 'GET', '/desk/requests', { session: ola })).json()).toEqual({ data: [] });
    expect(portal.codeOf(await call(portal, 'GET', `/desk/requests/${mine!.code}`, { session: ola }))).toBe('PUBLIC_REF_NOT_FOUND');
    // Found by what they typed, never proved: not signed in here.
    const found = await session(keys['customer']!, { ref: claim.ref, column: 'id', value: marta }, 'claim', 'lookup');
    expect(portal.codeOf(await call(portal, 'GET', '/desk/requests', { session: found }))).toBe('PUBLIC_CLAIM_LEVEL');
  });

  it("a guest's form costs a human check and waits for its press; a refusal names its reason", async () => {
    const form = { subject: 'Where is my order?', body: 'Two weeks now.', email: 'pia@guest.example', retryKey: 'route-guest-0000-01' };
    expect(portal.codeOf(await call(portal, 'POST', '/desk/requests', { payload: form }))).toBe('PUBLIC_PROOF_REQUIRED');
    // No mail is set up on this server: a guest's request could never be confirmed, so it is not taken.
    const refused = await call(portal, 'POST', '/desk/requests', { payload: form, proof: await proof(portal) });
    expect(refused.statusCode, refused.body).toBe(503);
    expect(refused.json()).toMatchObject({ error: { code: 'PUBLIC_WRITE_REFUSED', params: { reason: 'mail' } } });
    const column = await call(portal, 'POST', '/desk/requests', { session: martaSession, payload: { ...form, retryKey: 'route-guest-0000-02', columns: { assignee_id: '1' } } });
    expect(column.json()).toMatchObject({ error: { params: { reason: 'column' } } });
    expect((await call(portal, 'POST', '/desk/requests', { session: martaSession, payload: { ...form, language: 'xx-XX' } })).statusCode).toBe(400);
    expect((await call(portal, 'POST', '/desk/requests/withdraw', { payload: { retryKey: 'never-sent-0000-0001' } })).json()).toEqual({ data: { withdrawn: false } });
    expect((await call(portal, 'POST', '/desk/requests/confirm-again', { payload: { retryKey: 'never-sent-0000-0001' } })).statusCode).toBe(202);
  });

  it('the help centre answers anyone, word by word, and only what is public', async () => {
    const found = await call(portal, 'GET', `/desk/help/search?q=${encodeURIComponent('night OFFLINE doorbell')}`);
    expect(found.statusCode, found.body).toBe(200);
    expect((found.json() as { data: { title: string }[] }).data.map((line) => line.title)).toEqual(['Doorbell goes offline']);
    expect((await call(portal, 'GET', '/desk/help/search?q=descale')).json()).toEqual({ data: [] });
    expect((await h.rows(`select query, count from ${h.real('kb_misses')}`)).map((row) => row['query'])).toEqual(['descale']);
    // Nothing is counted on a server that counts no views: no list is made up.
    expect((await call(portal, 'GET', '/desk/help/popular')).json()).toEqual({ data: [] });
    // A key that reaches no desk is told there is none.
    expect(linkDoor.codeOf(await call(linkDoor, 'GET', '/desk/help/search?q=doorbell'))).toBe('PUBLIC_REF_NOT_FOUND');
  });

  it("a ticket's own link reads that request alone, with its personal columns", async () => {
    const [mine] = (await call(portal, 'GET', '/desk/requests', { session: martaSession })).json().data as { code: string }[];
    const ticket = (await h.rows(`select id from ${h.real('tickets')} where code = '${mine!.code}'`))[0]!;
    await h.rows(`update ${h.real('tickets')} set link_code = '${LINK}', link_stopped = 0, link_expires_at = '${new Date(Date.now() + 86_400_000).toISOString()}' where id = ${String(ticket['id'])}`);
    const opened = await call(linkDoor, 'POST', '/claim/token', { payload: { token: LINK } });
    expect(opened.statusCode, opened.body).toBe(200);
    const token = (opened.json() as { data: { session: string } }).data.session;
    const lines = await call(linkDoor, 'GET', '/desk/requests', { session: token });
    expect(lines.statusCode, lines.body).toBe(200);
    expect((lines.json() as { data: { code: string }[] }).data.map((line) => line.code)).toEqual([mine!.code]);
    // The row itself, through the link's entry: its address is the link holder's to read.
    const ref = (await scopeOf(keys['ticket-link']!)).claim!.ref;
    const row = await call(linkDoor, 'GET', `/records/${ref}/${String(ticket['id'])}`, { session: token });
    expect(row.statusCode, row.body).toBe(200);
    expect((row.json() as { data: Record<string, unknown> }).data['email']).toBe('marta.kovac@lumen.example');
    // A new code on the ticket ends the link's session at once.
    await h.rows(`update ${h.real('tickets')} set link_code = 'ZZZZZZZZZZZZZZZZ' where id = ${String(ticket['id'])}`);
    expect(linkDoor.codeOf(await call(linkDoor, 'GET', '/desk/requests', { session: token }))).toBe('PUBLIC_CLAIM_LEVEL');
  });
});
