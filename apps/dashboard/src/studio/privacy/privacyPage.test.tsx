// SPDX-License-Identifier: MIT
/**
 * Privacy & public pages (`/studio/privacy`), router-mounted:
 *
 *  - who gets in: the Super Admin (`privacy.manage`); the built-in Admin, a
 *    marketer holding `settings.manage` and a rep get the house's no-access
 *    state and no request for anyone's data;
 *  - the five tabs, each with its own address, and nothing else;
 *  - the reach card first on "Privacy notice" and "Your websites": one line
 *    while reachable (and a line under it while the check cannot tell
 *    whether visitors come through a proxy), else the state's card ("Check again" reads again; "Set
 *    it" only for someone who may change the address);
 *  - Your websites: the list with who added each, every line of the add box
 *    checked as typed (the comp's sample shows its four refusals, "Add" off),
 *    a save that sends the lines and shows the server's own refusals, a
 *    removal, and the loader line on the public address to copy;
 *  - Privacy notice: the empty state, `http://` refused in the field (Save
 *    off) and on save (the server's 422 shown), an https address saved;
 *  - A person's data: find → the result card grouped with its counts;
 *    nothing found; "Download everything" asks for a .zip and the ready one
 *    is a link to its own id; the erase dialog shows the server's What goes
 *    / What stays / Left, keeps "Erase for good" off until the address is
 *    typed again (any case), sends it as `confirm`, and ends on "Erased";
 *    a 409 never repeats the address; the address never rides a URL;
 *  - How long we keep things: the two fixed rows in their words, and a row
 *    per forms add-on saying how long its own setting keeps the answers;
 *    the counting rows pointing to Tracking › Keeping, with no Save;
 *  - Tracking: the tab's name, and the old "Visitor counting" address opens
 *    it (the tab itself: `tracking/trackingTab.test.tsx`).
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { createAppRouter } from '../../app/router.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../../test/fixtures.js';
import { sampleCustom } from '../../tracking/trackingSamples.js';
import type { EmbedApp, ErasePreview, GuardedChild, NamedPerson, KeepingRow, ListedWebsite, PersonFound, PickedPerson, PrivacyExport, PrivacyNotice, PublicReach } from './privacyApi.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

const MARTA = 'marta.kovac@cobaltlegal.example';
const HOUR = 3_600_000;

interface Call {
  method: string;
  url: string;
  body: unknown;
}

let roles: string[];
let systemActions: string[];
let notice: PrivacyNotice;
let exportsList: PrivacyExport[];
let eraseReply: { status: number; body: unknown };
/** A staff account's address, which a shop owner's search is refused. */
const STAFF_ADDRESS = 'olga@shop.dev';
/** The erase preview never answers (the dialog stays on its loading state). */
let previewHangs = false;
/** The children found under the address. */
let foundChildren: GuardedChild[] = [];
/** The people an address may mean, when several have it. */
let foundSharing: PickedPerson[] = [];
/** Those who only get letters at the address of the person found. */
let foundOthers: NamedPerson[] = [];
/** An erasure of the address was cut short. */
let foundUnfinished = false;
let reach: PublicReach;
let websites: ListedWebsite[];
let embedApps: EmbedApp[] = [];
/** What the next add answers instead of adding (the server found the list changed). */
let addRefusal: { lines: { line: string; code: string; origin: string | null }[]; tooMany: boolean } | null = null;
/** The keeping table as the server answers it; null: the fixed rows and the add-ons' (the default fixture). */
let keepingRows: KeepingRow[] | null = null;

const TESSA = { id: 'usr_tessa', name: 'Tessa Marlow' };
const JULY_2 = Date.UTC(2026, 6, 2, 12);

const FOUND: PersonFound = {
  address: MARTA,
  found: true,
  person: { name: 'Marta Kovac', company: 'Cobalt Legal' },
  sources: [
    { id: 'people-crm-contacts', kind: 'people', group: 'gave', connectionId: 'con_1', table: 'contacts', app: 'sales-crm', ref: 'contacts', label: 'Contacts', keptByLaw: null, count: 1, keys: ['7'] },
    { id: 'consent', kind: 'consent', group: 'agreed', connectionId: null, table: null, app: null, ref: null, label: null, keptByLaw: null, count: 4, keys: ['a', 'b', 'c', 'd'] },
    { id: 'stop-list', kind: 'stop-list', group: 'agreed', connectionId: null, table: null, app: null, ref: null, label: null, keptByLaw: null, count: 1, keys: ['s'] },
    { id: 'campaign-mail', kind: 'campaign-mail', group: 'held', connectionId: null, table: null, app: null, ref: null, label: null, keptByLaw: null, count: 3, keys: ['x', 'y', 'z'] },
    { id: 'form-answers-forms', kind: 'form-answers', group: 'gave', connectionId: 'con_1', table: 'forms_answers', app: 'forms', ref: 'answers', label: 'Answers', keptByLaw: null, count: 2, keys: ['a1', 'a2'] },
    { id: 'form-invitations-forms', kind: 'form-invitations', group: 'held', connectionId: 'con_1', table: 'forms_invitations', app: 'forms', ref: 'invitations', label: null, keptByLaw: null, count: 1, keys: ['i1'] },
    { id: 'form-files-forms', kind: 'form-files', group: 'gave', connectionId: 'con_1', table: 'forms_answer_files', app: 'forms', ref: 'answer_files', label: null, keptByLaw: null, count: 2, keys: ['f1', 'f2'] },
  ],
};

/** A walk-in known only by their mobile, whose line is also on another guest's row. The server answers with the mask. */
const PHONE_PREVIEW: ErasePreview = {
  address: '+44 ••• 123',
  found: true,
  sharedNumbers: ['+44 ••• 123'],
  goes: [
    { kind: 'people', count: 1, connectionId: 'con_1', table: 'guests', app: 'hotel', label: 'Guests' },
    { kind: 'consent', count: 2 },
  ],
  stays: [{ kind: 'exports', reason: 'kept-a-while', count: null, keptDays: 30, forever: false }],
  left: [],
};

const PREVIEW: ErasePreview = {
  address: MARTA,
  found: true,
  sharedNumbers: ['+49 ••• 789'],
  goes: [
    { kind: 'people', count: 1, connectionId: 'con_1', table: 'contacts', app: 'sales-crm', label: 'Contacts' },
    { kind: 'consent', count: 4 },
    { kind: 'campaign-mail', count: 3 },
    { kind: 'form-answers', count: 2, connectionId: 'con_1', table: 'forms_answers', app: 'forms', label: 'Answers' },
    { kind: 'form-invitations', count: 1, connectionId: 'con_1', table: 'forms_invitations', app: 'forms', label: 'Invitations' },
    { kind: 'form-files', count: 2, connectionId: 'con_1', table: 'forms_answer_files', app: 'forms', label: 'Answer files' },
  ],
  stays: [
    { kind: 'app-rows', reason: 'tax', count: 2, keptDays: null, forever: false, connectionId: 'con_1', table: 'invoices', app: 'sales-crm', label: 'Invoices' },
    { kind: 'exports', reason: 'kept-a-while', count: null, keptDays: 30, forever: false },
    { kind: 'do-not-email', reason: 'objection', count: null, keptDays: null, forever: true },
  ],
  left: [{ connectionId: 'con_1', table: 'contacts', column: 'joined_on', rows: 1 }],
};

