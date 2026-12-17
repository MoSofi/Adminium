// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Keep me signed in on this device" (plan 92 LA13, Q20), over the public API
 * of an app installed by the real installer, on every engine, and as an
 * attacker would try it.
 *
 * The box is offered unticked; ticked, the sign-in answers a device token
 * beside the short session. The token renews a session once and is replaced:
 * the old token presented again after the grace is a copy, and ends the device
 * and every session it minted. A device lasts its idle days from its last use,
 * never past its days from the sign-in; a school lowers both in its settings
 * row, obeyed from the next use. "Sign out everywhere", "delete my details"
 * and one press in the device list end it. A session a device minted never
 * counts as a code typed moments ago. Never on a key whose identity is a
 * row's link, nor where the app does not offer it.
 */
import { publicDevicesRepo, publicSessionsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { hashPublishableKey } from '../src/public-api/keys.js';
import { SESSION_ENDED_HEADER } from '../src/routes/public/index.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailOf, mailReady, shopManifest } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

// The engine that reads the word (`REMEMBER_FLOOR`), until the release carries it.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.16' }));

const DAY = 24 * 60 * 60_000;

/** The shop, its customers kept signed in up to 30 days, 7 idle, lowered by two whole-number settings. */
function rememberingShop(offer = true): Record<string, unknown> {
  const manifest = shopManifest({
    entries: (entries) =>
      entries.map((entry) =>
        offer && entry['table'] === 'customers' && entry['claim'] !== undefined
          ? { ...entry, claim: { verify: 'email-link', email: 'email', remember: { days: 30, idleDays: 7, setting: { days: { table: 'settings', column: 'keep_days' }, idleDays: { table: 'settings', column: 'idle_days' } } } } }
          : entry,
      ),
  });
  if (offer) {
    manifest['compatibility'] = { ...(manifest['compatibility'] as Record<string, unknown>), minAdminiumVersion: '0.4.0-rc.16' };
    // An app on a newer floor says the class of each kind of mail it sends.
    (manifest['outbox'] as Record<string, unknown>)['classes'] = { 'order-placed': 'service' };
  }
  const tables = (manifest['requiredSchema'] as { tables: { ref: string; columns: Record<string, unknown>[] }[] }).tables;
  tables.find((table) => table.ref === 'settings')!.columns.push({ ref: 'keep_days', type: 'int', nullable: true }, { ref: 'idle_days', type: 'int', nullable: true });
  return manifest;
}

describe.each(LEGS)('keep me signed in — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let link: Served;
  let g: ReturnType<typeof guest>;
  let orders: string;
  let customers: string;
  let settings: string;

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, rememberingShop());
    await mailReady(h.meta);
    orders = h.real('orders');
    customers = h.real('customers');
    settings = h.real('settings');
    for (const name of ['Ada', 'Bo', 'Cai', 'Dov', 'Eli', 'Fen', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kit', 'Lu']) {
      await h.rows(`insert into ${customers} (email, name) values ('${name.toLowerCase()}@example.com', '${name}')`);
    }
    await h.rows(`insert into ${settings} (bank_name) values ('Town Bank')`);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    link = await servePublic(h, keys['link']!);
    g = guest(shop, h);
  }, 180_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await link.close();
    await h.close();
  });

  const mine = (session: string) => g.request('GET', `/records/${orders}_verified`, { session });
  /** The sign-in link of the address, pressed, with the box ticked or not. */
  const signIn = async (email: string, remember?: boolean) => {
    const asked = await g.request('POST', '/claim/link', { payload: { email }, proof: 'claim' });
    expect(asked.statusCode, asked.body).toBe(202);
    await g.drain();
    const sent = (await mailOf(h.meta)).filter((m) => m.template === 'sign-in-link' && m.to === email).at(-1)!;
    const token = /\/c#([A-Za-z0-9_-]{43})/.exec(sent.text + sent.html)![1]!;
    return g.request('POST', '/claim/link/verify', { payload: remember === undefined ? { token } : { token, remember } });
  };
  const kept = async (email: string) => {
    const opened = await signIn(email, true);
    expect(opened.statusCode, opened.body).toBe(200);
    const data = (opened.json() as { data: { session: string; device: { token: string; expiresAt: number } } }).data;
    expect(data.device.token).toMatch(/^adm_dev_/);
    return { session: data.session, device: data.device.token };
  };
  const renew = (device: string) => g.request('POST', '/session/renew', { payload: { device } });
  const renewed = async (device: string) => {
    const res = await renew(device);
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { data: { session: string; expiresAt: number; device: { token: string; expiresAt: number } } }).data;
  };
  const deviceOf = async (token: string) => (await h.meta.db.selectFrom('adminium_public_devices').selectAll().where('tokenHash', '=', hashPublishableKey(token)).executeTakeFirst())!;

  it.skipIf(!available)('offers the box unticked, and keeps nobody signed in who did not tick it', async () => {
    const config = await g.request('GET', '/config');
    expect((config.json() as { data: { claim: { remember?: unknown } } }).data.claim.remember).toEqual({ days: 30, idleDays: 7 });
    const plain = await signIn('ada@example.com');
    expect(plain.statusCode, plain.body).toBe(200);
    expect((plain.json() as { data: Record<string, unknown> }).data['device']).toBeUndefined();
    const notTicked = await signIn('ada@example.com', false);
    expect((notTicked.json() as { data: Record<string, unknown> }).data['device']).toBeUndefined();
  });

  it.skipIf(!available)('renews a short session from the device, and replaces its token every time', async () => {
    const { session, device } = await kept('bo@example.com');
    expect((await mine(session)).statusCode).toBe(200);
    const first = await renewed(device);
    expect(first.device.token).not.toBe(device);
    // The session is as short as a link's: half an hour unused.
    expect(first.expiresAt).toBeLessThanOrEqual(Date.now() + 30 * 60_000 + 1_000);
    expect((await mine(first.session)).statusCode).toBe(200);
    const second = await renewed(first.device.token);
    expect((await mine(second.session)).statusCode).toBe(200);
    const stored = await deviceOf(second.device.token);
    expect(stored.label).toBeNull();
    expect(Number(stored.capAt) - Number(stored.createdAt)).toBe(30 * DAY);
  });

  it.skipIf(!available)('ends the device and its sessions when a replaced token comes back after the grace', async () => {
    const { device } = await kept('cai@example.com');
    const next = await renewed(device);
    // A thief who copied the first token uses it a minute after the person renewed.
    await h.meta.db.updateTable('adminium_public_devices').set({ rotatedAt: Date.now() - 60_000 }).where('tokenHash', '=', hashPublishableKey(next.device.token)).execute();
    const stolen = await renew(device);
    expect(stolen.statusCode).toBe(401);
    expect(shop.codeOf(stolen)).toBe('PUBLIC_DEVICE_SIGNED_OUT');
    expect(stolen.headers[SESSION_ENDED_HEADER]).toBe('reused');
    // The person's own newer token is dead too, and so is the session it minted, told why once.
    expect((await renew(next.device.token)).statusCode).toBe(401);
    const after = await mine(next.session);
    expect(after.statusCode).toBe(404);
    expect(after.headers[SESSION_ENDED_HEADER]).toBe('reused');
  });

  it.skipIf(!available)('tells a tab that raced another to take the token the other kept, and ends nothing', async () => {
    const { device } = await kept('dov@example.com');
    const next = await renewed(device);
    const raced = await renew(device);
    expect(raced.statusCode).toBe(409);
    expect(shop.codeOf(raced)).toBe('PUBLIC_DEVICE_RACED');
    expect((await renew(next.device.token)).statusCode).toBe(200);
  });

  it.skipIf(!available)('signs a device out after its idle days, and a school may shorten them', async () => {
    const { device } = await kept('eli@example.com');
    // Eight days unused: past seven.
    await h.meta.db.updateTable('adminium_public_devices').set({ lastUsedAt: Date.now() - 8 * DAY, expiresAt: Date.now() - DAY }).where('tokenHash', '=', hashPublishableKey(device)).execute();
    const lapsed = await renew(device);
    expect(lapsed.statusCode).toBe(401);
    expect(lapsed.headers[SESSION_ENDED_HEADER]).toBeUndefined();
    // The school holds devices to two idle days: the next use slides by two, not seven (read as a switch is, within 15 s).
    await h.rows(`update ${settings} set idle_days = 2`);
    const fresh = await kept('eli@example.com');
    await new Promise((resolve) => setTimeout(resolve, 16_000));
    const slid = await renewed(fresh.device);
    expect(slid.device.expiresAt).toBeLessThanOrEqual(Date.now() + 2 * DAY + 1_000);
    expect(slid.device.expiresAt).toBeGreaterThan(Date.now() + DAY);
    await h.rows(`update ${settings} set idle_days = null`);
  }, 60_000);

  it.skipIf(!available)('never keeps a device past its days from the sign-in, nor past a shorter limit the school set later', async () => {
    const { device } = await kept('fen@example.com');
    // Signed in thirty days and a minute ago, used yesterday.
    const signedIn = Date.now() - 30 * DAY - 60_000;
    await h.meta.db.updateTable('adminium_public_devices').set({ createdAt: signedIn, capAt: signedIn + 30 * DAY, lastUsedAt: Date.now() - DAY, expiresAt: Date.now() + DAY }).where('tokenHash', '=', hashPublishableKey(device)).execute();
    expect((await renew(device)).statusCode).toBe(401);
    // Three days ago, and the school now keeps devices two days: the cap moves in.
    const other = await kept('fen@example.com');
    await h.meta.db.updateTable('adminium_public_devices').set({ createdAt: Date.now() - 3 * DAY, capAt: Date.now() + 27 * DAY }).where('tokenHash', '=', hashPublishableKey(other.device)).execute();
    await h.rows(`update ${settings} set keep_days = 2`);
    await new Promise((resolve) => setTimeout(resolve, 16_000));
    expect((await renew(other.device)).statusCode).toBe(401);
    await h.rows(`update ${settings} set keep_days = null`);
  }, 40_000);

  it.skipIf(!available)('ends every device with "sign out everywhere", and tells each why', async () => {
    const phone = await kept('gus@example.com');
    const laptop = await kept('gus@example.com');
    const minted = await renewed(phone.device);
    const out = await g.request('POST', '/session/revoke-all', { session: laptop.session });
    expect(out.statusCode, out.body).toBe(200);
    for (const device of [minted.device.token, laptop.device]) {
      const res = await renew(device);
      expect(res.statusCode).toBe(401);
      expect(res.headers[SESSION_ENDED_HEADER]).toBe('elsewhere');
    }
    expect((await mine(minted.session)).statusCode).toBe(404);
  });

  it.skipIf(!available)('lists a person\'s devices, and ends one alone; never another person\'s', async () => {
    const phone = await kept('hal@example.com');
    const laptop = await kept('hal@example.com');
    const onLaptop = await renewed(laptop.device);
    const listed = await g.request('GET', '/session/devices', { session: onLaptop.session });
    expect(listed.statusCode, listed.body).toBe(200);
    const devices = (listed.json() as { data: { id: string; current: boolean; label: string | null }[] }).data;
    expect(devices).toHaveLength(2);
    expect(devices.filter((device) => device.current)).toHaveLength(1);
    const phoneId = (await deviceOf(phone.device)).id;
    // Another person cannot end it, nor learn it exists.
    const ivy = await kept('ivy@example.com');
    const theirs = await g.request('DELETE', `/session/devices/${phoneId}`, { session: ivy.session });
    expect(theirs.statusCode).toBe(404);
    const ended = await g.request('DELETE', `/session/devices/${phoneId}`, { session: onLaptop.session });
    expect(ended.statusCode, ended.body).toBe(200);
    const res = await renew(phone.device);
    expect(res.statusCode).toBe(401);
    expect(res.headers[SESSION_ENDED_HEADER]).toBe('ended');
    expect((await renew(onLaptop.device.token)).statusCode).toBe(200);
  });

  it.skipIf(!available)('never counts a session a device minted as a code typed moments ago', async () => {
    const { device } = await kept('jo@example.com');
    const minted = await renewed(device);
    const erase = await g.request('DELETE', '/account', { session: minted.session });
    expect(erase.statusCode).toBe(403);
    expect(shop.codeOf(erase)).toBe('PUBLIC_CODE_STEP_UP');
    expect((await h.rows(`select email from ${customers} where name = 'Jo'`))[0]!['email']).toBe('jo@example.com');
  });

  it.skipIf(!available)('keeps a session and its device alive while the page says it is still here', async () => {
    const { device } = await kept('kit@example.com');
    const minted = await renewed(device);
    const before = Number((await deviceOf(minted.device.token)).lastUsedAt);
    await new Promise((resolve) => setTimeout(resolve, 20));
    const alive = await g.request('POST', '/session/alive', { session: minted.session });
    expect(alive.statusCode, alive.body).toBe(200);
    expect((alive.json() as { data: { expiresAt: number } }).data.expiresAt).toBeGreaterThan(Date.now() + 29 * 60_000);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(Number((await deviceOf(minted.device.token)).lastUsedAt)).toBeGreaterThan(before);
    const none = await g.request('POST', '/session/alive');
    expect(none.statusCode).toBe(401);
    expect(shop.codeOf(none)).toBe('PUBLIC_SESSION_REQUIRED');
  });

  it.skipIf(!available)('refuses the box, and a device, on a key whose identity is a row\'s link', async () => {
    const { device } = await kept('lu@example.com');
    const onLink = await link.composed.app.inject({ method: 'POST', url: '/api/v1/public/session/renew', headers: link.headers(), payload: { device } });
    expect(onLink.statusCode).toBe(403);
    // Garbage is no device.
    expect((await renew(`adm_dev_${'x'.repeat(40)}`)).statusCode).toBe(401);
    expect((await renew('adm_pubs_not-a-device-token')).statusCode).toBe(401);
    // The device's token is no session.
    expect((await mine(device)).statusCode).toBe(404);
    // A device minted on this key renews on this key only.
    expect(await publicDevicesRepo(h.meta).findById('pdv_missing')).toBeNull();
    expect(await publicSessionsRepo(h.meta).findValid(hashPublishableKey(device))).toBeNull();
  });
});

