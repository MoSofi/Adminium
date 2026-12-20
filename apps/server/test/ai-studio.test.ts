// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Adminium Studio, forwarded: an add-on page's presets, credits and runs go to Studio on
 * adminium.app as the signed-in person, behind `ai.make`. Against a fake Studio served in this
 * process, on a real database of each engine: what a preset reads is the record's columns as the
 * person reads them, and nothing else; a picture goes cleaned; the pictures Studio makes come back
 * as the person's own unattached files, marked as made with AI.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import { appTablesRepo, filesRepo, manifestsRepo, overridesRepo, permissionsRepo, rolesRepo, settingsRepo, studioRunsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { studioConfig } from '../src/ai-studio/config.js';
import { runIntrospection } from '../src/connections/introspect.js';
import { NEVER_ARCHIVED_TABLES } from '../src/archive/policy.js';
import { png } from './picture-images.js';
import { ENGINES, world, type PersonName, type World } from './row-limit-world.js';

type Reply = { statusCode: number; body: string };
type Who = PersonName | 'owner';

const KEY = 'studio-test-key-1';
const MADE_AT = '2026-12-19T10:00:00.000Z';
const PICTURE = png({ width: 3, height: 2, fill: 40 }).bytes;
/** A print file and a video, as Studio's print and video steps hand them back (bytes that sniff as each). */
const PDF = Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n', 'latin1');
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom', 'latin1'), Buffer.from([0, 0, 2, 0]), Buffer.from('isomiso2', 'latin1'), Buffer.alloc(64)]);