function stub(): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : null;
      calls.push({ method, url, body });
      const ok = (data: unknown, status = 200) => Promise.resolve(jsonResponse(status, JSON.parse(JSON.stringify(data)) as unknown));
      if (url.startsWith('/api/v1/bootstrap')) return ok({ data: makeBootstrap({ roles, nav: { groups: [] }, systemActions }) });
      if (url === '/api/v1/privacy/notice' && method === 'GET') return ok({ data: notice });
      if (url === '/api/v1/privacy/notice' && method === 'PUT') {
        const next = body as { businessName: string | null; noticeUrl: string | null; dpoContact?: string | null };
        if (next.noticeUrl !== null && !next.noticeUrl.startsWith('https://')) return ok({ error: { code: 'VALIDATION_FAILED', message: 'Use an https:// address.', details: { field: 'noticeUrl' } } }, 422);
        if (typeof next.dpoContact === 'string' && !next.dpoContact.includes('@')) return ok({ error: { code: 'VALIDATION_FAILED', message: 'Use one plain e-mail address.', details: { field: 'dpoContact' } } }, 422);
        notice = { businessName: next.businessName, noticeUrl: next.noticeUrl, ready: next.businessName !== null && next.noticeUrl !== null, shownName: next.businessName ?? 'Meridian', dpoContact: next.dpoContact ?? null, peopleFound: notice.peopleFound };
        return ok({ data: notice });
      }
      if (url.split('?')[0] === '/api/v1/analytics/tracking' && method === 'GET') return ok({ data: sampleCustom() });
      if (url.startsWith('/api/v1/analytics/notice?')) return ok({ data: { awaitingLegalRead: true, locale: 'en-US', ready: true, paragraph: 'We count visits.', version: 'v1', copied: null, outOfDate: false } });
      if (url === '/api/v1/privacy/keeping' && method === 'PUT' && keepingRows !== null) {
        const asked = (body as { rows: { key: string; months: number }[] }).rows;
        keepingRows = keepingRows.map((row) => ({ ...row, keptFor: asked.find((one) => one.key === row.key)?.months ?? row.keptFor }));
        return ok({ data: { rows: keepingRows } });
      }
      if (url === '/api/v1/privacy/keeping' && keepingRows !== null) return ok({ data: { rows: keepingRows } });
      if (url === '/api/v1/privacy/keeping') {
        return ok({
          data: {
            rows: [
              { key: 'consent-history', fixed: true, keptFor: 'until-erased', options: [] },
              { key: 'do-not-email', fixed: true, keptFor: 'forever', options: [] },
              { key: 'form-answers', fixed: true, keptFor: 24, options: [], addOn: { key: 'forms', name: 'Forms & surveys' } },
              { key: 'form-answers', fixed: true, keptFor: 'until-removed', options: [], addOn: { key: 'polls', name: 'Polls' } },
              { key: 'found-people', fixed: true, keptFor: 36, options: [], addOn: { key: 'company-finder', name: 'Company finder' } },
              // A row a later server adds, which this screen cannot word: left out.
              { key: 'chat-transcripts', fixed: false, keptFor: 12, options: [6, 12] },
            ],
          },
        });
      }
      if (url === '/api/v1/privacy/find') {
        const address = (body as { address: string }).address.toLowerCase();
        if (address === STAFF_ADDRESS) return ok({ error: { code: 'STAFF_ADDRESS', message: 'This address belongs to a member of staff here.' } }, 403);
        if (foundSharing.length > 0 && (body as { itself?: boolean }).itself !== true) return ok({ data: { address, found: false, person: null, sources: [], children: foundChildren, sharing: foundSharing } });
        return ok({ data: address === MARTA ? { ...FOUND, children: foundChildren, others: foundOthers } : { address, found: false, person: null, sources: [], unfinished: foundUnfinished } });
      }
      if (url === '/api/v1/privacy/exports' && method === 'GET') return ok({ data: exportsList });
      if (url === '/api/v1/privacy/exports' && method === 'POST') {
        const made: PrivacyExport = { id: 'pex_2', status: 'ready', counts: { consent: 4 }, createdAt: Date.now(), completedAt: Date.now(), expiresAt: Date.now() + 24 * HOUR };
        exportsList = [made, ...exportsList];
        return ok({ data: { ...made, jobId: 'job_1' } }, 202);
      }
      if (url === '/api/v1/privacy/phone/exports' && method === 'POST') {
        // The server reads a number only with its country code here; anything else is refused as the route refuses it.
        if (!(body as { phone: string }).phone.startsWith('+')) return ok({ error: { code: 'VALIDATION_FAILED', message: 'That is not a phone number that can be read.', details: { field: 'phone' } } }, 422);
        const made: PrivacyExport = { id: 'pex_phone', status: 'ready', counts: { 'texts-messages': 2 }, createdAt: Date.now(), completedAt: Date.now(), expiresAt: Date.now() + 24 * HOUR };
        exportsList = [made, ...exportsList];
        return ok({ data: { ...made, jobId: 'job_2' } }, 202);
      }
      if (url === '/api/v1/privacy/reach') return ok({ data: reach });
      if (url === '/api/v1/privacy/embeds') return ok({ data: { apps: embedApps } });
      if (url === '/api/v1/privacy/websites' && method === 'GET') return ok({ data: { websites, max: 50 } });
      if (url === '/api/v1/privacy/websites' && method === 'POST') {
        if (addRefusal !== null) return ok({ error: { code: 'VALIDATION_FAILED', message: 'Some lines are not websites that can be listed.', details: { ...addRefusal, max: 50 } } }, 422);
        const lines = (body as { lines: string[] }).lines;
        websites = [...websites, ...lines.map((line) => ({ origin: new URL(line).origin, addedBy: TESSA, addedAt: JULY_2 }))];
        return ok({ data: { websites, max: 50 } });
      }
      if (url === '/api/v1/privacy/websites/identity-key') {
        const sent = body as { origin: string; key: string | null };
        if (sent.key !== null && !sent.key.includes('BEGIN PUBLIC KEY')) return ok({ error: { code: 'VALIDATION_FAILED', message: 'That is not an Ed25519 public key.', details: { key: 'not-ed25519' } } }, 422);
        websites = websites.map((site) => (site.origin !== sent.origin ? site : { ...site, identityKey: sent.key === null ? null : { fingerprint: 'SHA256:abc123', addedBy: TESSA, addedAt: JULY_2 } }));
        return ok({ data: { websites, max: 50 } });
      }
      if (url === '/api/v1/privacy/websites/remove') {
        websites = websites.filter((site) => site.origin !== (body as { origin: string }).origin);
        return ok({ data: { websites, max: 50 } });
      }
      if (url === '/api/v1/privacy/erase/preview') return previewHangs ? new Promise(() => undefined) : ok({ data: PREVIEW });
      if (url === '/api/v1/privacy/erase') return ok(eraseReply.body, eraseReply.status);
      if (url === '/api/v1/privacy/child/erase/preview') return ok({ data: { ...PREVIEW, address: '' } });
      if (url === '/api/v1/privacy/child/erase') return ok(eraseReply.body, eraseReply.status);
      if (url === '/api/v1/privacy/child/exports') return ok({ data: { id: 'pex_child', status: 'processing', counts: null, createdAt: Date.now(), completedAt: null, expiresAt: null, jobId: 'job_3' } }, 202);
      if (url === '/api/v1/privacy/phone/erase/preview') {
        if (!(body as { phone: string }).phone.startsWith('+')) return ok({ error: { code: 'VALIDATION_FAILED', message: 'That is not a phone number that can be read.', details: { field: 'phone' } } }, 422);
        return ok({ data: PHONE_PREVIEW });
      }
      if (url === '/api/v1/privacy/phone/erase') return ok(eraseReply.body, eraseReply.status);
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: `no route: ${method} ${url}` } }));
    }),
  );
  return calls;
}

async function renderAt(path: string) {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  const calls = stub();
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, { history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { calls, router };
}

/** The Super Admin as the server seeds them: every key, `privacy.manage` among them. */
function asSuperAdmin(): void {
  roles = ['super-admin'];
  systemActions = ['users.manage', 'roles.manage', 'settings.manage', 'audit.read', 'privacy.manage', 'connections.manage'];
}

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => {
  restoreI18n();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  notice = { businessName: 'Meridian Workplace Ltd', noticeUrl: 'https://www.meridian.example/privacy', ready: true, shownName: 'Meridian Workplace Ltd', dpoContact: null, peopleFound: [] };
  exportsList = [];
  eraseReply = { status: 200, body: { data: { counts: { 'people-crm-contacts': 1, consent: 4 }, left: [], filesFailed: 0, done: true } } };
  previewHangs = false;
  foundChildren = [];
  foundSharing = [];
  foundOthers = [];
  foundUnfinished = false;
  reach = { state: 'reachable', origin: 'https://crm.meridian.example', checkedAt: Date.now(), proxyUnchecked: false };
  websites = [];
  embedApps = [];
  addRefusal = null;
  keepingRows = null;
});
reach = { state: 'reachable', origin: 'https://crm.meridian.example', checkedAt: Date.now(), proxyUnchecked: false };
websites = [];
notice = { businessName: 'Meridian Workplace Ltd', noticeUrl: 'https://www.meridian.example/privacy', ready: true, shownName: 'Meridian Workplace Ltd', dpoContact: null, peopleFound: [] };
exportsList = [];
eraseReply = { status: 200, body: { data: { counts: {}, left: [], filesFailed: 0 } } };

