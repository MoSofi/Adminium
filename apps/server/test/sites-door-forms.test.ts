// SPDX-License-Identifier: MIT
/**
 * A SITE'S FORM (`/x/sites/api/<app>/forms/<element>`), on SQLite, Postgres
 * and MySQL: an installed shop's published site holds a form element that
 * writes an enquiry through the shop's own entry under the key `forms`:
 *  - the human check is bound to the install and the element, and spent once;
 *  - only the form's fields, within the entry's `writable`, then its
 *    defaults; a required field left empty, a link in a plain-text column and
 *    a field the form does not draw are refused, nothing written;
 *  - a filled trap is answered as sent, with nothing written;
 *  - a reply address is taken as one plain address, kept in lower case; a
 *    wrong one, a list or a name with it is refused, and nothing is mailed;
 *  - a phone number is taken as one number (6 to 15 digits, the marks
 *    numbers are written with), counted per value, and nothing texts it;
 *    a number in a plain-text field is still refused;
 *  - the entry's own limits hold (so many a day per value);
 *  - no form is taken while the privacy notice is unset, from an unpublished
 *    site, through an element that is not a site form, or one that names a
 *    column the entry does not open.
 * And, without a database, which forms entries a site form may write through.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { SITE_KEY_FLOOR, type FormsEntry } from '@adminium/manifest';
import { addOnSettingsRepo, connectionTenantConfig, settingsRepo, snapshotsRepo } from '@adminium/meta';
import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, afterEach, describe, expect, it } from 'vitest';

import type { HostedSurface } from '../src/cli/surfaces-root.js';
import { createWriteService } from '../src/crud/write-service.js';
import type { LooseTableIdModel } from '../src/installs/table-id.js';
import { solveProof } from '../src/public-api/proof.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { createSwitches } from '../src/public-api/switches.js';
import { sitesDoorRoutes } from '../src/routes/sites-door/index.js';
import { sitesStudioRoutes } from '../src/routes/sites-studio/index.js';
import { useSites } from '../src/sites/document.js';
import { createSiteScopes, siteFormAddress, siteFormColumnsOf, siteFormPhone, siteFormUnfit } from '../src/sites/scope.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { TEST_SECRET } from './cli-helpers.js';
import { shopManifest } from './fixtures/cards-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';

const scratch = mkdtempSync(join(tmpdir(), 'sites-door-forms-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const pk = { ref: 'id', type: 'int', role: 'pk' };

/** The shop, taking enquiries from its site: a name, a reply address, a message, a topic, two a day per name or address. */
function shopWithForm(): Record<string, unknown> {
  const base = shopManifest();
  const schema = base['requiredSchema'] as { prefixed: true; tables: unknown[] };
  return {
    ...base,
    compatibility: { minAdminiumVersion: SITE_KEY_FLOOR, engines: ['postgres', 'mysql', 'sqlite'] },
    settings: [
      { key: 'shop_hours', type: 'string', default: 'Mon–Fri 9:00–17:00\nSat 9:00–13:00' },
      { key: 'shop_address', type: 'string' },
      { key: 'shop_phone', type: 'string', default: '+39 06 555 0100' },
      { key: 'shop_token', type: 'string', secret: true },
      { key: 'unread', type: 'string', default: 'never sent' },
    ],
    requiredSchema: {
      ...schema,
      tables: [
        ...schema.tables,
        {
          ref: 'enquiries',
          columns: [
            pk,
            { ref: 'name', type: 'text', maxLength: 80, rules: { personal: false } },
            { ref: 'message', type: 'text', maxLength: 200, nullable: true, rules: { personal: false } },
            { ref: 'topic', type: 'enum', enum: ['order', 'other'], default: 'other' },
            { ref: 'came_from', type: 'text', maxLength: 20, nullable: true, rules: { personal: false } },
            { ref: 'email', type: 'text', maxLength: 254, nullable: true, rules: { validation: { format: 'email' } } },
            { ref: 'phone', type: 'text', maxLength: 32, nullable: true, rules: { validation: { format: 'phone' } } },
            { ref: 'day', type: 'date', nullable: true },
            { ref: 'at_time', type: 'time', nullable: true },
          ],
        },
      ],
    },
    publicAccess: [
      {
        table: 'enquiries',
        key: 'forms',
        methods: ['POST'],
        writable: ['name', 'email', 'phone', 'message', 'topic', 'day', 'at_time'],
        defaults: { came_from: 'site' },
        requires: ['name'],
        anonymous: { perIpHour: 30, perValue: { columns: ['name', 'email', 'phone'], n: 2 }, plainText: ['name', { column: 'message', max: 200, digits: 4 }] },
      },
    ],
  };
}

