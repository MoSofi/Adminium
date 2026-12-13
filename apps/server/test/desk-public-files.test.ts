// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A desk's customer side, past its first routes, through the public gate:
 *
 *  - a customer's files go up one by one, judged by their bytes, and become
 *    the request's own when the form or a reply names them; a guest proves a
 *    person sent each one; a file named twice, or a stranger's, is refused;
 *  - a file of the thread is downloaded by the one who reads the request: a
 *    picture shown, anything else saved;
 *  - the confirm press opens the request for whoever pressed: a short session
 *    on the request's own link key, never the link's code;
 *  - a help article's file is anyone's while the article is public and
 *    published, and nobody's once it is not;
 *  - each request names its product.
 */
import { filesRepo, jobsRepo, publicKeysRepo, publicScopesRepo, publicSessionsRepo, publicUploadsRepo, settingsRepo, type Job } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest, helpDeskTables, type Doc } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import { encryptSecret } from '../src/config/secrets.js';
import { emailSecretKey } from '../src/email/config.js';
import { EMAIL_SEND_JOB_KIND, resetEmailRuntime } from '../src/email/send.js';
import type { OutboundEmail } from '../src/email/types.js';
import { registerEmailSendHandler } from '../src/jobs/email-send.js';
import { createJobRegistry } from '../src/jobs/registry.js';
import { generatePublicSessionToken } from '../src/public-api/keys.js';
import { solveProof } from '../src/public-api/proof.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { TEST_SECRET } from './helpers.js';
import { installInvoicing, type InvoicingHarness } from './invoicing-install.helpers.js';
import { png } from './picture-images.js';
import { servePublic, type Served } from './public-lane.helpers.js';

const ORIGIN = 'https://desk.hearth.example';
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n', 'latin1');
const SMTP = { host: 'localhost', port: 587, user: 'postmaster', passEncrypted: encryptSecret('not-a-real-password', emailSecretKey(TEST_SECRET)), from: 'Hearth <desk@hearth.example>', secure: false };
/** What the app's own files column takes, as the support desk declares it. */
const FILE_RULE = { file: { accept: ['png', 'jpeg', 'webp', 'gif', 'pdf', 'office', 'zip', 'csv', 'text', 'json', 'mp4'], maxBytes: 26_214_400 } };