describe('who opens the privacy page', () => {
  it.each([
    ['the built-in Admin', ['admin'], ['users.manage', 'audit.read', 'connections.manage', 'schema.remap', 'llm.run', 'project.read']],
    ['a marketer with settings.manage', ['marketing'], ['settings.manage']],
    ['a rep', ['rep'], []],
  ])('%s gets the no-access state and asks for nothing', async (_who, asRoles, actions) => {
    roles = asRoles;
    systemActions = actions;
    const { calls } = await renderAt('/studio/privacy?tab=person');
    expect(await screen.findByText('You don’t have access')).toBeDefined();
    expect(screen.queryByRole('tab', { name: 'A person’s data' })).toBeNull();
    expect(calls.some((call) => call.url.startsWith('/api/v1/privacy'))).toBe(false);
  });

  it('a role granted privacy.manage on purpose gets in, without ways into screens it cannot open', async () => {
    roles = ['dpo'];
    systemActions = ['privacy.manage'];
    await renderAt('/studio/privacy?tab=person');
    await userEvent.type(await screen.findByLabelText('E-mail address'), MARTA);
    await userEvent.click(screen.getByTestId('privacy-person-find'));
    const card = await screen.findByTestId('privacy-result');
    expect(within(card).getByText('Do-not-email list')).toBeDefined();
    expect(within(card).queryByRole('button', { name: 'Open Do-not-email list' })).toBeNull();
    await userEvent.click(screen.getByTestId('privacy-erase'));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByTestId('erase-goes');
    await userEvent.type(within(dialog).getByLabelText('Type the address to confirm'), MARTA);
    await userEvent.click(within(dialog).getByTestId('erase-for-good'));
    expect(await screen.findByText('Erased. Saved in the audit log.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Open the audit log' })).toBeNull();
  });

  it('a shop owner holding privacy.people alone gets the person tab, asks for no notice, and erases', async () => {
    roles = ['shop-owner'];
    systemActions = ['privacy.people'];
    const { calls } = await renderAt('/studio/privacy?tab=notice');
    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['A person’s data']);
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true');
    await userEvent.type(await screen.findByLabelText('E-mail address'), MARTA);
    await userEvent.click(screen.getByTestId('privacy-person-find'));
    await screen.findByTestId('privacy-result');
    await userEvent.click(screen.getByTestId('privacy-erase'));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByTestId('erase-goes');
    await userEvent.type(within(dialog).getByLabelText('Type the address to confirm'), MARTA);
    await userEvent.click(within(dialog).getByTestId('erase-for-good'));
    expect(await screen.findByText('Erased. Saved in the audit log.')).toBeDefined();
    // Nothing of the notice, the websites or the keeping was asked for: those routes would refuse.
    expect(calls.some((call) => ['/api/v1/privacy/notice', '/api/v1/privacy/websites', '/api/v1/privacy/keeping', '/api/v1/privacy/reach'].includes(call.url))).toBe(false);
  });

  it("a shop owner's search for a staff account's address says why it is refused, in words of its own", async () => {
    roles = ['shop-owner'];
    systemActions = ['privacy.people'];
    await renderAt('/studio/privacy?tab=person');
    await userEvent.type(await screen.findByLabelText('E-mail address'), STAFF_ADDRESS);
    await userEvent.click(screen.getByTestId('privacy-person-find'));
    expect(await screen.findByText('This address belongs to a member of staff here. Only someone who manages privacy for the whole server can look it up or erase it.')).toBeDefined();
    expect(screen.queryByTestId('privacy-result')).toBeNull();
  });

  it('a rep asking for the websites tab gets the no-access state and asks for no list', async () => {
    roles = ['rep'];
    systemActions = ['settings.manage'];
    const { calls } = await renderAt('/studio/privacy?tab=websites');
    expect(await screen.findByText('You don’t have access')).toBeDefined();
    expect(screen.queryByRole('tab', { name: 'Your websites' })).toBeNull();
    expect(calls.some((call) => call.url.startsWith('/api/v1/privacy'))).toBe(false);
  });

  it('the Super Admin gets exactly the five tabs, each with its own address', async () => {
    asSuperAdmin();
    const { router } = await renderAt('/studio/privacy');
    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Privacy notice', 'Your websites', 'Tracking', 'A person’s data', 'How long we keep things']);
    expect(screen.getByRole('tab', { name: 'Privacy notice' }).getAttribute('aria-selected')).toBe('true');
    await userEvent.click(screen.getByRole('tab', { name: 'Your websites' }));
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'websites' }));
    expect(await screen.findByText('Websites that may show your forms, chat and booking screens')).toBeDefined();
    await userEvent.click(screen.getByRole('tab', { name: 'How long we keep things' }));
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'keeping' }));
    expect(await screen.findByText('Kept until the person is erased')).toBeDefined();
  });
});

describe('the privacy notice', () => {
  it('says what is missing while either field is blank, and Save stays off', async () => {
    asSuperAdmin();
    notice = { businessName: null, noticeUrl: null, ready: false, shownName: 'Meridian', dpoContact: null, peopleFound: [] };
    await renderAt('/studio/privacy');
    expect(await screen.findByTestId('privacy-notice-unset')).toBeDefined();
    expect(screen.getByText('Set both: they’re shown on every form, the chat and the cookie banner once they arrive.')).toBeDefined();
    await userEvent.type(screen.getByLabelText('This server’s business name'), 'Meridian Workplace Ltd');
    expect((screen.getByTestId('privacy-notice-save') as HTMLButtonElement).disabled).toBe(true);
  });

  it('refuses http:// in the field, then saves an https address', async () => {
    asSuperAdmin();
    notice = { businessName: 'Meridian Workplace Ltd', noticeUrl: null, ready: false, shownName: 'Meridian Workplace Ltd', dpoContact: null, peopleFound: [] };
    const { calls } = await renderAt('/studio/privacy?tab=notice');
    const field = await screen.findByLabelText('Privacy notice address');
    await userEvent.type(field, 'http://www.meridian.example/privacy');
    expect(await screen.findByText('Use an address that starts with https, such as https://www.example.com/privacy.')).toBeDefined();
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect((screen.getByTestId('privacy-notice-save') as HTMLButtonElement).disabled).toBe(true);
    await userEvent.clear(field);
    await userEvent.type(field, 'https://www.meridian.example/privacy');
    expect(screen.queryByText('Use an address that starts with https, such as https://www.example.com/privacy.')).toBeNull();
    await userEvent.click(screen.getByTestId('privacy-notice-save'));
    await waitFor(() => expect(calls.some((call) => call.method === 'PUT')).toBe(true));
    expect(calls.find((call) => call.method === 'PUT')!.body).toEqual({ businessName: 'Meridian Workplace Ltd', noticeUrl: 'https://www.meridian.example/privacy', dpoContact: null });
    await waitFor(() => expect(screen.queryByTestId('privacy-notice-unset')).toBeNull());
  });

  it('saves an optional data privacy contact, and shows the server’s refusal of one that is no address', async () => {
    asSuperAdmin();
    const { calls } = await renderAt('/studio/privacy?tab=notice');
    const field = await screen.findByLabelText('Data privacy contact (optional)');
    await userEvent.type(field, 'privacy-desk');
    await userEvent.click(screen.getByTestId('privacy-notice-save'));
    expect(await screen.findByText('Use one e-mail address, such as privacy@example.com.')).toBeDefined();
    await userEvent.clear(field);
    await userEvent.type(field, 'privacy@meridian.example');
    await userEvent.click(screen.getByTestId('privacy-notice-save'));
    await waitFor(() => expect(calls.filter((call) => call.method === 'PUT').length).toBe(2));
    expect(calls.filter((call) => call.method === 'PUT')[1]!.body).toEqual({ businessName: 'Meridian Workplace Ltd', noticeUrl: 'https://www.meridian.example/privacy', dpoContact: 'privacy@meridian.example' });
  });

  it('lists what the notice must also name while an add-on keeps the people its sources find', async () => {
    asSuperAdmin();
    notice = {
      ...notice,
      peopleFound: [
        {
          addOn: { key: 'company-finder', name: 'Company finder' },
          sources: [
            { id: 'hunter', name: 'Hunter (hunter.io)', hosts: ['api.hunter.io'], website: false },
            { id: 'website', name: 'Website', hosts: [], website: true },
          ],
          recipients: ['api.hunter.io'],
        },
      ],
    };
    await renderAt('/studio/privacy?tab=notice');
    const card = await screen.findByTestId('privacy-people-found');
    expect(within(card).getByText('Your privacy notice must also name')).toBeDefined();
    expect(within(card).getByText('Hunter (hunter.io)')).toBeDefined();
    expect(within(card).getByText('The company’s own website')).toBeDefined();
    expect(within(card).getByText('And who receives what is searched: api.hunter.io')).toBeDefined();
  });

  it('shows the server’s refusal of a non-https address on save', async () => {
    asSuperAdmin();
    notice = { businessName: 'Meridian Workplace Ltd', noticeUrl: null, ready: false, shownName: 'Meridian Workplace Ltd', dpoContact: null, peopleFound: [] };
    await renderAt('/studio/privacy');
    const field = await screen.findByLabelText('Privacy notice address');
    // `https:` with no host passes no check here; the stub refuses what does not start with https://.
    await userEvent.type(field, 'HTTPS://www.meridian.example/privacy');
    await userEvent.click(screen.getByTestId('privacy-notice-save'));
    expect(await screen.findByText('Use an address that starts with https, such as https://www.example.com/privacy.')).toBeDefined();
  });
});

