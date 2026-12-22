// SPDX-License-Identifier: MIT
/**
 * AN APP TOLD OF A SERIOUS-REASON CANCEL, on SQLite, Postgres and MySQL: one
 * row of its own when a request opens, moved when the owner decided, each
 * once. Only for a cancel that matched one membership; never the reason, the
 * address typed or the decision, in the row or in the log of it. A row that
 * could not be written is written by the hourly run, and one written before a
 * stop is not written twice. Nobody but memberships makes or moves one; the
 * app's own columns stay its own.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { runMembershipsDaily } from '../src/memberships/daily.js';
import { tellRequests } from '../src/memberships/request-rows.js';
import { decideRequest, recordLetter } from '../src/memberships/requests.js';
import { entryOf } from '../src/memberships/plans.js';
import { createPayableSources } from '../src/payments/payables.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, writerFor } from './invoicing-install.helpers.js';
import { openFamily, type Family } from './memberships-family.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.6' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const REASON = 'My doctor says no more reformer: slipped disc';

describe.each(LEGS)('the app told of a serious-reason cancel — %s', (dialect, available) => {
  let f: Family;
  const deps = () => ({
    meta: f.h.meta,
    sources: createPayableSources({ meta: f.h.meta, manager: f.h.manager }),
    app: f.shop.composed.app,
    crypto: dsnCryptoFromSecret(TEST_SECRET),
    subscriptionFor: async () => ({ ok: false as const, code: 'NOT_INSTALLED' as const, message: 'no' }),
    enqueue: async () => undefined,
    refund: async () => true,
  });
  const rows = async () => (await f.h.rows('select * from proofs order by id')).map((row) => ({ ref: row['ref'], membership: Number(row['membership_id']), state: row['state'], file: row['file'] }));
  const cancel = async (payload: Record<string, unknown>) => {
    const res = await f.g.request('POST', '/memberships/cancel-form', { payload: { kind: 'extraordinary', reason: REASON, ...payload }, proof: 'claim' });
    expect(res.statusCode, res.body).toBe(202);
    await f.drainForms();
  };

  beforeAll(async () => {
    if (!available) return;
    f = await openFamily(dialect);
  }, 240_000);
  afterAll(async () => {
    if (available) await f.close();
  });

  it.skipIf(!available)('hears that one opened, by its ref, and only where one membership matched', async () => {
    const ida = await f.member({ customerKey: '4', payerKey: '1', memberKey: await f.memberRow(4, 1) });
    // Nobody's address, a name that does not agree, the member's own (somebody else pays): no request, so nothing to send a proof by.
    await cancel({ name: 'Ann Other', email: 'nobody@example.com' });
    await cancel({ name: 'Someone Else', email: 'gus@example.com' });
    await cancel({ name: 'Ida Berg', email: 'ida@example.com' });
    expect(await rows()).toEqual([]);
    await cancel({ name: 'Gus Berg', email: 'gus@example.com' });
    const [request] = await f.repo().cancelRequestsFor(ida.id);
    expect(await rows()).toEqual([{ ref: request!.id, membership: Number(ida.memberKey), state: 'open', file: null }]);
    expect(await f.repo().cancelRequest(request!.id)).toMatchObject({ state: 'open', rowState: 'open', version: 1 });
    // Nothing of the reason, nor of its being one, in the app's database or the log of the write.
    const logged = JSON.stringify(await f.h.meta.db.selectFrom('adminium_audit_log').selectAll().execute());
    expect(logged).toContain(request!.id);
    expect(logged).not.toMatch(/doctor|slipped|reformer/i);
  });

  it.skipIf(!available)('hears that it was decided, not how, and its own columns are its own', async () => {
    const [request] = await f.repo().cancelRequestsFor((await f.repo().forCustomer(f.name(), '4'))[0]!.id);
    await f.h.rows(`update proofs set file = 'fil_1'`);
    const decided = await decideRequest(deps(), (await f.repo().cancelRequest(request!.id))!, { accept: false, note: 'The note names no reason to stop.' }, 'usr_owner');
    expect(decided.ok).toBe(true);
    expect(await rows()).toEqual([{ ref: request!.id, membership: expect.any(Number), state: 'decided', file: 'fil_1' }]);
    // Once: the hourly run finds nothing more to tell.
    expect(await tellRequests(deps(), f.h.connectionId)).toEqual({ told: 0, failed: 0 });
  });

  it.skipIf(!available)('writes what it could not write then, and never twice', async () => {
    const lea = await f.member({ customerKey: '2', payerKey: '1', memberKey: await f.memberRow(2, 1) });
    const entry = (await entryOf((await f.repo().settingsFor(f.name()))!))!;
    const letter = { receivedAt: Date.now(), kind: 'extraordinary' as const, reason: REASON, endsOn: null, locale: 'en_US' };
    // The app's table for it cannot be reached while the letter is recorded: the cancel and the request stand all the same.
    const whole = createPayableSources({ meta: f.h.meta, manager: f.h.manager });
    const without = { ...whole, table: async (connectionId: string, name: string) => (name === f.tableId('proofs') ? null : whole.table(connectionId, name)) };
    expect(await recordLetter({ ...deps(), sources: without }, entry, lea, letter)).toMatchObject({ ok: true, request: true });
    const all = await f.repo().cancelRequestsFor(lea.id);
    const mine = async () => (await rows()).filter((row) => all.some((one) => one.id === row.ref));
    expect(all).toHaveLength(1);
    expect(await mine()).toEqual([]);
    await runMembershipsDaily(deps(), f.h.connectionId);
    expect(await mine()).toMatchObject([{ state: 'open' }]);
    // Made, and its key never kept: found again by its ref.
    const [last] = all;
    await f.h.meta.db.updateTable('adminium_membership_cancel_requests').set({ rowKey: null, rowState: null }).where('id', '=', last!.id).execute();
    await runMembershipsDaily(deps(), f.h.connectionId);
    expect(await mine()).toHaveLength(all.length);
    expect((await f.repo().cancelRequest(last!.id))!.rowState).toBe('open');
  });

  it.skipIf(!available)('takes no such row, state or ref from anybody else', async () => {
    const w = await writerFor(f.h, 'UTC');
    const staff = { origin: 'dashboard' as const, hops: 0, actor: { kind: 'system' as const, id: null, label: 'Desk' }, request: null };
    const refused = (made: Promise<unknown>) => expect(made).rejects.toMatchObject({ statusCode: 403 });
    const [first] = await f.h.rows('select id from proofs order by id');
    const id = Number(first!['id']);
    await refused(w.create('proofs', { ref: 'mcq_made_up', membership_id: 1, state: 'open' }, staff));
    await refused(w.update('proofs', id, { state: 'open' }, staff));
    await w.update('proofs', id, { file: null }, staff);
    expect((await rows())[0]!.file).toBeNull();
  });
});
