// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): a seat invite answers an
 * oracle about another company's purchase. `inviteRefusal` runs before the
 * check that the purchase is the buyer's own (`routes/public/index.ts`), so
 * any verified customer naming someone else's purchase is told `409 {reason}`:
 * `taken` says an address holds a seat there, `full` how many seats it holds.
 * Fails today; passes once fixed.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { schoolPeople } from '../../../packages/manifest/test/school-people-fixture.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.17' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

describe.each(LEGS)('t19a seat invite oracle — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  const s: Record<'bea' | 'mia' | 'ana', string> = {} as never;

  const invite = (seat: number, email: string, session: string) => g.request('POST', '/records/seat_holders_verified', { payload: { values: { seat_id: seat, email } }, session });
  /** All a refusal tells: its status, its code, and any reason. */
  const told = (res: { statusCode: number; json: () => unknown }) => {
    if (res.statusCode === 201) return 'made';
    const error = (res.json() as { error: { code: string; params?: { reason?: string } } }).error;
    return `${String(res.statusCode)} ${error.code}${error.params?.reason === undefined ? '' : ` ${error.params.reason}`}`;
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, schoolPeople());
    await mailReady(h.meta);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (5, 'Bea', 'bea@example.com'), (6, 'Ana', 'ana@example.com')`);
    await h.rows(`insert into courses (id, title) values (1, 'Spanish')`);
    // Bea's company: purchase 1 has one seat, purchase 2 three. Mia's own: purchase 3.
    await h.rows(`insert into seats (id, buyer_id, course_id, count, state) values (1, 5, 1, 1, 'open'), (2, 5, 1, 3, 'open'), (3, 1, 1, 3, 'open')`);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    s.bea = await g.signIn('bea@example.com');
    s.mia = await g.signIn('mia@example.com');
    s.ana = await g.signIn('ana@example.com');
    // Bea hands Ana a seat in each of her purchases: purchase 1 is full now.
    expect(told(await invite(1, 'ana@example.com', s.bea))).toBe('made');
    expect(told(await invite(2, 'ana@example.com', s.bea))).toBe('made');
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  it.skipIf(!available)('tells the buyer why their own purchase refuses an invite (control)', async () => {
    expect(told(await invite(1, 'cat@example.com', s.bea))).toBe('409 PUBLIC_SEATS_REFUSED full');
    expect(told(await invite(2, 'ana@example.com', s.bea))).toBe('409 PUBLIC_SEATS_REFUSED taken');
    expect(told(await invite(3, 'ana@example.com', s.mia))).toBe('made');
  });

  it.skipIf(!available)('answers an invite into another company’s purchase with the plain refusal, never whether the address holds a seat there', async () => {
    // Another company's purchase with a free seat, an address that holds none: the plain "not yours".
    const plain = told(await invite(2, 'nobody@example.com', s.mia));
    expect(plain).not.toBe('made');
    expect(plain).not.toMatch(/ (closed|full|invites|taken)$/);
    expect(told(await invite(2, 'ana@example.com', s.mia))).toBe(plain);
  });

  it.skipIf(!available)('answers an invite into another company’s full purchase with the plain refusal, never that it is full', async () => {
    const plain = told(await invite(2, 'nobody2@example.com', s.mia));
    expect(told(await invite(1, 'nobody3@example.com', s.mia))).toBe(plain);
  });
});