describe('a person’s data', () => {
  async function findMarta(card = 'privacy-result') {
    asSuperAdmin();
    const rendered = await renderAt('/studio/privacy?tab=person');
    await userEvent.type(await screen.findByLabelText('E-mail address'), MARTA);
    await userEvent.click(screen.getByTestId('privacy-person-find'));
    await screen.findByTestId(card);
    return rendered;
  }

  it('finds the person and lists each place, grouped, with its count', async () => {
    const { calls } = await findMarta();
    const card = screen.getByTestId('privacy-result');
    expect(within(card).getByRole('heading', { name: 'Marta Kovac · Cobalt Legal' })).toBeDefined();
    expect(within(card).getByText('What they gave you')).toBeDefined();
    expect(within(card).getByText('What they agreed to or asked')).toBeDefined();
    expect(within(card).getByText('What the business keeps about them')).toBeDefined();
    const rows = within(card).getAllByTestId('privacy-source').map((row) => row.textContent);
    expect(rows).toEqual(['Contacts — sales-crm1 row', 'Answers — forms2 answers', 'Files sent with form answers2 files', 'Consent history4 entries', 'Do-not-email listyesOpen', 'Campaign e-mails3', 'Survey invitations1 invitation']);
    expect(calls.find((call) => call.url === '/api/v1/privacy/find')!.body).toEqual({ address: MARTA });
  });

  it('says nothing was found for an address with nothing kept', async () => {
    asSuperAdmin();
    await renderAt('/studio/privacy?tab=person');
    await userEvent.type(await screen.findByLabelText('E-mail address'), 'tomas.reidy@nordwind.example');
    await userEvent.click(screen.getByTestId('privacy-person-find'));
    expect(await screen.findByText('Nothing here for that address.')).toBeDefined();
    expect(screen.getByText('Check the spelling, or try another address this person used.')).toBeDefined();
  });

  it('"Download everything" asks for the .zip, and the ready one links to its id alone', async () => {
    const { calls } = await findMarta();
    await userEvent.click(screen.getByTestId('privacy-download'));
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/privacy/exports' && call.method === 'POST')).toBe(true));
    expect(calls.find((call) => call.method === 'POST' && call.url === '/api/v1/privacy/exports')!.body).toEqual({ address: MARTA });
    const link = await screen.findByTestId('privacy-download-get');
    expect(link.getAttribute('href')).toBe('/api/v1/privacy/exports/pex_2/download');
    expect(screen.getByTestId('privacy-download-status').textContent).toBe('Ready');
  });

  it('lists a guardian’s children with no address, and downloads and erases each by themself', async () => {
    const child = { connectionId: 'con_1', table: 'people', key: '12', app: 'studio', label: 'People', name: 'Lea Berg', link: 'active' as const };
    foundChildren = [child, { ...child, key: '13', name: null, link: 'waiting' }];
    const { calls } = await findMarta();
    const user = userEvent.setup();
    const rows = within(await screen.findByTestId('privacy-children')).getAllByTestId('privacy-child');
    expect(rows.map((row) => row.textContent)).toEqual([expect.stringContaining('Lea BergPeople — studio · Linked now'), expect.stringContaining('No name (record 13)People — studio · Not confirmed yet')]);
    await user.click(within(rows[0]!).getByRole('button', { name: 'Download everything about Lea Berg' }));
    const ref = { connectionId: 'con_1', table: 'people', key: '12' };
    await waitFor(() => expect(calls.find((call) => call.url === '/api/v1/privacy/child/exports')?.body).toEqual({ address: MARTA, child: ref }));
    await user.click(within(rows[0]!).getByTestId('privacy-child-erase'));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Lea Berg');
    const confirm = await within(dialog).findByLabelText('Type the child’s name to confirm');
    const erase = within(dialog).getByTestId('erase-for-good');
    // The guardian's address is not whose this is.
    await user.type(confirm, MARTA);
    expect((erase as HTMLButtonElement).disabled).toBe(true);
    await user.clear(confirm);
    await user.type(confirm, 'lea berg');
    await waitFor(() => expect((erase as HTMLButtonElement).disabled).toBe(false));
    await user.click(erase);
    await screen.findByTestId('privacy-erased');
    expect(calls.find((call) => call.url === '/api/v1/privacy/child/erase')!.body).toEqual({ address: MARTA, child: ref, confirm: 'lea berg' });
    expect(calls.some((call) => call.url === '/api/v1/privacy/erase' || call.url === '/api/v1/privacy/erase/preview')).toBe(false);
  });

  it('asks whose data when an address stands for several people, and downloads and erases one of them by name', async () => {
    const row = { connectionId: 'con_1', table: 'people', key: '2' };
    foundSharing = [
      { itself: true, row: { connectionId: 'con_1', table: 'customers', key: '1' }, app: 'shop', label: 'Customers', name: 'The Bergs' },
      { row, app: 'club', label: 'Members', name: 'Mia Berg' },
      { row: { ...row, key: '3' }, app: 'club', label: 'Members', name: null },
    ];
    asSuperAdmin();
    const { calls } = await renderAt('/studio/privacy?tab=person');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('E-mail address'), 'berg@family.example');
    await user.click(screen.getByTestId('privacy-person-find'));
    const card = await screen.findByTestId('privacy-sharing');
    expect(within(card).getByRole('heading', { name: 'This address stands for several people' })).toBeTruthy();
    // Nobody is guessed: no result, and no "nothing here".
    for (const other of ['privacy-result', 'privacy-none', 'privacy-children']) expect(screen.queryByTestId(other), other).toBeNull();
    expect(within(card).getByTestId('privacy-sharing-itself').textContent).toContain('The BergsWhose address it is, with what is kept under it · Customers — shop');
    const rows = within(card).getAllByTestId('privacy-sharing-person');
    expect(rows.map((one) => one.textContent)).toEqual([expect.stringContaining('Mia BergGets letters at this address · Members — club'), expect.stringContaining('No name (record 3)Gets letters at this address · Members — club')]);
    await user.click(within(rows[0]!).getByRole('button', { name: 'Download everything about Mia Berg' }));
    await waitFor(() => expect(calls.find((call) => call.url === '/api/v1/privacy/child/exports')?.body).toEqual({ address: 'berg@family.example', child: row }));
    // One with no name is called the same in the dialog, and what to type is said.
    await user.click(within(rows[1]!).getByTestId('privacy-sharing-person-erase'));
    let dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('No name (record 3)');
    expect(within(dialog).getByLabelText('Type 3 to confirm: the number of their record')).toBeTruthy();
    await user.click(within(dialog).getAllByRole('button', { name: 'Cancel' })[0]!);
    await user.click(within(rows[0]!).getByTestId('privacy-sharing-person-erase'));
    dialog = await screen.findByRole('dialog');
    await user.type(await within(dialog).findByLabelText('Type the name to confirm'), 'Mia Berg');
    const erase = within(dialog).getByTestId('erase-for-good');
    await waitFor(() => expect((erase as HTMLButtonElement).disabled).toBe(false));
    await user.click(erase);
    await screen.findByTestId('privacy-erased');
    expect(calls.find((call) => call.url === '/api/v1/privacy/child/erase')!.body).toEqual({ address: 'berg@family.example', child: row, confirm: 'Mia Berg' });
  });

  it('opens the person whose own address it is, names who only gets letters there, and says so again before erasing', async () => {
    const mia = { connectionId: 'con_1', table: 'people', key: '2', app: 'club', label: 'Members', name: 'Mia Berg' };
    foundSharing = [{ itself: true, row: null, app: null, label: null, name: null }, { row: { connectionId: 'con_1', table: 'people', key: '2' }, app: 'club', label: 'Members', name: 'Mia Berg' }];
    foundOthers = [mia];
    const { calls } = await findMarta('privacy-sharing');
    const user = userEvent.setup();
    expect(screen.getByTestId('privacy-sharing-itself').textContent).toContain('The address itself');
    await user.click(screen.getByTestId('privacy-sharing-itself-open'));
    const card = await screen.findByTestId('privacy-result');
    expect(calls.filter((call) => call.url === '/api/v1/privacy/find').map((call) => call.body)).toEqual([{ address: MARTA }, { address: MARTA, itself: true }]);
    const words = 'Also gets letters at this address, and stays as it is: Mia Berg (Members — club).';
    expect(within(card).getByTestId('privacy-others').textContent).toBe(words);
    await user.click(within(card).getByTestId('privacy-download'));
    await waitFor(() => expect(calls.find((call) => call.url === '/api/v1/privacy/exports' && call.method === 'POST')?.body).toEqual({ address: MARTA, itself: true }));
    await user.click(within(card).getByTestId('privacy-erase'));
    const dialog = await screen.findByRole('dialog');
    expect((await within(dialog).findByTestId('erase-others')).textContent).toBe(words);
    await user.type(within(dialog).getByTestId('erase-confirm'), MARTA);
    await waitFor(() => expect((within(dialog).getByTestId('erase-for-good') as HTMLButtonElement).disabled).toBe(false));
    await user.click(within(dialog).getByTestId('erase-for-good'));
    await screen.findByTestId('privacy-erased');
    expect(calls.find((call) => call.url === '/api/v1/privacy/erase')!.body).toEqual({ address: MARTA, itself: true, confirm: MARTA });
  });

  it('says that an erasure was cut short, never that nothing is there, and finishes it', async () => {
    foundUnfinished = true;
    eraseReply = { status: 200, body: { data: { counts: {}, left: [], filesFailed: 0, done: false } } };
    asSuperAdmin();
    const { calls } = await renderAt('/studio/privacy?tab=person');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('E-mail address'), 'gone@family.example');
    await user.click(screen.getByTestId('privacy-person-find'));
    expect((await screen.findByTestId('privacy-unfinished')).textContent).toContain('An erasure of this address was cut short');
    expect(screen.queryByTestId('privacy-none')).toBeNull();
    await user.click(screen.getByTestId('privacy-finish'));
    // Still a little left: never called done.
    expect((await screen.findByTestId('privacy-erased')).textContent).toContain('Erased, but for a little that is still left.');
    expect(calls.find((call) => call.url === '/api/v1/privacy/erase')!.body).toEqual({ address: 'gone@family.example', confirm: 'gone@family.example', finish: true });
  });

  it('"Download everything" by phone asks for the .zip of a person known only by their number, beside the search by address', async () => {
    roles = ['shop-owner'];
    systemActions = ['privacy.people'];
    const { calls, router } = await renderAt('/studio/privacy?tab=person');
    const field = await screen.findByLabelText('Phone number');
    expect(screen.getByTestId('privacy-phone-download').hasAttribute('disabled')).toBe(true);
    await userEvent.type(field, '+44 7700 900123');
    await userEvent.click(screen.getByTestId('privacy-phone-download'));
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/privacy/phone/exports' && call.method === 'POST')).toBe(true));
    expect(calls.find((call) => call.url === '/api/v1/privacy/phone/exports')!.body).toEqual({ phone: '+44 7700 900123' });
    expect((await screen.findByTestId('privacy-download-get')).getAttribute('href')).toBe('/api/v1/privacy/exports/pex_phone/download');
    expect((screen.getByLabelText('Phone number') as HTMLInputElement).value).toBe('');
    // The number goes in the body alone: never in the page's address or any other request.
    expect(router.state.location.href).not.toContain('7700');
    expect(calls.filter((call) => call.url.includes('7700'))).toHaveLength(0);
    // The search by address is untouched.
    expect(calls.some((call) => call.url === '/api/v1/privacy/find' || (call.url === '/api/v1/privacy/exports' && call.method === 'POST'))).toBe(false);
  });

  it('says plainly when a number can’t be read, and queues nothing', async () => {
    asSuperAdmin();
    await renderAt('/studio/privacy?tab=person');
    await userEvent.type(await screen.findByLabelText('Phone number'), '07700 900123');
    await userEvent.click(screen.getByTestId('privacy-phone-download'));
    expect((await screen.findByTestId('privacy-phone-error')).textContent).toBe('That isn’t a phone number that can be read. Write it with its country code.');
    expect(screen.getByLabelText('Phone number').getAttribute('aria-invalid')).toBe('true');
    expect(screen.queryByTestId('privacy-download-row')).toBeNull();
  });

  it('erases a person known only by phone: the server’s lists, the shared-line warning, then the number typed again', async () => {
    roles = ['shop-owner'];
    systemActions = ['privacy.people'];
    const { calls, router } = await renderAt('/studio/privacy?tab=person');
    const field = await screen.findByLabelText('Phone number');
    expect((screen.getByTestId('privacy-phone-erase') as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(field, '+44 7700 900123');
    await userEvent.click(screen.getByTestId('privacy-phone-erase'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Erase everything about this person?' })).toBeDefined();
    expect(within(dialog).getByText('+44 7700 900123')).toBeDefined();
    expect((await within(dialog).findByTestId('erase-goes')).textContent).toBe('What goes1 row in Guests, 2 consent entries');
    expect(within(dialog).getByTestId('erase-stays').textContent).toContain('Data exports staff made of a table may hold them');
    const shared = within(dialog).getByTestId('erase-shared-numbers');
    expect(shared.textContent).toContain('A number of theirs is also on someone else’s row');
    expect(shared.textContent).toContain('+44 ••• 123: a shared or passed-on line. Only their own text records go.');
    const confirm = within(dialog).getByLabelText('Type the number to confirm');
    expect(document.activeElement).toBe(confirm);
    const eraseButton = within(dialog).getByTestId('erase-for-good') as HTMLButtonElement;
    await userEvent.type(confirm, '+44 7700 90012');
    expect(eraseButton.disabled).toBe(true);
    // The same digits, written another way, confirm it: the server compares them as numbers again.
    await userEvent.clear(confirm);
    await userEvent.type(confirm, '+447700900123');
    expect(eraseButton.disabled).toBe(false);
    await userEvent.click(eraseButton);
    expect(await screen.findByText('Erased. Saved in the audit log.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((screen.getByLabelText('Phone number') as HTMLInputElement).value).toBe('');
    expect(calls.find((call) => call.url === '/api/v1/privacy/phone/erase/preview')!.body).toEqual({ phone: '+44 7700 900123' });
    expect(calls.find((call) => call.url === '/api/v1/privacy/phone/erase')!.body).toEqual({ phone: '+44 7700 900123', confirm: '+447700900123' });
    // Nothing by address was asked, and the number went in bodies only.
    expect(calls.some((call) => call.url === '/api/v1/privacy/erase' || call.url === '/api/v1/privacy/erase/preview')).toBe(false);
    expect(calls.filter((call) => call.url.includes('7700'))).toHaveLength(0);
    expect(router.state.location.href).not.toContain('7700');
  });

  it('says plainly when the number to erase can’t be read, and never offers "Erase for good"', async () => {
    asSuperAdmin();
    const { calls } = await renderAt('/studio/privacy?tab=person');
    await userEvent.type(await screen.findByLabelText('Phone number'), '07700 900123');
    await userEvent.click(screen.getByTestId('privacy-phone-erase'));
    const dialog = await screen.findByRole('dialog');
    expect((await within(dialog).findByTestId('erase-preview-failed')).textContent).toBe('That isn’t a phone number that can be read. Write it with its country code.');
    await userEvent.type(within(dialog).getByLabelText('Type the number to confirm'), '07700 900123');
    expect((within(dialog).getByTestId('erase-for-good') as HTMLButtonElement).disabled).toBe(true);
    expect(calls.some((call) => call.url === '/api/v1/privacy/phone/erase')).toBe(false);
  });

  it('a refused number confirm says so without repeating the number, and nothing is shown as erased', async () => {
    eraseReply = { status: 409, body: { error: { code: 'CONFLICT', message: 'Type the number again to confirm the erasure.', details: { reason: 'confirm-mismatch' } } } };
    asSuperAdmin();
    await renderAt('/studio/privacy?tab=person');
    await userEvent.type(await screen.findByLabelText('Phone number'), '+44 7700 900123');
    await userEvent.click(screen.getByTestId('privacy-phone-erase'));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByTestId('erase-goes');
    await userEvent.type(within(dialog).getByLabelText('Type the number to confirm'), '+44 7700 900123');
    await userEvent.click(within(dialog).getByTestId('erase-for-good'));
    const refusal = await within(dialog).findByText('That isn’t the same number. Type it again.');
    expect(refusal.textContent).not.toContain('7700');
    expect(screen.queryByText('Erased. Saved in the audit log.')).toBeNull();
  });

  it('the erase dialog shows the server’s lists and opens "Erase for good" only to the typed address', async () => {
    const { calls } = await findMarta();
    await userEvent.click(screen.getByTestId('privacy-erase'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Erase everything about this person?' })).toBeDefined();
    await within(dialog).findByTestId('erase-goes');
    expect(within(dialog).getByTestId('erase-goes').textContent).toBe('What goes1 row in Contacts, 4 consent entries, 3 campaign e-mails, 2 form answers in Answers, 1 survey invitation in Invitations, kept without their address, 2 files sent with form answers in Answer files');
    const stays = within(dialog).getByTestId('erase-stays').textContent ?? '';
    expect(stays).toContain('2 rows in Invoices, because tax law needs them.');
    expect(stays).toContain('Data exports staff made of a table may hold them, until each one expires. Kept for 30 days.');
    expect(stays).toContain('Their address stays on the do-not-email list as a code, so they’re never e-mailed again.');
    expect(within(dialog).getByTestId('erase-left').textContent).toContain('contacts.joined_on');
    // A number of theirs another person's row holds: said, masked.
    expect(within(dialog).getByTestId('erase-shared-numbers').textContent).toContain('+49 ••• 789');
    const confirm = within(dialog).getByLabelText('Type the address to confirm');
    expect(document.activeElement).toBe(confirm);
    const eraseButton = within(dialog).getByTestId('erase-for-good') as HTMLButtonElement;
    expect(eraseButton.disabled).toBe(true);
    await userEvent.type(confirm, 'marta.kovac@cobaltlegal.exampl');
    expect(eraseButton.disabled).toBe(true);
    await userEvent.type(confirm, 'E');
    expect(eraseButton.disabled).toBe(false);
    await userEvent.click(eraseButton);
    expect(await screen.findByText('Erased. Saved in the audit log.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Open the audit log' })).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(calls.find((call) => call.url === '/api/v1/privacy/erase')!.body).toEqual({ address: MARTA, confirm: 'marta.kovac@cobaltlegal.examplE' });
    // The address went in bodies only, never in an address.
    expect(calls.every((call) => !call.url.toLowerCase().includes('marta'))).toBe(true);
  });

  it('a refused confirm says so without repeating the address, and nothing is shown as erased', async () => {
    eraseReply = { status: 409, body: { error: { code: 'CONFLICT', message: 'Type the address again to confirm the erasure.', details: { reason: 'confirm-mismatch' } } } };
    await findMarta();
    await userEvent.click(screen.getByTestId('privacy-erase'));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByTestId('erase-goes');
    await userEvent.type(within(dialog).getByLabelText('Type the address to confirm'), MARTA);
    await userEvent.click(within(dialog).getByTestId('erase-for-good'));
    const refusal = await within(dialog).findByText('That isn’t the same address. Type it again.');
    expect(refusal.textContent).not.toContain('marta');
    expect(screen.queryByText('Erased. Saved in the audit log.')).toBeNull();
  });

  it('keeps "Erase for good" off until the server has said what goes, even with the address typed', async () => {
    previewHangs = true;
    await findMarta();
    await userEvent.click(screen.getByTestId('privacy-erase'));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Type the address to confirm'), MARTA);
    expect((within(dialog).getByTestId('erase-for-good') as HTMLButtonElement).disabled).toBe(true);
    expect(within(dialog).queryByTestId('erase-goes')).toBeNull();
  });

  it('Cancel closes the dialog and erases nothing', async () => {
    const { calls } = await findMarta();
    await userEvent.click(screen.getByTestId('privacy-erase'));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getAllByRole('button', { name: 'Cancel' }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls.some((call) => call.url === '/api/v1/privacy/erase')).toBe(false);
    expect(screen.getByTestId('privacy-result')).toBeDefined();
  });
});

describe('how long we keep things', () => {
  it('shows the two fixed rows and each forms add-on\'s answers in their words, with no Save', async () => {
    asSuperAdmin();
    await renderAt('/studio/privacy?tab=keeping');
    const table = await screen.findByTestId('privacy-keeping');
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => within(row).getByRole('rowheader').textContent)).toEqual(['Consent history', 'Do-not-email list', 'Form answers — Forms & surveys', 'Form answers — Polls', 'People found — Company finder']);
    expect(rows[0]!.textContent).toContain('Kept until the person is erased');
    expect(rows[0]!.textContent).toContain('Kept, because it proves what a person agreed to or asked');
    expect(rows[1]!.textContent).toContain('Kept for good');
    // The add-on's own setting, said where it is changed.
    expect(rows[2]!.textContent).toContain('Kept for 24 months');
    expect(rows[2]!.textContent).toContain('Set in Forms & surveys’s settings. Older answers are deleted each night.');
    expect(rows[3]!.textContent).toContain('Kept until someone removes them');
    // The people an add-on found: its keeping time in years, counted from when they were found.
    expect(rows[4]!.textContent).toContain('Kept for 3 years');
    expect(rows[4]!.textContent).toContain('from when they were found or the last time they wrote');
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });
});

describe('can visitors reach the public pages', () => {
  it('says so in one line while they can, on the notice tab and the websites tab', async () => {
    asSuperAdmin();
    await renderAt('/studio/privacy');
    const strip = await screen.findByTestId('privacy-reach');
    expect(strip.getAttribute('data-state')).toBe('reachable');
    expect(strip.textContent).toBe('Visitors can reach https://crm.meridian.exampleReachable');
    expect(screen.getByRole('region', { name: 'Can visitors reach your public pages?' })).toBe(strip);
    cleanup();
    await renderAt('/studio/privacy?tab=websites');
    expect((await screen.findByTestId('privacy-reach')).getAttribute('data-state')).toBe('reachable');
  });

  it('says under "reachable" that visitors through a proxy would be refused, only while the check cannot tell', async () => {
    asSuperAdmin();
    await renderAt('/studio/privacy');
    expect(await screen.findByTestId('privacy-reach')).toBeDefined();
    expect(screen.queryByTestId('privacy-reach-note')).toBeNull();
    cleanup();
    reach = { state: 'reachable', origin: 'https://crm.meridian.example', checkedAt: Date.now(), proxyUnchecked: true };
    await renderAt('/studio/privacy?tab=websites');
    const strip = await screen.findByTestId('privacy-reach');
    expect(strip.getAttribute('data-state')).toBe('reachable');
    const note = within(strip).getByTestId('privacy-reach-note');
    expect(note.textContent).toBe("If visitors reach this server through a proxy or a load balancer, they will see “not available” until the server is told to trust it. Your host's guide says how.");
    // The card names no setting: the host's guide does.
    expect(strip.textContent).not.toContain('ADMINIUM_');
  });

  it('names the proxy setting, and "Check again" reads the facts again', async () => {
    asSuperAdmin();
    reach = { state: 'proxy-hidden', origin: 'https://crm.meridian.example', checkedAt: Date.now(), proxyUnchecked: false };
    const { calls } = await renderAt('/studio/privacy');
    const card = await screen.findByTestId('privacy-reach');
    expect(card.getAttribute('data-state')).toBe('proxy-hidden');
    expect(within(card).getByText('Proxy setting')).toBeDefined();
    expect(within(card).getByTestId('privacy-reach-problem').textContent).toBe("This server is behind a proxy that hides visitors' addresses, so limits on forms can't work. Set ADMINIUM_TRUST_PROXY=on.");
    expect(within(card).getByText('Ask whoever runs this server to set it and restart.')).toBeDefined();
    expect(within(card).queryByTestId('privacy-reach-set')).toBeNull();
    const before = calls.filter((call) => call.url === '/api/v1/privacy/reach').length;
    reach = { state: 'reachable', origin: 'https://crm.meridian.example', checkedAt: Date.now(), proxyUnchecked: false };
    await userEvent.click(within(card).getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(screen.getByTestId('privacy-reach').getAttribute('data-state')).toBe('reachable'));
    expect(calls.filter((call) => call.url === '/api/v1/privacy/reach').length).toBe(before + 1);
  });

  it('with no public https address, shows the address seen and "Set it" to the Senders card', async () => {
    asSuperAdmin();
    reach = { state: 'not-set', origin: null, checkedAt: Date.now(), proxyUnchecked: false };
    await renderAt('/studio/privacy?tab=websites');
    const card = await screen.findByTestId('privacy-reach');
    expect(within(card).getByText('No address')).toBeDefined();
    expect(within(card).getByTestId('privacy-reach-problem').textContent).toBe('This server has no public https address. Forms, chat and unsubscribe links need one.');
    expect(within(card).getByTestId('privacy-reach-address').textContent).toBe('(not set)');
    expect(within(card).getByRole('link', { name: 'Set it' }).getAttribute('href')).toBe('/studio/settings#email-link-origin');
  });

  it('shows the plain http address it saw, and no "Set it" to someone who may not change it', async () => {
    roles = ['dpo'];
    systemActions = ['privacy.manage'];
    reach = { state: 'not-https', origin: 'http://crm.meridian.example', checkedAt: Date.now(), proxyUnchecked: false };
    await renderAt('/studio/privacy');
    const card = await screen.findByTestId('privacy-reach');
    expect(within(card).getByTestId('privacy-reach-address').textContent).toBe('http://crm.meridian.example');
    expect(within(card).queryByRole('link', { name: 'Set it' })).toBeNull();
    expect(within(card).getByRole('button', { name: 'Check again' })).toBeDefined();
  });

  it('words the network-off and desktop states as Payments does', async () => {
    asSuperAdmin();
    reach = { state: 'desktop', origin: null, checkedAt: Date.now(), proxyUnchecked: false };
    await renderAt('/studio/privacy');
    const card = await screen.findByTestId('privacy-reach');
    expect(within(card).getByTestId('privacy-reach-problem').textContent).toBe('This server runs on this computer only. Customers cannot reach it.');
    expect(within(card).getByText('This computer only')).toBeDefined();
  });
});

describe('your websites', () => {
  const field = () => screen.getByTestId('privacy-websites-field') as HTMLTextAreaElement;
  const add = () => screen.getByTestId('privacy-websites-add') as HTMLButtonElement;
  const checks = () => within(screen.getByTestId('privacy-websites-checks')).queryAllByRole('listitem').map((item) => item.textContent);

  it('lists each website with who added it and when', async () => {
    asSuperAdmin();
    websites = [
      { origin: 'https://www.meridian.example', addedBy: TESSA, addedAt: JULY_2 },
      { origin: 'https://shop.meridian.example', addedBy: null, addedAt: JULY_2 },
    ];
    await renderAt('/studio/privacy?tab=websites');
    const list = await screen.findByTestId('privacy-websites-list');
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'https://www.meridian.exampleAdded by Tessa Marlow · Jul 2Signed-in visitors: no keyAdd a keyRemove',
      'https://shop.meridian.exampleAdded Jul 2Signed-in visitors: no keyAdd a keyRemove',
    ]);
    expect(within(list).getByRole('button', { name: 'Remove https://www.meridian.example' })).toBeDefined();
  });

  it('sets a website’s signed-in visitors’ key from its PEM, shows it by its fingerprint alone, says when it is no key, and removes it', async () => {
    asSuperAdmin();
    websites = [{ origin: 'https://www.meridian.example', addedBy: TESSA, addedAt: JULY_2 }];
    const { calls } = await renderAt('/studio/privacy?tab=websites');
    const list = await screen.findByTestId('privacy-websites-list');
    await userEvent.click(within(list).getByRole('button', { name: 'Add a key' }));
    const field = within(list).getByLabelText('The website’s public key');
    await userEvent.type(field, 'not a key');
    await userEvent.click(within(list).getByRole('button', { name: 'Save key' }));
    expect((await within(list).findByRole('alert')).textContent).toContain('That isn’t an Ed25519 public key.');
    await userEvent.clear(field);
    await userEvent.type(field, '-----BEGIN PUBLIC KEY-----MCowBQYDK2VwAyEA-----END PUBLIC KEY-----');
    await userEvent.click(within(list).getByRole('button', { name: 'Save key' }));
    expect((await within(list).findByTestId('privacy-website-key-fingerprint')).textContent).toBe('SHA256:abc123');
    expect(list.textContent).not.toContain('MCowBQYDK2VwAyEA');
    await userEvent.click(within(list).getByRole('button', { name: 'Remove the key of https://www.meridian.example' }));
    expect(await within(list).findByText('Signed-in visitors: no key')).toBeDefined();
    expect(calls.filter((call) => call.url === '/api/v1/privacy/websites/identity-key').map((call) => (call.body as { key: string | null }).key === null)).toEqual([false, false, true]);
  });

  it('checks every line as typed: the comp’s sample shows its four refusals and "Add" stays off', async () => {
    asSuperAdmin();
    websites = [{ origin: 'https://www.meridian.example', addedBy: TESSA, addedAt: JULY_2 }];
    const { calls } = await renderAt('/studio/privacy?tab=websites');
    await screen.findByTestId('privacy-websites-list');
    expect(add().disabled).toBe(true);
    await userEvent.type(field(), 'http://events.meridian.example{enter}https://*.meridian.example{enter}https://crm.meridian.example{enter}https://WWW.meridian.example/{enter}https://events.meridian.example/forms');
    expect(checks()).toEqual([
      'http://events.meridian.example · Use https://',
      'https://*.meridian.example · One website per line, no *',
      'https://crm.meridian.example · That\'s this server\'s own address',
      'https://WWW.meridian.example/ · Already on the list',
      'https://events.meridian.example/forms · Just the address, no path',
    ]);
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByTestId('privacy-websites-checks').getAttribute('aria-live')).toBe('polite');
    expect(field().getAttribute('dir')).toBe('ltr');
    expect(add().disabled).toBe(true);
    await userEvent.click(add());
    expect(calls.some((call) => call.method === 'POST' && call.url === '/api/v1/privacy/websites')).toBe(false);
  });

  it('adds every good line at once, and the list shows them', async () => {
    asSuperAdmin();
    const { calls } = await renderAt('/studio/privacy?tab=websites');
    expect(await screen.findByTestId('privacy-websites-none')).toBeDefined();
    await userEvent.type(field(), 'https://events.meridian.example{enter}{enter}  https://Shop.meridian.example/  ');
    expect(checks()).toEqual(['https://events.meridian.example · Ready to add', 'https://Shop.meridian.example/ · Ready to add']);
    expect(field().getAttribute('aria-invalid')).toBeNull();
    await userEvent.click(add());
    await waitFor(() => expect(calls.some((call) => call.method === 'POST' && call.url === '/api/v1/privacy/websites')).toBe(true));
    expect(calls.find((call) => call.method === 'POST' && call.url === '/api/v1/privacy/websites')!.body).toEqual({ lines: ['https://events.meridian.example', 'https://Shop.meridian.example/'] });
    const list = await screen.findByTestId('privacy-websites-list');
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent?.split('Added')[0])).toEqual(['https://events.meridian.example', 'https://shop.meridian.example']);
    expect(field().value).toBe('');
  });

  it('shows the server’s own refusal on each line when the list changed meanwhile', async () => {
    asSuperAdmin();
    addRefusal = { lines: [{ line: 'https://events.meridian.example', code: 'listed', origin: 'https://events.meridian.example' }], tooMany: false };
    await renderAt('/studio/privacy?tab=websites');
    await screen.findByTestId('privacy-websites-none');
    await userEvent.type(field(), 'https://events.meridian.example');
    await userEvent.click(add());
    await waitFor(() => expect(checks()).toEqual(['https://events.meridian.example · Already on the list']));
    expect(add().disabled).toBe(true);
    // Changing the lines checks them again here.
    await userEvent.type(field(), 'x');
    expect(checks()).toEqual(['https://events.meridian.examplex · Ready to add']);
  });

  it('removes a website at once and says so', async () => {
    asSuperAdmin();
    websites = [{ origin: 'https://www.meridian.example', addedBy: TESSA, addedAt: JULY_2 }];
    const { calls } = await renderAt('/studio/privacy?tab=websites');
    await userEvent.click(await screen.findByRole('button', { name: 'Remove https://www.meridian.example' }));
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/privacy/websites/remove')).toBe(true));
    expect(calls.find((call) => call.url === '/api/v1/privacy/websites/remove')!.body).toEqual({ origin: 'https://www.meridian.example' });
    expect(await screen.findByText('Removed https://www.meridian.example')).toBeDefined();
    expect(await screen.findByTestId('privacy-websites-none')).toBeDefined();
  });

  it('gives the loader line on the public address, to copy', async () => {
    asSuperAdmin();
    await renderAt('/studio/privacy?tab=websites');
    const embed = await screen.findByTestId('privacy-embed');
    expect(within(embed).getByTestId('privacy-embed-line').textContent).toBe('<script src="https://crm.meridian.example/x/embed.js" async></script>');
    expect(within(embed).getByTestId('privacy-embed-line').getAttribute('dir')).toBe('ltr');
    const copy = within(embed).getByRole('button', { name: 'Copy the loader line' });
    expect(copy.textContent).toBe('Copy');
    expect(within(embed).getByText('Then add a form or the chat where you want it. Each form\'s Share tab has its own line.')).toBeDefined();
  });
});

