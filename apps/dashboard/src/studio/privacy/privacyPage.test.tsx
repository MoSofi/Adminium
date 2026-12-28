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
 *  - A person's data: one field for an address or a number; one list of
 *    people with tick boxes answers it, each with their name, their lists
 *    and the counts of what hangs on them; the only one there is comes
 *    ticked, a "maybe" and a child never do; a download is one .zip for each
 *    ticked person and an erasure takes the ticked alone; nothing found says
 *    which forms of a number were looked for; the erase dialog names them,
 *    shows the server's What goes / What stays / Left, keeps "Erase for good"
 *    off until what it asks for is typed again, and ends on "Erased" with
 *    what was kept and who came since; a 409 never repeats the address;
 *    neither address nor number ever rides a URL;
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
import type { EmbedApp, EraseResult, KeepingRow, ListedWebsite, PeopleErasePreview, PersonLine, PrivacyExport, PrivacyNotice, PublicReach, TextsLeft } from './privacyApi.js';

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
/** The people an address or a number may mean, and how many more there are. */
let people: PersonLine[] = [];
let more = 0;
/** What an erasure's preview asks to be typed, and whom it names. */
let previewAsks: Partial<PeopleErasePreview> = {};
/** An erasure about it was cut short. */
let foundUnfinished = false;
let reach: PublicReach;
/** The rows with texts that may be left from people removed earlier. */
let textsLeft: TextsLeft = { looking: false, total: 0, more: 0, rows: [] };
let websites: ListedWebsite[];
let embedApps: EmbedApp[] = [];
/** What the next add answers instead of adding (the server found the list changed). */
let addRefusal: { lines: { line: string; code: string; origin: string | null }[]; tooMany: boolean } | null = null;
/** The keeping table as the server answers it; null: the fixed rows and the add-ons' (the default fixture). */
let keepingRows: KeepingRow[] | null = null;

const TESSA = { id: 'usr_tessa', name: 'Tessa Marlow' };
const JULY_2 = Date.UTC(2026, 6, 2, 12);

const line = (id: string, more: Partial<PersonLine> = {}): PersonLine => ({ id, by: 'own', maybe: false, name: null, places: [], phoneEnds: [], holds: [], ...more });

const MARTA_LINE = line('p_marta', {
  name: 'Marta Kovac',
  places: [{ app: 'sales-crm', label: 'Contacts' }],
  holds: [
    { kind: 'people', app: 'sales-crm', label: 'Contacts', count: 1 },
    { kind: 'consent', app: null, label: null, count: 4 },
    { kind: 'stop-list', app: null, label: null, count: 1 },
    { kind: 'campaign-mail', app: null, label: null, count: 3 },
    { kind: 'form-answers', app: 'forms', label: 'Answers', count: 2 },
    { kind: 'form-invitations', app: 'forms', label: null, count: 1 },
    { kind: 'form-files', app: 'forms', label: null, count: 2 },
  ],
});

const FAMILY = 'berg@family.example';
const mia = line('p_mia', { by: 'letters', name: 'Mia Berg', places: [{ app: 'club', label: 'Members' }], holds: [{ kind: 'people', app: 'club', label: 'Members', count: 1 }] });
const lea = line('p_lea', { by: 'child', name: 'Lea Berg', link: 'waiting', places: [{ app: 'club', label: 'Members' }] });