describe('keep me signed in where the app does not offer it', () => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  beforeAll(async () => {
    h = await installInvoicing('sqlite', rememberingShop(false));
    await mailReady(h.meta);
    await h.rows(`insert into ${h.real('customers')} (email, name) values ('ana@example.com', 'Ana')`);
    shop = await servePublic(h, (h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!);
    g = guest(shop, h);
  }, 180_000);
  afterAll(async () => {
    await shop.close();
    await h.close();
  });

  it('refuses the ticked box before the link is spent, and signs in without it', async () => {
    expect(((await g.request('GET', '/config')).json() as { data: { claim: Record<string, unknown> } }).data.claim['remember']).toBeUndefined();
    await g.request('POST', '/claim/link', { payload: { email: 'ana@example.com' }, proof: 'claim' });
    await g.drain();
    const sent = (await mailOf(h.meta)).filter((m) => m.template === 'sign-in-link').at(-1)!;
    const token = /\/c#([A-Za-z0-9_-]{43})/.exec(sent.text + sent.html)![1]!;
    const ticked = await g.request('POST', '/claim/link/verify', { payload: { token, remember: true } });
    expect(ticked.statusCode).toBe(403);
    expect(shop.codeOf(ticked)).toBe('PUBLIC_REMEMBER_REFUSED');
    const plain = await g.request('POST', '/claim/link/verify', { payload: { token } });
    expect(plain.statusCode, plain.body).toBe(200);
    expect((await g.request('POST', '/session/renew', { payload: { device: `adm_dev_${'y'.repeat(40)}` } })).statusCode).toBe(403);
  });
});