const THEME = {
  colors: { light: { bg: '#ffffff', surface: '#f7f5f2', 'surface-2': '#efebe6', fg: '#1d1b18', 'fg-muted': '#5c5750', border: '#d9d3cb', accent: '#b3261e', 'accent-fg': '#ffffff', 'accent-2': '#1f4e3d', 'accent-2-fg': '#ffffff' } },
  fonts: { faces: [], heading: 'system-sans', body: 'system-sans' },
  radius: 'm',
  shadow: 'soft',
  density: 'm',
  scale: 'm',
};

/** A site whose home page holds the enquiry form, one naming a column the entry does not open, and a heading. */
const SITE = {
  v: 2,
  rev: 1,
  name: 'n',
  defaultLanguage: 'en',
  languages: ['en'],
  home: 'home',
  pages: [
    {
      id: 'home',
      address: 'home',
      title: 't',
      description: 'd',
      sections: [
        {
          id: 's',
          kind: 'section',
          children: [
            { id: 'h', kind: 'text', as: 'heading', level: 1, text: 'n' },
            {
              id: 'ask',
              kind: 'form',
              entry: 'enquiries',
              fields: [
                { column: 'name', label: 'fn', kind: 'text', required: true },
                { column: 'email', label: 'fe', kind: 'email' },
                { column: 'phone', label: 'fp', kind: 'tel' },
                { column: 'message', label: 'fm', kind: 'long' },
                { column: 'topic', label: 'ft', kind: 'choice' },
              ],
              submit: 'fs',
              done: 'fd',
            },
            { id: 'sly', kind: 'form', entry: 'enquiries', fields: [{ column: 'came_from', label: 'fn', kind: 'text' }], submit: 'fs', done: 'fd' },
            { id: 'book', kind: 'part', part: 'booking-request', settings: { entry: 'enquiries', date: 'day', time: 'at_time', name: 'name', contact: 'phone', contactAs: 'tel', note: 'message', submit: 'fs', done: 'fd' } },
            { id: 'hours', kind: 'part', part: 'opening-hours', settings: { hours: 'shop_hours' } },
            { id: 'where', kind: 'part', part: 'where-we-are', settings: { address: 'shop_address' } },
            { id: 'call', kind: 'button', label: 'fn', link: { kind: 'tel', setting: 'shop_phone' } },
            { id: 'leak', kind: 'button', label: 'fn', link: { kind: 'tel', setting: 'shop_token' } },
          ],
        },
      ],
    },
  ],
  theme: THEME,
  words: { en: { n: 'Shop', t: 'Title', d: 'Description', fn: 'Name', fe: 'E-mail', fp: 'Phone', fm: 'Message', ft: 'Topic', fs: 'Send', fd: 'Thanks', 'booking.date': 'Day', 'booking.time': 'Time', 'booking.name': 'Name', 'booking.contact': 'Phone', 'booking.note': 'Note' } },
};

/** The shop's customer side as a site, published or not. */
function siteSide(name: string, published: boolean): HostedSurface {
  const dir = join(scratch, name);
  mkdirSync(join(dir, 'site', '.published'), { recursive: true });
  writeFileSync(join(dir, 'site', 'site.json'), JSON.stringify(SITE));
  if (published) writeFileSync(join(dir, 'site', '.published', 'site.json'), JSON.stringify(SITE));
  return { appKey: 'shop', side: 'customer', root: join(dir, 'site'), prefix: '/shop', manifest: null, site: true };
}

