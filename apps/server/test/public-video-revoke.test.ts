// SPDX-License-Identifier: MIT
/**
 * "Sign out everywhere" reaches the video service too: a film's token lives
 * past the session it was handed to, so the service is told to refuse that
 * person's tokens made before now (`POST /v1/revocations`), naming them by a
 * keyed hash only. Another person is not named. On every engine.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady, shopManifest } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';
import { startFakeVideo, type FakeVideo } from './video-fake.js';

describe.each(LEGS)('sign out everywhere, with a video service — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let fake: FakeVideo;
  let g: ReturnType<typeof guest>;

  beforeAll(async () => {
    if (!available) return;
    fake = await startFakeVideo();
    h = await installInvoicing(dialect, shopManifest());
    await mailReady(h.meta);
    for (const name of ['Kai', 'Ana']) await h.rows(`insert into ${h.real('customers')} (email, name) values ('${name.toLowerCase()}@example.com', '${name}')`);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!, fake.env);
    g = guest(shop, h);
  }, 180_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
    await fake.close();
  });

  it.skipIf(!available)('tells the service to refuse the person’s film tokens, by a hash', async () => {
    const phone = await g.signIn('kai@example.com');
    const laptop = await g.signIn('kai@example.com');
    const ana = await g.signIn('ana@example.com');
    const out = await g.request('POST', '/session/revoke-all', { session: laptop });
    expect(out.statusCode, out.body).toBe(200);
    // The call to the service is not waited for: give it a moment.
    for (let i = 0; i < 50 && fake.revocations.length === 0; i += 1) await new Promise((done) => setTimeout(done, 20));
    expect(fake.revocations).toHaveLength(1);
    const viewer = fake.revocations[0]!;
    expect(viewer).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(viewer, 'base64url').toString('latin1')).not.toMatch(/kai@example/i);
    // Ana signs out everywhere too: another viewer.
    expect((await g.request('POST', '/session/revoke-all', { session: ana })).statusCode).toBe(200);
    for (let i = 0; i < 50 && fake.revocations.length === 1; i += 1) await new Promise((done) => setTimeout(done, 20));
    expect(fake.revocations).toHaveLength(2);
    expect(fake.revocations[1]).not.toBe(viewer);
    void phone;
  });
});
