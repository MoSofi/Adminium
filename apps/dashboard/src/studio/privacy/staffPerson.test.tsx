// SPDX-License-Identifier: MIT
/**
 * Privacy → "A person's data": someone with a staff account, router-mounted.
 *
 *  - Only whoever manages privacy for the whole server sees the finder; a
 *    holder of `privacy.people` alone sees no staff card and asks nothing.
 *  - Find by name: each account with where it stands; nothing found; the
 *    words typed never ride the page's address.
 *  - "Download everything" asks for the .zip by the account.
 *  - The erase dialog: while they can sign in, the account box and "Turn off
 *    account" (and, once off, the server's lists, the pseudonym and the typed
 *    confirmation by sign-in name, never the name shown); a manager who may
 *    not turn it off is told who can; every other refusal in plain words,
 *    the hold's as the neutral sentence; the done state names the pseudonym
 *    and the account is listed as erased.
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
import type { StaffErasePreview, StaffFound } from './privacyApi.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

interface Call {
  method: string;
  url: string;
  body: unknown;
}

const PSEUDONYM = 'Person 4F7C-2A91';
const NOA: StaffFound = { id: 'usr_noa', name: 'Noa Lindqvist', signInName: 'noa.lindqvist', email: null, status: 'active', erased: false };
const PREVIEW: StaffErasePreview = {
  address: '',
  found: true,
  pseudonym: PSEUDONYM,
  goes: [
    { kind: 'people', count: 1, connectionId: 'con_1', table: 'hr_employees', app: 'people', label: 'Employees' },
    { kind: 'people', count: 2, connectionId: 'con_1', table: 'hr_request_notes', app: 'people', label: 'Request notes' },
  ],
  stays: [{ kind: 'app-rows', reason: 'contract', count: 3, keptDays: null, forever: false, connectionId: 'con_1', table: 'hr_leave_days', app: 'people', label: 'Leave days' }],
  left: [],
};

let systemActions: string[];
let found: StaffFound[];
/** What the preview answers: the lists, or a refusal by its reason. */
let refusal: string | null;
let active: boolean;

function refused(reason: string): Promise<Response> {
  const status = reason === 'SELF' ? 403 : 409;
  return Promise.resolve(jsonResponse(status, { error: { code: status === 403 ? 'FORBIDDEN' : 'CONFLICT', message: 'refused', details: { reason } } }));
}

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
      if (url.startsWith('/api/v1/bootstrap')) return ok({ data: makeBootstrap({ roles: ['dpo'], nav: { groups: [] }, systemActions: systemActions as never }) });
      if (url.startsWith('/api/v1/privacy/staff?')) return ok({ data: found });
      if (url === '/api/v1/privacy/staff/erase/preview') {
        if (active) return refused('STILL_ACTIVE');
        if (refusal !== null) return refused(refusal);
        return ok({ data: PREVIEW });
      }
      if (url === '/api/v1/users/usr_noa' && method === 'PATCH') {
        active = false;
        return ok({ data: { ...NOA, status: 'suspended' } });
      }
      if (url === '/api/v1/privacy/staff/erase') {
        const typed = (body as { confirm: string }).confirm;
        if (typed.trim().toLowerCase() !== 'noa.lindqvist') return Promise.resolve(jsonResponse(409, { error: { code: 'CONFLICT', message: 'Type again', details: { reason: 'confirm-mismatch' } } }));
        return ok({ data: { counts: { 'staff-people-employees': 1 }, left: [], filesFailed: 0, pseudonym: PSEUDONYM } });
      }
      if (url === '/api/v1/privacy/staff/exports') return ok({ data: { id: 'pex_1', status: 'processing', counts: null, createdAt: Date.now(), completedAt: null, expiresAt: null, jobId: 'job_1' } }, 202);
      if (url === '/api/v1/privacy/exports') return ok({ data: [] });
      if (url === '/api/v1/privacy/texts-left') return ok({ data: { looking: false, total: 0, more: 0, rows: [] } });
      return ok({ data: [] });
    }),
  );
  return calls;
}