describe('the snippet maker', () => {
  const BOOKINGS: EmbedApp = {
    app: 'bookings',
    name: { 'en-US': 'Bookings', 'de-DE': 'Buchungen' },
    mount: '/apps/bookings/customer',
    modes: ['inline', 'button', 'floating'],
    screens: [
      { path: '/', label: 'Booking page', choose: null },
      { path: '/book', label: 'Book a service', choose: { query: 'service', title: 'A particular service', any: 'Any service', values: [{ value: 'gel', label: 'Gel Manicure' }] } },
    ],
  };

  it('stays away until an app has screens for a website, and the loader line stays either way', async () => {
    asSuperAdmin();
    await renderAt('/studio/privacy?tab=websites');
    await screen.findByTestId('privacy-embed');
    expect(screen.queryByTestId('privacy-maker')).toBeNull();
  });

  it('makes the two lines from the app, the screen, the way, the choice and the words', async () => {
    asSuperAdmin();
    embedApps = [BOOKINGS, { ...BOOKINGS, app: 'bookings~north', name: 'North', mount: '/apps/bookings/north/customer', modes: ['button'], screens: [{ path: '/reviews', label: null, choose: null }] }];
    await renderAt('/studio/privacy?tab=websites');
    const maker = await screen.findByTestId('privacy-maker');
    const snippet = () => within(maker).getByTestId('privacy-maker-snippet').textContent;
    expect(snippet()).toBe('<script src="https://crm.meridian.example/x/embed.js" async></script>\n<div data-adminium-app="bookings" data-path="/" data-mode="inline"><a href="https://crm.meridian.example/apps/bookings/customer/">Bookings</a></div>');
    await userEvent.selectOptions(within(maker).getByTestId('privacy-maker-screen'), '/book');
    await userEvent.selectOptions(within(maker).getByTestId('privacy-maker-choice'), 'gel');
    await userEvent.click(within(maker).getByRole('radio', { name: /Floating/ }));
    const words = within(maker).getByTestId('privacy-maker-words');
    await userEvent.clear(words);
    await userEvent.type(words, 'Book "now"');
    expect(snippet()).toContain('data-path="/book?service=gel" data-mode="floating" data-label="Book &quot;now&quot;"');
    expect(snippet()).toContain('href="https://crm.meridian.example/apps/bookings/customer/book?service=gel"');
    // Another app starts again, and offers only its own ways.
    await userEvent.selectOptions(within(maker).getByTestId('privacy-maker-app'), 'bookings~north');
    expect(snippet()).toContain('<a data-adminium-app="bookings~north" data-path="/reviews" data-mode="button" data-label="North" href="https://crm.meridian.example/apps/bookings/north/customer/reviews">North</a>');
    expect(within(maker).queryByRole('radio', { name: /Inline/ })).toBeNull();
    expect(within(maker).queryByTestId('privacy-maker-choice')).toBeNull();
  });

  it('says plainly that a website is not on the list, adds it with one press, and shows nothing until then', async () => {
    asSuperAdmin();
    embedApps = [BOOKINGS];
    const { calls } = await renderAt('/studio/privacy?tab=websites');
    const maker = await screen.findByTestId('privacy-maker');
    // The app's own code runs only once somebody asks for it.
    expect(within(maker).queryByTitle('Preview')).toBeNull();
    await userEvent.click(within(maker).getByTestId('privacy-maker-show'));
    expect(within(maker).getByTitle('Preview').getAttribute('src')).toBe('/apps/bookings/customer/?frame=1&mode=inline');
    expect(within(maker).getByTitle('Preview').getAttribute('sandbox')).toBe('allow-scripts allow-same-origin');
    await userEvent.type(within(maker).getByTestId('privacy-maker-site'), 'https://lumen.example');
    expect(await within(maker).findByTestId('privacy-maker-blocked')).toBeDefined();
    expect(within(maker).queryByTitle('Preview')).toBeNull();
    await userEvent.click(within(maker).getByRole('button', { name: 'Add https://lumen.example' }));
    await waitFor(() => expect(calls.find((call) => call.url === '/api/v1/privacy/websites' && call.method === 'POST')?.body).toEqual({ lines: ['https://lumen.example'] }));
    await waitFor(() => expect(within(maker).queryByTestId('privacy-maker-blocked')).toBeNull());
    expect(within(maker).getByTitle('Preview')).toBeDefined();
  });

  it('words a website it cannot take, and shows nothing for it', async () => {
    asSuperAdmin();
    embedApps = [BOOKINGS];
    await renderAt('/studio/privacy?tab=websites');
    const maker = await screen.findByTestId('privacy-maker');
    await userEvent.type(within(maker).getByTestId('privacy-maker-site'), 'http://lumen.example');
    expect((await within(maker).findByTestId('privacy-maker-site-error')).textContent).toBe('Use https://');
    expect(within(maker).getByTestId('privacy-maker-blocked')).toBeDefined();
    expect(within(maker).queryByTestId('privacy-maker-add')).toBeNull();
  });

  it('previews a button as a press that opens the screen over a scrim', async () => {
    asSuperAdmin();
    embedApps = [BOOKINGS];
    await renderAt('/studio/privacy?tab=websites');
    const maker = await screen.findByTestId('privacy-maker');
    await userEvent.click(within(maker).getByRole('radio', { name: /Button/ }));
    expect(within(maker).queryByTitle('Preview')).toBeNull();
    await userEvent.click(within(maker).getByTestId('privacy-maker-launcher'));
    expect(within(maker).getByTitle('Preview')).toBeDefined();
    await userEvent.click(within(maker).getByTestId('privacy-maker-close'));
    expect(within(maker).queryByTitle('Preview')).toBeNull();
  });

  it('copies the snippet', async () => {
    asSuperAdmin();
    embedApps = [BOOKINGS];
    const writeText = vi.fn(async () => undefined);
    await renderAt('/studio/privacy?tab=websites');
    const maker = await screen.findByTestId('privacy-maker');
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await userEvent.click(within(maker).getByRole('button', { name: 'Copy the snippet' }));
    expect(writeText).toHaveBeenCalledWith(within(maker).getByTestId('privacy-maker-snippet').textContent);
    expect(await within(maker).findByText('Copied')).toBeDefined();
  });
});

