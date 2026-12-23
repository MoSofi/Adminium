// SPDX-License-Identifier: MIT
/** A record's status page, for staff: the link copied, or shown where the browser refuses the clipboard; a new one and an ended one asked about first; who was handed it. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse } from '../test/fixtures.js';
import { StatusPagesCard } from '../studio/apps/StatusPagesCard.js';
import StatusLinkPanel from './StatusLinkPanel.js';

const LINK = `https://bikes.example/x/status#${'a'.repeat(32)}`;
const record = { connection: 'c1', table: 'main.repairs', row: '7' };
const page = { owner: 'workshop', page: 'repair', title: 'Your repair' };
/** When the link ends, as the server says; null for somebody who may not read the day. */
let endsAt: string | null = '2027-11-04T10:00:00.000Z';
/** Whether the last link stopped with the person the row was. */
let moved = false;
let calls: { method: string; url: string; body: unknown }[];
let clipboard: ReturnType<typeof vi.fn>;
let restore: () => void;

beforeAll(() => {
  restore = installTestI18n();
});
afterAll(() => restore());
beforeEach(() => {
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: init?.body === undefined || init.body === null ? null : JSON.parse(String(init.body)) });
      if (url.includes('/copies')) return Promise.resolve(jsonResponse(200, moved ? { data: [], moved } : { data: [{ user: 'u1', name: 'Ivy Sandoval', at: '2026-11-04T10:00:00.000Z' }], moved }));
      if (url.endsWith('/end')) return Promise.resolve(jsonResponse(200, { data: { ended: true } }));
      return Promise.resolve(jsonResponse(200, { data: { link: LINK, endsAt } }));
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function draw(canChange = true) {
  const user = userEvent.setup();
  clipboard = vi.fn(async () => undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: clipboard }, configurable: true });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <StatusLinkPanel record={record} pages={[page]} canChange={canChange} />
    </QueryClientProvider>,
  );
  return user;
}
const posts = () => calls.filter((call) => call.method === 'POST');

describe('a record\'s status page', () => {
  it('copies the link of this row on this page, says how long it works and who was handed it', async () => {
    const user = draw();
    await user.click(await screen.findByRole('button', { name: 'Copy link' }));
    await screen.findByText('Copied. The link works until Nov 4, 2027 at the latest.');
    expect(clipboard).toHaveBeenCalledWith(LINK);
    expect(posts()).toEqual([{ method: 'POST', url: '/api/v1/status-links', body: { ...record, owner: 'workshop', page: 'repair' } }]);
    expect((await screen.findByTestId('status-link-copies')).textContent).toBe('Copied by Ivy Sandoval (Nov 4, 2026)');
  });

  it('shows the link where the browser refuses the clipboard', async () => {
    const user = draw();
    clipboard.mockRejectedValue(new Error('refused'));
    await user.click(await screen.findByRole('button', { name: 'Copy link' }));
    expect(((await screen.findByRole('textbox', { name: 'Private link' })) as HTMLInputElement).value).toBe(LINK);
  });

  it('says when the last link stopped because the record is somebody else\'s now', async () => {
    moved = true;
    draw();
    expect((await screen.findByTestId('status-link-moved')).textContent).toMatch(/has stopped, because this record now belongs to somebody else/);
    expect(screen.queryByTestId('status-link-copies')).toBeNull();
    moved = false;
  });

  it('names no end to somebody who may not read the day', async () => {
    endsAt = null;
    const user = draw();
    await user.click(await screen.findByRole('button', { name: 'Copy link' }));
    expect(await screen.findByText('Copied.')).toBeTruthy();
    endsAt = '2027-11-04T10:00:00.000Z';
  });

  it('asks before a new link and before an ended one', async () => {
    const user = draw();
    await user.click(await screen.findByRole('button', { name: 'New link…' }));
    expect(posts()).toEqual([]);
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Make a new link' }));
    await waitFor(() => expect(posts().map((call) => call.url)).toEqual(['/api/v1/status-links/renew']));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(screen.getByRole('button', { name: 'End link…' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'End the link' }));
    await screen.findByText(/The link has ended/);
    expect(posts().map((call) => call.url)).toEqual(['/api/v1/status-links/renew', '/api/v1/status-links/end']);
  });

  it('offers a reader who may not change the row the link alone', async () => {
    draw(false);
    await screen.findByRole('button', { name: 'Copy link' });
    expect(screen.queryByRole('button', { name: 'New link…' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'End link…' })).toBeNull();
  });
});

describe('the install check', () => {
  it('names what a status page shows of people, and says nothing when it shows none', () => {
    const { container, rerender } = render(<StatusPagesCard pages={[]} />);
    expect(container.textContent).toBe('');
    rerender(<StatusPagesCard pages={[{ page: 'repair', title: { 'en-US': 'Your repair', 'de-DE': 'Ihre Reparatur' }, shows: [{ label: { 'en-US': 'Name' }, column: 'jobs.rider' }, { label: { 'en-US': 'Address' }, column: 'jobs.address' }] }]} />);
    expect(screen.getByTestId('personal-status-pages').textContent).toContain('Your repair: Name (jobs.rider) and Address (jobs.address)');
  });
});
