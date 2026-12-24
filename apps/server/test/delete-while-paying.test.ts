// SPDX-License-Identifier: MIT
/**
 * A PERSON WHO DELETES THEIR DETAILS WHILE THEY PAY FOR A MEMBERSHIP, on
 * SQLite, Postgres and MySQL, as the person themselves. The delete signs them
 * out for good, so while a membership would go on charging them it is refused,
 * says why, and leaves everything as it was: their name, their session, and
 * what somebody else pays for them. Staff erasing them is another door, and
 * cancels for them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LEGS } from './invoicing-install.helpers.js';
import { addingFamily, identityOf } from './family-app.helpers.js';
import { openFamily, type Family } from './memberships-family.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.9' }));
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const DAY = 86_400_000;

describe.each(LEGS)('deleting one’s details while paying for a membership — %s', (dialect, available) => {
  let f: Family;
  beforeEach(async () => {
    if (!available) return;
    f = await openFamily(dialect, (doc) => {
      addingFamily(doc);
      identityOf(doc)['forget'] = { columns: ['name', 'email', 'born_on'] };
    });
  }, 240_000);
  afterEach(async () => {
    if (available) await f.close();
  });

  const forget = async (session: string) => {
    const res = await f.g.request('DELETE', '/account', { session });
    const body = res.json() as { error?: { code: string; message: string; params?: { reason?: string; until?: string } } };
    return { status: res.statusCode, code: body.error?.code, params: body.error?.params, message: body.error?.message };
  };
  const nameOf = async (id: number) => (await f.h.rows(`select name from customers where id = ${String(id)}`))[0]!['name'];
  /** A membership charged by a payment service, renewing in twenty days. */
  const charged = async (customer: number, payer: number | null = null) => {
    const made = await f.member({ customerKey: String(customer), ...(payer === null ? {} : { payerKey: String(payer) }), memberKey: await f.memberRow(customer, payer), way: 'provider', provider: 'demo' } as never);
    return (await f.repo().move(made.id, made.version, { subscriptionRef: `sub_${made.id}` }))!;
  };

  it.skipIf(!available)('is refused while their own runs, and leaves them and it as they were', async () => {
    const own = await charged(5);
    const sam = await f.g.signIn('sam@example.com');
    const said = await forget(sam);
    expect(said).toMatchObject({ status: 409, code: 'PUBLIC_MEMBERSHIP_RUNNING', params: { reason: 'running' } });
    expect(said.message).toContain('Cancel it first');
    expect(await nameOf(5)).toBe('Sam Holt');
    expect(await f.repo().get(own.id)).toMatchObject({ status: 'active', cancelAtPeriodEnd: false, forgottenAt: null });
    // Still signed in: the page that cancels it opens.
    expect((await f.g.request('GET', '/memberships/mine', { session: sam })).statusCode).toBe(200);
  });

  it.skipIf(!available)('is refused for one paid by a link, and goes through once that is cancelled', async () => {
    const own = await f.member({ customerKey: '5', memberKey: await f.memberRow(5, null) } as never);
    const sam = await f.g.signIn('sam@example.com');
    expect(await forget(sam)).toMatchObject({ status: 409, params: { reason: 'running' } });
    const cancelled = await f.g.request('POST', '/memberships/cancel', { session: sam, payload: { id: own.id } });
    expect(cancelled.statusCode, cancelled.body).toBe(200);
    expect(await f.repo().get(own.id)).toMatchObject({ cancelledBy: 'member' });
    expect((await forget(sam)).status).toBe(200);
    expect(await nameOf(5)).toBeNull();
  });

  it.skipIf(!available)('one that staff ended already is cancelled by its member too, who then reads it as done', async () => {
    const own = await f.member({ customerKey: '5', memberKey: await f.memberRow(5, null) } as never);
    const sam = await f.g.signIn('sam@example.com');
    const ending = (await f.repo().move(own.id, own.version, { status: 'cancelling', cancelAtPeriodEnd: true }))!;
    expect(ending.cancelledBy).toBeNull();
    const cancelled = await f.g.request('POST', '/memberships/cancel', { session: sam, payload: { id: own.id } });
    expect(cancelled.statusCode, cancelled.body).toBe(200);
    expect(await f.repo().get(own.id)).toMatchObject({ status: 'cancelling', cancelledBy: 'member' });
    // Taken up again by the member, it is nobody's cancel any more.
    expect((await f.g.request('POST', '/memberships/undo-cancel', { session: sam, payload: { id: own.id } })).statusCode).toBe(200);
    expect(await f.repo().get(own.id)).toMatchObject({ status: 'active', cancelledBy: null });
  });

  it.skipIf(!available)('is refused to a guardian who pays for a child, and ends nothing of theirs', async () => {
    const childs = await charged(2, 1);
    const gus = await f.g.signIn('gus@example.com');
    expect(await forget(gus)).toMatchObject({ status: 409, code: 'PUBLIC_MEMBERSHIP_RUNNING', params: { reason: 'running' } });
    expect(await nameOf(1)).toBe('Gus Berg');
    expect(await f.repo().get(childs.id)).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
  });

  it.skipIf(!available)('is not refused to the teenager somebody else pays for', async () => {
    const paid = await f.member({ customerKey: '4', payerKey: '1', memberKey: await f.memberRow(4, 1) } as never);
    const ida = await f.g.signIn('ida@example.com');
    expect((await forget(ida)).status).toBe(200);
    expect(await f.repo().get(paid.id)).toMatchObject({ cancelAtPeriodEnd: true });
  });

  it.skipIf(!available)('refused for their own, it does not end what somebody else pays for them either', async () => {
    await charged(4);
    const paid = await f.member({ customerKey: '4', payerKey: '1', planKey: '8', memberKey: await f.memberRow(4, 1) } as never);
    const ida = await f.g.signIn('ida@example.com');
    expect((await forget(ida)).status).toBe(409);
    expect(await f.repo().get(paid.id)).toMatchObject({ cancelAtPeriodEnd: false, status: 'active' });
  });

  it.skipIf(!available)('one cancelled for the end of its minimum term is paid until then, and says the day', async () => {
    const own = await charged(5);
    const ending = (await f.repo().move(own.id, own.version, { cancelAtPeriodEnd: true, status: 'cancelling', renewsOn: null }))!;
    const sam = await f.g.signIn('sam@example.com');
    const bound = await forget(sam);
    expect(bound).toMatchObject({ status: 409, params: { reason: 'ends-later' } });
    expect(Date.parse(bound.params!.until!)).toBeGreaterThan(ending.paidThrough!);
    // Kept here for a later day, because the service cannot be told ahead: the same.
    const until = Date.now() + 200 * DAY;
    const held = (await f.repo().move(ending.id, ending.version, { cancelAtPeriodEnd: false, status: 'active', endsOn: until }))!;
    expect(await forget(sam)).toMatchObject({ status: 409, params: { reason: 'ends-later', until: new Date(until).toISOString() } });
    // No minimum term: only its paid days still run, and nothing more is charged.
    await f.h.rows('update membership_plans set minimum_periods = null where id = 7');
    await f.repo().move(held.id, held.version, { cancelAtPeriodEnd: true, status: 'cancelling', endsOn: null });
    expect((await forget(sam)).status).toBe(200);
  });

  it.skipIf(!available)('waits for a payment left open, and not for a trial without a card, a test or an ended one', async () => {
    const own = await charged(5);
    const sam = await f.g.signIn('sam@example.com');
    const open = (await f.repo().move(own.id, own.version, { status: 'pending', subscriptionRef: null, signupRef: 'signup_1', signupExpiresAt: Date.now() + 3_600_000 }))!;
    expect(await forget(sam)).toMatchObject({ status: 409, params: { reason: 'starting' } });
    const now = (await f.repo().get(open.id))!;
    await f.repo().move(now.id, now.version, { status: 'ended', signupRef: null, signupExpiresAt: null });
    await f.member({ customerKey: '5', way: 'trial', status: 'trialing', memberKey: await f.memberRow(5, null) } as never);
    await f.member({ customerKey: '5', mode: 'test', planKey: '9', memberKey: await f.memberRow(5, null) } as never);
    expect((await forget(sam)).status).toBe(200);
  });
});