describe('tracking', () => {
  it('opens from the old "Visitor counting" address, and the address then says Tracking', async () => {
    asSuperAdmin();
    const { router } = await renderAt('/studio/privacy?tab=counting');
    expect((await screen.findByRole('tab', { name: 'Tracking' })).getAttribute('aria-selected')).toBe('true');
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'tracking' }));
    expect(await screen.findByTestId('tracking-tab')).toBeDefined();
  });
});

describe('how long the counts are kept', () => {
  it('points each counting row to Tracking › Keeping, the one place it is set, with no Save', async () => {
    asSuperAdmin();
    keepingRows = [
      { key: 'consent-history', fixed: true, keptFor: 'until-erased', options: [] },
      { key: 'view-counts', fixed: false, keptFor: 13, options: [3, 6, 12, 13, 24, 36] },
      { key: 'visitor-pages', fixed: false, keptFor: 6, options: [3, 6, 12, 13, 24, 36] },
    ];
    const { router } = await renderAt('/studio/privacy?tab=keeping');
    const table = await screen.findByTestId('privacy-keeping');
    expect(within(table).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['Consent history', 'View counts', 'Pages a visitor saw']);
    expect(within(table).getAllByText('Set per measure in Tracking › Keeping')).toHaveLength(2);
    expect(within(table).queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    await userEvent.click(screen.getByTestId('privacy-keeping-view-counts'));
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'tracking', part: 'keeping' }));
    expect(await screen.findByTestId('tracking-keeping')).toBeDefined();
  });
});
