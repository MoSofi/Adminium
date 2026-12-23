// SPDX-License-Identifier: MIT
/**
 * Memberships from an app's own screens, as a studio's pages use them: the
 * plans and the ways open, joining with its proof, what a person holds, each
 * action on it, the upgrade's figure before it is confirmed, and the cancel
 * form for anyone.
 *
 * What a caller depends on and cannot see: every action answers a page to
 * send the person to, or null; a refusal is `PUBLIC_MEMBERSHIP_REFUSED`
 * naming why; joining solves the human check before it is sent, and the
 * cancel form only once the server asks for one.
 */
import { describe, expect, it, vi } from 'vitest';

import { PUBLIC_ERROR_CODES, createPublicClient, type PublicClient } from '../src/index.js';

type Handler = (url: string, init?: RequestInit) => unknown;

function client(handler: Handler, humanCheck: boolean | 'asked' = true): { c: PublicClient; calls: { url: string; init?: RequestInit }[] } {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
    calls.push({ url: String(url), ...(init === undefined ? {} : { init }) });
    if (String(url).includes('/challenge')) return json({ data: { id: 'ch1', algorithm: 'sha256-prefix', salt: 's', difficulty: 1, expiresAt: Date.now() + 60_000 } });
    const out = handler(String(url), init);
    return out instanceof Response ? out : json(out);
  });
  return { c: createPublicClient({ baseUrl: 'https://studio.example.com', publishableKey: 'adm_pub_x', fetch: fetch as unknown as typeof globalThis.fetch, ...(humanCheck === 'asked' ? {} : { humanCheck }) })!, calls };
}

const json = (out: unknown, status = 200) => new Response(JSON.stringify(out), { status, headers: { 'content-type': 'application/json' } });
const err = (status: number, code: string, params?: Record<string, unknown>) => json({ error: { code, message: 'nope', ...(params === undefined ? {} : { params }) } }, status);
const body = (init: RequestInit | undefined) => JSON.parse(String(init?.body)) as Record<string, unknown>;
const proofOf = (init: RequestInit | undefined) => (init?.headers as Record<string, string> | undefined)?.['x-adminium-proof'];
const away = (calls: { url: string; init?: RequestInit }[]) => calls.filter((call) => !call.url.includes('/challenge')).map((call) => [call.init?.method ?? 'GET', new URL(call.url).pathname + new URL(call.url).search]);

const PLAN = { key: '7', name: 'Movement 4', amount: '150.00', currency: 'USD', period: 'month', periodCount: 1, trialDays: 14, joiningFee: '25.00', minimumPeriods: null, maxPeriods: null, maxQuantity: 1 };
const HELD = { id: 'mbr_1', status: 'active', current: true, plan: '7', nextPlan: null, quantity: 1, way: 'provider', paidThrough: '2026-10-12T22:00:00.000Z', renewsAt: '2026-10-13T08:00:00.000Z', trialEndsAt: null, endsAt: null, startedAt: '2026-09-12T08:00:00.000Z', service: 'stripe-payments', graceEndsAt: null, pausesAt: null, cancelTakesAt: '2026-10-12T22:00:00.000Z', actions: ['cancel', 'manage', 'change', 'upgrade'] };

describe('the plans, and joining', () => {
  it('reads the plans and the ways open, of the only member table or the one named', async () => {
    const { c, calls } = client(() => ({ data: { plans: [PLAN], ways: { provider: true, trial: false, trialWithCard: true, link: false, trialCredits: false } } }));
    // An Adminium before 0.4.3 says nothing of the UK rules: read as not applying.
    expect(await c.memberships.available()).toEqual({ plans: [PLAN], ways: { provider: true, trial: false, trialWithCard: true, link: false, trialCredits: false }, ukRules: false });
    await c.memberships.available({ members: 'family' });
    expect(away(calls)).toEqual([
      ['GET', '/api/v1/public/memberships/available'],
      ['GET', '/api/v1/public/memberships/available?members=family'],
    ]);
  });

  it('joins with a solved proof, and answers the page to go to', async () => {
    const { c, calls } = client(() => ({ data: { id: 'mbr_1', next: 'page', url: 'https://checkout.stripe.com/c/pay/cs_1' } }));
    const input = { plan: '7', way: 'provider' as const, legal: { version: '2026-11', earlyStart: true }, locale: 'en-US' };
    expect(await c.memberships.start(input)).toEqual({ id: 'mbr_1', next: 'page', url: 'https://checkout.stripe.com/c/pay/cs_1' });
    const sent = calls.find((call) => call.url.endsWith('/memberships/start'))!;
    expect(body(sent.init)).toEqual(input);
    expect(proofOf(sent.init)).toMatch(/^ch1\./);
  });

  it('lets a refusal through with its reason', async () => {
    const { c } = client(() => err(409, 'PUBLIC_MEMBERSHIP_REFUSED', { reason: 'trial-used' }));
    expect(PUBLIC_ERROR_CODES).toEqual(expect.arrayContaining(['PUBLIC_MEMBERSHIP_REFUSED', 'PUBLIC_NOT_HOLDING']));
    await expect(c.memberships.start({ plan: '7', way: 'trial' })).rejects.toMatchObject({ code: 'PUBLIC_MEMBERSHIP_REFUSED', status: 409, params: { reason: 'trial-used' } });
  });
});