const PRESET = {
  id: 'crm/follow-up',
  app: 'crm@1.2.0',
  kind: 'run',
  label: 'A follow-up',
  description: 'A follow-up email for this deal.',
  credits: 4,
  inputs: [
    { id: 'tone', kind: 'text', label: 'Tone', required: false, max: 200, multiline: false },
    { id: 'photo', kind: 'picture', label: 'A photo', required: false, maxBytes: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'] },
  ],
  reads: [
    { table: 'deals', columns: ['title', 'amount'] },
    { table: 'companies', as: 'company', via: 'company_id', columns: ['name'] },
    { table: 'followups', as: 'followups', of: 'deal_id', last: 2, columns: ['note'] },
  ],
  outputs: [
    { field: 'subject', kind: 'text', label: 'Subject', to: { email: 'subject' } },
    { field: 'picture', kind: 'picture', label: 'Picture', to: { table: 'deals', column: 'title' } },
  ],
};

/** A print preset: the deal, beside the one row of two settings tables, the app's and the Customiser add-on's. */
const PRINT = {
  ...PRESET,
  id: 'crm/print',
  kind: 'job',
  max_pictures: 8,
  inputs: [{ id: 'photo', kind: 'picture', label: 'A photo', required: false }],
  reads: [
    { table: 'deals', columns: ['title'] },
    { table: 'crews', as: 'settings', single: true, columns: ['name', 'id'] },
    { table: 'settings', as: 'customiser', single: true, addOn: 'customiser', columns: ['name', 'user_id'] },
  ],
};

/** A preset of an app that prefixes its tables: Online Shop's `products` is `ecommerce_shop_products` on the database. */
const SHOP = {
  ...PRESET,
  id: 'ecommerce-shop/product-texts',
  app: 'ecommerce-shop@0.2.28',
  inputs: [],
  reads: [{ table: 'products', columns: ['name'] }],
};

interface Seen {
  method: string;
  url: string;
  authorization: string | undefined;
  body: Record<string, unknown> | null;
}

/** The fake Studio: what it was asked, and how it answers the next run. */
class FakeStudio {
  server!: Server;
  seen: Seen[] = [];
  mode: 'done' | 'refuse' | 'job' | 'print' | 'slow' | 'rows' | 'files' = 'done';
  /** A job's polls answered "running" before it is done. */
  jobPolls = 0;

  get url(): string {
    return `http://127.0.0.1:${String((this.server.address() as AddressInfo).port)}/studio/v1`;
  }

  hits(path: string): Seen[] {
    return this.seen.filter((one) => one.url.startsWith(`/studio/v1/${path}`));
  }

  async start(): Promise<void> {
    this.server = createServer((req, res) => void this.answer(req, res));
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
  }

  async stop(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  private run(id: string, state: string, results?: unknown[]): Record<string, unknown> {
    return { api: 'studio-api@1', id, preset: PRESET.id, state, credits: 4, charged: state === 'done' ? 4 : 0, free: false, error: null, created_at: MADE_AT, finished_at: state === 'done' ? MADE_AT : null, ...(results === undefined ? {} : { results }) };
  }

  private results(): unknown[] {
    return [
      { field: 'subject', kind: 'text', value: 'Following up on Deal 1' },
      { field: 'picture', kind: 'picture', mime: 'image/png', bytes: PICTURE.toString('base64'), made: { service: 'adminium-studio', preset: PRESET.id, model: 'gpt-image-2', at: MADE_AT } },
    ];
  }

  /** A run that makes a number, two pictures and new rows, the second row taking the second picture (`studio-api@1`). */
  private rows(): unknown[] {
    const picture = { field: 'picture', kind: 'picture', mime: 'image/png', bytes: PICTURE.toString('base64'), made: { service: 'adminium-studio', preset: PRESET.id, model: 'gpt-image-2', at: MADE_AT } };
    return [
      picture,
      picture,
      { field: 'minutes', kind: 'number', value: 25 },
      {
        field: 'media',
        kind: 'rows',
        value: [
          { ref: 'one', table: 'media', values: { title: 'First', made_with_ai: true }, links: { for_record: '$record' }, files: { file: 'picture#0' } },
          { ref: 'two', table: 'media', values: { title: 'Second' }, links: { parent: 'one' }, files: { file: 'picture#1', thumb: 'picture#7' } },
          { ref: 'deal', table: 'deals', values: { title: 'A deal of its own' } },
        ],
      },
    ];
  }

  /** A print run: its preview, its PDF and a video, a row that takes the PDF, and a note of Studio's. */
  private files(): unknown[] {
    const made = { service: 'adminium-studio', preset: PRESET.id, model: 'print-300dpi', at: MADE_AT };
    return [
      { field: 'preview', kind: 'picture', mime: 'image/png', bytes: PICTURE.toString('base64'), made },
      { field: 'print', kind: 'file', mime: 'application/pdf', name: 'Poster A3 (print).pdf', bytes: PDF.toString('base64'), made },
      { field: 'video', kind: 'file', mime: 'video/mp4', name: 'Poster video.mp4', bytes: MP4.toString('base64'), made },
      { field: 'media', kind: 'rows', value: [{ ref: 'one', table: 'media', values: { title: 'Poster' }, files: { file: 'print#0', clip: 'video#0' } }] },
    ];
  }

  private async answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const text = Buffer.concat(chunks).toString('utf8');
    const url = req.url ?? '';
    this.seen.push({ method: req.method ?? '', url, authorization: req.headers.authorization, body: text === '' ? null : (JSON.parse(text) as Record<string, unknown>) });
    const send = (status: number, body: unknown): void => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.headers.authorization !== `Bearer ${KEY}`) return send(401, { error: { message: 'Unknown Studio key.', type: 'invalid_api_key' } });
    if (req.method === 'GET' && url.startsWith('/studio/v1/presets')) {
      const lang = new URL(url, 'http://x').searchParams.get('lang');
      return send(200, { api: 'studio-api@1', lang, presets: [PRESET, PRINT, SHOP] });
    }
    if (req.method === 'GET' && url === '/studio/v1/credits') {
      return send(200, { api: 'studio-api@1', tier: 'paid', credits_left: 120, payg: { on: false, left: 0 }, resets_at: null, free_run: false, billing_url: 'https://adminium.app/account/billing/' });
    }
    if (req.method === 'POST' && url === '/studio/v1/runs') {
      if (this.mode === 'refuse') {
        return send(429, { error: { message: 'This needs 4 credits, and this plan’s AI credits for this month have 1 credit left.', type: 'insufficient_quota', reason: 'paid-credits', credits_needed: 4, credits_left: 1, billing_url: 'https://adminium.app/account/billing/' } });
      }
      if (this.mode === 'slow') {
        await new Promise((resolve) => setTimeout(resolve, 3_000));
        if (!res.destroyed) send(200, this.run('run_slow', 'done', []));
        return;
      }
      // A long job: 202, its id, waiting its turn (`studio-api@1`).
      if (this.mode === 'job') return send(202, { ...this.run('run_job', 'running'), kind: 'job', job: 'run_job', queued: true, poll_after: 5 });
      if (this.mode === 'print') {
        const id = `run_print_${String(this.seen.length)}`;
        return send(202, { ...this.run(id, 'running'), preset: PRINT.id, kind: 'job', job: id, queued: true, poll_after: 5 });
      }
      if (this.mode === 'rows') return send(200, this.run('run_rows', 'done', this.rows()));
      if (this.mode === 'files') return send(200, { ...this.run(`run_files_${String(this.seen.length)}`, 'done', this.files()), notes: ['print: the art was upscaled 4x'] });
      return send(200, this.run(`run_${String(this.seen.length)}`, 'done', this.results()));
    }
    if (req.method === 'GET' && url === '/studio/v1/runs/run_job') {
      this.jobPolls += 1;
      const job = { kind: 'job', job: 'run_job' };
      return send(200, this.jobPolls < 2 ? { ...this.run('run_job', 'running'), ...job, queued: false, poll_after: 5 } : { ...this.run('run_job', 'done', this.results()), ...job, queued: false });
    }
    // A job started before this server restarted, done since.
    if (req.method === 'GET' && url === '/studio/v1/runs/run_before_restart') return send(200, { ...this.run('run_before_restart', 'done', this.files()), kind: 'job', job: 'run_before_restart', queued: false });
    if (req.method === 'GET' && url === '/studio/v1/runs/run_failed') return send(200, { ...this.run('run_failed', 'failed'), kind: 'job', job: 'run_failed', error: 'The print step failed.' });
    return send(404, { error: { message: 'Not a Studio route.', type: 'not_found' } });
  }
}

