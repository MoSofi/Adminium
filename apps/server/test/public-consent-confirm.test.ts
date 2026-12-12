// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A PUBLIC TICK THAT WAITS FOR ITS CLICK (double opt-in), over the public API
 * of a shop installed by the real installer, on SQLite, Postgres and MySQL.
 * The shop's customers declare `opt_in` as the newsletter's consent column; an
 * order's create carries a tick that asks to be confirmed (`confirm: true`),
 * and a signed-in customer's change at "Confirm" one that asks by country.
 * The shop welcomes a customer whose `opt_in` turns on (`onChange`), and
 * mails an order made with the tick on (`onCreate`).
 *
 *  - The tick logs nothing, keeps the order's and the customer's columns off
 *    (so neither mail is queued), and a moment later one mail goes, in the
 *    ticker's language, with a link to `/m/s/`.
 *  - A GET of the link changes nothing; only the button's POST confirms, once:
 *    the log's yes with `confirmedAt` and the ORIGINAL tick's words, version,
 *    network address and browser; both columns on, announced, so the welcome
 *    is queued after the click and not before.
 *  - Ticking again mails nothing more that day; one network address causes ten
 *    mails an hour at most; a server that cannot mail, or whose `/m/s/` page
 *    could not open (an http or loopback address), spends no link, and its
 *    install check says why; a link too old, changed or erased says so and
 *    confirms nobody.
 *  - The write answers the same whatever the address: new, known, confirmed,
 *    stopped.
 *  - "By country": held where the business is in the EU or the EEA: by the
 *    country its owner set (the pay page's), else by the database's time zone.
 *  - A person's data lists their held ticks, with the address and browser they
 *    came from, and the erasure's preview counts exactly what it deletes.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { parseDatabaseModel } from '@adminium/engine';
import { consentConfirmationsRepo, consentLogRepo, paymentSettingsRepo, settingsRepo, snapshotsRepo } from '@adminium/meta';

import { publicAccessWarnings } from '../src/apps/manifest-public.js';
import { createConsentService } from '../src/consent/index.js';
import type { FileStore } from '../src/files/store.js';
import { erasePerson, previewErasure } from '../src/privacy/erase.js';
import { PAY_PAGE_SETTINGS_DOC } from '../src/privacy/business.js';
import { findPerson } from '../src/privacy/sources.js';
import { payPageSchema } from '../src/routes/payments/ways.js';
import { TICK_CONFIRM_JOB, TICK_CONFIRM_MAILS_PER_IP_HOUR } from '../src/people/confirm-tick.js';
import { makeTickConfirmToken, tickConfirmKey, TICK_CONFIRM_MS } from '../src/people/confirm-tick-token.js';
import { TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailOf, mailReady, PUBLIC_ORIGIN, shopManifest } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

// The tick that waits for its click is read from the release to come.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.3.83' }));

type Doc = Record<string, unknown>;

const WORDING = { version: 2, text: { 'en-US': 'Email me about new dishes', 'fr-FR': 'Envoyez-moi les nouveaux plats', 'de-DE': 'Schreibt mir zu neuen Gerichten' } };
const HOST = new URL(PUBLIC_ORIGIN).host;
const BROWSER = 'Mozilla/5.0 (ticker)';

function confirmingShop(): Doc {
  const manifest = shopManifest({
    orders: { columns: [{ ref: 'opt_in', type: 'bool', default: false }, { ref: 'language', type: 'text', maxLength: 8, nullable: true }] },
    entries: (entries) =>
      entries.map((entry) => {
        const methods = (entry['methods'] as string[]).join();
        if (entry['table'] === 'customers') return { ...entry, forget: { columns: ['email', 'name', 'phone', 'opt_in'], stamp: 'forgotten_at' } };
        if (entry['table'] === 'orders' && methods === 'POST') {
          return {
            ...entry,
            writable: [...(entry['writable'] as string[]), 'opt_in', 'language'],
            identity: { table: 'customers', email: 'email', link: 'customer_id', fill: { name: 'name', language: 'language' } },
            consent: { column: 'opt_in', purpose: 'newsletter', confirm: true, wording: WORDING },
          };
        }
        if (entry['table'] === 'orders' && entry['key'] === undefined && methods === 'GET') {
          return { ...entry, methods: ['GET', 'PATCH'], writable: ['opt_in'], consent: { column: 'opt_in', purpose: 'newsletter', confirm: 'by-country', wording: WORDING } };
        }
        return entry;
      }),
  });
  const tables = (manifest['requiredSchema'] as { tables: Doc[] }).tables;
  const customers = tables.find((table) => table['ref'] === 'customers')!;
  (customers['columns'] as Doc[]).push({ ref: 'opt_in', type: 'bool', default: false }, { ref: 'language', type: 'text', maxLength: 8, nullable: true });
  const messages = tables.find((table) => table['ref'] === 'messages')!;
  (messages['columns'] as Doc[]).find((column) => column['ref'] === 'kind')!['enum'] = ['order-placed', 'news-welcome', 'order-news'];
  manifest['people'] = [{ table: 'customers', kind: 'people', email: 'email', name: 'name', language: 'language', consent: { column: 'opt_in', purpose: 'newsletter' } }];
  const outbox = manifest['outbox'] as Doc;
  outbox['kinds'] = { 'order-placed': 'shop-order-placed', 'news-welcome': 'shop-news-welcome', 'order-news': 'shop-order-news' };
  outbox['classes'] = { 'order-placed': 'service', 'news-welcome': 'service', 'order-news': 'service' };
  outbox['producers'] = [
    { kind: 'order-placed', link: 'order_id', onCreate: { table: 'orders' } },
    // The welcome, once the customer's yes is on; and a mail an order made with the tick on would send.
    { kind: 'news-welcome', link: 'customer_id', onChange: { table: 'customers', column: 'opt_in', to: true } },
    { kind: 'order-news', link: 'order_id', onCreate: { table: 'orders', where: { column: 'opt_in', eq: true } } },
  ];
  const text = (key: string, name: string, words: string) => ({ key, name, locales: { 'en-US': { subject: name, blocks: [{ block: 'email.text', data: { text: words } }] } } });
  (manifest['emailTemplates'] as Doc[]).push(text('shop-news-welcome', 'Welcome', 'Welcome to our news.'), text('shop-order-news', 'Order news', 'News with your order.'));
  manifest['compatibility'] = { minAdminiumVersion: '0.3.83' };
  return manifest;
}

const yes = (value: unknown): boolean => value === true || value === 1 || value === '1';

describe.each(LEGS)('a tick that waits for its click — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let customersId = '';
  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, confirmingShop());
    await mailReady(h.meta);
    await h.meta.db.updateTable('adminium_connections').set({ timezone: 'Europe/London' }).where('id', '=', h.connectionId).execute();
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    const model = parseDatabaseModel((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema);
    customersId = model.tables.find((table) => table.name === h.real('customers'))!.id;
  }, 180_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  const consent = () => createConsentService({ meta: h.meta, secret: TEST_SECRET });
  const customerOf = async (email: string) => (await h.rows(`select * from ${h.real('customers')} where email = '${email}'`))[0]!;
  const orderOf = async (id: unknown) => (await h.rows(`select * from ${h.real('orders')} where id = ${String(id)}`))[0]!;
  const messagesOf = async (kind: string) => h.rows(`select * from ${h.real('messages')} where kind = '${kind}'`);
  const logOf = async (key: unknown) => (await consentLogRepo(h.meta).history({ person: { connectionId: h.connectionId, table: customersId, key: String(key) }, hashes: [] }, { limit: 20 })).reverse();
  const heldOf = async (key: unknown) =>
    h.meta.db.selectFrom('adminium_consent_confirmations').selectAll().where('personTable', '=', customersId).where('personKey', '=', String(key)).orderBy('tickedAt').execute();
  const order = async (values: Record<string, unknown>, opts: { session?: string; address?: string } = {}) =>
    shop.composed.app.inject({
      method: 'POST',
      url: `/api/v1/public/records/${h.real('orders')}_verified_2`,
      remoteAddress: opts.address ?? g.from(),
      headers: { ...shop.headers(opts.session, { 'x-adminium-proof': await g.proof('write') }), 'user-agent': BROWSER, 'accept-language': 'fr-FR,fr;q=0.9' },
      payload: { values, children: { order_items: [{ values: { dish: 'Soup', qty: 1 } }] } },
    });
  /** The mail jobs the ticks asked for, run as the worker would: what each did. */
  const drain = async (): Promise<string[]> => {
    const queued = await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', TICK_CONFIRM_JOB).where('status', '=', 'pending').orderBy('createdAt').execute();
    const entry = shop.composed.jobs.registry.get(TICK_CONFIRM_JOB)!;
    const out: string[] = [];
    for (const job of queued) {
      const payload = typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload;
      out.push(((await entry.run(entry.schema.parse(payload), {} as never)) as { outcome: string }).outcome);
      await h.meta.db.deleteFrom('adminium_jobs').where('id', '=', job.id).execute();
    }
    return out;
  };
  const confirmMails = async (to: string) => (await mailOf(h.meta)).filter((mail) => mail.template === 'sign-up-confirm' && mail.to === to);
  const tokenIn = (mail: { text: string; html: string }) => /\/m\/s\/([A-Za-z0-9_-]+~[A-Za-z0-9_-]{43})/.exec(mail.html + mail.text)![1]!;
  const page = (method: 'GET' | 'POST', token: string, payload?: string, from: { ip?: string; ua?: string } = {}) =>
    shop.composed.app.inject({
      method,
      url: `/m/s/${token}`,
      remoteAddress: from.ip ?? '198.51.100.20',
      headers: { host: HOST, 'user-agent': from.ua ?? 'Mozilla/5.0 (clicker)', ...(payload === undefined ? {} : { 'content-type': 'application/x-www-form-urlencoded' }) },
      ...(payload === undefined ? {} : { payload }),
    });

  it.skipIf(!available)('the tick logs nothing and keeps both columns off; one mail goes, in the ticker\'s language, to /m/s/', async () => {
    const made = await order({ email: 'ines@fieldmail.io', name: 'Ines', language: 'fr-FR', opt_in: true }, { address: '203.0.113.7' });
    expect(made.statusCode, made.body).toBe(201);
    const orderId = (made.json() as { data: { id: number } }).data.id;
    const ines = await customerOf('ines@fieldmail.io');
    expect(yes((await orderOf(orderId))['opt_in'])).toBe(false);
    expect(yes(ines['opt_in'])).toBe(false);
    expect(await logOf(ines['id'])).toEqual([]);
    // Neither the order's "made with the tick" mail nor the welcome.
    expect(await messagesOf('order-news')).toEqual([]);
    expect(await messagesOf('news-welcome')).toEqual([]);
    expect((await heldOf(ines['id'])).map((row) => [row.state, row.purpose, row.wording, row.wordingVersion, row.language, row.ip, row.userAgent, row.detail])).toEqual([
      ['waiting', 'newsletter', 'Envoyez-moi les nouveaux plats', 'v2 fr-FR', 'fr-FR', '203.0.113.7', BROWSER, 'shop:orders'],
    ]);
    expect(await confirmMails('ines@fieldmail.io')).toEqual([]);

    expect(await drain()).toEqual(['sent']);
    const [mail] = await confirmMails('ines@fieldmail.io');
    expect(mail!.subject).toContain('Confirmez votre inscription');
    expect(mail!.html).toContain(`${PUBLIC_ORIGIN}/m/s/`);
    expect((await heldOf(ines['id']))[0]!.state).toBe('sent');
  });

  it.skipIf(!available)('a GET changes nothing; the POST confirms once, with the tick\'s own facts, and the columns follow, announced', async () => {
    const ines = await customerOf('ines@fieldmail.io');
    const token = tokenIn((await confirmMails('ines@fieldmail.io'))[0]!);
    for (let i = 0; i < 2; i += 1) {
      const shown = await page('GET', token);
      expect(shown.statusCode).toBe(200);
      expect(shown.body).toContain('ines@fieldmail.io');
      expect(shown.body).toContain('value="confirm"');
      expect(shown.body).toContain('lang="fr');
      expect(shown.headers['cache-control']).toBe('no-store');
    }
    expect((await page('POST', token, 'act=other')).body).toContain('value="confirm"');
    expect(await logOf(ines['id'])).toEqual([]);
    expect(yes((await customerOf('ines@fieldmail.io'))['opt_in'])).toBe(false);

    const done = await page('POST', token, 'act=confirm', { ip: '198.51.100.9', ua: 'Mozilla/5.0 (clicker)' });
    expect(done.statusCode).toBe(200);
    expect(done.body).toContain('Vous êtes inscrit');
    const log = await logOf(ines['id']);
    expect(log.map((row) => [row.state, row.source, row.purpose, row.wording, row.wordingVersion, row.ip, row.userAgent, row.detail])).toEqual([
      ['yes', 'form', 'newsletter', 'Envoyez-moi les nouveaux plats', 'v2 fr-FR', '203.0.113.7', BROWSER, 'shop:orders'],
    ]);
    expect(log[0]!.confirmedAt).not.toBeNull();
    // The click's own address and browser are kept on the held tick.
    expect((await heldOf(ines['id']))[0]).toMatchObject({ state: 'confirmed', confirmedIp: '198.51.100.9', confirmedUserAgent: 'Mozilla/5.0 (clicker)' });
    // Both columns on, after the click: the welcome is queued now, once; the order's create mail never.
    expect(yes((await customerOf('ines@fieldmail.io'))['opt_in'])).toBe(true);
    const [orderId] = (await h.rows(`select id from ${h.real('orders')} where email = 'ines@fieldmail.io'`)).map((row) => row['id']);
    expect(yes((await orderOf(orderId))['opt_in'])).toBe(true);
    expect((await messagesOf('news-welcome')).map((row) => String(row['customer_id']))).toEqual([String(ines['id'])]);
    expect(await messagesOf('order-news')).toEqual([]);

    // Pressed again: already, and nothing more is written.
    expect((await page('POST', token, 'act=confirm')).body).toContain('You’ve already confirmed.');
    expect(await logOf(ines['id'])).toHaveLength(1);
    expect(await messagesOf('news-welcome')).toHaveLength(1);
    // A confirmed yes standing: a new tick is held (nothing turns on by itself) and mailed nothing.
    expect((await order({ email: 'ines@fieldmail.io', name: 'Ines', opt_in: true })).statusCode).toBe(201);
    expect(await drain()).toEqual(['already-confirmed']);
    expect(await confirmMails('ines@fieldmail.io')).toHaveLength(1);
  });

  it.skipIf(!available)('ticking again mails nothing more that day; one network address causes ten mails an hour at most', async () => {
    expect((await order({ email: 'jon@fieldmail.io', name: 'Jon', opt_in: true })).statusCode).toBe(201);
    expect((await order({ email: 'jon@fieldmail.io', name: 'Jon', opt_in: true })).statusCode).toBe(201);
    expect(await drain()).toEqual(['sent', 'held-address']);
    expect(await confirmMails('jon@fieldmail.io')).toHaveLength(1);
    const jon = await customerOf('jon@fieldmail.io');
    // The first link still works: the second tick spent nothing of it.
    expect((await heldOf(jon['id'])).map((row) => row.state)).toEqual(['sent', 'void']);
    expect((await page('GET', tokenIn((await confirmMails('jon@fieldmail.io'))[0]!))).body).toContain('value="confirm"');

    const from = '192.0.2.200';
    for (let i = 0; i <= TICK_CONFIRM_MAILS_PER_IP_HOUR; i += 1) {
      const made = await order({ email: `flood${String(i)}@fieldmail.io`, name: 'Flood', opt_in: true }, { address: from });
      expect(made.statusCode, made.body).toBe(201);
    }
    const outcomes = await drain();
    expect(outcomes.filter((one) => one === 'sent')).toHaveLength(TICK_CONFIRM_MAILS_PER_IP_HOUR);
    expect(outcomes.at(-1)).toBe('held-ip');
  });

  it.skipIf(!available)('the write answers the same for any address: new, known, confirmed, stopped', async () => {
    await consent().stop.add({ address: 'kai@fieldmail.io', reason: 'link' });
    const shapes: string[] = [];
    for (const email of ['new.one@fieldmail.io', 'jon@fieldmail.io', 'ines@fieldmail.io', 'kai@fieldmail.io']) {
      const made = await order({ email, name: 'Someone', opt_in: true });
      expect(made.statusCode, made.body).toBe(201);
      const { data } = made.json() as { data: Record<string, unknown> };
      shapes.push(JSON.stringify(Object.keys(data).sort()) + JSON.stringify([data['status']]));
    }
    expect(new Set(shapes).size).toBe(1);
    await drain();
  });

  it.skipIf(!available)('a "no" or the do-not-email list does not stop the mail; the click overrules them and lifts the list', async () => {
    const service = consent();
    expect((await order({ email: 'lea@fieldmail.io', name: 'Lea' })).statusCode).toBe(201);
    const lea = await customerOf('lea@fieldmail.io');
    await service.withdraw({ person: { connectionId: h.connectionId, table: customersId, key: String(lea['id']) }, address: 'lea@fieldmail.io', purpose: 'newsletter', source: 'unsubscribe', detail: 'link' });
    await service.stop.add({ address: 'lea@fieldmail.io', reason: 'link' });
    expect((await order({ email: 'lea@fieldmail.io', name: 'Lea', opt_in: true })).statusCode).toBe(201);
    expect(await drain()).toEqual(['sent']);
    const done = await page('POST', tokenIn((await confirmMails('lea@fieldmail.io'))[0]!), 'act=confirm');
    expect(done.statusCode).toBe(200);
    expect((await logOf(lea['id'])).map((row) => [row.state, row.source])).toEqual([
      ['no', 'unsubscribe'],
      ['yes', 'form'],
    ]);
    expect(await service.stop.has('lea@fieldmail.io')).toBe(false);
    expect(yes((await customerOf('lea@fieldmail.io'))['opt_in'])).toBe(true);
  });

  it.skipIf(!available)('a link too old, changed by a byte, or whose person was erased confirms nobody', async () => {
    expect((await order({ email: 'mia@fieldmail.io', name: 'Mia', opt_in: true })).statusCode).toBe(201);
    expect(await drain()).toEqual(['sent']);
    const token = tokenIn((await confirmMails('mia@fieldmail.io'))[0]!);
    const changed = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;
    const dead = await page('GET', changed);
    expect(dead.statusCode).toBe(404);
    expect(dead.body).toContain('This link doesn’t work.');
    const mia = await customerOf('mia@fieldmail.io');
    const held = (await heldOf(mia['id']))[0]!;
    const install = String(await settingsRepo(h.meta).get('system.instanceId'));
    const old = makeTickConfirmToken(tickConfirmKey(TEST_SECRET), install, { confirmation: held.id, issuedAt: Date.now() - TICK_CONFIRM_MS - 60_000 });
    for (const method of ['GET', 'POST'] as const) {
      const shown = await page(method, old, method === 'POST' ? 'act=confirm' : undefined);
      expect(shown.statusCode).toBe(200);
      expect(shown.body).toContain('This link is too old.');
    }
    expect(await logOf(mia['id'])).toEqual([]);
    // Erased: the held tick goes with the person's consent rows, and the link says only that it is too old.
    await consent().deleteForPerson({ person: { connectionId: h.connectionId, table: customersId, key: String(mia['id']) }, address: 'mia@fieldmail.io' });
    expect(await consentConfirmationsRepo(h.meta).byId(held.id)).toBeNull();
    const after = await page('POST', token, 'act=confirm');
    expect(after.body).toContain('This link is too old.');
    expect(after.body).not.toContain('mia@fieldmail.io');
    expect(await logOf(mia['id'])).toEqual([]);
    expect(yes((await customerOf('mia@fieldmail.io'))['opt_in'])).toBe(false);
  });

  it.skipIf(!available)('a server that cannot mail spends no link, and its install check says so', async () => {
    const smtp = await settingsRepo(h.meta).get('email.smtp');
    await settingsRepo(h.meta).unset('email.smtp');
    try {
      expect((await order({ email: 'noa@fieldmail.io', name: 'Noa', opt_in: true })).statusCode).toBe(201);
      expect(await drain()).toEqual(['blocked']);
      const noa = await customerOf('noa@fieldmail.io');
      expect((await heldOf(noa['id'])).map((row) => row.state)).toEqual(['void']);
      expect(await confirmMails('noa@fieldmail.io')).toEqual([]);
      expect((await publicAccessWarnings(h.meta, h.connectionId, [], false, undefined, false, true, true)).find((one) => one.code === 'NO_EMAIL_CONFIRM')?.reason).toBe('no-mail-server');
      expect((await publicAccessWarnings(h.meta, h.connectionId, [], false, undefined, false, true, false)).map((one) => one.code)).not.toContain('NO_EMAIL_CONFIRM');
    } finally {
      await settingsRepo(h.meta).set('email.smtp', smtp as never);
    }
    expect((await publicAccessWarnings(h.meta, h.connectionId, [], false, undefined, false, true, true)).map((one) => one.code)).not.toContain('NO_EMAIL_CONFIRM');
  });

  it.skipIf(!available)('a server whose /m/s/ page could not open (http, this computer, network off) mails no link, and its install check says why', async () => {
    const codes = async (reach?: { networkFeatures: boolean; desktop: boolean; trustProxy: boolean }) =>
      (await publicAccessWarnings(h.meta, h.connectionId, [], false, undefined, false, true, true, reach)).filter((one) => one.code === 'NO_EMAIL_CONFIRM').map((one) => one.reason);
    const on = { networkFeatures: true, desktop: false, trustProxy: false };
    try {
      for (const [origin, reason] of [
        ['http://shop.example.com', 'not-https'],
        ['https://127.0.0.1:4600', 'this-computer'],
        ['http://localhost:4600', 'this-computer'],
      ] as const) {
        await settingsRepo(h.meta).set('system.publicOrigin', origin);
        const email = `door.${reason}.${String(origin.length)}@fieldmail.io`;
        expect((await order({ email, name: 'Door', opt_in: true })).statusCode).toBe(201);
        expect(await drain()).toEqual(['not-reachable']);
        const person = await customerOf(email);
        // Held, never mailed, never logged: the column stays off and the person may tick again once the page opens.
        expect((await heldOf(person['id'])).map((row) => row.state)).toEqual(['void']);
        expect(await confirmMails(email)).toEqual([]);
        expect(await logOf(person['id'])).toEqual([]);
        expect(yes(person['opt_in'])).toBe(false);
        expect(await codes(on)).toEqual([reason]);
      }
      // The warning reads the same facts as the page: network features off, or the desktop app, shut it whatever the address.
      await settingsRepo(h.meta).set('system.publicOrigin', PUBLIC_ORIGIN);
      expect(await codes(on)).toEqual([]);
      expect(await codes({ ...on, networkFeatures: false })).toEqual(['network-off']);
      expect(await codes({ ...on, desktop: true })).toEqual(['desktop']);
      await settingsRepo(h.meta).unset('system.publicOrigin');
      expect(await codes(on)).toEqual(['not-set']);
    } finally {
      await settingsRepo(h.meta).set('system.publicOrigin', PUBLIC_ORIGIN);
    }
    // Back on https with network features on: the mail goes, and its link opens.
    expect((await order({ email: 'door.open@fieldmail.io', name: 'Door', opt_in: true })).statusCode).toBe(201);
    expect(await drain()).toEqual(['sent']);
    const shown = await page('GET', tokenIn((await confirmMails('door.open@fieldmail.io'))[0]!));
    expect(shown.statusCode).toBe(200);
    expect(shown.body).toContain('value="confirm"');
  });

  it.skipIf(!available)('"by country": logged at once on a database in London, held on one in Berlin; a yes already on is never asked again', async () => {
    const placed = await order({ email: 'ola@fieldmail.io', name: 'Ola' });
    const orderId = (placed.json() as { data: { id: number } }).data.id;
    const session = await g.signIn('ola@fieldmail.io');
    const patch = (value: boolean) => g.request('PATCH', `/records/${h.real('orders')}_verified/${String(orderId)}`, { session, payload: { values: { opt_in: value } }, address: '203.0.113.50' });
    const ola = await customerOf('ola@fieldmail.io');
    // London: no confirmation expected, so the tick counts at once.
    expect((await patch(true)).statusCode).toBe(200);
    expect((await logOf(ola['id'])).map((row) => [row.state, row.source, row.confirmedAt])).toEqual([['yes', 'form', null]]);
    expect(yes((await orderOf(orderId))['opt_in'])).toBe(true);

    const second = await order({ email: 'pia@fieldmail.io', name: 'Pia' });
    const secondId = (second.json() as { data: { id: number } }).data.id;
    const pia = await customerOf('pia@fieldmail.io');
    await h.meta.db.updateTable('adminium_connections').set({ timezone: 'Europe/Berlin' }).where('id', '=', h.connectionId).execute();
    try {
      const piaSession = await g.signIn('pia@fieldmail.io');
      const held = await g.request('PATCH', `/records/${h.real('orders')}_verified/${String(secondId)}`, { session: piaSession, payload: { values: { opt_in: true } }, address: '203.0.113.51' });
      expect(held.statusCode, held.body).toBe(200);
      expect(yes((await orderOf(secondId))['opt_in'])).toBe(false);
      expect(await logOf(pia['id'])).toEqual([]);
      expect((await heldOf(pia['id'])).map((row) => [row.state, row.ip])).toEqual([['waiting', '203.0.113.51']]);
      // Ola's order already says yes: sending it again holds nothing and asks nothing.
      expect((await patch(true)).statusCode).toBe(200);
      expect(yes((await orderOf(orderId))['opt_in'])).toBe(true);
      expect(await heldOf(ola['id'])).toEqual([]);
      expect(await drain()).toEqual(['sent']);
    } finally {
      await h.meta.db.updateTable('adminium_connections').set({ timezone: 'Europe/London' }).where('id', '=', h.connectionId).execute();
    }
  });

  it.skipIf(!available)('"by country": the business\'s own country decides before the time zone', async () => {
    const page = (shopCountry: string | null) => paymentSettingsRepo(h.meta).set(PAY_PAGE_SETTINGS_DOC, payPageSchema, { shopName: 'Fieldmail Kitchen', logoFileId: null, contactEmail: null, contactPhone: null, shopCountry, showLines: false });
    const tick = async (email: string) => {
      const placed = await order({ email, name: 'Someone' });
      const id = (placed.json() as { data: { id: number } }).data.id;
      const session = await g.signIn(email);
      const patched = await g.request('PATCH', `/records/${h.real('orders')}_verified/${String(id)}`, { session, payload: { values: { opt_in: true } } });
      expect(patched.statusCode, patched.body).toBe(200);
      return customerOf(email);
    };
    try {
      // A shop in the US on a Berlin clock: its country says no confirmation is asked.
      await page('US');
      await h.meta.db.updateTable('adminium_connections').set({ timezone: 'Europe/Berlin' }).where('id', '=', h.connectionId).execute();
      const quin = await tick('quin@fieldmail.io');
      expect((await logOf(quin['id'])).map((row) => [row.state, row.confirmedAt])).toEqual([['yes', null]]);
      expect(await heldOf(quin['id'])).toEqual([]);
      // A shop in France on a London clock: the country asks, whatever the clock.
      await page('FR');
      await h.meta.db.updateTable('adminium_connections').set({ timezone: 'Europe/London' }).where('id', '=', h.connectionId).execute();
      const rae = await tick('rae@fieldmail.io');
      expect(await logOf(rae['id'])).toEqual([]);
      expect((await heldOf(rae['id'])).map((row) => row.state)).toEqual(['waiting']);
      await drain();
    } finally {
      await paymentSettingsRepo(h.meta).remove(PAY_PAGE_SETTINGS_DOC);
      await h.meta.db.updateTable('adminium_connections').set({ timezone: 'Europe/London' }).where('id', '=', h.connectionId).execute();
    }
  });

  it.skipIf(!available)('a person\'s data lists their held ticks, and the erasure\'s preview counts exactly what it deletes', async () => {
    const service = consent();
    // One confirmed, one waiting, one never mailed (ticked again the same day).
    expect((await order({ email: 'uma@fieldmail.io', name: 'Uma', opt_in: true }, { address: '203.0.113.88' })).statusCode).toBe(201);
    expect(await drain()).toEqual(['sent']);
    expect((await page('POST', tokenIn((await confirmMails('uma@fieldmail.io'))[0]!), 'act=confirm')).statusCode).toBe(200);
    expect((await order({ email: 'uma@fieldmail.io', name: 'Uma', opt_in: true }, { address: '203.0.113.89' })).statusCode).toBe(201);
    expect(await drain()).toEqual(['already-confirmed']);
    const uma = await customerOf('uma@fieldmail.io');
    expect((await heldOf(uma['id'])).map((row) => row.state)).toEqual(['confirmed', 'void']);

    const found = await findPerson({ meta: h.meta, manager: h.manager, consent: service }, 'Uma@Fieldmail.io');
    const source = found.sources.find((one) => one.kind === 'consent-confirmations')!;
    expect(source).toMatchObject({ group: 'agreed', count: 2 });
    expect(source.rows.map((row) => [row['state'], row['ip'], row['wording']])).toEqual([
      ['void', '203.0.113.89', 'Envoyez-moi les nouveaux plats'],
      ['confirmed', '203.0.113.88', 'Envoyez-moi les nouveaux plats'],
    ]);
    expect(source.rows[1]!['confirmedFromIp']).toBe('198.51.100.20');

    const storage = { remove: async () => undefined, driverFor: async () => ({ remove: async () => undefined }) } as unknown as FileStore;
    const deps = { meta: h.meta, manager: h.manager, consent: service, storage, secret: TEST_SECRET, signIns: async () => undefined };
    const preview = await previewErasure(deps, 'uma@fieldmail.io');
    expect(preview.goes.find((one) => one.kind === 'consent-confirmations')?.count).toBe(2);
    const done = await erasePerson(deps, 'uma@fieldmail.io');
    expect(done.counts['consent-confirmations']).toBe(2);
    expect(await heldOf(uma['id'])).toEqual([]);
    expect(await service.confirmations.listFor({ address: 'uma@fieldmail.io' })).toEqual([]);
  });
});