async function renderTab(): Promise<{ calls: Call[]; router: ReturnType<typeof createAppRouter> }> {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  const calls = stub();
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, { history: createMemoryHistory({ initialEntries: ['/studio/privacy?tab=person'] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { calls, router };
}

async function findNoa(): Promise<HTMLElement> {
  await userEvent.type(await screen.findByTestId('privacy-staff-q'), 'Noa');
  await userEvent.click(screen.getByTestId('privacy-staff-find'));
  return (await screen.findAllByTestId('privacy-staff-row'))[0]!;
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
});

function reset(): void {
  systemActions = ['privacy.manage', 'users.manage', 'audit.read'];
  found = [NOA];
  refusal = null;
  active = true;
}

describe('finding someone with a staff account', () => {
  it('is only for whoever manages privacy for the whole server', async () => {
    reset();
    systemActions = ['privacy.people'];
    const { calls } = await renderTab();
    await screen.findByTestId('privacy-person-q');
    await waitFor(() => expect(calls.some((call) => call.url.startsWith('/api/v1/privacy/exports'))).toBe(true));
    expect(screen.queryByTestId('privacy-staff')).toBeNull();
    expect(calls.some((call) => call.url.startsWith('/api/v1/privacy/staff'))).toBe(false);
  });

  it('finds them by name and says where each account stands, and nothing found says so', async () => {
    reset();
    found = [NOA, { id: 'usr_ann', name: 'Ann Erased', signInName: null, email: null, status: 'suspended', erased: true }];
    const { calls, router } = await renderTab();
    await findNoa();
    const rows = await screen.findAllByTestId('privacy-staff-row');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('noa.lindqvist')).toBeTruthy();
    expect(within(rows[0]!).getByTestId('privacy-staff-status').textContent).toBe('Can still sign in');
    expect(within(rows[1]!).getByTestId('privacy-staff-status').textContent).toBe('Erased');
    // An erased account has nothing left to download or erase.
    expect(within(rows[1]!).queryByTestId('privacy-staff-erase')).toBeNull();
    expect(calls.find((call) => call.url.startsWith('/api/v1/privacy/staff?'))?.url).toBe('/api/v1/privacy/staff?q=Noa');
    // What was typed never rides the page's address.
    expect(router.state.location.href).not.toContain('Noa');

    found = [];
    await userEvent.click(screen.getByTestId('privacy-staff-find'));
    expect((await screen.findByTestId('privacy-staff-none')).textContent).toBe('Nobody with a staff account matches that. Try their sign-in name.');
  });

  it('downloads everything of theirs by the account', async () => {
    reset();
    const { calls } = await renderTab();
    const row = await findNoa();
    await userEvent.click(within(row).getByTestId('privacy-staff-download'));
    await waitFor(() => expect(calls.some((call) => call.url === '/api/v1/privacy/staff/exports')).toBe(true));
    expect(calls.find((call) => call.url === '/api/v1/privacy/staff/exports')?.body).toEqual({ userId: 'usr_noa' });
  });
});

describe('erasing them', () => {
  it('asks for the account off first, then shows what goes and stays, the pseudonym, and confirms by sign-in name', async () => {
    reset();
    const { calls } = await renderTab();
    const row = await findNoa();
    await userEvent.click(within(row).getByTestId('privacy-staff-erase'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Erase Noa Lindqvist?')).toBeTruthy();
    expect((await within(dialog).findByTestId('staff-account')).textContent).toContain('Noa Lindqvist still has a staff account');
    expect(within(dialog).getByTestId('staff-why').textContent).toBe('Turn their account off first.');
    expect((within(dialog).getByTestId('staff-erase') as HTMLButtonElement).disabled).toBe(true);
    expect((within(dialog).getByTestId('staff-confirm') as HTMLInputElement).disabled).toBe(true);

    await userEvent.click(within(dialog).getByTestId('staff-turn-off'));
    expect(calls.find((call) => call.url === '/api/v1/users/usr_noa')?.body).toEqual({ status: 'suspended' });
    expect((await within(dialog).findByTestId('staff-account')).textContent).toContain('Staff account is off');
    const goes = await within(dialog).findByTestId('staff-goes');
    expect(goes.textContent).toContain('1 row in Employees');
    expect(goes.textContent).toContain('2 rows in Request notes');
    expect(within(dialog).getByTestId('staff-stays').textContent).toContain('3 rows in Leave days, because a contract needs them.');
    expect(within(dialog).getByTestId('staff-pseudonym').textContent).toBe(`In the activity log, Noa Lindqvist’s name becomes ${PSEUDONYM}. It is the same in every entry, so the history still adds up.`);

    // The name shown is no confirmation: two people can share one.
    const confirm = within(dialog).getByTestId('staff-confirm');
    await userEvent.type(confirm, 'Noa Lindqvist');
    expect((within(dialog).getByTestId('staff-erase') as HTMLButtonElement).disabled).toBe(true);
    expect(within(dialog).getByTestId('staff-why').textContent).toBe('Type their sign-in name to confirm.');
    await userEvent.clear(confirm);
    await userEvent.type(confirm, ' NOA.lindqvist ');
    await userEvent.click(within(dialog).getByTestId('staff-erase'));

    const done = await screen.findByTestId('privacy-staff-erased');
    expect(done.textContent).toContain(`Noa Lindqvist now reads as ${PSEUDONYM} in the activity log.`);
    expect(within(done).getByText('Open the audit log')).toBeTruthy();
    expect(calls.find((call) => call.url === '/api/v1/privacy/staff/erase')?.body).toEqual({ userId: 'usr_noa', confirm: ' NOA.lindqvist ' });
    const after = screen.getByTestId('privacy-staff-row');
    expect(within(after).getByTestId('privacy-staff-status').textContent).toBe('Erased');
    expect(within(after).getByText(PSEUDONYM)).toBeTruthy();
  });

  it('tells a manager who may not turn the account off who can, and keeps Erase off', async () => {
    reset();
    systemActions = ['privacy.manage'];
    await renderTab();
    const row = await findNoa();
    await userEvent.click(within(row).getByTestId('privacy-staff-erase'));
    const dialog = await screen.findByRole('dialog');
    expect((await within(dialog).findByTestId('staff-account')).textContent).toContain('Whoever manages people here can turn it off.');
    expect(within(dialog).queryByTestId('staff-turn-off')).toBeNull();
    expect((within(dialog).getByTestId('staff-erase') as HTMLButtonElement).disabled).toBe(true);
  });

  const REFUSALS: [string, string, string][] = [
    ['OPEN_WORK', 'Can’t erase Noa Lindqvist yet', 'Something open still names them: leave waiting for a decision, leave still to come, or a cover that hasn’t ended. Close or end it, then try again.'],
    ['RECORD_KEPT', 'Can’t erase Noa Lindqvist', 'This record can’t be deleted right now.'],
    ['SUPER_ADMIN', 'Can’t erase Noa Lindqvist', 'A Super Admin is never erased. Take the role away first, on Roles.'],
    ['SELF', 'You can’t erase yourself', 'Ask someone else who manages privacy here to do it.'],
  ];
  for (const [reason, title, body] of REFUSALS) {
    it(`says why in plain words when it is refused: ${reason}`, async () => {
      reset();
      active = false;
      refusal = reason;
      const { calls } = await renderTab();
      const row = await findNoa();
      await userEvent.click(within(row).getByTestId('privacy-staff-erase'));
      const dialog = await screen.findByRole('alertdialog');
      expect(within(dialog).getByText(title)).toBeTruthy();
      expect(within(dialog).getByText(body)).toBeTruthy();
      expect((await within(dialog).findByTestId('staff-refused')).getAttribute('data-reason')).toBe(reason);
      // A hold says nothing of the hold but the way to the holds; nothing is erased.
      expect(within(dialog).queryByTestId('staff-go-holds') !== null).toBe(reason === 'RECORD_KEPT');
      expect(calls.some((call) => call.url === '/api/v1/privacy/staff/erase')).toBe(false);
    });
  }
});