describe.each(LEGS)('a site\'s form — %s', (dialect, available) => {
  let h: Harness;
  let door: FastifyInstance;
  let warned: { fields: Record<string, unknown>; message: string }[] = [];
  afterEach(async () => {
    warned = [];
    useSites(false);
    if (available) {
      await door.close();
      await h.close();
    }
  });

  async function serve(surface: HostedSurface): Promise<void> {
    const views = createPublicViews(h.meta);
    door = Fastify();
    door.setValidatorCompiler(validatorCompiler);
    door.setSerializerCompiler(serializerCompiler);
    for (const name of ['user', 'session', 'apiKey', 'apiKeyPrincipal', 'rbacResolution']) door.decorateRequest(name, null);
    await door.register(
      sitesDoorRoutes({
        meta: h.meta,
        surfaces: () => [surface],
        open: true,
        networkFeatures: true,
        desktop: false,
        trustProxy: false,
        scopes: createSiteScopes({
          meta: h.meta,
          modelOf: async (connectionId) => ((await snapshotsRepo(h.meta).latest(connectionId))?.schema as LooseTableIdModel | undefined) ?? null,
          viewFor: views.viewFor,
          tenantConfigOf: async (connectionId) => (await connectionTenantConfig(h.meta, connectionId)) ?? undefined,
          warn: (fields, message) => void warned.push({ fields, message }),
        }),
        viewFor: views.viewFor,
        data: (connectionId) => h.manager.data(connectionId),
        switches: createSwitches(async (connectionId) => (await h.manager.data(connectionId)).db),
        surfaceSettings: async () => ({ apps: {}, domains: {}, statuses: { shop: 'installed' } }),
        previewHolds: async () => false,
        secret: TEST_SECRET,
        writes: createWriteService(),
      }),
    );
    await door.ready();
  }

  async function installed(manifest: Record<string, unknown> = shopWithForm()): Promise<void> {
    h = await addOnHarness(dialect);
    await h.stageApp(manifest);
    const done = await h.install('shop', '1.0.0');
    expect(done.statusCode, done.body).toBe(200);
    const settings = settingsRepo(h.meta);
    await settings.set('system.publicOrigin', 'https://shop.example.com');
    await settings.set('privacy.businessName', 'The Corner Shop', { updatedBy: null });
    await settings.set('privacy.noticeUrl', 'https://shop.example.com/privacy', { updatedBy: null });
    useSites(true);
  }

  /** A solved human check for an element, as the page solves it. */
  async function proofFor(element: string): Promise<string> {
    const challenge = (await door.inject({ method: 'GET', url: `/x/sites/api/shop/forms/${element}/challenge` })).json() as { id: string; salt: string; difficulty: number };
    return `${challenge.id}.${solveProof(challenge.salt, challenge.difficulty)}`;
  }

  async function send(element: string, payload: unknown, proof?: string) {
    return door.inject({ method: 'POST', url: `/x/sites/api/shop/forms/${element}`, payload: payload as Record<string, unknown>, headers: { 'x-adminium-proof': proof ?? (await proofFor(element)) } });
  }

  const enquiries = () => h.rows('SELECT name, message, topic, came_from FROM shop_enquiries ORDER BY id');

  it.skipIf(!available)('writes one row through the entry, its defaults with it, spending its check once', async () => {
    await installed();
    await serve(siteSide(`a-${dialect}`, true));
    // What the form's fields offer: the topic's values, nothing else of the entry.
    const offered = await door.inject({ method: 'GET', url: '/x/sites/api/shop/forms/ask' });
    expect(offered.json()).toEqual({ state: 'live', choices: { topic: ['order', 'other'] } });
    expect((await door.inject({ method: 'GET', url: '/x/sites/api/shop/forms/sly' })).statusCode).toBe(404);
    const proof = await proofFor('ask');
    const sent = await send('ask', { values: { name: 'Ada', message: 'Do you bake rye on Sundays?', topic: 'order' } }, proof);
    expect(sent.statusCode, sent.body).toBe(200);
    expect(sent.json()).toEqual({ state: 'sent' });
    expect(await enquiries()).toEqual([{ name: 'Ada', message: 'Do you bake rye on Sundays?', topic: 'order', came_from: 'site' }]);
    // The same check twice: refused, nothing more written.
    const again = await send('ask', { values: { name: 'Bea' } }, proof);
    expect(again.statusCode).toBe(403);
    expect(again.json()).toEqual({ state: 'proof' });
    // A check solved for another element of the same site is not this one's.
    const elsewhere = await proofFor('nowhere');
    expect((await send('ask', { values: { name: 'Cy' } }, elsewhere)).statusCode).toBe(403);
    expect(await enquiries()).toHaveLength(1);
  });

  it.skipIf(!available)('asks for a choice whose default the entry does not take, at its field', async () => {
    const base = shopWithForm();
    const [entry] = base['publicAccess'] as Record<string, unknown>[];
    await installed({ ...base, publicAccess: [{ ...entry, writableValues: { topic: ['order'] } }] });
    await serve(siteSide(`c-${dialect}`, true));
    const left = await send('ask', { values: { name: 'Ada' } });
    expect(left.statusCode, left.body).toBe(400);
    expect(left.json()).toEqual({ state: 'refused', errors: { topic: 'required' } });
    expect(await enquiries()).toHaveLength(0);
    const sent = await send('ask', { values: { name: 'Ada', topic: 'order' } });
    expect(sent.json(), sent.body).toEqual({ state: 'sent' });
    // A form with no field for it: nothing the visitor could choose, so a form made before the limit was kept so goes on.
    const other = await send('book', { values: { day: '2027-03-14', at_time: '19:30', name: 'Bo', phone: '+39 06 555 0100' } });
    expect(other.json(), other.body).toEqual({ state: 'sent' });
    expect(await enquiries()).toMatchObject([{ name: 'Ada', topic: 'order' }, { name: 'Bo', topic: 'other' }]);
  });

  it.skipIf(!available)('stays open while the site\'s lists do not compile, and the server\'s log says why, once', async () => {
    // As a template's app is written: published by the person, so no check of a published app's order is made of it.
    const base = shopWithForm();
    const schema = base['requiredSchema'] as { tables: unknown[] };
    const column = (ref: string) => ({ ref, type: 'text', maxLength: 80, rules: { personal: false } });
    const projects = { table: 'projects', key: 'site', methods: ['GET'], select: ['id', 'name'], pagination: { defaultLimit: 5, maxLimit: 5, order: 'rank.asc' } };
    await installed({
      ...base,
      publisher: { id: 'local', name: 'Ana' },
      requiredSchema: { ...schema, tables: [...schema.tables, { ref: 'projects', columns: [pk, column('name'), { ref: 'rank', type: 'int', default: 0 }] }] },
      publicAccess: [...(base['publicAccess'] as unknown[]), projects],
    });
    await serve(siteSide(`l-${dialect}`, true));
    const rows = () => door.inject({ method: 'GET', url: '/x/sites/api/shop/rows/projects' });
    expect((await rows()).statusCode).toBe(404);
    expect((await rows()).json()).toMatchObject({ state: 'unavailable' });
    expect((await door.inject({ method: 'GET', url: '/x/sites/api/shop/forms/ask' })).json()).toEqual({ state: 'live', choices: { topic: ['order', 'other'] } });
    const sent = await send('ask', { values: { name: 'Ada', topic: 'order' } });
    expect(sent.json(), sent.body).toEqual({ state: 'sent' });
    expect(await enquiries()).toHaveLength(1);
    expect(warned).toHaveLength(1);
    expect(warned[0]?.message).toBe('the lists of the site "shop" do not compile, so it shows no rows: projects: ref "projects" orders by "rank", which it does not expose');
    expect(warned[0]?.fields).toMatchObject({ appKey: 'shop', issues: [{ code: 'SCOPE_DEFAULT_ORDER_NOT_EXPOSED', ref: 'projects', column: 'rank' }] });
  });

  it.skipIf(!available)('says in the log when what a site may show can\'t be read at all, and reads it again at the next request', async () => {
    await installed();
    const said: { fields: Record<string, unknown>; message: string }[] = [];
    let down = true;
    const scopes = createSiteScopes({
      meta: h.meta,
      modelOf: async (connectionId) => ((await snapshotsRepo(h.meta).latest(connectionId))?.schema as LooseTableIdModel | undefined) ?? null,
      viewFor: createPublicViews(h.meta).viewFor,
      tenantConfigOf: async () => {
        if (down) throw new Error('the store is away');
        return undefined;
      },
      warn: (fields, message) => void said.push({ fields, message }),
    });
    await expect(scopes.scopeFor('shop')).rejects.toThrow('the store is away');
    await expect(scopes.scopeFor('shop')).rejects.toThrow('the store is away');
    expect(said).toEqual([{ fields: { appKey: 'shop', err: expect.any(Error) }, message: 'what the site "shop" may show could not be read, so it shows no rows and takes no forms' }]);
    down = false;
    expect([...((await scopes.scopeFor('shop'))?.forms.keys() ?? [])]).toEqual(['enquiries']);
    // Closed by `afterEach`, as every test's door is.
    await serve(siteSide(`w-${dialect}`, true));
  });

  it.skipIf(!available)('takes a booking request, the form its part draws, as any form of the site', async () => {
    await installed();
    await serve(siteSide(`k-${dialect}`, true));
    expect((await door.inject({ method: 'GET', url: '/x/sites/api/shop/forms/book' })).json()).toEqual({ state: 'live', choices: {} });
    // The part says the day, the time and the way to call back are needed, and takes no column it does not draw.
    expect((await send('book', { values: { name: 'Ada' } })).json()).toEqual({ state: 'refused', errors: { day: 'required', at_time: 'required', phone: 'required' } });
    const values = { day: '2027-03-14', at_time: '19:30', name: 'Ada', phone: '+39 06 555 0100' };
    expect((await send('book', { values: { ...values, topic: 'order' } })).statusCode).toBe(400);
    const sent = await send('book', { values: { ...values, message: 'A table by the window' } });
    expect(sent.statusCode, sent.body).toBe(200);
    expect(sent.json()).toEqual({ state: 'sent' });
    expect(await h.rows('SELECT name, phone, message, came_from FROM shop_enquiries')).toEqual([{ name: 'Ada', phone: '+39 06 555 0100', message: 'A table by the window', came_from: 'site' }]);
    expect(await h.rows("SELECT name FROM shop_enquiries WHERE day = '2027-03-14' AND at_time >= '19:30' AND at_time < '19:31'")).toHaveLength(1);
    // A part that is no form takes none.
    expect((await door.inject({ method: 'GET', url: '/x/sites/api/shop/forms/hours' })).statusCode).toBe(404);
  });

  it.skipIf(!available)('tells Studio where the site\'s forms go', async () => {
    await installed();
    const surface = siteSide(`studio-${dialect}`, true);
    const views = createPublicViews(h.meta);
    const studio = Fastify();
    studio.setValidatorCompiler(validatorCompiler);
    studio.setSerializerCompiler(serializerCompiler);
    studio.decorate('rbac', { require: () => async () => undefined } as never);
    const scopes = createSiteScopes({
      meta: h.meta,
      modelOf: async (connectionId) => ((await snapshotsRepo(h.meta).latest(connectionId))?.schema as LooseTableIdModel | undefined) ?? null,
      viewFor: views.viewFor,
      tenantConfigOf: async (connectionId) => (await connectionTenantConfig(h.meta, connectionId)) ?? undefined,
    });
    await studio.register(sitesStudioRoutes({ surfaces: () => [surface], scopes }), { prefix: '/api/v1' });
    try {
      const told = await studio.inject({ method: 'GET', url: '/api/v1/sites/shop' });
      expect(told.statusCode, told.body).toBe(200);
      expect(told.json()).toMatchObject({ published: true, formsInto: [{ table: 'enquiries' }] });
    } finally {
      await studio.close();
    }
  });

  it.skipIf(!available)('refuses what the form does not take, and answers a filled trap as sent', async () => {
    await installed();
    await serve(siteSide(`b-${dialect}`, true));
    const refused = async (payload: unknown) => {
      const answer = await send('ask', payload);
      expect(answer.statusCode, JSON.stringify(payload)).toBe(400);
      return answer.json() as { state: string; errors: Record<string, string> };
    };
    expect(await refused({ values: { message: 'no name' } })).toEqual({ state: 'refused', errors: { name: 'required' } });
    expect(await refused({ values: { name: '   ' } })).toEqual({ state: 'refused', errors: { name: 'required' } });
    expect(await refused({ values: { name: 'Ada', came_from: 'elsewhere' } })).toEqual({ state: 'refused', errors: { '*': 'shape' } });
    expect(await refused({ values: { name: 'Ada', topic: 'refund' } })).toMatchObject({ state: 'refused' });
    expect(await refused({ values: { name: 'see https://spam.example' } })).toEqual({ state: 'refused', errors: { name: 'text' } });
    expect(await refused({ nothing: true })).toEqual({ state: 'refused', errors: { '*': 'shape' } });
    const trapped = await send('ask', { values: { name: 'Bot' }, website: 'https://bot.example' });
    expect(trapped.statusCode).toBe(200);
    expect(trapped.json()).toEqual({ state: 'sent' });
    expect(await enquiries()).toEqual([]);
  });

  it.skipIf(!available)('takes one reply address, refuses anything else, and mails nobody', async () => {
    await installed();
    await serve(siteSide(`m-${dialect}`, true));
    const sent = await send('ask', { values: { name: 'Ada', email: '  Ada.Lovelace+shop@Example.COM ' } });
    expect(sent.statusCode, sent.body).toBe(200);
    expect(await h.rows('SELECT name, email FROM shop_enquiries ORDER BY id')).toEqual([{ name: 'Ada', email: 'ada.lovelace+shop@example.com' }]);
    for (const email of ['not an address', 'ada@', 'ada@example', 'ada@example.com, bea@example.com', 'ada@example.com;bea@example.com', 'Ada <ada@example.com>', '<ada@example.com>', '"ada"@example.com', `${'a'.repeat(250)}@example.com`, 'ada@example.com\r\nBcc: x@example.com']) {
      const answer = await send('ask', { values: { name: 'Bea', email } });
      expect(answer.statusCode, email).toBe(400);
      expect(answer.json(), email).toEqual({ state: 'refused', errors: { email: 'email' } });
    }
    // An address is counted per value, as a name is: two a day, however it is written.
    expect((await send('ask', { values: { name: 'Cy', email: 'ada.lovelace+shop@example.com' } })).statusCode).toBe(200);
    expect((await send('ask', { values: { name: 'Dee', email: 'ADA.LOVELACE+shop@example.com' } })).statusCode).toBe(429);
    expect((await h.rows('SELECT name FROM shop_enquiries ORDER BY id')).map((row) => row['name'])).toEqual(['Ada', 'Cy']);
    // Nothing is queued to go out: no job, no mail run.
    expect(await h.meta.db.selectFrom('adminium_jobs').select('kind').execute()).toEqual([]);
    expect(await h.meta.db.selectFrom('adminium_email_runs').selectAll().execute()).toEqual([]);
  });

  it.skipIf(!available)('takes one phone number, refuses anything else, and texts nobody', async () => {
    await installed();
    await serve(siteSide(`p-${dialect}`, true));
    const sent = await send('ask', { values: { name: 'Ada', phone: '  +39 (06)   555-0100 ' } });
    expect(sent.statusCode, sent.body).toBe(200);
    expect(await h.rows('SELECT name, phone FROM shop_enquiries ORDER BY id')).toEqual([{ name: 'Ada', phone: '+39 (06) 555-0100' }]);
    for (const phone of ['call me', '12345', '+39 06 555 0100 or 0101', '0612345678x9', '++39 06 5550100', '1234567890123456', '+39 06 555 0100; drop', 'tel:+390655501000', '06 555 0100\r\n06 555 0101']) {
      const answer = await send('ask', { values: { name: 'Bea', phone } });
      expect(answer.statusCode, phone).toBe(400);
      expect(answer.json(), phone).toEqual({ state: 'refused', errors: { phone: 'phone' } });
    }
    // A number written into the message is still more digits than plain text takes.
    expect((await send('ask', { values: { name: 'Cy', message: 'call 06 555 0100' } })).statusCode).toBe(400);
    // A number is counted per value, as a name is: two a day.
    expect((await send('ask', { values: { name: 'Dee', phone: '+39 (06) 555-0100' } })).statusCode).toBe(200);
    expect((await send('ask', { values: { name: 'Eve', phone: '+39 (06) 555-0100' } })).statusCode).toBe(429);
    expect((await h.rows('SELECT name FROM shop_enquiries ORDER BY id')).map((row) => row['name'])).toEqual(['Ada', 'Dee']);
    expect(await h.meta.db.selectFrom('adminium_jobs').select('kind').execute()).toEqual([]);
  });

  it.skipIf(!available)('gives a page the settings its document reads, as they are now, and its currency, and nothing else', async () => {
    await installed();
    await serve(siteSide(`s-${dialect}`, true));
    const install = (await h.meta.db.selectFrom('adminium_manifests').select('id').where('manifestKey', '=', 'shop').where('kind', '=', 'app').executeTakeFirstOrThrow()).id;
    await addOnSettingsRepo(h.meta).patch({ manifestId: install, addOnKey: 'shop' }, { shop_address: 'Via Roma 1\n00100 Roma' }, shopWithForm()['settings'] as never);
    const page = (await door.inject({ method: 'GET', url: '/x/sites/api/shop/site' })).json() as { settings: Record<string, string>; currency: string | null };
    // The secret one the document names is never there, nor one it does not name.
    expect(page.settings).toEqual({ shop_hours: 'Mon–Fri 9:00–17:00\nSat 9:00–13:00', shop_address: 'Via Roma 1\n00100 Roma', shop_phone: '+39 06 555 0100' });
    expect(page.currency === null || /^[A-Z]{3}$/.test(page.currency)).toBe(true);
  });

  it.skipIf(!available)('holds the entry\'s own limits', async () => {
    await installed();
    await serve(siteSide(`c-${dialect}`, true));
    expect((await send('ask', { values: { name: 'Ada' } })).statusCode).toBe(200);
    expect((await send('ask', { values: { name: 'Ada' } })).statusCode).toBe(200);
    const third = await send('ask', { values: { name: 'Ada' } });
    expect(third.statusCode).toBe(429);
    expect(third.json()).toEqual({ state: 'too-many' });
    expect((await send('ask', { values: { name: 'Bea' } })).statusCode).toBe(200);
    expect((await enquiries()).map((row) => row['name'])).toEqual(['Ada', 'Ada', 'Bea']);
  });

  it.skipIf(!available)('takes no form while the privacy notice is unset, unpublished, or through an element that is not one', async () => {
    await installed();
    await serve(siteSide(`d-${dialect}`, true));
    // An element that is not a site form, one that names a column the entry does not open, and one that is not there.
    for (const element of ['h', 'sly', 'nowhere']) {
      const answer = await send(element, { values: { name: 'Ada' } });
      expect(answer.statusCode, element).toBe(404);
      expect(answer.json(), element).toMatchObject({ state: 'unavailable' });
    }
    // An unknown form still gets a challenge: the send must not tell which forms exist.
    expect((await door.inject({ method: 'GET', url: '/x/sites/api/shop/forms/nowhere/challenge' })).statusCode).toBe(200);
    await settingsRepo(h.meta).set('privacy.noticeUrl', null, { updatedBy: null });
    expect((await send('ask', { values: { name: 'Ada' } })).statusCode).toBe(404);
    await settingsRepo(h.meta).set('privacy.noticeUrl', 'https://shop.example.com/privacy', { updatedBy: null });
    await door.close();
    await serve(siteSide(`e-${dialect}`, false));
    expect((await send('ask', { values: { name: 'Ada' } })).statusCode).toBe(404);
    expect(await enquiries()).toEqual([]);
  });

  it.skipIf(!available)('asks the origin check of every send, and of every page seen', async () => {
    await installed();
    const configs: unknown[] = [];
    const views = createPublicViews(h.meta);
    door = Fastify();
    door.addHook('onRoute', (route) => {
      if (route.method === 'POST') configs.push(route.config);
    });
    door.setValidatorCompiler(validatorCompiler);
    door.setSerializerCompiler(serializerCompiler);
    await door.register(
      sitesDoorRoutes({
        meta: h.meta,
        surfaces: () => [],
        open: true,
        networkFeatures: true,
        desktop: false,
        trustProxy: false,
        scopes: { scopeFor: async () => null },
        viewFor: views.viewFor,
        data: (connectionId) => h.manager.data(connectionId),
        switches: { isOn: async () => true },
        surfaceSettings: async () => ({ apps: {}, domains: {}, statuses: {} }),
        previewHolds: async () => false,
        secret: TEST_SECRET,
        writes: createWriteService(),
      }),
    );
    await door.ready();
    // Every POST the door takes asks the origin check: a form's send, and a page's `seen` (its own bucket).
    expect(configs).toHaveLength(2);
    expect(configs).toEqual(
      expect.arrayContaining([expect.objectContaining({ csrf: 'origin', rateLimitBucket: 'sites-door' }), expect.objectContaining({ csrf: 'origin', rateLimitBucket: 'sites-seen' })]),
    );
  });
});