/** The desk with its help centre and its articles' files, products, a ticket's own link, and the portal's doors. */
function portalManifest(): Doc {
  const tables: Doc[] = helpDeskTables().map((table): Doc => {
    const columns = (table['columns'] as Doc[]).map((column) => {
      if (table['ref'] === 'ticket_files' && column['ref'] === 'file_id') return { ref: 'file_id', type: 'text', maxLength: 64, nullable: true, rules: FILE_RULE };
      if (table['ref'] !== 'tickets') return column;
      if (column['ref'] === 'link_code') return { ref: 'link_code', type: 'text', maxLength: 64, nullable: true, unique: true, rules: { code: { length: 16, hiddenFromStaff: true } } };
      if (column['ref'] === 'link_expires_at') return { ref: 'link_expires_at', type: 'timestamptz', default: 'now' };
      if (column['ref'] === 'link_stopped') return { ref: 'link_stopped', type: 'bool', default: false };
      if (column['ref'] === 'customer_id') return { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true };
      return column;
    });
    return { ...table, columns: table['ref'] === 'tickets' ? [...columns, { ref: 'product_id', type: 'fk', references: 'products', nullable: true }] : columns };
  });
  tables.push(
    { ref: 'products', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 120 }] },
    {
      ref: 'kb_article_files',
      columns: [
        { ref: 'id', type: 'int', role: 'pk' },
        { ref: 'article_id', type: 'fk', references: 'kb_articles' },
        { ref: 'file', type: 'text', maxLength: 64, nullable: true, rules: { file: { accept: ['pdf', 'png'], maxBytes: 26_214_400 } } },
        { ref: 'name', type: 'text', maxLength: 191, nullable: true },
      ],
    },
  );
  return deskManifest({
    tables,
    extra: {
      publicKeys: { 'ticket-link': {} },
      publicAccess: [
        { table: 'customers', methods: ['GET'], select: ['name'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
        { table: 'tickets', methods: ['GET'], select: ['id', 'code', 'subject'], claimedBy: { table: 'customers', column: 'customer_id' }, level: 'verified' },
        { table: 'products', methods: ['GET'], select: ['id', 'name'] },
        { table: 'kb_articles', methods: ['GET'], select: ['id', 'title'] },
        { table: 'kb_article_files', methods: ['GET'], select: ['id', 'article_id', 'name'] },
        { key: 'ticket-link', table: 'tickets', methods: ['GET'], select: ['id', 'code', 'subject'], claim: { by: 'token', column: 'link_code', expires: 'link_expires_at', stopped: 'link_stopped' } },
      ],
    },
  });
}

describe("a desk's customer files, its confirm press and its help files", () => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let portal: Served;
  let linkDoor: Served;
  let keys: Record<string, string> = {};
  let ip = 0;
  let marta = 0;
  let product = 0;
  let martaSession = '';
  let tableIds: Record<string, string> = {};
  const from = () => `10.9.0.${String((ip += 1))}`;
  const proof = async (purpose: 'write' | 'upload') => {
    const res = await portal.composed.app.inject({ method: 'GET', url: `/api/v1/public/challenge?purpose=${purpose}`, remoteAddress: from(), headers: portal.headers() });
    const found = (res.json() as { data: { id: string; salt: string; difficulty: number } }).data;
    return `${found.id}.${solveProof(found.salt, found.difficulty)}`;
  };
  const call = (door: Served, method: 'GET' | 'POST', url: string, opts: { session?: string; payload?: unknown; proof?: string } = {}) =>
    door.composed.app.inject({ method, url: `/api/v1/public${url}`, remoteAddress: from(), headers: door.headers(opts.session, opts.proof === undefined ? {} : { 'x-adminium-proof': opts.proof }), ...(opts.payload === undefined ? {} : { payload: opts.payload as never }) });
  /** One file up, as a page sends it: the body is the file. */
  const upload = (name: string, bytes: Buffer, opts: { session?: string; proof?: string } = {}) =>
    portal.composed.app.inject({
      method: 'POST',
      url: `/api/v1/public/desk/files?name=${encodeURIComponent(name)}`,
      remoteAddress: from(),
      headers: { ...portal.headers(opts.session, opts.proof === undefined ? {} : { 'x-adminium-proof': opts.proof }), 'content-type': 'application/octet-stream' },
      payload: bytes,
    });
  const uploaded = async (name: string, bytes: Buffer): Promise<string> => {
    const res = await upload(name, bytes, { session: martaSession });
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { data: { id: string } }).data.id;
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
  const scopeOf = async (keyId: string) => JSON.parse((await publicScopesRepo(h.meta).findById((await publicKeysRepo(h.meta).findById(keyId))!.scopeId!))!.document) as { claim?: { ref: string } };
  /** The mail a queued send job would send: run once through a transport that keeps it. */
  const delivered = async (job: Job): Promise<OutboundEmail> => {
    const out: OutboundEmail[] = [];
    const registry = createJobRegistry();
    registerEmailSendHandler(registry, { meta: h.meta, secret: TEST_SECRET, createTransport: () => ({ send: async (message) => void out.push(message) }) });
    const handler = registry.get(EMAIL_SEND_JOB_KIND)!;
    const ctx = { jobId: job.id, kind: EMAIL_SEND_JOB_KIND, attempt: 1, maxAttempts: 5, signal: new AbortController().signal, progress: () => undefined, log: () => undefined };
    await handler.run(handler.schema.parse(job.payload) as never, ctx as never);
    return out[0]!;
  };

  beforeAll(async () => {
    resetEmailRuntime();
    h = await installInvoicing('sqlite', portalManifest());
    keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    portal = await servePublic(h, keys['customer']!);
    linkDoor = await servePublic(h, keys['ticket-link']!);
    const view = (await factsViewFor(h.meta, h.connectionId))!;
    tableIds = Object.fromEntries(['ticket_files', 'kb_article_files', 'tickets'].map((ref) => [ref, view.model.tables.find((t) => t.name === h.real(ref))!.id]));
    const team = await insert('teams', { name: 'Kettles' });
    await insert('inboxes', { name: 'Help', address: 'help@hearth.example', team_id: String(team), priority: 'normal' });
    await insert('desk_settings', { per_person: 0, web_form_on: 1, reopen_days: 7, unconfirmed_days: 14 });
    marta = await insert('customers', { name: 'Marta Kovac', email: 'marta.kovac@lumen.example' });
    product = await insert('products', { name: 'Hearth Thermostat' });
    const claim = (await scopeOf(keys['customer']!)).claim!;
    const minted = generatePublicSessionToken();
    await publicSessionsRepo(h.meta).create({ keyId: keys['customer']!, tokenHash: minted.tokenHash, grants: JSON.stringify({ ref: claim.ref, column: 'id', value: marta }), expiresAt: Date.now() + 30 * 60_000, level: 'verified', kind: 'link' });
    martaSession = minted.token;
  }, 180_000);
  afterAll(async () => {
    resetEmailRuntime();
    await linkDoor?.close();
    await portal?.close();
    await h?.close();
  });

  it("a customer's files are judged by their bytes and become the request's own, shown or saved as a mail's are", async () => {
    const photo = png({ width: 4, height: 4 }).bytes;
    const shot = await uploaded('photo.png', photo);
    const manual = await uploaded('manual.pdf', PDF);
    // A program named as a picture is no picture.
    const fake = await upload('photo.png', Buffer.from('MZ\x90\x00this is not a picture at all', 'latin1'), { session: martaSession });
    expect(fake.statusCode, fake.body).toBe(415);
    expect(fake.json()).toMatchObject({ error: { code: 'PUBLIC_UPLOAD_REFUSED', params: { reason: 'kind' } } });

    const sent = await call(portal, 'POST', '/desk/requests', { session: martaSession, payload: { subject: 'It will not pair', body: 'Photo and manual attached.', columns: { product_id: String(product) }, files: [shot, manual], retryKey: 'files-form-0000-0001' } });
    expect(sent.statusCode, sent.body).toBe(200);
    const code = (sent.json() as { data: { code: string } }).data.code;
    const rows = await h.rows(`select id, file_id, name, type, scanned from ${h.real('ticket_files')} order by id`);
    expect(rows.map((row) => row['name'])).toEqual(['photo.png', 'manual.pdf']);
    expect(rows.map((row) => row['type'])).toEqual(['image/png', 'application/pdf']);
    // Each stored file is its files row's own now, an upload no other row can be made to name.
    for (const row of rows) {
      const file = (await filesRepo(h.meta).findById(String(row['file_id'])))!;
      expect(file).toMatchObject({ kind: 'upload', entityConnectionId: h.connectionId, entityId: String(row['id']) });
      expect(file.attachedAt).not.toBeNull();
    }
    // The same press again holds nothing twice, and answers where it landed.
    const again = await call(portal, 'POST', '/desk/requests', { session: martaSession, payload: { subject: 'It will not pair', body: 'Photo and manual attached.', files: [shot, manual], retryKey: 'files-form-0000-0001' } });
    expect(again.json()).toMatchObject({ data: { code, created: false } });
    // A file a message already took is no file for another.
    const twice = await call(portal, 'POST', '/desk/requests', { session: martaSession, payload: { subject: 'Again', body: 'The same photo.', files: [shot], retryKey: 'files-form-0000-0002' } });
    expect(twice.statusCode, twice.body).toBe(400);
    expect(twice.json()).toMatchObject({ error: { code: 'PUBLIC_WRITE_REFUSED', params: { reason: 'files' } } });

    const thread = (await call(portal, 'GET', `/desk/requests/${code}`, { session: martaSession })).json() as { data: { request: { productId: string | null }; messages: { files: { id: string; name: string }[] }[] } };
    expect(thread.data.request.productId).toBe(String(product));
    const [first] = thread.data.messages;
    expect(first!.files.map((file) => file.name)).toEqual(['photo.png', 'manual.pdf']);
    const picture = await call(portal, 'GET', `/desk/requests/${code}/files/${first!.files[0]!.id}`, { session: martaSession });
    expect(picture.statusCode, picture.body).toBe(200);
    expect(picture.headers['content-disposition']).toMatch(/^inline;/);
    expect(picture.headers['content-type']).toBe('image/png');
    expect(picture.headers['cache-control']).toBe('no-store');
    // A stranger's PDF is saved, never drawn on the page.
    const pdf = await call(portal, 'GET', `/desk/requests/${code}/files/${first!.files[1]!.id}`, { session: martaSession });
    expect(pdf.statusCode, pdf.body).toBe(200);
    expect(pdf.headers['content-disposition']).toMatch(/^attachment;/);
    expect(pdf.headers['content-type']).toBe('application/octet-stream');
    expect(pdf.rawPayload.equals(PDF)).toBe(true);
    // Nobody signed in downloads nothing; a row that is not this request's is not there.
    expect(portal.codeOf(await call(portal, 'GET', `/desk/requests/${code}/files/${first!.files[0]!.id}`))).toBe('PUBLIC_CLAIM_LEVEL');
    expect(portal.codeOf(await call(portal, 'GET', `/desk/requests/${code}/files/999999`, { session: martaSession }))).toBe('PUBLIC_REF_NOT_FOUND');

    // A reply takes its files the same way.
    const more = await uploaded('second.png', png({ width: 2, height: 2 }).bytes);
    const answered = await call(portal, 'POST', `/desk/requests/${code}/reply`, { session: martaSession, payload: { body: 'One more photo.', files: [more], retryKey: 'files-reply-0000-01' } });
    expect(answered.statusCode, answered.body).toBe(200);
    const after = (await call(portal, 'GET', `/desk/requests/${code}`, { session: martaSession })).json() as { data: { messages: { body: string; files: { name: string }[] }[] } };
    expect(after.data.messages.map((message) => message.files.map((file) => file.name))).toEqual([['photo.png', 'manual.pdf'], ['second.png']]);
    // A made-up id is refused before anything is written.
    const madeUp = await call(portal, 'POST', `/desk/requests/${code}/reply`, { session: martaSession, payload: { body: 'Ghost.', files: ['x'.repeat(32)], retryKey: 'files-reply-0000-02' } });
    expect(madeUp.json()).toMatchObject({ error: { params: { reason: 'files' } } });
    expect((await h.rows(`select count(*) as n from ${h.real('ticket_messages')} where body = 'Ghost.'`))[0]!['n']).toBe(0);
  });

  it('a guest proves a person sent each file, before a byte is read', async () => {
    const photo = png({ width: 3, height: 3 }).bytes;
    expect(portal.codeOf(await upload('photo.png', photo))).toBe('PUBLIC_PROOF_REQUIRED');
    // A proof for a form's write is not one for a file.
    expect(portal.codeOf(await upload('photo.png', photo, { proof: await proof('write') }))).toBe('PUBLIC_PROOF_REQUIRED');
    const taken = await upload('photo.png', photo, { proof: await proof('upload') });
    expect(taken.statusCode, taken.body).toBe(200);
    expect((taken.json() as { data: { kind: string } }).data.kind).toBe('png');
  });

  it('the confirm press opens the request for whoever pressed: a short session on its link key, never the code', async () => {
    await settingsRepo(h.meta).set('email.smtp', SMTP as never);
    await settingsRepo(h.meta).set('system.publicOrigin', ORIGIN);
    const form = { subject: 'Where is my order?', body: 'Two weeks now.', email: 'pia@guest.example', retryKey: 'files-guest-0000-01' };
    const sent = await call(portal, 'POST', '/desk/requests', { payload: form, proof: await proof('write') });
    expect(sent.statusCode, sent.body).toBe(200);
    expect(sent.json()).toMatchObject({ data: { code: null, waitsForConfirm: true } });
    const job = (await jobsRepo(h.meta).ofKindSince(EMAIL_SEND_JOB_KIND, 0)).find((one) => one.payload['templateKey'] === 'desk-confirm')!;
    const mail = await delivered(job);
    const token = new RegExp(`${ORIGIN.replaceAll('.', '\\.')}\\S*/confirm#([A-Za-z0-9_-]+)`).exec(mail.text)![1]!;
    // A ticket's link is closed until it is opened.
    const [ticket] = await h.rows(`select id, code, link_code, link_expires_at from ${h.real('tickets')} where email = 'pia@guest.example'`);
    expect(Date.parse(String(ticket!['link_expires_at']))).toBeLessThanOrEqual(Date.now());

    const pressed = await call(portal, 'POST', '/claim/row-confirm/take', { payload: { token } });
    expect(pressed.statusCode, pressed.body).toBe(200);
    const opened = (pressed.json() as { data: { confirmed: true; request: { code: string; key: string; session: string; expiresAt: number } } }).data;
    expect(opened.request).toMatchObject({ code: ticket!['code'], key: 'ticket-link' });
    expect(opened.request.expiresAt - Date.now()).toBeLessThanOrEqual(30 * 60_000);
    // Its code is kept (a mail that carries it still opens it), and works for 30 days from the press.
    const [now] = await h.rows(`select link_code, link_expires_at from ${h.real('tickets')} where id = ${String(ticket!['id'])}`);
    expect(now!['link_code']).toBe(ticket!['link_code']);
    expect(Date.parse(String(now!['link_expires_at'])) - Date.now()).toBeGreaterThan(29 * 86_400_000);
    // The reply carries no code of the link: only the session it opened.
    expect(pressed.body).not.toContain(String(now!['link_code']));
    const read = await call(linkDoor, 'GET', `/desk/requests/${opened.request.code}`, { session: opened.request.session });
    expect(read.statusCode, read.body).toBe(200);
    expect((read.json() as { data: { messages: { body: string }[] } }).data.messages.map((message) => message.body)).toEqual(['Two weeks now.']);
    const events = await h.rows(`select kind, data from ${h.real('ticket_events')} where ticket_id = ${String(ticket!['id'])} and kind = 'link'`);
    expect(events.map((event) => JSON.parse(String(event['data'])))).toEqual([{ by: 'confirm' }]);
    // The link once pressed is spent.
    expect((await call(portal, 'POST', '/claim/row-confirm/take', { payload: { token } })).statusCode).toBe(410);
    // A new code on the request closes the session at once.
    await h.rows(`update ${h.real('tickets')} set link_code = 'ZZZZZZZZZZZZZZZZ' where id = ${String(ticket!['id'])}`);
    expect(linkDoor.codeOf(await call(linkDoor, 'GET', `/desk/requests/${opened.request.code}`, { session: opened.request.session }))).toBe('PUBLIC_CLAIM_LEVEL');
  });

  it("a help article's file is anyone's while the article is public and published, and nobody's once it is not", async () => {
    const published = new Date(Date.now() - 86_400_000).toISOString();
    const pairing = await insert('kb_articles', { title: 'Pairing the thermostat', body: 'Hold the button.', visibility: 'public', language: 'en-US', published_at: published });
    const draft = await insert('kb_articles', { title: 'Next model', body: 'Soon.', visibility: 'draft', language: 'en-US', published_at: published });
    const attachTo = async (article: number, name: string): Promise<number> => {
      const id = await uploaded(name, PDF);
      const fileId = (await publicUploadsRepo(h.meta).findMany([id]))[0]!.fileId!;
      const row = await insert('kb_article_files', { article_id: article, file: fileId, name });
      // As the owner's own upload on that row: what staff attach is the row's own file.
      await filesRepo(h.meta).adoptStranger(fileId);
      await filesRepo(h.meta).attach(fileId, { connectionId: h.connectionId, table: tableIds['kb_article_files']!, pk: { id: row }, label: String(row) });
      return row;
    };
    const manual = await attachTo(pairing, 'manual.pdf');
    const secret = await attachTo(draft, 'next.pdf');

    const got = await call(portal, 'GET', `/desk/help/files/${String(manual)}`);
    expect(got.statusCode, got.body).toBe(200);
    expect(got.headers['content-type']).toBe('application/pdf');
    expect(got.rawPayload.equals(PDF)).toBe(true);
    // A draft's file is not there, nor a row that is none.
    expect(portal.codeOf(await call(portal, 'GET', `/desk/help/files/${String(secret)}`))).toBe('PUBLIC_REF_NOT_FOUND');
    expect(portal.codeOf(await call(portal, 'GET', '/desk/help/files/999999'))).toBe('PUBLIC_REF_NOT_FOUND');
    // Taken back into a draft, its file goes with it.
    await h.rows(`update ${h.real('kb_articles')} set visibility = 'internal' where id = ${String(pairing)}`);
    expect(portal.codeOf(await call(portal, 'GET', `/desk/help/files/${String(manual)}`))).toBe('PUBLIC_REF_NOT_FOUND');
    await h.rows(`update ${h.real('kb_articles')} set visibility = 'public', published_at = '${new Date(Date.now() + 86_400_000).toISOString()}' where id = ${String(pairing)}`);
    expect(portal.codeOf(await call(portal, 'GET', `/desk/help/files/${String(manual)}`))).toBe('PUBLIC_REF_NOT_FOUND');
    // A key that reads no articles reaches no help centre.
    expect(linkDoor.codeOf(await call(linkDoor, 'GET', `/desk/help/files/${String(manual)}`))).toBe('PUBLIC_REF_NOT_FOUND');
  });
});