describe('the Studio runs this server keeps', () => {
  it('are never carried in an archive: another copy of this server has no such runs', () => {
    expect(NEVER_ARCHIVED_TABLES).toContain('adminium_studio_runs');
  });
});

describe('where Studio is, and with which key', () => {
  it('is off without an address, or without a key that may go there', () => {
    expect(studioConfig({})).toBeNull();
    expect(studioConfig({ ADMINIUM_STUDIO_URL: 'https://adminium.app/studio/v1' })).toBeNull();
    expect(studioConfig({ ADMINIUM_STUDIO_URL: 'https://adminium.app/studio/v1/', ADMINIUM_STUDIO_KEY: 'k1' })).toEqual({ url: 'https://adminium.app/studio/v1', key: 'k1' });
  });

  it('takes the AI gateway’s token only while the gateway has Studio’s origin', () => {
    const studio = 'https://adminium.app/studio/v1';
    expect(studioConfig({ ADMINIUM_STUDIO_URL: studio, ADMINIUM_AI_COMPATIBLE_BASE_URL: 'https://adminium.app/ai/v1', ADMINIUM_AI_COMPATIBLE_API_KEY: 'gw' })?.key).toBe('gw');
    // A server pointed at its own model keeps that model's key to itself.
    expect(studioConfig({ ADMINIUM_STUDIO_URL: studio, ADMINIUM_AI_COMPATIBLE_BASE_URL: 'https://llm.example.com/v1', ADMINIUM_AI_COMPATIBLE_API_KEY: 'theirs' })).toBeNull();
    expect(studioConfig({ ADMINIUM_STUDIO_URL: studio, ADMINIUM_AI_COMPATIBLE_API_KEY: 'gw' })).toBeNull();
    // A Studio key of its own wins.
    expect(studioConfig({ ADMINIUM_STUDIO_URL: studio, ADMINIUM_STUDIO_KEY: 'own', ADMINIUM_AI_COMPATIBLE_BASE_URL: 'https://adminium.app/ai/v1', ADMINIUM_AI_COMPATIBLE_API_KEY: 'gw' })?.key).toBe('own');
  });
});

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`Adminium Studio, forwarded [${dialect}]`, () => {
    const studio = new FakeStudio();
    let w: World;
    let deals: string;
    const cookies = new Map<Who, string>();
    const as = async (who: Who): Promise<string> => {
      if (!cookies.has(who)) cookies.set(who, who === 'owner' ? w.owner.cookie : (await w.signIn(who)).cookie);
      return cookies.get(who)!;
    };
    const call = async (who: Who, method: 'GET' | 'POST', url: string, payload?: unknown, headers: Record<string, string> = {}): Promise<Reply> =>
      (await w.app.inject({ method, url: `/api/v1/${url}`, headers: { cookie: await as(who), ...headers }, ...(payload === undefined ? {} : { payload: payload as never }) })) as unknown as Reply;
    const json = <T = Record<string, unknown>>(res: Reply): T => JSON.parse(res.body) as T;
    /** A picture `who` uploads for the deals table, not yet in any row. */
    const upload = async (who: Who, bytes: Buffer): Promise<string> => {
      const query = new URLSearchParams({ connectionId: w.connectionId, table: deals, filename: 'shot.png' });
      const res = await call(who, 'POST', `files?${query.toString()}`, bytes, { 'content-type': 'image/png' });
      expect(res.statusCode, res.body).toBe(201);
      return json<{ data: { id: string } }>(res).data.id;
    };
    const run = (who: Who, body: Record<string, unknown>): Promise<Reply> => call(who, 'POST', 'ai/studio/runs', body);
    const record = (id = 1) => ({ connectionId: w.connectionId, table: 'deals', id });

    beforeAll(async () => {
      await studio.start();
      w = await world(dialect, { env: { ADMINIUM_STUDIO_URL: studio.url, ADMINIUM_STUDIO_KEY: KEY }, compose: { studioSeam: { runTimeoutMs: 400 } } });
      deals = w.id('deals');
      // Online Shop's products, under its prefix, read before any request: its install is recorded by the last test.
      await w.run('CREATE TABLE ecommerce_shop_products (id INTEGER PRIMARY KEY, name VARCHAR(100) NOT NULL, description TEXT)');
      await w.run("INSERT INTO ecommerce_shop_products (id, name, description) VALUES (1, 'Pine Mug 12 oz', 'A mug')");
      await runIntrospection({ manager: w.manager, meta: w.meta, connectionId: w.connectionId });
      // An app installed here: what Studio fits its presets to.
      await manifestsRepo(w.meta, { encrypt: (value) => value, decrypt: (value) => value }).install({ manifestKey: 'crm', version: '1.2.0', kind: 'app', source: 'file', document: {}, status: 'installed' });
      // An add-on installed here, whose table is kept under its prefix: `media` is `media_media` on this database.
      const media = await manifestsRepo(w.meta, { encrypt: (value) => value, decrypt: (value) => value }).install({ manifestKey: 'media', version: '0.1.0', kind: 'add-on', source: 'file', document: {}, status: 'installed' });
      await appTablesRepo(w.meta).record({ appKey: 'media', manifestId: media.row.id, connectionId: w.connectionId, ref: 'media', tableName: 'media_media', owned: true, state: 'created', prefix: 'media_' });
      // The Customiser add-on, whose `settings` is the agents table on this database.
      const customiser = await manifestsRepo(w.meta, { encrypt: (value) => value, decrypt: (value) => value }).install({ manifestKey: 'customiser', version: '0.1.0', kind: 'add-on', source: 'file', document: {}, status: 'installed' });
      await appTablesRepo(w.meta).record({ appKey: 'customiser', manifestId: customiser.row.id, connectionId: w.connectionId, ref: 'settings', tableName: w.id('agents'), owned: true, state: 'created', prefix: '' });
      const all = { actions: ['read', 'create', 'update'] as never };
      // Dana makes content: she reads and writes deals, reads companies, follow-ups, crews and agents.
      await w.role('maker', { deals: all, companies: { actions: ['read'] as never }, followups: { actions: ['read'] as never }, crews: { actions: ['read'] as never }, agents: { actions: ['read'] as never } });
      await w.system('maker', ['ai.make']);
      await w.give('dana', 'maker');
      // Omar reads the same and may not make anything.
      await w.role('reader', { deals: all, companies: { actions: ['read'] as never }, followups: { actions: ['read'] as never } });
      await w.give('omar', 'reader');
      // Lena makes content, and reads a deal's title alone.
      const lena = (await rolesRepo(w.meta).create({ slug: 'narrow', name: 'narrow' })).id;
      const none = { create: false, update: false, delete: false, export: false, import: false };
      await permissionsRepo(w.meta).grant(lena, 'table', `${w.connectionId}/${deals}`, { read: true, ...none, readLimit: { readable: ['title'] } } as never);
      for (const table of ['companies', 'followups'] as const) await permissionsRepo(w.meta).grant(lena, 'table', `${w.connectionId}/${w.id(table)}`, { read: true, ...none } as never);
      await w.system('narrow', ['ai.make']);
      await w.give('lena', 'narrow');
    }, 120_000);

    afterAll(async () => {
      await w?.close();
      await studio.stop();
    });

    beforeEach(() => {
      studio.seen = [];
      studio.mode = 'done';
    });

    it('passes the presets through, in the person’s language and for the apps installed, once a minute', async () => {
      const first = await call('dana', 'GET', 'ai/studio/presets');
      expect(first.statusCode, first.body).toBe(200);
      // Beside them, each app's and add-on's tables as this database names them: only the installs' own.
      expect(json(first)).toEqual({ api: 'studio-api@1', lang: 'en-US', presets: [PRESET, PRINT, SHOP], tables: { crm: {}, customiser: { settings: w.id('agents') }, media: { media: 'media_media' } } });
      const second = await call('dana', 'GET', 'ai/studio/presets');
      expect(json(second)).toEqual(json(first));
      const hits = studio.hits('presets');
      expect(hits).toHaveLength(1);
      const asked = new URL(hits[0]!.url, 'http://x').searchParams;
      // Apps and add-ons apart, as Studio reads them.
      expect(asked.get('apps')!.split(',')).toEqual(['crm@1.2.0']);
      expect(asked.get('addons')!.split(',')).toEqual(['customiser@0.1.0', 'media@0.1.0']);
      expect(asked.get('lang')).toBe('en-US');
      expect(hits[0]!.authorization).toBe(`Bearer ${KEY}`);
    });

    it('passes the credits through', async () => {
      const res = await call('dana', 'GET', 'ai/studio/credits');
      expect(res.statusCode, res.body).toBe(200);
      expect(json(res)).toMatchObject({ tier: 'paid', credits_left: 120, billing_url: 'https://adminium.app/account/billing/' });
    });

    it('runs a preset on a record and a photo: only the columns it reads leave, the photo cleaned, the picture kept as the person’s own', async () => {
      const shot = png({ width: 4, height: 4, text: 'Taken at 52.37N 4.89E', exif: true });
      const photo = await upload('dana', shot.bytes);
      const res = await run('dana', { preset: PRESET.id, inputs: { tone: 'warm', photo: { fileId: photo }, notes: 'not asked for' }, record: record(1) });
      expect(res.statusCode, res.body).toBe(200);

      const sent = studio.hits('runs')[0]!.body!;
      expect(sent.preset).toBe(PRESET.id);
      expect(sent.language).toBe('en-US');
      expect(sent.apps).toEqual(['crm@1.2.0']);
      expect(sent.addons).toEqual(['customiser@0.1.0', 'media@0.1.0']);
      // The inputs the preset asks for, and the photo without its camera notes.
      expect(sent.inputs).toEqual({ tone: 'warm', photo: { mime: 'image/png', data: shot.clean.toString('base64') } });
      // The record: its columns in `reads`, the company it links to, its last two follow-ups, and nothing else.
      expect(sent.record).toEqual({
        table: 'deals',
        values: { title: 'Deal 1', amount: 12000, company: { name: 'Harbour Hotels' }, followups: [{ note: 'Send the samples' }, { note: 'Ring Harbour' }] },
      });
      expect(JSON.stringify(sent)).not.toMatch(/owner_id|company_id|"state"|Taken at/);

      const body = json<{ id: string; charged: number; results: Record<string, unknown>[] }>(res);
      expect(body.charged).toBe(4);
      expect(body.results[0]).toEqual({ field: 'subject', kind: 'text', value: 'Following up on Deal 1' });
      const picture = body.results[1]!;
      expect(picture).toMatchObject({ field: 'picture', kind: 'picture', mime: 'image/png', made: { service: 'adminium-studio', model: 'gpt-image-2' } });
      expect(picture).not.toHaveProperty('bytes');
      const file = (await filesRepo(w.meta).findById(String(picture.fileId)))!;
      expect(file.uploadedBy).toBe(w.people.dana);
      expect(file.attachedAt).toBeNull();
      expect(file.entityConnectionId).toBe(w.connectionId);
      expect(file.kind).toBe('upload');
      expect(file.made).toEqual({ by: 'ai', service: 'adminium-studio', model: 'gpt-image-2', at: MADE_AT, preset: PRESET.id });
      // The person reads it like any upload of theirs.
      const content = await call('dana', 'GET', `files/${file.id}/content`);
      expect(content.statusCode).toBe(200);

      const audit = await w.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', 'studio.run').execute();
      expect(audit).toHaveLength(1);
      expect(audit[0]!.actorId).toBe(w.people.dana);
      const logged = JSON.stringify(audit[0]);
      expect(logged).toContain(file.id);
      expect(logged).toContain(PRESET.id);
      expect(logged).not.toContain('warm');
    });

    it('passes a number and new rows through: each row’s table as this database names it, its pictures by file id, nothing written', async () => {
      studio.mode = 'rows';
      const before = (await w.rows('SELECT COUNT(*) AS n FROM deals'))[0]!;
      const res = await run('dana', { preset: PRESET.id, inputs: {}, record: record(1) });
      expect(res.statusCode, res.body).toBe(200);
      const results = json<{ results: Record<string, unknown>[] }>(res).results;
      const pictures = results.filter((one) => one.kind === 'picture').map((one) => String(one.fileId));
      expect(pictures).toHaveLength(2);
      expect(results.find((one) => one.kind === 'number')).toEqual({ field: 'minutes', kind: 'number', value: 25 });
      expect(results.find((one) => one.kind === 'rows')!.value).toEqual([
        { ref: 'one', table: 'media_media', values: { title: 'First', made_with_ai: true }, links: { for_record: '$record' }, files: { file: pictures[0] } },
        // A picture the run did not make is left out of the row.
        { ref: 'two', table: 'media_media', values: { title: 'Second' }, links: { parent: 'one' }, files: { file: pictures[1] } },
        // A table no install records is the database's own name.
        { ref: 'deal', table: 'deals', values: { title: 'A deal of its own' } },
      ]);
      expect(res.body).not.toContain('"bytes"');
      // The page saves the rows as the person; this server wrote none.
      expect((await w.rows('SELECT COUNT(*) AS n FROM deals'))[0]).toEqual(before);
    });

    it('keeps a print PDF and a video as the person’s own files, made with AI, and names them in the new rows', async () => {
      studio.mode = 'files';
      const res = await run('dana', { preset: PRESET.id, inputs: {}, record: record(1) });
      expect(res.statusCode, res.body).toBe(200);
      const body = json<{ results: Record<string, unknown>[]; notes: string[] }>(res);
      expect(res.body).not.toContain('"bytes"');
      // Studio's note passes through.
      expect(body.notes).toEqual(['print: the art was upscaled 4x']);
      const [preview, print, video, rows] = body.results;
      expect(preview).toMatchObject({ field: 'preview', kind: 'picture', mime: 'image/png' });
      expect(print).toMatchObject({ field: 'print', kind: 'file', mime: 'application/pdf', name: 'Poster A3 print.pdf', sizeBytes: PDF.length, made: { service: 'adminium-studio', model: 'print-300dpi' } });
      expect(video).toMatchObject({ field: 'video', kind: 'file', mime: 'video/mp4', name: 'Poster video.mp4' });
      for (const one of [print, video]) {
        const file = (await filesRepo(w.meta).findById(String(one!.fileId)))!;
        expect(file.uploadedBy).toBe(w.people.dana);
        expect(file.attachedAt).toBeNull();
        expect(file.made).toEqual({ by: 'ai', service: 'adminium-studio', model: 'print-300dpi', at: MADE_AT, preset: PRESET.id });
        const content = await call('dana', 'GET', `files/${file.id}/content`);
        expect(content.statusCode).toBe(200);
      }
      expect(rows!.value).toEqual([{ ref: 'one', table: 'media_media', values: { title: 'Poster' }, files: { file: print!.fileId, clip: video!.fileId } }]);
    });

    it('keeps no file of a kind this server does not take, and says so in the notes', async () => {
      studio.mode = 'files';
      const before = await settingsRepo(w.meta).get('files.allowedTypes');
      await settingsRepo(w.meta).set('files.allowedTypes', ['png', 'jpeg', 'webp', 'pdf']);
      try {
        const res = await run('dana', { preset: PRESET.id, inputs: {}, record: record(1) });
        expect(res.statusCode, res.body).toBe(200);
        const body = json<{ results: Record<string, unknown>[]; notes: string[] }>(res);
        expect(body.results.map((one) => one.field)).toEqual(['preview', 'print', 'media']);
        expect(body.notes).toEqual(['print: the art was upscaled 4x', expect.stringMatching(/^video: not kept, this server takes no MP4 files/)]);
        // The row is saved without the video it named.
        expect((body.results[2]!.value as { files: Record<string, string> }[])[0]!.files).toEqual({ file: body.results[1]!.fileId });
      } finally {
        await settingsRepo(w.meta).set('files.allowedTypes', before);
      }
    });

    it('reads the one row of a settings table, an add-on’s own when it names one, never a personal column', async () => {
      studio.mode = 'print';
      // The agents' person is somebody's personal data.
      const pii = await overridesRepo(w.meta).create({ connectionId: w.connectionId, op: 'column.pii', tableName: w.id('agents'), columnName: 'user_id', value: { masked: true, kind: 'name' }, origin: 'user' } as never);
      try {
        const res = await run('dana', { preset: PRINT.id, inputs: {}, record: record(1) });
        expect(res.statusCode, res.body).toBe(202);
        expect(studio.hits('runs')[0]!.body!.record).toEqual({ table: 'deals', values: { title: 'Deal 1', settings: { name: 'Crew one', id: 1 }, customiser: { name: 'Dana' } } });
        // Somebody who reads neither settings table sends neither.
        studio.seen = [];
        expect((await run('lena', { preset: PRINT.id, inputs: {}, record: record(1) })).statusCode).toBe(202);
        expect(studio.hits('runs')[0]!.body!.record).toEqual({ table: 'deals', values: { title: 'Deal 1' } });
      } finally {
        await w.meta.db.deleteFrom('adminium_schema_overrides').where('id', '=', pii.id).execute();
      }
    });

    it('takes up to the preset’s own number of photos, eight for a slide video, and no more', async () => {
      studio.mode = 'print';
      const photos = await Promise.all(Array.from({ length: 5 }, (_, i) => upload('dana', png({ fill: 10 + i }).bytes)));
      const five = Object.fromEntries(photos.map((fileId, i) => [`p${String(i)}`, { fileId }]));
      // Four is the most for a preset that says nothing.
      const refused = await run('dana', { preset: PRESET.id, inputs: five, record: record(1) });
      expect(refused.statusCode, refused.body).toBe(422);
      expect(studio.hits('runs')).toHaveLength(0);
      const nine = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`p${String(i)}`, { fileId: photos[i % 5]! }]));
      expect((await run('dana', { preset: PRINT.id, inputs: nine, record: record(1) })).statusCode).toBe(422);
      expect((await run('dana', { preset: PRINT.id, inputs: five, record: record(1) })).statusCode).toBe(202);
    });

    it('sends a column the person does not read to nobody', async () => {
      const res = await run('lena', { preset: PRESET.id, inputs: {}, record: record(1) });
      expect(res.statusCode, res.body).toBe(200);
      const values = (studio.hits('runs')[0]!.body!.record as { values: Record<string, unknown> }).values;
      expect(values.title).toBe('Deal 1');
      expect(values).not.toHaveProperty('amount');
      // Her read leaves out the link to the company: the company is not reached through it.
      expect(values).not.toHaveProperty('company');
    });

    it('passes a text-only result through, and keeps the pictures for the database named', async () => {
      const res = await run('dana', { preset: PRESET.id, inputs: { tone: 'short' }, connectionId: w.connectionId });
      expect(res.statusCode, res.body).toBe(200);
      expect(studio.hits('runs')[0]!.body).not.toHaveProperty('record');
      const picture = json<{ results: Record<string, unknown>[] }>(res).results[1]!;
      expect((await filesRepo(w.meta).findById(String(picture.fileId)))!.entityConnectionId).toBe(w.connectionId);
    });

    it('passes a refusal through with Studio’s words and status', async () => {
      studio.mode = 'refuse';
      const res = await run('dana', { preset: PRESET.id, inputs: {}, record: record(1) });
      expect(res.statusCode, res.body).toBe(429);
      const error = json<{ error: { code: string; message: string; details: Record<string, unknown> } }>(res).error;
      expect(error.code).toBe('STUDIO_NO_CREDITS');
      expect(error.message).toMatch(/^This needs 4 credits/);
      expect(error.details).toMatchObject({ type: 'insufficient_quota', reason: 'paid-credits', credits_needed: 4, billing_url: 'https://adminium.app/account/billing/' });
    });

    it('answers a long job’s id, and keeps its pictures once, when a poll finds it done', async () => {
      studio.mode = 'job';
      studio.jobPolls = 0;
      const started = await run('dana', { preset: PRESET.id, inputs: {}, record: record(3) });
      expect(started.statusCode, started.body).toBe(202);
      expect(json(started)).toMatchObject({ id: 'run_job', job: 'run_job', state: 'running', queued: true, poll_after: 5 });
      expect(json(started)).not.toHaveProperty('results');

      // Somebody else's run is not there for them.
      expect((await call('lena', 'GET', 'ai/studio/runs/run_job')).statusCode).toBe(404);
      const running = await call('dana', 'GET', 'ai/studio/runs/run_job');
      expect(json(running)).toMatchObject({ state: 'running' });
      const done = await call('dana', 'GET', 'ai/studio/runs/run_job');
      const picture = json<{ results: Record<string, unknown>[] }>(done).results[1]!;
      expect(picture.fileId).toEqual(expect.any(String));
      const again = await call('dana', 'GET', 'ai/studio/runs/run_job');
      expect(json<{ results: Record<string, unknown>[] }>(again).results[1]!.fileId).toBe(picture.fileId);
      const kept = await w.meta.db.selectFrom('adminium_files').select('id').where('made', 'is not', null).where('uploadedBy', '=', w.people.dana).execute();
      expect(kept.filter((row) => row.id === picture.fileId)).toHaveLength(1);
      expect((await w.meta.db.selectFrom('adminium_audit_log').select('id').where('action', '=', 'studio.run.done').execute()).length).toBe(1);
      // Kept in the table, whose it is and what came back.
      expect(await studioRunsRepo(w.meta).find('run_job')).toMatchObject({ userId: w.people.dana, preset: PRESET.id, state: 'done', fileIds: [picture.fileId] });
    });

    it('polls a job this server started before a restart from its table, for its person alone', async () => {
      // A run kept only in the table: no process memory knows it.
      await studioRunsRepo(w.meta).record({ id: 'run_before_restart', userId: w.people.dana, preset: PRESET.id, appKey: 'crm', connectionId: w.connectionId, state: 'running' }, Date.now() - 3_600_000);
      expect((await call('lena', 'GET', 'ai/studio/runs/run_before_restart')).statusCode).toBe(404);
      const done = await call('dana', 'GET', 'ai/studio/runs/run_before_restart');
      expect(done.statusCode, done.body).toBe(200);
      const results = json<{ results: Record<string, unknown>[] }>(done).results;
      expect(results.find((one) => one.field === 'print')).toMatchObject({ kind: 'file', mime: 'application/pdf' });
      // Media's table as this database names it, found again from the row's database.
      expect((results.find((one) => one.kind === 'rows')!.value as { table: string }[])[0]!.table).toBe('media_media');
      const again = json<{ results: Record<string, unknown>[] }>(await call('dana', 'GET', 'ai/studio/runs/run_before_restart')).results;
      expect(again).toEqual(results);
      expect((await studioRunsRepo(w.meta).find('run_before_restart'))!.fileIds).toHaveLength(3);
    });

    it('marks a job Studio failed, and keeps nothing for it', async () => {
      await studioRunsRepo(w.meta).record({ id: 'run_failed', userId: w.people.dana, preset: PRESET.id, appKey: 'crm', connectionId: w.connectionId, state: 'running' }, Date.now());
      const res = await call('dana', 'GET', 'ai/studio/runs/run_failed');
      expect(json(res)).toMatchObject({ state: 'failed', error: 'The print step failed.' });
      expect(await studioRunsRepo(w.meta).find('run_failed')).toMatchObject({ state: 'failed', results: null, fileIds: [] });
    });

    it('refuses a person without “Make content with AI”, before Studio is asked anything', async () => {
      for (const res of [await call('omar', 'GET', 'ai/studio/presets'), await call('omar', 'GET', 'ai/studio/credits'), await run('omar', { preset: PRESET.id, inputs: {}, record: record(1) })]) {
        expect(res.statusCode, res.body).toBe(403);
        expect(json<{ error: { details: { permission: string } } }>(res).error.details.permission).toBe('system:ai:make');
      }
      expect(studio.seen).toHaveLength(0);
    });

    it('refuses a file the person may not read, and a record they cannot open, before Studio is asked anything', async () => {
      const omars = await upload('omar', png({ fill: 99 }).bytes);
      const res = await run('dana', { preset: PRESET.id, inputs: { photo: { fileId: omars } }, record: record(1) });
      expect(res.statusCode, res.body).toBe(404);
      const missing = await run('dana', { preset: PRESET.id, inputs: {}, record: record(404) });
      expect(missing.statusCode, missing.body).toBe(404);
      expect(studio.seen).toHaveLength(0);
    });

    it('answers a Studio that is too slow with a 504 that names neither its address nor its key', async () => {
      studio.mode = 'slow';
      const res = await run('dana', { preset: PRESET.id, inputs: {}, record: record(1) });
      expect(res.statusCode, res.body).toBe(504);
      expect(json<{ error: { code: string } }>(res).error.code).toBe('STUDIO_TIMEOUT');
      expect(res.body).not.toContain('127.0.0.1');
      expect(res.body).not.toContain(KEY);
    });

    it('tells the dashboard who may offer Studio', async () => {
      const allowed = async (who: Who): Promise<boolean> => json<{ data: { studio: { allowed: boolean } } }>(await call(who, 'GET', 'bootstrap')).data.studio.allowed;
      expect(await allowed('dana')).toBe(true);
      expect(await allowed('omar')).toBe(false);
    });

    it('runs a preset of an app that prefixes its tables on a record named by its short name, or by its real one', async () => {
      const crypto = { encrypt: (value: string) => value, decrypt: (value: string) => value };
      const shop = await manifestsRepo(w.meta, crypto).install({ manifestKey: 'ecommerce-shop', version: '0.2.28', kind: 'app', source: 'file', document: {}, connectionId: w.connectionId, status: 'installed' });
      await appTablesRepo(w.meta).record({ appKey: 'ecommerce-shop', manifestId: shop.row.id, connectionId: w.connectionId, ref: 'products', tableName: 'ecommerce_shop_products', owned: true, state: 'created', prefix: 'ecommerce_shop_' });
      // A table an uninstalled app left behind is nobody's: it is not named.
      await appTablesRepo(w.meta).record({ appKey: 'gone-app', manifestId: null, connectionId: w.connectionId, ref: 'products', tableName: 'gone_app_products', owned: true, state: 'created', prefix: 'gone_app_' });
      const products = (await w.model()).tables.find((table) => table.name === 'ecommerce_shop_products')!.id;
      const maker = (await rolesRepo(w.meta).findBySlug('maker'))!.id;
      await permissionsRepo(w.meta).grant(maker, 'table', `${w.connectionId}/${products}`, { read: true, create: false, update: false, delete: false, export: false, import: false } as never);

      const presets = json<{ tables: Record<string, Record<string, string>> }>(await call('dana', 'GET', 'ai/studio/presets'));
      expect(presets.tables).toEqual({ crm: {}, customiser: { settings: w.id('agents') }, 'ecommerce-shop': { products: 'ecommerce_shop_products' }, media: { media: 'media_media' } });

      for (const table of ['products', 'ecommerce_shop_products']) {
        studio.seen = [];
        const res = await run('dana', { preset: SHOP.id, inputs: {}, record: { connectionId: w.connectionId, table, id: 1 } });
        expect(res.statusCode, res.body).toBe(200);
        // Studio is told the preset's short name, and the row's columns it reads.
        expect(studio.hits('runs')[0]!.body!.record).toEqual({ table: 'products', values: { name: 'Pine Mug 12 oz' } });
      }
      // A short name no install made here is still not found.
      const missing = await run('dana', { preset: SHOP.id, inputs: {}, record: { connectionId: w.connectionId, table: 'nothing_here', id: 1 } });
      expect(missing.statusCode, missing.body).toBe(404);
    });
  });
}

describe('Adminium Studio switched off', () => {
  let w: World;
  beforeAll(async () => {
    w = await world('sqlite');
  }, 120_000);
  afterAll(async () => {
    await w?.close();
  });

  it('answers 404 STUDIO_OFF on every route, and the dashboard offers nothing', async () => {
    for (const [method, url] of [['GET', 'ai/studio/presets'], ['GET', 'ai/studio/credits'], ['POST', 'ai/studio/runs'], ['GET', 'ai/studio/runs/run_1']] as const) {
      const res = await w.app.inject({ method, url: `/api/v1/${url}`, headers: { cookie: w.owner.cookie }, ...(method === 'POST' ? { payload: { preset: 'crm/follow-up' } } : {}) });
      expect(res.statusCode, res.body).toBe(404);
      expect((JSON.parse(res.body) as { error: { code: string } }).error.code).toBe('STUDIO_OFF');
    }
    const boot = await w.app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie: w.owner.cookie } });
    expect((JSON.parse(boot.body) as { data: { studio: { allowed: boolean } } }).data.studio.allowed).toBe(false);
  });
});