const PREVIEW: PeopleErasePreview = {
  address: MARTA,
  names: ['Marta Kovac'],
  confirm: 'address',
  found: true,
  sharedNumbers: ['+49 ••• 789'],
  running: [{ connectionId: 'con_1', table: 'members', app: 'club', label: 'Members', count: 1 }],
  desk: { openTickets: ['S-1', 'S-4'], notesToCheck: 1, mailboxCopies: [{ mailbox: 'help@lumen.example', count: 3 }] },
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
  left: [{ connectionId: 'con_1', table: 'main.r1_contacts', column: 'joined_on', rows: 1, label: 'Contacts', columnLabel: 'Joined on' }],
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
        const asked = body as { address?: string; phone?: string };
        if (asked.address === STAFF_ADDRESS) return ok({ error: { code: 'STAFF_ADDRESS', message: 'This address belongs to a member of staff here.' } }, 403);
        if (asked.phone === '12') return ok({ error: { code: 'VALIDATION_FAILED', message: 'That is not a phone number that can be read.', details: { field: 'phone' } } }, 422);
        const looked = people.length === 0 && asked.phone !== undefined ? ['+4366012345', '66012345'] : [];
        return ok({ data: { address: asked.address ?? '+44 ••• 123', found: people.length > 0, person: null, sources: [], people, more, looked, unfinished: foundUnfinished, stuck: false } });
      }
      if (url === '/api/v1/privacy/exports' && method === 'GET') return ok({ data: exportsList });
      if (url === '/api/v1/privacy/exports' && method === 'POST') {
        const made: PrivacyExport = { id: 'pex_2', status: 'ready', counts: { consent: 4 }, createdAt: Date.now(), completedAt: Date.now(), expiresAt: Date.now() + 24 * HOUR };
        exportsList = [made, ...exportsList];
        return ok({ data: { ...made, jobId: 'job_1' } }, 202);
      }
      if (url === '/api/v1/privacy/texts-left' && method === 'GET') return ok({ data: textsLeft });
      if (url === '/api/v1/privacy/texts-left') {
        const sent = (body as { rows: { key: string }[] }).rows.map((one) => one.key);
        const left = textsLeft.rows.filter((one) => !sent.includes(one.key) || one.key === '66');
        const kept = sent.filter((key) => key === '66').length;
        textsLeft = { ...textsLeft, rows: left, total: left.length };
        return ok({ data: { rows: sent.length - kept, kept } });
      }
      if (url === '/api/v1/privacy/reach') return ok({ data: reach });
      if (url === '/api/v1/privacy/app-names') return ok({ data: { names: { 'sales-crm': 'Sales CRM', forms: 'Forms' } } });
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
      if (url === '/api/v1/privacy/erase/preview') return previewHangs ? new Promise(() => undefined) : ok({ data: { ...PREVIEW, ...previewAsks } });
      if (url === '/api/v1/privacy/erase') return ok(eraseReply.body, eraseReply.status);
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
  textsLeft = { looking: false, total: 0, more: 0, rows: [] };
  notice = { businessName: 'Meridian Workplace Ltd', noticeUrl: 'https://www.meridian.example/privacy', ready: true, shownName: 'Meridian Workplace Ltd', dpoContact: null, peopleFound: [] };
  exportsList = [];
  eraseReply = { status: 200, body: { data: { counts: { 'people-crm-contacts': 1, consent: 4 }, left: [], filesFailed: 0, done: true, kept: [], since: [] } satisfies EraseResult } };
  previewHangs = false;
  people = [MARTA_LINE];
  more = 0;
  previewAsks = {};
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
eraseReply = { status: 200, body: { data: { counts: {}, left: [], filesFailed: 0, done: true, kept: [], since: [] } } };
people = [MARTA_LINE];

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
    await userEvent.type(await screen.findByLabelText('E-mail address or phone number'), MARTA);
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
    await userEvent.type(await screen.findByLabelText('E-mail address or phone number'), MARTA);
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
    await userEvent.type(await screen.findByLabelText('E-mail address or phone number'), STAFF_ADDRESS);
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
  async function findBy(typed: string, card = 'privacy-result') {
    asSuperAdmin();
    const rendered = await renderAt('/studio/privacy?tab=person');
    await userEvent.type(await screen.findByLabelText('E-mail address or phone number'), typed);
    await userEvent.click(screen.getByTestId('privacy-person-find'));
    await screen.findByTestId(card);
    return rendered;
  }
  const findMarta = () => findBy(MARTA);
  const rows = () => screen.getAllByTestId('privacy-person');
  const tick = (row: HTMLElement) => within(row).getByRole('checkbox');
  const on = () => rows().map((row) => tick(row).getAttribute('aria-checked'));
  const off = (id: string) => (screen.getByTestId(id) as HTMLButtonElement).disabled;
  const asked = (calls: Call[], path: string) => calls.filter((call) => call.method === 'POST' && call.url === `/api/v1/privacy/${path}`).map((call) => call.body);

  it('says of what may be somebody else’s that it is to be looked at, and names it', async () => {
    people = [line('p_marta', { name: 'Marta Kovac', holds: [{ kind: 'documents', app: null, label: null, count: 1 }, { kind: 'documents', app: null, label: null, count: 2, unsure: true, names: ['Q-5', 'INV-3'] }] })];
    await findMarta();
    const [hers, unsure] = within(rows()[0]!).getAllByTestId('privacy-source');
    expect(within(hers!).queryByTestId('privacy-source-unsure')).toBeNull();
    expect(within(unsure!).getByTestId('privacy-source-unsure').textContent!.replace(/[\u2068\u2069]/g, '')).toBe('May be somebody else’s: look at them. They are in no download. Q-5, INV-3');
  });

  it('names the person with their lists and what hangs on them, and has the only one ticked', async () => {
    const { calls } = await findMarta();
    const [row] = rows();
    expect(tick(row!)).toBe(within(row!).getByLabelText('Marta Kovac'));
    expect([on(), off('privacy-download'), off('privacy-erase')]).toEqual([['true'], false, false]);
    expect(row!.textContent).toContain('Contacts — Sales CRM');
    expect(within(row!).getAllByTestId('privacy-source').map((one) => one.textContent)).toEqual(['Contacts — Sales CRM1 row', 'Consent history4 entries', 'Do-not-email listyesOpen', 'Campaign e-mails3', 'Answers — Forms2 answers', 'Survey invitations1 invitation', 'Files sent with form answers2 files']);
    expect(asked(calls, 'find')).toEqual([{ address: MARTA }]);
    await userEvent.click(tick(row!));
    expect([off('privacy-download'), off('privacy-erase'), screen.getByText('Tick who is meant first.') !== null]).toEqual([true, true, true]);
  });

  it('says nothing was found for an address with nothing kept, and for a number in which form it looked', async () => {
    people = [];
    await findBy('tomas.reidy@nordwind.example', 'privacy-none');
    expect(screen.getByText('Nothing here for that address.')).toBeDefined();
    expect(screen.queryByTestId('privacy-looked')).toBeNull();
    expect(screen.getByText('Check the spelling, or try another address this person used.')).toBeDefined();
    const field = screen.getByLabelText('E-mail address or phone number');
    await userEvent.clear(field);
    await userEvent.type(field, '0660 12345{Enter}');
    expect((await screen.findByTestId('privacy-looked')).textContent?.replace(/[\u2066\u2069]/g, '')).toBe('Looked for +4366012345, 66012345, however it was written.');
    expect(screen.getByText('Nothing here for that number.')).toBeDefined();
  });

  it('"Download everything" asks for the .zip, and the ready one links to its id alone', async () => {
    const { calls } = await findMarta();
    await userEvent.click(screen.getByTestId('privacy-download'));
    const link = await screen.findByTestId('privacy-download-get');
    expect(asked(calls, 'exports')).toEqual([{ address: MARTA, people: ['p_marta'] }]);
    expect(link.getAttribute('href')).toBe('/api/v1/privacy/exports/pex_2/download');
    expect(screen.getByTestId('privacy-download-status').textContent).toBe('Ready');
  });

  it('ticks the only named person, and never what carries no name: it says how much there is and how its numbers end', async () => {
    people = [line('p_marta', { name: 'Marta Kovac', places: [{ app: 'shop', label: 'Customers' }] }), line('p_rest', { by: 'address', phoneEnds: ['099', '180'], places: [{ app: 'club', label: 'Members' }], holds: [{ kind: 'people', app: 'club', label: 'Members', count: 2 }] })];
    const { calls } = await findBy(FAMILY);
    const user = userEvent.setup();
    expect(on()).toEqual(['true', 'false']);
    expect(rows()[1]!.textContent!.replace(/[\u2066\u2069]/g, '')).toBe('No name on itIt may be anyone’s here · Phone numbers ending in 099, 180 · Members — clubMembers — club2 rows');
    await user.click(screen.getByTestId('privacy-download'));
    await waitFor(() => expect(asked(calls, 'exports')).toEqual([{ address: FAMILY, people: ['p_marta'] }]));
  });

  it('…nor beside a named child', async () => {
    people = [line('p_rest', { by: 'address' }), lea];
    await findBy(FAMILY);
    expect(on()).toEqual(['false', 'false']);
  });

  it('names everybody an address may mean and ticks nobody; takes the ticked alone, a file for each', async () => {
    people = [line('p_shop', { name: 'The Bergs', places: [{ app: 'shop', label: 'Customers' }] }), mia, lea, line('p_rest', { by: 'address', holds: [{ kind: 'consent', app: null, label: null, count: 1 }] })];
    more = 2;
    previewAsks = { names: ['Mia Berg', 'Lea Berg'] };
    const { calls } = await findBy(FAMILY);
    const user = userEvent.setup();
    expect([on(), off('privacy-download'), off('privacy-erase')]).toEqual([['false', 'false', 'false', 'false'], true, true]);
    expect(rows().map((row) => row.textContent)).toEqual([
      'The BergsCustomers — shop',
      'Mia BergGets letters at this address · Members — clubMembers — club1 row',
      'Lea BergA child with no address · Not confirmed yet · Members — club',
      'No name on itIt may be anyone’s hereConsent history1 entry',
    ]);
    expect(screen.getByTestId('privacy-more').textContent).toBe('2 more are not shown. Search by the address of the one you mean.');
    await user.click(tick(rows()[1]!));
    await user.click(tick(rows()[2]!));
    expect(screen.getByText('2 .zip files, one for each person')).toBeDefined();
    await user.click(screen.getByTestId('privacy-download'));
    await waitFor(() => expect(asked(calls, 'exports')).toEqual([{ address: FAMILY, people: ['p_mia'] }, { address: FAMILY, people: ['p_lea'] }]));
    await user.click(screen.getByTestId('privacy-erase'));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('Mia Berg, Lea Berg');
    expect(within(dialog).getByRole('heading', { name: 'Erase everything about these 2 people?' })).toBeDefined();
    await user.type(within(dialog).getByLabelText('Type the address to confirm'), FAMILY);
    await user.click(within(dialog).getByTestId('erase-for-good'));
    await screen.findByTestId('privacy-erased');
    expect([asked(calls, 'erase/preview'), asked(calls, 'erase')]).toEqual([[{ address: FAMILY, people: ['p_mia', 'p_lea'] }], [{ address: FAMILY, people: ['p_mia', 'p_lea'], confirm: FAMILY }]]);
  });

  it('asks for the name of the one ticked among several, and not the address they share', async () => {
    people = [mia, lea];
    previewAsks = { names: ['Mia Berg'], confirm: 'name' };
    // One who only gets letters there, and a child of somebody: the child is never ticked by itself.
    const { calls } = await findBy(FAMILY);
    expect(on()).toEqual(['true', 'false']);
    await userEvent.click(screen.getByTestId('privacy-erase'));
    const dialog = await screen.findByRole('dialog');
    const confirm = await within(dialog).findByLabelText('Type the name to confirm');
    const erase = within(dialog).getByTestId('erase-for-good') as HTMLButtonElement;
    await userEvent.type(confirm, FAMILY);
    expect(erase.disabled).toBe(true);
    await userEvent.clear(confirm);
    await userEvent.type(confirm, 'mia berg');
    expect(erase.disabled).toBe(false);
    await userEvent.click(erase);
    await screen.findByTestId('privacy-erased');
    expect(asked(calls, 'erase')).toEqual([{ address: FAMILY, people: ['p_mia'], confirm: 'mia berg' }]);
  });

  it('says that the people changed since they were listed, and erases nobody', async () => {
    eraseReply = { status: 409, body: { error: { code: 'CONFLICT', message: 'x', details: { reason: 'people-changed' } } } };
    await findMarta();
    await userEvent.click(screen.getByTestId('privacy-erase'));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByTestId('erase-goes');
    await userEvent.type(within(dialog).getByTestId('erase-confirm'), MARTA);
    await userEvent.click(within(dialog).getByTestId('erase-for-good'));
    expect(await within(dialog).findByText('What is known of these people has changed. Search again.')).toBeDefined();
    expect(screen.queryByTestId('privacy-erased')).toBeNull();
  });

  it('says that an erasure was cut short, never that nothing is there, and finishes it: what was kept, and who came since', async () => {
    foundUnfinished = true;
    people = [];
    eraseReply = {
      status: 200,
      body: { data: { counts: {}, left: [], filesFailed: 0, done: false, kept: [{ kind: 'held-values', reason: 'live-balance', count: 2, keptDays: null, forever: false, label: 'Cards' }], since: [{ name: 'Noa Lind', app: 'club', label: 'Members' }] } satisfies EraseResult },
    };
    const { calls } = await findBy('gone@family.example', 'privacy-unfinished');
    expect(screen.getByTestId('privacy-unfinished').textContent).toContain('An erasure here was cut short');
    expect(screen.queryByTestId('privacy-none')).toBeNull();
    await userEvent.click(screen.getByTestId('privacy-finish'));
    // Still a little left: never called done.
    expect((await screen.findByTestId('privacy-erased')).textContent).toContain('Erased, but for a little that is still left.');
    expect(screen.getByTestId('privacy-since').textContent).toBe('Came to this address since, and was not touched: Noa Lind (Members — club).');
    expect(screen.getByTestId('privacy-kept').textContent).toContain('2 packs, gift cards or credits in Cards still with a balance');
    expect(asked(calls, 'erase')).toEqual([{ address: 'gone@family.example', confirm: 'gone@family.example', finish: true }]);
  });

  it('finds people by a number in the same field: a "maybe" is never ticked by itself', async () => {
    people = [line('p_ole', { name: 'Ole Berg', maybe: true, places: [{ app: 'hotel', label: 'Guests' }] })];
    previewAsks = { address: '+44 ••• 123', names: ['Ole Berg'], confirm: 'phone' };
    const { calls, router } = await findBy('07700 900123');
    expect(on()).toEqual(['false']);
    expect(rows()[0]!.textContent).toBe('Ole BergMaybeThe number is written without its country: it may be another one · Guests — hotel');
    await userEvent.click(tick(rows()[0]!));
    await userEvent.click(screen.getByTestId('privacy-erase'));
    const dialog = await screen.findByRole('dialog');
    const confirm = await within(dialog).findByLabelText('Type the number to confirm');
    const erase = within(dialog).getByTestId('erase-for-good') as HTMLButtonElement;
    await userEvent.type(confirm, '07700 90012');
    expect(erase.disabled).toBe(true);
    // The same digits, written another way.
    await userEvent.clear(confirm);
    await userEvent.type(confirm, '07700900123');
    expect(erase.disabled).toBe(false);
    await userEvent.click(erase);
    await screen.findByTestId('privacy-erased');
    expect([asked(calls, 'find'), asked(calls, 'erase')]).toEqual([[{ phone: '07700 900123' }], [{ phone: '07700 900123', people: ['p_ole'], confirm: '07700900123' }]]);
    // The number goes in bodies alone.
    expect(calls.filter((call) => call.url.includes('7700'))).toHaveLength(0);
    expect(router.state.location.href).not.toContain('7700');
  });

  it('says plainly when a number can’t be read', async () => {
    asSuperAdmin();
    await renderAt('/studio/privacy?tab=person');
    await userEvent.type(await screen.findByLabelText('E-mail address or phone number'), '12');
    await userEvent.click(screen.getByTestId('privacy-person-find'));
    expect(await screen.findByText('That isn’t a phone number that can be read. Write it with its country code.')).toBeDefined();
    expect(screen.queryByTestId('privacy-result')).toBeNull();
  });

  it('a refused number confirm says so without repeating the number', async () => {
    eraseReply = { status: 409, body: { error: { code: 'CONFLICT', message: 'x', details: { reason: 'confirm-mismatch' } } } };
    previewAsks = { confirm: 'phone' };
    await findBy('+44 7700 900123');
    await userEvent.click(screen.getByTestId('privacy-erase'));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(await within(dialog).findByLabelText('Type the number to confirm'), '+44 7700 900123');
    await userEvent.click(within(dialog).getByTestId('erase-for-good'));
    expect((await within(dialog).findByText('That isn’t the same number. Type it again.')).textContent).not.toContain('7700');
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
    expect(within(dialog).getByTestId('erase-left').textContent).toContain('Contacts: Joined on');
    expect(dialog.textContent).not.toContain('r1_contacts');
    // A number of theirs another person's row holds: said, masked.
    expect(within(dialog).getByTestId('erase-shared-numbers').textContent).toContain('+49 ••• 789');
    // What an erasure does not end, and what is left at the help desk, before anything is typed.
    expect(within(dialog).getByTestId('erase-running').textContent).toContain('Members (1). An erasure ends none of it');
    const desk = within(within(dialog).getByTestId('erase-desk')).getAllByRole('listitem').map((one) => one.textContent);
    expect(desk).toEqual([
      '2 requests of theirs are still open: S-1, S-4. Afterwards there is no address left to answer to.',
      '3 e-mails of theirs stay in the mailbox help@lumen.example. Adminium deletes nothing there: do it yourself.',
      '1 internal note on their requests may name them. Read through and take out what is theirs.',
    ]);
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
    expect(calls.find((call) => call.url === '/api/v1/privacy/erase')!.body).toEqual({ address: MARTA, people: ['p_marta'], confirm: 'marta.kovac@cobaltlegal.examplE' });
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

describe('texts that may be left from removed people', () => {
  const left = (key: string, text: string, after: string | null = null) => ({ connectionId: 'con_1', database: 'Shop', table: 'public.clients', tableLabel: 'Clients', key, addOn: null as string | null, whole: false, texts: [{ column: 'full_name', label: 'Full name', text, after }] });

  it('is not there while there is nothing to decide', async () => {
    asSuperAdmin();
    const { calls } = await renderAt('/studio/privacy?tab=person');
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/privacy/texts-left')).toBe(true));
    expect(screen.queryByTestId('texts-left')).toBeNull();
  });

  it('shows each text, and empties the chosen ones only after a warning that it can’t be undone', async () => {
    asSuperAdmin();
    textsLeft = { looking: false, total: 3, more: 0, rows: [left('1', 'Acme Ltd'), left('2', 'Mon Marta', 'Mon'), left('66', 'On hold')] };
    const { calls } = await renderAt('/studio/privacy?tab=person');
    const card = await screen.findByTestId('texts-left');
    expect(within(card).getAllByTestId('texts-left-row').map((row) => row.textContent)).toEqual(['Clients, row 1Full name: Acme Ltd (would be empty)', 'Clients, row 2Full name: Mon Marta (would be “Mon”)', 'Clients, row 66Full name: On hold (would be empty)']);
    const empty = within(card).getByRole<HTMLButtonElement>('button', { name: 'Empty the chosen texts…' });
    expect(empty.disabled).toBe(true);

    await userEvent.click(within(card).getByRole('checkbox', { name: 'Clients, row 2' }));
    await userEvent.click(within(card).getByRole('checkbox', { name: 'Clients, row 66' }));
    await userEvent.click(empty);
    const dialog = await screen.findByRole('dialog', { name: 'Empty the texts on 2 rows?' });
    expect(dialog.textContent).toContain('This can’t be undone.');
    expect(dialog.textContent).toContain('If one of them is a customer’s name, that name is lost.');
    expect(calls.some((call) => call.method === 'POST' && call.url === '/api/v1/privacy/texts-left')).toBe(false);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Empty them for good' }));

    expect(await screen.findByText('Texts emptied on 1 row')).toBeTruthy();
    expect(screen.getByText('1 row was left as they are: on hold, changed meanwhile, or refused by the database.')).toBeTruthy();
    expect(calls.find((call) => call.method === 'POST' && call.url === '/api/v1/privacy/texts-left')!.body).toEqual({ action: 'empty', rows: [{ connectionId: 'con_1', table: 'public.clients', key: '2' }, { connectionId: 'con_1', table: 'public.clients', key: '66' }] });
    await waitFor(() => expect(within(screen.getByTestId('texts-left')).getAllByTestId('texts-left-row')).toHaveLength(2));
  });

  it('says how many more there are than it shows, and that the next ones are looked for', async () => {
    asSuperAdmin();
    textsLeft = { looking: false, total: 3, more: 122, rows: [left('1', 'Acme Ltd')] };
    await renderAt('/studio/privacy?tab=person');
    const card = await screen.findByTestId('texts-left');
    expect(card.textContent).toContain('124 more were found. The list has no room for them yet: Adminium looks for them again once these are decided.');
    cleanup();
    // All of those are decided: the page doesn't say that it is done.
    textsLeft = { looking: false, total: 0, more: 122, rows: [] };
    await renderAt('/studio/privacy?tab=person');
    expect(within(await screen.findByTestId('texts-left')).getByRole('status').textContent).toBe('122 more were found. Adminium is looking for them again and lists them here. This can take an hour.');
    expect(screen.queryByRole('button', { name: 'Empty the chosen texts…' })).toBeNull();
  });

  it('says whose row an add-on’s is, and that one which goes whole takes its files along', async () => {
    asSuperAdmin();
    const ofVan = (key: string, tableLabel: string, whole: boolean) => ({ ...left(key, 'Lea Brandt'), table: `public.${tableLabel}`, tableLabel, addOn: 'Van kit', whole });
    textsLeft = { looking: false, total: 2, more: 0, rows: [ofVan('4', 'Stops', false), ofVan('5', 'Proofs', true)] };
    await renderAt('/studio/privacy?tab=person');
    const card = await screen.findByTestId('texts-left');
    expect(card.textContent).toContain('or what an add-on was given with an order');
    expect(within(card).getAllByTestId('texts-left-row').map((row) => row.textContent)).toEqual(['Van kit · Stops, row 4Full name: Lea Brandt (would be empty)', 'Van kit · Proofs, row 5Full name: Lea Brandt (the row would be deleted)']);
    const files = 'A row that would be deleted goes with its photos and files.';
    await userEvent.click(within(card).getByRole('checkbox', { name: 'Van kit · Stops, row 4' }));
    await userEvent.click(within(card).getByRole('button', { name: 'Empty the chosen texts…' }));
    let dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).not.toContain(files);
    await userEvent.click(within(dialog).getAllByRole('button', { name: 'Cancel' }).at(-1)!);
    await userEvent.click(within(card).getByRole('checkbox', { name: 'Van kit · Proofs, row 5' }));
    await userEvent.click(within(card).getByRole('button', { name: 'Empty the chosen texts…' }));
    dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain(files);
  });

  it('takes those that are right off the list, all shown at once', async () => {
    asSuperAdmin();
    textsLeft = { looking: false, total: 2, more: 0, rows: [left('1', 'Acme Ltd'), left('3', 'Old Smithy')] };
    const { calls } = await renderAt('/studio/privacy?tab=person');
    const card = await screen.findByTestId('texts-left');
    await userEvent.click(within(card).getByRole('checkbox', { name: 'Choose all rows shown' }));
    await userEvent.click(within(card).getByRole('button', { name: 'They are right, take them off the list' }));
    expect(await screen.findByText('2 rows taken off the list')).toBeTruthy();
    expect(calls.find((call) => call.method === 'POST' && call.url === '/api/v1/privacy/texts-left')!.body).toMatchObject({ action: 'keep' });
    await waitFor(() => expect(screen.queryByTestId('texts-left')).toBeNull());
  });
});