describe('what a person holds, and what they do with it', () => {
  it('says what a withdrawal still gives back, and nothing where the server says nothing', async () => {
    const answers = [{ refund: '16.06', pending: false }, { refund: null, pending: true }, {}];
    const { c } = client(() => ({ data: { done: true, url: null, ...answers.shift() } }));
    expect(await c.memberships.withdraw('mbr_1')).toEqual({ url: null, refund: '16.06', pending: false });
    expect(await c.memberships.withdraw('mbr_1')).toEqual({ url: null, refund: null, pending: true });
    expect(await c.memberships.withdraw('mbr_1')).toEqual({ url: null });
  });

  it('reads what they hold, and acts on it by its id', async () => {
    const { c, calls } = client((url) => (url.includes('/mine') ? { data: { member: true, memberships: [HELD] } } : { data: { done: true, url: url.endsWith('/manage') ? 'https://billing.stripe.com/p/session/x' : null } }));
    expect(await c.memberships.mine()).toEqual({ member: true, memberships: [HELD] });
    expect(await c.memberships.manage('mbr_1', { locale: 'de-DE' })).toEqual({ url: 'https://billing.stripe.com/p/session/x' });
    expect(await c.memberships.cancel('mbr_1')).toEqual({ url: null });
    await c.memberships.undoCancel('mbr_1');
    await c.memberships.change('mbr_1', '8', 'renewal');
    await c.memberships.pay('mbr_1');
    await c.memberships.join('mbr_1');
    await c.memberships.withdraw('mbr_1');
    await c.memberships.acceptPrice('mbr_1');
    expect(away(calls).slice(1)).toEqual(['manage', 'cancel', 'undo-cancel', 'change', 'pay', 'join', 'withdraw', 'accept-price'].map((path) => ['POST', `/api/v1/public/memberships/${path}`]));
    const sent = calls.filter((call) => call.init?.method === 'POST').map((call) => body(call.init));
    expect(sent).toEqual([{ id: 'mbr_1', locale: 'de-DE' }, { id: 'mbr_1' }, { id: 'mbr_1' }, { id: 'mbr_1', plan: '8', when: 'renewal' }, { id: 'mbr_1' }, { id: 'mbr_1' }, { id: 'mbr_1' }, { id: 'mbr_1' }]);
    // None of these owes a proof: the proved session is the person.
    expect(calls.some((call) => call.url.includes('/challenge'))).toBe(false);
  });

  it('joins for a child, and pauses only as it was previewed', async () => {
    const terms = { from: '2027-02-10T09:00:00.000Z', until: '2027-04-10T08:00:00.000Z', periods: 2, shortest: 1, longest: 3, left: 2, fee: '5.00', currency: 'EUR', movesTerm: true, termEndsAt: '2027-07-10T08:00:00.000Z', termEndsAfter: '2027-09-10T08:00:00.000Z', quote: 'a'.repeat(32) };
    const { c, calls } = client((url) => (url.endsWith('/start') ? { data: { id: 'mbr_2', next: 'scheduled', url: null, startsAt: '2027-01-25T01:00:00.000Z' } } : url.endsWith('/pause-preview') ? { data: terms } : { data: { done: true, url: url.endsWith('/pause') ? 'https://shop.example/pay/x' : null } }));
    expect(await c.memberships.start({ plan: '7', way: 'link', for: '12', legal: { version: '1', earlyStart: false } })).toEqual({ id: 'mbr_2', next: 'scheduled', url: null, startsAt: '2027-01-25T01:00:00.000Z' });
    expect(await c.memberships.previewPause('mbr_2')).toEqual(terms);
    await c.memberships.previewPause('mbr_2', 2);
    expect(await c.memberships.pause('mbr_2', terms)).toEqual({ url: 'https://shop.example/pay/x' });
    await c.memberships.payPause('mbr_2');
    await c.memberships.resume('mbr_2');
    const sent = calls.filter((call) => call.init?.method === 'POST' && !call.url.includes('/challenge')).map((call) => [call.url.split('/memberships/')[1], body(call.init)]);
    expect(sent.at(0)).toEqual(['start', expect.objectContaining({ for: '12' })]);
    expect(sent.slice(-5)).toEqual([
      ['pause-preview', { id: 'mbr_2' }],
      ['pause-preview', { id: 'mbr_2', periods: 2 }],
      ['pause', { id: 'mbr_2', periods: 2, quote: 'a'.repeat(32) }],
      ['pause', { id: 'mbr_2' }],
      ['resume', { id: 'mbr_2' }],
    ]);
  });

  it('reads the figure of an upgrade before it is confirmed', async () => {
    const { c, calls } = client(() => ({ data: { amount: '121.08', currency: 'USD', until: '2026-10-12T22:00:00.000Z', then: '280.00' } }));
    expect(await c.memberships.preview('mbr_1', '9')).toEqual({ amount: '121.08', currency: 'USD', until: '2026-10-12T22:00:00.000Z', then: '280.00' });
    expect(away(calls)).toEqual([['POST', '/api/v1/public/memberships/preview']]);
    expect(body(calls[0]!.init)).toEqual({ id: 'mbr_1', plan: '9' });
  });

  it('sends the cancel form for anyone, solving the human check once the server asks', async () => {
    let posts = 0;
    const { c, calls } = client(() => (++posts === 1 ? err(403, 'PUBLIC_PROOF_REQUIRED') : { data: { sentTo: 'h***@example.com' } }), 'asked');
    expect(await c.memberships.cancelForm({ name: 'Hannah', email: 'hannah@example.com' })).toEqual({ sentTo: 'h***@example.com' });
    const sent = calls.filter((call) => call.url.endsWith('/cancel-form'));
    expect(sent).toHaveLength(2);
    expect(proofOf(sent[0]!.init)).toBeUndefined();
    expect(proofOf(sent[1]!.init)).toMatch(/^ch1\./);
  });
});
