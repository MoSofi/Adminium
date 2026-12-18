// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): a session minted by a
 * kept device (`POST /public/session/renew {device}`) passes the fresh-code
 * step-up of the data download (`GET /public/account/data`) and of the
 * guardian link moves (`freshlyProved`), though it proves nothing about the
 * mailbox now; only `DELETE /public/account` refuses it. Someone holding a
 * stolen device token renews, then downloads the person's whole data export
 * or proves a guardian link. Fails today; passes once fixed.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { schoolPeople } from '../../../packages/manifest/test/school-people-fixture.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailOf, mailReady, shopManifest } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

// The engine that reads `remember`, `download` and the school's people (all rc.17), until the release carries them.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.17' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;
const REMEMBER = { days: 30, idleDays: 7 };

/** The shop of `public-remember.test.ts`, its customers kept signed in, with the data download of `public-account-data.test.ts`. */
function rememberingDownloadShop(): Doc {
  const doc = shopManifest({
    entries: (entries) =>
      entries.map((entry) =>
        entry['table'] === 'customers' && entry['claim'] !== undefined
          ? { ...entry, download: true, claim: { verify: 'email-link', email: 'email', remember: REMEMBER } }
          : entry,
      ),
  });
  const floors = ['0.4.0-rc.17', WORD_FLOORS['publicAccess.download'] ?? '0.4.0-rc.17'].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  doc['compatibility'] = { ...(doc['compatibility'] as Doc), minAdminiumVersion: floors.at(-1) };
  (doc['outbox'] as Doc)['classes'] = { 'order-placed': 'service' };
  doc['people'] = [{ table: 'customers', kind: 'people', email: 'email', name: 'name', copies: [{ table: 'orders', column: 'email', holds: 'email', via: 'customer_id' }, { table: 'orders', column: 'note', holds: 'details', via: 'customer_id' }] }];
  return doc;
}

/** The school of `guardians-reach.test.ts`, its people kept signed in. */
function rememberingSchool(): Doc {
  const doc = schoolPeople();
  const identity = (doc['publicAccess'] as Doc[])[0]!;
  identity['claim'] = { ...(identity['claim'] as Doc), remember: REMEMBER };
  return doc;
}

/** Sign in by the emailed link with "keep me signed in" ticked, then renew once from the device: the session a stolen device token mints. */
async function deviceMinted(g: ReturnType<typeof guest>, h: InvoicingHarness, email: string): Promise<string> {
  const asked = await g.request('POST', '/claim/link', { payload: { email }, proof: 'claim' });
  expect(asked.statusCode, asked.body).toBe(202);
  await g.drain();
  const sent = (await mailOf(h.meta)).filter((m) => m.template === 'sign-in-link' && m.to === email).at(-1)!;
  const token = /\/c#([A-Za-z0-9_-]{43})/.exec(sent.text + sent.html)![1]!;
  const opened = await g.request('POST', '/claim/link/verify', { payload: { token, remember: true } });
  expect(opened.statusCode, opened.body).toBe(200);
  const device = (opened.json() as { data: { device: { token: string } } }).data.device.token;
  expect(device).toMatch(/^adm_dev_/);
  const renewed = await g.request('POST', '/session/renew', { payload: { device } });
  expect(renewed.statusCode, renewed.body).toBe(200);
  return (renewed.json() as { data: { session: string } }).data.session;
}

describe.each(LEGS)('a device-minted session and the data download — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, rememberingDownloadShop());
    await mailReady(h.meta);
    const customers = h.real('customers');
    const orders = h.real('orders');
    await h.rows(`insert into ${customers} (email, name) values ('mia@okada.io', 'Mia'), ('noor@example.com', 'Noor')`);
    await h.rows(`insert into ${orders} (customer_id, email, name, note, status) values (1, 'mia@okada.io', 'Mia', 'Two coffees', 'placed'), (2, 'noor@example.com', 'Noor', 'Tea', 'placed')`);
    shop = await servePublic(h, (h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!);
    g = guest(shop, h);
  }, 180_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  it.skipIf(!available)('refuses a device-minted session the data download, and asks for a new code', async () => {
    // Control: a link pressed moments ago downloads.
    const fresh = await g.signIn('noor@example.com');
    const own = await g.request('GET', '/account/data', { session: fresh });
    expect(own.statusCode, own.body).toBe(200);
    // The attack: a device token, renewed, downloads the person's whole export.
    const minted = await deviceMinted(g, h, 'mia@okada.io');
    const res = await g.request('GET', '/account/data', { session: minted });
    expect(res.statusCode, `device-minted session downloaded the export: ${res.headers['content-type'] ?? ''}`).toBe(403);
    expect(shop.codeOf(res)).toBe('PUBLIC_CODE_STEP_UP');
  });
});

describe.each(LEGS)('a device-minted session and the guardian links — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;

  const move = (session: string, id: number, verb: 'prove' | 'accept') =>
    shop.composed.app.inject({ method: 'POST', url: `/api/v1/public/guardians/${String(id)}/${verb}`, remoteAddress: g.from(), headers: shop.headers(session), payload: {} });

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, rememberingSchool());
    await mailReady(h.meta);
    const no = dialect === 'postgres' ? 'false' : '0';
    await h.rows(`insert into customers (id, name, email, minor) values (1, 'Mia', 'mia@example.com', ${no}), (2, 'Gus', 'gus@example.com', ${no})`);
    await h.rows(`insert into guardian_links (id, guardian_id, student_id, state) values (1, 2, 1, 'invited'), (2, 2, 1, 'invited')`);
    shop = await servePublic(h, (h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!);
    g = guest(shop, h);
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  it.skipIf(!available)('refuses a device-minted session a guardian proof and a student accept, and asks for a new code', async () => {
    // The attack, first, so nothing is proved yet: a guardian's stolen device proves the link.
    const gusDevice = await deviceMinted(g, h, 'gus@example.com');
    const proved = await move(gusDevice, 1, 'prove');
    expect(proved.statusCode, proved.body).toBe(403);
    expect(shop.codeOf(proved)).toBe('PUBLIC_CODE_STEP_UP');
    // And a student's stolen device accepts a guardian.
    const miaDevice = await deviceMinted(g, h, 'mia@example.com');
    const accepted = await move(miaDevice, 2, 'accept');
    expect(accepted.statusCode, accepted.body).toBe(403);
    expect(shop.codeOf(accepted)).toBe('PUBLIC_CODE_STEP_UP');
    expect((await h.rows(`select guardian_proved_at, student_accepted_at from guardian_links where id in (1, 2) order by id`)).map((row) => [row['guardian_proved_at'] ?? null, row['student_accepted_at'] ?? null])).toEqual([
      [null, null],
      [null, null],
    ]);
    // Control: a link pressed moments ago proves.
    const fresh = await g.signIn('gus@example.com');
    const control = await move(fresh, 1, 'prove');
    expect(control.statusCode, control.body).toBe(200);
  });
});
