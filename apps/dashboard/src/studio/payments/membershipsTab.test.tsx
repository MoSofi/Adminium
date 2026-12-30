// SPDX-License-Identifier: MIT
/**
 * Admin → Payments → Memberships, mounted bare with `fetch`
 * stubbed, so the claims are about what reaches the wire and what the person
 * reads:
 *
 *  1. a card per member table, its counts in mono with zeros showing, its
 *     ways and the Stripe Billing fee; an off table says so and shows no counts;
 *  2. someone who may only view reads the settings and gets no control;
 *  3. no member table, no payment service and no currency each say their own
 *     sentence; with no service, switching on and trying as a customer still
 *     work (test mode, the demo service);
 *  4. Save waits for a change, sends only what changed with the version, and
 *     a provider rule with pay links waits for the pay-link grace;
 *  5. switching on asks the failed-renewal rule first (none ticked), then
 *     shows Ready; switching off while members pay is refused and offers
 *     ending every membership at its period's end, in two steps;
 *  6. a running end-every shows until when it can be taken back, with Undo
 *     until that day, and the card follows its job once done; trials ended
 *     early show their day, with Undo;
 *  7. Needs a look lists each member's reason and opens their record;
 *  8. ending trials without a card early counts them and asks a day ≥3 days out;
 *  9. serious-reason cancellations open their own list: an owner reads the
 *     reason and decides, anyone else reads that one waits; the price and US
 *     switches save as the UK one does.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { BootstrapData } from '../../app/bootstrap.js';
import { createQueryClient } from '../../app/query.js';
import { installTestI18n } from '../../i18n/testing.js';
import { AppToastProvider } from '../../pages/toasts.js';
import type { MemberView } from '../../payments-panel/memberPanelApi.js';
import { dayInput } from '../../payments-panel/memberText.js';
import { jsonResponse, makeBootstrap } from '../../test/fixtures.js';

import { MembershipsTab } from './MembershipsTab.js';
import type { MemberTable, MemberTablesView, MembershipCounts, MembershipSettingsView } from './membershipsApi.js';

const ZERO: MembershipCounts = { current: 0, trial: 0, pastDue: 0, ending: 0, lapsed: 0, paused: 0, pausing: 0, signupsOpen: 0, needsLook: 0, ended: 0 };

function settingsOf(over: Partial<MembershipSettingsView> = {}): MembershipSettingsView {
  return {
    id: 'mset_1',
    version: 4,
    connectionId: 'conn_1',
    appKey: 'pilates-studio',
    membersTable: 'main.members',
    enabled: true,
    upgradesAtOnce: false,
    trialsOn: true,
    trialsNeedCard: false,
    trialCredits: false,
    failedRule: null,
    graceDays: null,
    linkGraceDays: null,
    renewDaysBefore: null,
    ukRules: null,
    ways: ['provider'],
    ...over,
  };
}

function tableOf(over: Partial<MembershipSettingsView> = {}, counts: Partial<MembershipCounts> = {}, endEvery: MemberTable['endEvery'] = null, trialsEarly: MemberTable['trialsEarly'] = null): MemberTable {
  return { settings: settingsOf(over), counts: { ...ZERO, ...counts }, endEvery, trialsEarly, trialCredits: true, portalWarnings: [] };
}

const DAY = 86_400_000;
const inDays = (days: number): string => new Date(Date.now() + days * DAY).toISOString();

function memberOf(over: Partial<MemberView> = {}): MemberView {
  return {
    id: 'ms_7',
    memberKey: 'mem_7',
    customerKey: 'cus_7',
    way: 'provider',
    provider: 'payments-stripe',
    mode: 'live',
    status: 'active',
    planKey: 'Unlimited',
    nextPlanKey: null,
    priceAmount: '49.00',
    currency: 'EUR',
    quantity: 1,
    paidThrough: null,
    renewsOn: null,
    cancelAtPeriodEnd: false,
    trialEndsAt: null,
    pauseFrom: null,
    priceMoveFrom: null,
    needsLook: false,
    needsLookReason: null,
    signupOpen: false,
    signupExpiresAt: null,
    graceEndsAt: null,
    createdAt: '2026-10-01T10:00:00.000Z',
    endedAt: null,
    ...over,
  };
}

const BOOTSTRAP: BootstrapData = makeBootstrap({
  appSections: [
    {
      appKey: 'pilates-studio',
      connectionId: 'conn_1',
      label: 'Pilates Studio',
      version: '1.0.0',
      groups: [{ key: 'main', label: null, items: [{ slug: 'members', label: 'Members', sourceTable: 'main.members', connectionId: 'conn_1' }] }],
    },
  ] as never,
});

interface Call {
  method: string;
  url: string;
  body: unknown;
}

type Answer = { status: number; body: unknown };

/** The bootstrap the stub answers; a test may swap it. */
let bootstrap: BootstrapData = BOOTSTRAP;

/** A list of answers is given one per call, the last one again from then on. */
function stub(view: MemberTablesView | Answer, more: Record<string, Answer | Answer[]> = {}): Call[] {
  const calls: Call[] = [];
  const seen = new Map<string, number>();
  const next = (key: string, answers: Answer | Answer[]): Answer => {
    if (!Array.isArray(answers)) return answers;
    const index = seen.get(key) ?? 0;
    seen.set(key, index + 1);
    return answers[Math.min(index, answers.length - 1)]!;
  };
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as unknown) });
      const path = url.split('?')[0]!;
      const ownKey = more[`${method} ${url}`] === undefined ? `${method} ${path}` : `${method} ${url}`;
      const own = more[ownKey] === undefined ? undefined : next(ownKey, more[ownKey]);
      if (own !== undefined) return Promise.resolve(jsonResponse(own.status, own.body));
      if (path === '/api/v1/bootstrap') return Promise.resolve(jsonResponse(200, { data: bootstrap }));
      if (path === '/api/v1/payments/memberships' && method === 'GET') return Promise.resolve('status' in view ? jsonResponse(view.status, view.body) : jsonResponse(200, { data: view }));
      return Promise.resolve(jsonResponse(200, { data: {} }));
    }),
  );
  return calls;
}