describe('which forms entries a site form writes through', () => {
  const fit: FormsEntry = {
    table: 'enquiries',
    writable: ['name', 'message', 'topic'],
    writableValues: {},
    defaults: {},
    requires: [],
    decided: [],
    plainText: [
      { column: 'name', max: 80 },
      { column: 'message', max: 2000 },
    ],
    anonymous: { perIpHour: 10, perValue: { columns: ['name'], n: 2 } },
    textConsent: [],
  } as unknown as FormsEntry;
  const text = { text: new Set(['name', 'message']), email: new Set<string>(), phone: new Set<string>() };

  it('takes one with its own limits and every writable text held to plain text', () => {
    expect(siteFormUnfit(fit, text)).toBeNull();
  });

  it('refuses one short of any of them', () => {
    expect(siteFormUnfit({ ...fit, anonymous: { perValue: { columns: ['name'], n: 2 } } }, text)).toContain('perIpHour');
    expect(siteFormUnfit({ ...fit, anonymous: { perIpHour: 10 } }, text)).toContain('perValue');
    expect(siteFormUnfit({ ...fit, plainText: [{ column: 'name', max: 80 }] }, text)).toContain('"message"');
    expect(siteFormUnfit({ ...fit, textConsent: [{}] } as unknown as FormsEntry, text)).toContain('texts');
  });

  it('takes an address column counted per value, never one that is not, nor a staff or unchecked one', () => {
    const columns = siteFormColumnsOf([
      { ref: 'name', type: 'text' },
      { ref: 'message', type: 'text' },
      { ref: 'email', type: 'text', rules: { validation: { format: 'email' } } },
      { ref: 'owner', type: 'text', rules: { validation: { format: 'email' }, staff: true } },
      { ref: 'site', type: 'text', rules: { validation: { format: 'url' } } },
    ]);
    expect([...columns.email]).toEqual(['email']);
    const withEmail = { ...fit, writable: [...fit.writable, 'email'], anonymous: { perIpHour: 10, perValue: { columns: ['name', 'email'], n: 2 } } };
    expect(siteFormUnfit(withEmail, columns)).toBeNull();
    expect(siteFormUnfit({ ...withEmail, anonymous: { perIpHour: 10, perValue: { columns: ['name'], n: 2 } } }, columns)).toContain('"email" is not counted per value');
    // A column that does not check for an address is plain text or nothing.
    for (const other of ['owner', 'site']) expect(siteFormUnfit({ ...withEmail, writable: [...fit.writable, other] }, columns)).toContain(`"${other}" is not held to plain text`);
  });

  it('takes a phone column counted per value, never one that is not, nor a staff one', () => {
    const columns = siteFormColumnsOf([
      { ref: 'name', type: 'text' },
      { ref: 'message', type: 'text' },
      { ref: 'phone', type: 'text', rules: { validation: { format: 'phone' } } },
      { ref: 'office', type: 'text', rules: { validation: { format: 'phone' }, staff: true } },
    ]);
    expect([...columns.phone]).toEqual(['phone']);
    const withPhone = { ...fit, writable: [...fit.writable, 'phone'], anonymous: { perIpHour: 10, perValue: { columns: ['name', 'phone'], n: 2 } } };
    expect(siteFormUnfit(withPhone, columns)).toBeNull();
    expect(siteFormUnfit({ ...withPhone, anonymous: { perIpHour: 10, perValue: { columns: ['name'], n: 2 } } }, columns)).toContain('phone column "phone" is not counted per value');
    expect(siteFormUnfit({ ...withPhone, writable: [...fit.writable, 'office'] }, columns)).toContain('"office" is not held to plain text');
  });

  it('takes one phone number as people write one, and nothing else', () => {
    expect(siteFormPhone(' +44 20 7946 0958 ')).toBe('+44 20 7946 0958');
    expect(siteFormPhone('(06) 555-0100')).toBe('(06) 555-0100');
    expect(siteFormPhone('604.555.0100')).toBe('604.555.0100');
    for (const wrong of [null, 612345678, '', '12345', '1234567890123456', 'six one two', '+', '-0612345678', '06 12 34 56 78 ext 9', '06123456789+', `+${'1 '.repeat(16)}`]) expect(siteFormPhone(wrong), String(wrong)).toBeNull();
  });

  it('takes one plain address, in lower case, and nothing else', () => {
    expect(siteFormAddress(' Ana@Example.COM ')).toBe('ana@example.com');
    expect(siteFormAddress('ana+shop@mail.example.co.uk')).toBe('ana+shop@mail.example.co.uk');
    for (const wrong of [null, 3, '', 'ana', 'ana@example', 'ana@example.com, bo@example.com', 'ana@example.com bo@example.com', 'Ana <ana@example.com>', '(ana)@example.com', 'ana@@example.com', `${'a'.repeat(243)}@example.com`]) expect(siteFormAddress(wrong), String(wrong)).toBeNull();
  });
});
