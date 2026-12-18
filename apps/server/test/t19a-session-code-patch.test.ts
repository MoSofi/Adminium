// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): a session code is checked
 * on the plain POST alone. An attendance entry that also takes PATCH moves a
 * mark made with one session's open code to another session, whose code the
 * student never typed, or never opened.
 *
 * The app check now refuses PATCH on a session-code entry, so the install
 * here is the valid one, and its stored scope is then given the update an
 * install made by an older engine (rc.16 to rc.18) could still hold: the
 * server keeps that path shut on its own.
 */
import { manifestsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { schoolPeople } from '../../../packages/manifest/test/school-people-fixture.js';
import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { createHoldsSourceDoor } from '../src/crud/holds-source-door.js';
import type { WriteContext } from '../src/crud/write-service.js';
import { TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS, writerFor, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.17' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

type Doc = Record<string, unknown>;
const MINUTE = 60_000;
const when = (offset: number): string => new Date(Date.now() + offset).toISOString().slice(0, 19).replace('T', ' ');
const TEACHER: WriteContext = { origin: 'dashboard', hops: 0, actor: { kind: 'system', id: null, label: 'Teacher' }, request: null };

function manifest(): Doc {
  return schoolPeople();
}

/** The session-code entry's stored scope given an update, as an install made before the app check refused it could hold. */
async function withStoredPatch(h: InvoicingHarness): Promise<void> {
  const scopes = await h.meta.db.selectFrom('adminium_public_scopes').select(['id', 'document']).execute();
  for (const scope of scopes) {
    const doc = JSON.parse(scope.document) as { resources?: Doc[] };
    const coded = (doc.resources ?? []).filter((resource) => resource['sessionCode'] !== undefined && Array.isArray(resource['actions']));
    if (coded.length === 0) continue;
    for (const resource of coded) resource['actions'] = [...new Set([...(resource['actions'] as string[]), 'update'])];
    await h.meta.db.updateTable('adminium_public_scopes').set({ document: JSON.stringify(doc) }).where('id', '=', scope.id).execute();
  }
}

describe.each(LEGS)('t19a a session code on PATCH — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let mia = '';
  let two = '';

  const send = (method: 'POST' | 'PATCH', url: string, values: Doc, code: string | null) =>
    shop.composed.app.inject({
      method,
      url: `/api/v1/public${url}`,
      remoteAddress: g.from(),
      headers: { ...shop.headers(mia), ...(code === null ? {} : { 'x-adminium-code': code }) },
      payload: { values },
    });

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, manifest());
    const w = await writerFor(h, 'Europe/London', { holdsSourceDoor: createHoldsSourceDoor({ meta: h.meta, manifests: manifestsRepo(h.meta, addOnCredentialCryptoFromSecret(TEST_SECRET)) }) });
    await mailReady(h.meta);
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com')`);
    await h.rows(`insert into courses (id, title) values (1, 'Spanish')`);
    await h.rows(`insert into classes (id, course_id, name) values (1, 1, 'Tuesday')`);
    // Session 1's code was never opened; session 2's is open now.
    await h.rows(
      `insert into sessions (id, class_id, title, starts_at, ends_at, code, code_opened_at) values
        (1, 1, 'Week 1', '${when(0)}', '${when(60 * MINUTE)}', 'K7M2QX', null),
        (2, 1, 'Week 2', '${when(0)}', '${when(60 * MINUTE)}', 'P3R8TV', null)`,
    );
    await withStoredPatch(h);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    mia = await g.signIn('mia@example.com');
    await w.update('sessions', 2, { code_opened_at: new Date(Date.now() - MINUTE).toISOString() }, TEACHER);
    two = String((await h.rows(`select code from sessions where id = 2`))[0]!['code']);
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  it.skipIf(!available)('takes a mark with the open code of its session (control), and refuses one for a session whose code is not open', async () => {
    expect((await send('POST', '/records/attendance_verified', { session_id: 1 }, 'K7M2QX')).statusCode).toBe(410);
    const made = await send('POST', '/records/attendance_verified', { session_id: 2 }, two);
    expect(made.statusCode, made.body).toBe(201);
  });

  it.skipIf(!available)('never moves a mark to a session whose code was not typed and is not open', async () => {
    const id = Number((await h.rows(`select id from attendance where person_id = 1`))[0]!['id']);
    // The open code of the session the mark is at, sent along: still not session 1's.
    const moved = await send('PATCH', `/records/attendance_verified/${String(id)}`, { session_id: 1 }, two);
    const sessions = (await h.rows(`select session_id from attendance where person_id = 1`)).map((row) => Number(row['session_id']));
    expect(sessions, `PATCH answered ${String(moved.statusCode)} ${moved.body}`).toEqual([2]);
    expect(moved.statusCode).toBeGreaterThanOrEqual(400);
  });
});