function renderTab(view: MemberTablesView | Answer, more: Record<string, Answer | Answer[]> = {}, props: { connected?: boolean; stripe?: boolean } = {}) {
  const calls = stub(view, more);
  const onOpenSetup = vi.fn();
  render(
    <QueryClientProvider client={createQueryClient()}>
      <AppToastProvider>
        <MembershipsTab connected={props.connected ?? true} stripe={props.stripe ?? true} onOpenSetup={onOpenSetup} />
      </AppToastProvider>
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), calls, onOpenSetup };
}

const sent = (calls: Call[], method: string, path: string): unknown[] => calls.filter((call) => call.method === method && call.url.split('?')[0] === path).map((call) => call.body);
const isDisabled = (element: Element): boolean => element.hasAttribute('disabled') || element.getAttribute('aria-disabled') === 'true';

describe('MembershipsTab', () => {
  beforeAll(installTestI18n);
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    bootstrap = BOOTSTRAP;
  });

  it('draws a card per member table with its counts, zeros included, its ways and the Stripe Billing fee', async () => {
    renderTab({ canManage: true, tables: [tableOf({}, { current: 12, trial: 3, needsLook: 2, paused: 1, pausing: 1 }), tableOf({ id: 'mset_2', appKey: 'yoga', enabled: false })] });
    const card = await screen.findByTestId('memberships-card-mset_1');
    expect(within(card).getByRole('heading', { name: 'Pilates Studio' })).toBeTruthy();
    expect(card.textContent).toContain('main.members · Members pay on the Stripe or PayPal page');
    expect(within(card).getByTestId('memberships-count-current').textContent).toBe('12Current');
    expect(within(card).getByTestId('memberships-count-pastDue').textContent).toBe('0Past due');
    expect(within(card).getByTestId('memberships-count-paused').textContent).toBe('2Paused or pausing');
    expect(within(card).getByTestId('memberships-needs-look-mset_1').textContent).toBe('Needs a look: 2');
    expect(within(card).getByTestId('memberships-fee-mset_1')).toBeTruthy();
    expect(within(card).getByText('On')).toBeTruthy();
    // Members running: every membership may be ended; three trials may end early.
    expect(within(card).getByTestId('memberships-end-every-mset_1')).toBeTruthy();
    expect(within(card).getByTestId('memberships-trials-mset_1')).toBeTruthy();
    const off = screen.getByTestId('memberships-card-mset_2');
    expect(off.textContent).toContain('Memberships: off. Members cannot join until you switch them on.');
    expect(within(off).queryByTestId('memberships-count-current')).toBeNull();
    expect(within(off).queryByTestId('memberships-settings-mset_2')).toBeNull();
  });

  it('gives someone who may only view the settings as text and no control', async () => {
    renderTab({ canManage: false, tables: [tableOf({ failedRule: 'grace', graceDays: 5 }, { current: 4 })] });
    expect(await screen.findByTestId('memberships-view-only')).toBeTruthy();
    const block = screen.getByTestId('memberships-readonly-mset_1');
    expect(block.textContent).toContain('Give a grace period · 5 days');
    expect(screen.queryByTestId('memberships-switch-mset_1')).toBeNull();
    expect(screen.queryByTestId('memberships-save')).toBeNull();
    expect(screen.queryByTestId('memberships-end-every-mset_1')).toBeNull();
  });

  it('says when no installed app sells memberships, and when no payment service is connected', async () => {
    renderTab({ canManage: true, tables: [] });
    expect((await screen.findByTestId('memberships-empty')).textContent).toContain('No installed app sells memberships');
    cleanup();
    const { user, onOpenSetup } = renderTab({ canManage: true, tables: [tableOf({ enabled: false })] }, {}, { connected: false });
    const alert = await screen.findByTestId('memberships-no-service');
    expect(alert.textContent).toContain('No payment service is connected yet. You can switch memberships on and try them as a customer in test mode.');
    await user.click(within(alert).getByRole('button', { name: 'Open setup' }));
    expect(onOpenSetup).toHaveBeenCalled();
  });

  it('says what permission seeing memberships needs', async () => {
    renderTab({ status: 403, body: { error: { code: 'FORBIDDEN', message: 'Forbidden' } } });
    expect((await screen.findByTestId('memberships-load-error')).textContent).toContain('Seeing memberships needs the “Set up payments” or the “See payment activity” permission.');
  });

  it('saves only what changed, with the version, once a rule is chosen', async () => {
    const { user, calls } = renderTab({ canManage: true, tables: [tableOf({}, { current: 2 })] }, { 'PATCH /api/v1/payments/memberships/settings': { status: 200, body: { data: settingsOf({ version: 5, failedRule: 'lock' }) } } });
    const form = await screen.findByTestId('memberships-settings-mset_1');
    // None of the rules ticked: there is no preset. (The UK rules start "as the shop country says".)
    expect(within(within(form).getByRole('radiogroup', { name: 'When a renewal fails' })).queryAllByRole('radio').some((radio) => radio.getAttribute('aria-checked') === 'true')).toBe(false);
    expect(within(form).getByTestId('memberships-uk-auto').getAttribute('aria-checked')).toBe('true');
    expect(isDisabled(screen.getByTestId('memberships-save'))).toBe(true);
    await user.click(within(form).getByRole('radio', { name: /Lock at once/ }));
    expect(isDisabled(screen.getByTestId('memberships-save'))).toBe(false);
    await user.click(screen.getByTestId('memberships-save'));
    await waitFor(() => expect(sent(calls, 'PATCH', '/api/v1/payments/memberships/settings')).toEqual([{ id: 'mset_1', version: 4, change: { failedRule: 'lock' } }]));
    expect(await screen.findByText('Saved')).toBeTruthy();
  });

  it('sets the UK subscription rules by hand, and back to the shop country', async () => {
    const { user, calls } = renderTab({ canManage: true, tables: [tableOf({ failedRule: 'lock' }, { current: 2 })] }, { 'PATCH /api/v1/payments/memberships/settings': { status: 200, body: { data: settingsOf({ failedRule: 'lock', ukRules: 'on' }) } } });
    const form = await screen.findByTestId('memberships-settings-mset_1');
    await user.click(within(form).getByTestId('memberships-uk-on'));
    await user.click(screen.getByTestId('memberships-save'));
    await waitFor(() => expect(sent(calls, 'PATCH', '/api/v1/payments/memberships/settings')).toEqual([{ id: 'mset_1', version: 4, change: { ukRules: 'on' } }]));
  });

  it('waits for the pay-link grace when the provider rule runs with pay links', async () => {
    const { user, calls } = renderTab({ canManage: true, tables: [tableOf({ ways: ['provider', 'link'], renewDaysBefore: 5 }, { current: 2 })] }, { 'PATCH /api/v1/payments/memberships/settings': { status: 200, body: { data: settingsOf() } } });
    const form = await screen.findByTestId('memberships-settings-mset_1');
    await user.click(within(form).getByRole('radio', { name: /Until Stripe or PayPal gives up/ }));
    expect(screen.getByTestId('memberships-link-grace')).toBeTruthy();
    expect(isDisabled(screen.getByTestId('memberships-save'))).toBe(true);
    await user.type(screen.getByTestId('memberships-link-grace-days'), '7');
    expect(isDisabled(screen.getByTestId('memberships-save'))).toBe(false);
    await user.click(screen.getByTestId('memberships-save'));
    await waitFor(() => expect(sent(calls, 'PATCH', '/api/v1/payments/memberships/settings')).toEqual([{ id: 'mset_1', version: 4, change: { failedRule: 'provider', linkGraceDays: 7 } }]));
  });

  it('keeps a grace to 30 days, saying so under the field and holding Save', async () => {
    const { user } = renderTab({ canManage: true, tables: [tableOf({ ways: ['provider', 'link'], renewDaysBefore: 5 }, { current: 2 })] });
    const form = await screen.findByTestId('memberships-settings-mset_1');
    await user.click(within(form).getByRole('radio', { name: /Give a grace period/ }));
    await user.type(screen.getByTestId('memberships-grace-days'), '31');
    expect(screen.getByTestId('memberships-grace-days').getAttribute('aria-invalid')).toBe('true');
    expect(within(form).getByText('A grace runs 1 to 30 days.')).toBeTruthy();
    expect(isDisabled(screen.getByTestId('memberships-save'))).toBe(true);
    await user.clear(screen.getByTestId('memberships-grace-days'));
    await user.type(screen.getByTestId('memberships-grace-days'), '30');
    expect(within(form).queryByText('A grace runs 1 to 30 days.')).toBeNull();
    expect(isDisabled(screen.getByTestId('memberships-save'))).toBe(false);
    await user.click(within(form).getByRole('radio', { name: /Until Stripe or PayPal gives up/ }));
    await user.type(screen.getByTestId('memberships-link-grace-days'), '45');
    expect(screen.getByTestId('memberships-link-grace-days').getAttribute('aria-invalid')).toBe('true');
    expect(within(form).getByText('A grace runs 1 to 30 days.')).toBeTruthy();
    expect(isDisabled(screen.getByTestId('memberships-save'))).toBe(true);
  });

  it('offers credits during a free trial only where the app gives them, saying why not', async () => {
    renderTab({ canManage: true, tables: [{ ...tableOf({}, { current: 2 }), trialCredits: false }] });
    const credits = await screen.findByTestId('memberships-trial-credits');
    expect(isDisabled(credits)).toBe(true);
    expect(document.getElementById(credits.getAttribute('aria-describedby')!)?.textContent).toBe('This app gives no credits during a free trial.');
    cleanup();
    renderTab({ canManage: true, tables: [tableOf({}, { current: 2 })] });
    const offered = await screen.findByTestId('memberships-trial-credits');
    expect(isDisabled(offered)).toBe(false);
    expect(document.getElementById(offered.getAttribute('aria-describedby')!)?.textContent).toBe('Off: a trial without a card gives access, not classes.');
  });

  it("says what a service's default customer portal allows beyond Adminium's, per mode", async () => {
    renderTab({ canManage: true, tables: [{ ...tableOf({}, { current: 2 }), portalWarnings: [{ provider: 'payments-stripe', mode: 'live', warnings: ['cancel', 'login_page'] }] }] });
    const notice = await screen.findByTestId('memberships-portal-mset_1-payments-stripe-live');
    expect(notice.textContent).toContain('Stripe’s default customer portal allows more than Adminium does');
    expect(within(notice).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Members can cancel there, without the notice or minimum term Adminium keeps.',
      'Its login link is on: members reach the portal without going through Adminium.',
    ]);
    expect(notice.textContent).toContain('Turn these off in Stripe’s customer portal settings.');
    cleanup();
    renderTab({ canManage: true, tables: [{ ...tableOf({ enabled: false }), portalWarnings: [{ provider: 'payments-stripe', mode: 'live', warnings: ['cancel'] }] }] });
    expect(await screen.findByTestId('memberships-card-mset_1')).toBeTruthy();
    expect(screen.queryByTestId('memberships-portal-mset_1-payments-stripe-live')).toBeNull();
  });

  it('switches on in two steps, the failed-renewal rule first', async () => {
    const { user, calls } = renderTab({ canManage: true, tables: [tableOf({ enabled: false })] }, { 'PATCH /api/v1/payments/memberships/settings': { status: 200, body: { data: settingsOf() } } });
    await user.click(await screen.findByTestId('memberships-switch-mset_1'));
    const sheet = screen.getByTestId('memberships-switch-on');
    expect(within(sheet).getByText('Step 1 of 2')).toBeTruthy();
    expect(isDisabled(screen.getByTestId('memberships-switch-on-next'))).toBe(true);
    await user.click(within(sheet).getByRole('radio', { name: /Give a grace period/ }));
    expect(isDisabled(screen.getByTestId('memberships-switch-on-next'))).toBe(true);
    await user.type(screen.getByTestId('memberships-on-grace'), '5');
    await user.click(screen.getByTestId('memberships-switch-on-next'));
    const ready = screen.getByTestId('memberships-switch-on-ready');
    expect(ready.textContent).toContain('When a renewal fails: Give a grace period · 5 days. Ways to renew: Automatically.');
    expect(sent(calls, 'PATCH', '/api/v1/payments/memberships/settings')).toEqual([]);
    await user.click(screen.getByTestId('memberships-switch-on-next'));
    await waitFor(() => expect(sent(calls, 'PATCH', '/api/v1/payments/memberships/settings')).toEqual([{ id: 'mset_1', version: 4, change: { enabled: true, failedRule: 'grace', graceDays: 5 } }]));
    expect(await screen.findByText('Memberships are on for Pilates Studio.')).toBeTruthy();
  });

  it('offers ending every membership when switching off is refused while members pay', async () => {
    const { user, calls } = renderTab(
      { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { current: 3 })] },
      {
        'PATCH /api/v1/payments/memberships/settings': { status: 422, body: { error: { code: 'VALIDATION_FAILED', message: 'Members still pay.', details: { reason: 'live-members', count: 3 } } } },
        'POST /api/v1/payments/memberships/end-every': { status: 200, body: { data: { queued: true } } },
      },
    );
    await user.click(await screen.findByTestId('memberships-switch-mset_1'));
    const refused = await screen.findByTestId('memberships-switch-off');
    expect(refused.textContent).toContain('3 members are still paying through Stripe or PayPal.');
    await user.click(screen.getByTestId('memberships-switch-off-end-every'));
    const sheet = screen.getByTestId('memberships-end-every');
    expect(sheet.textContent).toContain('3 memberships are running.');
    // Undo stays open until a day at least three days out.
    const day = screen.getByTestId('memberships-end-every-day') as HTMLInputElement;
    expect(day.value).toBe(dayInput(3));
    expect(day.min).toBe(dayInput(3));
    expect(sheet.textContent).toContain('Can be taken back until');
    await user.click(screen.getByTestId('memberships-end-every-next'));
    expect(screen.getByTestId('memberships-end-every').textContent).toContain('End all 3 memberships at the end of their paid periods, and e-mail each member today?');
    expect(screen.getByTestId('memberships-end-every').textContent).toMatch(/You can undo this until .+\./);
    expect(sent(calls, 'POST', '/api/v1/payments/memberships/end-every')).toEqual([]);
    await user.click(screen.getByTestId('memberships-end-every-submit'));
    await waitFor(() => expect(sent(calls, 'POST', '/api/v1/payments/memberships/end-every')).toHaveLength(1));
    const body = sent(calls, 'POST', '/api/v1/payments/memberships/end-every')[0] as { settingsId: string; undoUntil: string };
    expect(Object.keys(body).sort()).toEqual(['settingsId', 'undoUntil']);
    expect(body.settingsId).toBe('mset_1');
    expect(Date.parse(body.undoUntil)).toBeGreaterThan(Date.now() + 2 * DAY);
    expect(await screen.findByText('Every membership ends at the end of its period. Members are being e-mailed.')).toBeTruthy();
  });

  it('shows a running end-every with until when it can be taken back, and takes it back', async () => {
    const { user, calls } = renderTab({ canManage: true, tables: [tableOf({ failedRule: 'lock' }, { ending: 3 }, { at: '2026-12-10T09:00:00.000Z', count: 3, undone: false, undoUntil: inDays(4), atOnce: 0 })] }, { 'POST /api/v1/payments/memberships/end-every': { status: 200, body: { data: { queued: true } } } });
    const line = await screen.findByTestId('memberships-ending-mset_1');
    expect(line.textContent).toMatch(/^Every membership ends at the end of its period, asked .+: 3 memberships so far\. It can be taken back until .+\./);
    // Already ending: it is not offered twice.
    expect(screen.queryByTestId('memberships-end-every-mset_1')).toBeNull();
    await user.click(screen.getByTestId('memberships-ending-undo-mset_1'));
    await waitFor(() => expect(sent(calls, 'POST', '/api/v1/payments/memberships/end-every')).toEqual([{ settingsId: 'mset_1', undo: true }]));
  });

  it('says beforehand which memberships end at once at their service, and after an undo that they still end', async () => {
    const { user, calls } = renderTab({ canManage: true, tables: [tableOf({ failedRule: 'lock' }, { current: 2 })] });
    await user.click(await screen.findByTestId('memberships-end-every-mset_1'));
    expect(screen.getByTestId('memberships-end-every').textContent).toContain('A membership paid through PayPal ends at once at PayPal, and a paused one paid by card at its payment service. The paid days still run, but this cannot be taken back for them.');
    cleanup();
    const state = { at: '2026-12-10T09:00:00.000Z', count: 3, undoUntil: inDays(4), atOnce: 1 };
    const running = { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { ending: 3 }, { ...state, undone: false })] };
    const undoing = { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { ending: 3 }, { ...state, undone: false, running: true, undoing: true, undoneAt: new Date().toISOString() })] };
    const done = { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { current: 2, ending: 1 }, { ...state, undone: true, running: false, undoing: false, undoneAt: new Date().toISOString(), back: 1, left: { own: 1, atOnce: 1, over: 0 } })] };
    const ran = renderTab(running, {
      'POST /api/v1/payments/memberships/end-every': { status: 200, body: { data: { queued: true } } },
      'GET /api/v1/payments/memberships': [{ status: 200, body: { data: running } }, { status: 200, body: { data: undoing } }, { status: 200, body: { data: done } }],
    });
    await ran.user.click(await screen.findByTestId('memberships-ending-undo-mset_1'));
    // Nothing is said to be done before it is.
    expect(await screen.findByText('Taking it back. This page says when it is done.')).toBeTruthy();
    expect((await screen.findByTestId('memberships-ending-mset_1')).textContent).toMatch(/^Being taken back since /);
    expect(screen.queryByText(/^Taken back/)).toBeNull();
    const left = 'Taken back. Renew as before: 1. Left to end: cancelled by the member: 1; ended at the payment service: 1; paid days run out: 0.';
    expect((await screen.findByTestId('memberships-taken-back-mset_1', {}, { timeout: 4_000 })).textContent).toBe(left);
    await waitFor(() => expect(screen.getAllByText(left)).toHaveLength(2));
    expect(sent(calls, 'POST', '/api/v1/payments/memberships/end-every')).toEqual([]);
  });

  it('offers "Try again" for what stopped after its last try, with how many are left', async () => {
    const state = { at: '2026-12-10T09:00:00.000Z', count: 2, undone: false, undoUntil: inDays(4), atOnce: 0, running: false, undoing: false };
    const at = new Date().toISOString();
    const stopped = { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { ending: 2, current: 1 }, { ...state, stopped: { undo: false, left: 1, at } })] };
    const done = { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { ending: 3 }, { ...state, count: 3, stopped: null })] };
    const { user, calls } = renderTab(stopped, {
      'POST /api/v1/payments/memberships/end-every': { status: 200, body: { data: { queued: true } } },
      'GET /api/v1/payments/memberships': [{ status: 200, body: { data: stopped } }, { status: 200, body: { data: done } }],
    });
    const line = await screen.findByTestId('memberships-ending-mset_1');
    expect(line.textContent).toMatch(/^Stopped on .+ after several tries\. Still to end: 1\. /);
    expect(line.textContent).not.toContain('so far');
    expect(screen.getByTestId('memberships-ending-undo-mset_1')).toBeTruthy();
    await user.click(screen.getByTestId('memberships-ending-again-mset_1'));
    await waitFor(() => expect(sent(calls, 'POST', '/api/v1/payments/memberships/end-every')).toEqual([{ settingsId: 'mset_1', again: true }]));
    await waitFor(() => expect(screen.getByTestId('memberships-ending-mset_1').textContent).toContain('3 memberships so far'));
    expect(screen.queryByTestId('memberships-ending-again-mset_1')).toBeNull();
    cleanup();
    // An undo that stopped: "Try again" alone, also once the day to take it back has passed.
    renderTab({ canManage: true, tables: [tableOf({ failedRule: 'lock' }, { ending: 2 }, { ...state, undoUntil: inDays(-1), stopped: { undo: true, left: 2, at } })] });
    expect((await screen.findByTestId('memberships-ending-mset_1')).textContent).toMatch(/^Taking it back stopped on .+ Not taken back yet: 2\. /);
    expect(screen.getByTestId('memberships-ending-again-mset_1')).toBeTruthy();
    expect(screen.queryByTestId('memberships-ending-undo-mset_1')).toBeNull();
    cleanup();
    renderTab({ canManage: false, tables: [tableOf({ failedRule: 'lock' }, { ending: 2 }, { ...state, stopped: { undo: false, left: 2, at } })] });
    await screen.findByTestId('memberships-ending-mset_1');
    expect(screen.queryByTestId('memberships-ending-again-mset_1')).toBeNull();
  });

  it('hides Undo on an end-every once its day has passed', async () => {
    renderTab({ canManage: true, tables: [tableOf({ failedRule: 'lock' }, { ending: 3 }, { at: '2026-12-01T09:00:00.000Z', count: 3, undone: false, undoUntil: inDays(-1), atOnce: 0 })] });
    const line = await screen.findByTestId('memberships-ending-mset_1');
    expect(line.textContent).toMatch(/^Every membership ends at the end of its period, asked .+: 3 memberships so far\.$/);
    expect(screen.queryByTestId('memberships-ending-undo-mset_1')).toBeNull();
  });

  it('shows trials ended early with their day and takes them back from the card', async () => {
    const { user, calls } = renderTab(
      { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { trial: 2 }, null, { endsAt: inDays(5), count: 2 })] },
      { 'POST /api/v1/payments/memberships/trials-early': { status: 200, body: { data: { moved: 2 } } } },
    );
    const line = await screen.findByTestId('memberships-trials-state-mset_1');
    expect(line.textContent).toMatch(/^2 trials end on .+\.Undo$/);
    await user.click(screen.getByTestId('memberships-trials-undo-mset_1'));
    await waitFor(() => expect(sent(calls, 'POST', '/api/v1/payments/memberships/trials-early')).toEqual([{ settingsId: 'mset_1', undo: true }]));
    expect(await screen.findByText('2 trials have their own end again.')).toBeTruthy();
  });

  it('drops the trials line once their day has come', async () => {
    renderTab({ canManage: true, tables: [tableOf({ failedRule: 'lock' }, { trial: 2 }, null, { endsAt: inDays(-1), count: 2 })] });
    expect(await screen.findByTestId('memberships-card-mset_1')).toBeTruthy();
    expect(screen.queryByTestId('memberships-trials-state-mset_1')).toBeNull();
  });

  it('lists who needs a look, each with its reason and a link to their record', async () => {
    const { user, calls } = renderTab(
      { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { current: 5, needsLook: 2 })] },
      {
        'GET /api/v1/payments/memberships/members': {
          status: 200,
          body: { data: { more: false, memberships: [memberOf({ needsLook: true, needsLookReason: 'discounted' }), memberOf({ id: 'ms_8', memberKey: 'mem_8', status: 'past_due', needsLook: true, needsLookReason: null }), memberOf({ id: 'ms_9', memberKey: 'mem_9', needsLook: true, needsLookReason: 'secondWaits' }), memberOf({ id: 'ms_10', memberKey: 'mem_10', needsLook: true, needsLookReason: 'secondKept' })] } },
        },
      },
    );
    await user.click(await screen.findByTestId('memberships-needs-look-mset_1'));
    const list = await screen.findByTestId('memberships-needs-look');
    expect(within(list).getByRole('heading', { name: 'Needs a look · Pilates Studio' })).toBeTruthy();
    const first = await within(list).findByTestId('memberships-look-row-ms_7');
    expect(first.textContent).toContain('A discount applies at the payment service.');
    expect(within(first).getByTestId('memberships-look-open-ms_7').getAttribute('href')).toBe('/p/members/r/mem_7');
    expect(within(list).getByTestId('memberships-look-row-ms_8').textContent).toContain('The last renewal failed.');
    // A second subscription's money is called refunded only where it was.
    expect(within(list).getByTestId('memberships-look-row-ms_9').textContent).toContain('The refund of what it took is not confirmed yet');
    expect(within(list).getByTestId('memberships-look-row-ms_10').textContent).toContain('no refund of all it took was confirmed');
    const asked = calls.find((call) => call.url.startsWith('/api/v1/payments/memberships/members'))!;
    expect(new URL(asked.url, 'http://x').searchParams.toString()).toBe('settingsId=mset_1&needsLook=1');
    await user.click(screen.getByTestId('memberships-look-back'));
    expect(await screen.findByTestId('memberships-card-mset_1')).toBeTruthy();
  });

  it('checks a second subscription’s money off after its sentence is read once more, for payment managers alone', async () => {
    const members = { status: 200, body: { data: { more: false, memberships: [memberOf({ needsLook: true, needsLookReason: 'price' }), memberOf({ id: 'ms_9', memberKey: 'mem_9', needsLook: true, needsLookReason: 'secondWaits' })] } } };
    const tables = [tableOf({ failedRule: 'lock' }, { current: 5, needsLook: 2 })];
    const { user, calls } = renderTab({ canManage: true, tables }, { 'GET /api/v1/payments/memberships/members': members, 'POST /api/v1/payments/memberships/checked': { status: 200, body: { data: { done: true, refunded: null } } } });
    await user.click(await screen.findByTestId('memberships-needs-look-mset_1'));
    await user.click(await screen.findByTestId('memberships-look-check-ms_9'));
    expect(screen.queryByTestId('memberships-look-check-ms_7')).toBeNull();
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('that ends the asking');
    expect(calls.some((call) => call.url.endsWith('/memberships/checked'))).toBe(false);
    await user.click(within(dialog).getByTestId('memberships-check-save'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls.find((call) => call.url.endsWith('/memberships/checked'))).toMatchObject({ body: { id: 'ms_9' } });
    cleanup();
    const other = renderTab({ canManage: false, tables }, { 'GET /api/v1/payments/memberships/members': members });
    await other.user.click(await screen.findByTestId('memberships-needs-look-mset_1'));
    await screen.findByTestId('memberships-look-row-ms_9');
    expect(screen.queryByTestId('memberships-look-check-ms_9')).toBeNull();
  });

  it('ends trials without a card early on a day at least three days out, in two steps', async () => {
    const { user, calls } = renderTab(
      { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { trial: 3 })] },
      {
        'GET /api/v1/payments/memberships/members': { status: 200, body: { data: { more: false, memberships: [memberOf({ status: 'trialing', way: 'trial' }), memberOf({ id: 'ms_9', status: 'trialing', way: 'trial' }), memberOf({ id: 'ms_10', status: 'trialing' })] } } },
        'POST /api/v1/payments/memberships/trials-early': { status: 200, body: { data: { moved: 2 } } },
      },
    );
    await user.click(await screen.findByTestId('memberships-trials-mset_1'));
    expect((await screen.findByTestId('memberships-trials-count')).textContent).toBe('2 members are in a trial without a card.');
    const day = screen.getByTestId('memberships-trials-day') as HTMLInputElement;
    expect(day.value).toBe(dayInput(3));
    expect(day.min).toBe(dayInput(3));
    await user.click(screen.getByTestId('memberships-trials-next'));
    expect(screen.getByTestId('memberships-trials-early').textContent).toContain('Step 2 of 2');
    expect(sent(calls, 'POST', '/api/v1/payments/memberships/trials-early')).toEqual([]);
    await user.click(screen.getByTestId('memberships-trials-next'));
    await waitFor(() => expect(sent(calls, 'POST', '/api/v1/payments/memberships/trials-early')).toHaveLength(1));
    const body = sent(calls, 'POST', '/api/v1/payments/memberships/trials-early')[0] as { settingsId: string; endsAt: string };
    expect(body.settingsId).toBe('mset_1');
    expect(new Date(body.endsAt).getTime()).toBeGreaterThan(Date.now() + 2 * 86_400_000);
    expect(await screen.findByText(/^2 trials end .+\. Members are being e-mailed\.$/)).toBeTruthy();
  });

  it('switches on with no payment service connected, saying only a test can join until one is', async () => {
    const { user, calls } = renderTab({ canManage: true, tables: [tableOf({ enabled: false })] }, { 'PATCH /api/v1/payments/memberships/settings': { status: 200, body: { data: settingsOf() } } }, { connected: false });
    await user.click(await screen.findByTestId('memberships-switch-mset_1'));
    expect(screen.getByTestId('memberships-switch-on-test-only').textContent).toContain('Members can join for real once Stripe or PayPal is connected.');
    await user.click(within(screen.getByTestId('memberships-switch-on')).getByRole('radio', { name: /Lock at once/ }));
    await user.click(screen.getByTestId('memberships-switch-on-next'));
    expect(screen.getByTestId('memberships-switch-on-ready')).toBeTruthy();
    await user.click(screen.getByTestId('memberships-switch-on-next'));
    await waitFor(() => expect(sent(calls, 'PATCH', '/api/v1/payments/memberships/settings')).toEqual([{ id: 'mset_1', version: 4, change: { enabled: true, failedRule: 'lock' } }]));
  });

  it('tries the app as a customer in test mode, with no payment service connected', async () => {
    const opened = vi.fn();
    const { user, calls } = renderTab({ canManage: true, tables: [tableOf({ failedRule: 'lock' })] }, { 'PUT /api/v1/payments/rehearsal': { status: 200, body: { data: { until: Date.now() + 3 * 3_600_000 } } } }, { connected: false });
    vi.stubGlobal('open', opened);
    await user.click(await screen.findByTestId('memberships-try-mset_1'));
    await waitFor(() => expect(sent(calls, 'PUT', '/api/v1/payments/rehearsal')).toEqual([{ on: true }]));
    await waitFor(() => expect(opened).toHaveBeenCalledWith('/apps/pilates-studio/customer/', '_blank', 'noopener'));
    expect(await screen.findByText(/^TEST · Rehearsal on until /)).toBeTruthy();
  });

  it('offers no try to someone who may only view', async () => {
    renderTab({ canManage: false, tables: [tableOf({ failedRule: 'lock' })] });
    expect(await screen.findByTestId('memberships-card-mset_1')).toBeTruthy();
    expect(screen.queryByTestId('memberships-try-mset_1')).toBeNull();
  });

  it('says on the card when the database has no currency, with a way to where it is set', async () => {
    const pages = (currency: string | null) => [{ key: 'main', label: null, items: [{ slug: 'members', label: 'Members', sourceTable: 'main.members', connectionId: 'conn_1', currency }] }];
    const withCurrency = (currency: string | null, systemActions: string[]): BootstrapData => makeBootstrap({ systemActions, appSections: [{ appKey: 'pilates-studio', connectionId: 'conn_1', label: 'Pilates Studio', version: '1.0.0', groups: pages(currency) }] as never });
    bootstrap = withCurrency(null, ['connections.manage']);
    renderTab({ canManage: true, tables: [tableOf({ enabled: false })] });
    const warning = await screen.findByTestId('memberships-no-currency-mset_1');
    expect(warning.textContent).toContain('Set a currency for this database first: plans have no price without one.');
    expect(within(warning).getByTestId('memberships-no-currency-open-mset_1').getAttribute('href')).toBe('/studio');
    cleanup();
    // Someone who cannot open Data connections reads the sentence without the door.
    bootstrap = withCurrency(null, []);
    renderTab({ canManage: true, tables: [tableOf({ enabled: false })] });
    expect(await screen.findByTestId('memberships-no-currency-mset_1')).toBeTruthy();
    expect(screen.queryByTestId('memberships-no-currency-open-mset_1')).toBeNull();
    cleanup();
    bootstrap = withCurrency('EUR', ['connections.manage']);
    renderTab({ canManage: true, tables: [tableOf({ enabled: false })] });
    expect(await screen.findByTestId('memberships-card-mset_1')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Pilates Studio' })).toBeTruthy());
    expect(screen.queryByTestId('memberships-no-currency-mset_1')).toBeNull();
  });

  it('warns on the card of a plan whose minimum term binds longer than 24 months, naming it', async () => {
    renderTab({ canManage: true, tables: [{ ...tableOf({ enabled: false }), longTerms: [{ key: '9', name: 'Three-year pass', months: 36 }] }, tableOf({ id: 'mset_2', appKey: 'yoga', enabled: false })] });
    const warning = await screen.findByTestId('memberships-long-term-mset_1');
    expect(warning.textContent).toContain('A minimum term longer than 24 months');
    expect(warning.textContent).toContain('Three-year pass: members are bound for longer than 24 months before they may cancel.');
    expect(screen.queryByTestId('memberships-long-term-mset_2')).toBeNull();
  });

  it('drops the end-every card once the job has taken it back, without a reload', async () => {
    const asked = { at: '2026-12-10T09:00:00.000Z', count: 3, undoUntil: inDays(4), atOnce: 0 };
    const before = { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { current: 0, ending: 3 }, { ...asked, undone: false })] };
    const after = { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { current: 3, ending: 0 }, { ...asked, undone: true })] };
    const { user } = renderTab(before, {
      'POST /api/v1/payments/memberships/end-every': { status: 200, body: { data: { queued: true } } },
      // The first read, the page's own; the next while the job has not run; then the job is done.
      'GET /api/v1/payments/memberships': [{ status: 200, body: { data: before } }, { status: 200, body: { data: before } }, { status: 200, body: { data: after } }],
    });
    await user.click(await screen.findByTestId('memberships-ending-undo-mset_1'));
    await waitFor(() => expect(screen.queryByTestId('memberships-ending-mset_1')).toBeNull(), { timeout: 4_000 });
    expect(screen.getByTestId('memberships-count-current').textContent).toBe('3Current');
    expect(screen.getByTestId('memberships-end-every-mset_1')).toBeTruthy();
  }, 10_000);

  it('shows the end-every card once the job has ended them, without a reload', async () => {
    const before = { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { current: 3 })] };
    const after = { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { ending: 3 }, { at: new Date().toISOString(), count: 3, undone: false, undoUntil: inDays(3), atOnce: 0 })] };
    const { user } = renderTab(before, {
      'POST /api/v1/payments/memberships/end-every': { status: 200, body: { data: { queued: true } } },
      'GET /api/v1/payments/memberships': [{ status: 200, body: { data: before } }, { status: 200, body: { data: before } }, { status: 200, body: { data: after } }],
    });
    await user.click(await screen.findByTestId('memberships-end-every-mset_1'));
    await user.click(screen.getByTestId('memberships-end-every-next'));
    await user.click(screen.getByTestId('memberships-end-every-submit'));
    expect(await screen.findByTestId('memberships-ending-mset_1', {}, { timeout: 4_000 })).toBeTruthy();
    expect(screen.getByTestId('memberships-count-ending').textContent).toBe('3Ending');
  }, 10_000);

  it('labels a pay-link membership not yet paid as waiting for its first payment', async () => {
    const { user } = renderTab(
      { canManage: true, tables: [tableOf({ failedRule: 'lock', ways: ['link'] }, { needsLook: 1 })] },
      { 'GET /api/v1/payments/memberships/members': { status: 200, body: { data: { more: false, memberships: [memberOf({ way: 'link', provider: null, status: 'pending', needsLook: true, needsLookReason: 'amount' })] } } } },
    );
    await user.click(await screen.findByTestId('memberships-needs-look-mset_1'));
    expect((await screen.findByTestId('memberships-look-row-ms_7')).textContent).toContain('Waiting for the first payment');
  });

  const REQUEST = {
    id: 'mcq_1',
    membershipId: 'ms_7',
    memberKey: 'mem_7',
    planKey: '7',
    source: 'form',
    state: 'open',
    receivedAt: '2027-01-05T09:00:00.000Z',
    wishedOn: null,
    fallbackAt: '2027-02-05T09:00:00.000Z',
    endsAt: null,
    refund: null,
    note: null,
    decidedAt: null,
    reason: 'A long illness.',
    reasonHidden: false,
    unused: '20.00',
    unusedAsked: null,
    currency: 'EUR',
  };

  it('opens the serious-reason list, and lets an owner accept with the refund pre-filled', async () => {
    const { user, calls } = renderTab(
      { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { current: 2, requests: 1 })] },
      {
        'GET /api/v1/payments/memberships/requests': { status: 200, body: { data: { requests: [REQUEST], mayDecide: true } } },
        'POST /api/v1/payments/memberships/request': { status: 200, body: { data: { request: { ...REQUEST, state: 'accepted' }, refunded: true } } },
      },
    );
    await user.click(await screen.findByTestId('memberships-requests-mset_1'));
    const row = await screen.findByTestId('memberships-request-mcq_1');
    expect(within(row).getByTestId('memberships-request-reason-mcq_1').textContent).toBe('A long illness.');
    await user.click(within(row).getByTestId('memberships-request-now-mcq_1'));
    expect((screen.getByTestId('memberships-decide-amount') as HTMLInputElement).value).toBe('20.00');
    await user.click(screen.getByTestId('memberships-decide-submit'));
    await waitFor(() => expect(sent(calls, 'POST', '/api/v1/payments/memberships/request')).toEqual([{ id: 'mcq_1', decision: 'accept', end: 'now', refund: '20.00' }]));
  });

  it('says a refund is owed, and why, when the payment service did not make it', async () => {
    const { user } = renderTab(
      { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { current: 2, requests: 1 })] },
      {
        'GET /api/v1/payments/memberships/requests': { status: 200, body: { data: { requests: [REQUEST], mayDecide: true } } },
        'POST /api/v1/payments/memberships/request': { status: 200, body: { data: { request: { ...REQUEST, state: 'accepted' }, refunded: false, owed: { amount: '20.00', reason: 'Try again from 2026-12-31.' } } } },
      },
    );
    await user.click(await screen.findByTestId('memberships-requests-mset_1'));
    await user.click(within(await screen.findByTestId('memberships-request-mcq_1')).getByTestId('memberships-request-now-mcq_1'));
    await user.click(screen.getByTestId('memberships-decide-submit'));
    expect(await screen.findByText('Accepted. A refund of €20.00 is owed to the member: the payment service did not pay it out.')).toBeTruthy();
    expect(screen.getByText('The payment service said: “Try again from 2026-12-31.”')).toBeTruthy();
  });

  it.each([
    [{ refunded: true, amount: '12.00' }, 'Accepted. €12.00 is on its way back, and the member is mailed the decision.'],
    [{ refunded: false, disputed: '20.00' }, 'Accepted. A refund of €20.00 is owed, and the payment is disputed. Do not pay it another way: if the dispute is won, Adminium sends the money by itself.'],
  ])('names the sum that was sent, or that waits for the bank: %j', async (answer, said) => {
    const { user } = renderTab(
      { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { current: 2, requests: 1 })] },
      {
        'GET /api/v1/payments/memberships/requests': { status: 200, body: { data: { requests: [REQUEST], mayDecide: true } } },
        'POST /api/v1/payments/memberships/request': { status: 200, body: { data: { request: { ...REQUEST, state: 'accepted' }, ...answer } } },
      },
    );
    await user.click(await screen.findByTestId('memberships-requests-mset_1'));
    await user.click(within(await screen.findByTestId('memberships-request-mcq_1')).getByTestId('memberships-request-now-mcq_1'));
    await user.click(screen.getByTestId('memberships-decide-submit'));
    expect(await screen.findByText(said)).toBeTruthy();
  });

  it('shows anyone but an owner that a serious reason waits, never the reason or the decision', async () => {
    const { user } = renderTab(
      { canManage: true, tables: [tableOf({ failedRule: 'lock' }, { current: 2, requests: 1 })] },
      { 'GET /api/v1/payments/memberships/requests': { status: 200, body: { data: { requests: [{ ...REQUEST, reason: null, reasonHidden: true }], mayDecide: false } } } },
    );
    await user.click(await screen.findByTestId('memberships-requests-mset_1'));
    const row = await screen.findByTestId('memberships-request-mcq_1');
    expect(within(row).getByTestId('memberships-request-hidden-mcq_1')).toBeTruthy();
    expect(within(row).queryByTestId('memberships-request-now-mcq_1')).toBeNull();
    expect(row.textContent).not.toContain('illness');
  });

  it('sets price consent and the US notices by hand', async () => {
    const { user, calls } = renderTab({ canManage: true, tables: [tableOf({ failedRule: 'lock' }, { current: 2 })] }, { 'PATCH /api/v1/payments/memberships/settings': { status: 200, body: { data: settingsOf({ failedRule: 'lock', priceConsent: 'on', usNotices: 'off' }) } } });
    const form = await screen.findByTestId('memberships-settings-mset_1');
    expect(within(form).getByTestId('memberships-consent-auto').getAttribute('aria-checked')).toBe('true');
    await user.click(within(form).getByTestId('memberships-consent-on'));
    await user.click(within(form).getByTestId('memberships-us-off'));
    await user.click(screen.getByTestId('memberships-save'));
    await waitFor(() => expect(sent(calls, 'PATCH', '/api/v1/payments/memberships/settings')).toEqual([{ id: 'mset_1', version: 4, change: { priceConsent: 'on', usNotices: 'off' } }]));
  });
});
