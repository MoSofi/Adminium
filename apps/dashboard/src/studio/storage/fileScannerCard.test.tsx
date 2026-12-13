// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → Storage → File scanning. The transport is stubbed at `fetch`, so
 * what is proved is what goes on the wire:
 *
 *  1. none set up says so; a socket is set up with its timeout, and the PUT
 *     carries exactly the setting typed;
 *  2. Test on a draft sends the draft, and the answer is drawn: works, answers
 *     but finds nothing, does not answer (with why);
 *  3. a saved one shows where it listens, its version, and a warning while
 *     files are being kept unscanned;
 *  4. under a strict network no socket is offered, and on a trial nothing can
 *     be set up;
 *  5. the files the rescan passed over are counted and named, and a save
 *     where nothing answered as clamd says so in the reader's words.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse } from '../../test/fixtures.js';

import { FileScannerCard } from './FileScannerCard.js';
import { settingFromDraft, timeoutFromDraft, type ScannerCheck, type ScannerHealth, type ScannerView } from './scannerApi.js';

const VERSION = 'ClamAV 1.4.1/27500/Fri Dec 11 09:21:03 2026';

function view(over: Partial<ScannerView> = {}): ScannerView {
  return { setting: null, timeoutSeconds: 30, allowed: true, socketAllowed: true, health: { state: 'off', version: null, reason: null, checkedAt: null }, toldAt: null, unscannable: { count: 0, files: [] }, ...over };
}

interface Call {
  method: string;
  url: string;
  body: unknown;
}

function renderCard(shown: ScannerView, check: ScannerCheck = { ok: true, version: VERSION, detects: true, reason: null }, live?: Promise<ScannerHealth>, saveRefused = false) {
  const calls: Call[] = [];
  let current = shown;
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as unknown);
      calls.push({ method, url, body });
      if (url === '/api/v1/storage/scanner/test') return Promise.resolve(jsonResponse(200, { data: check }));
      if (url === '/api/v1/storage/scanner/health') return (live ?? Promise.resolve(current.health ?? { state: 'off', version: null, reason: null, checkedAt: null })).then((data) => jsonResponse(200, { data }));
      if (url === '/api/v1/storage/scanner' && method === 'PUT' && saveRefused) {
        return Promise.resolve(jsonResponse(422, { error: { code: 'VALIDATION_FAILED', message: 'Nothing answering as ClamAV’s clamd was found there.', details: { path: 'setting', reason: 'unreachable' } } }));
      }
      if (url === '/api/v1/storage/scanner' && method === 'PUT') {
        const sent = body as { setting: ScannerView['setting']; timeoutSeconds: number };
        current = view({ setting: sent.setting, timeoutSeconds: sent.timeoutSeconds, health: { state: 'ok', version: VERSION, reason: null, checkedAt: 1 } });
      }
      if (url === '/api/v1/storage/scanner' && method === 'DELETE') current = view();
      if (url === '/api/v1/storage/scanner') return Promise.resolve(jsonResponse(200, { data: current }));
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'nope' } }));
    }),
  );
  render(
    <QueryClientProvider client={createQueryClient()}>
      <FileScannerCard />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), calls };
}

describe('the File scanning card', () => {
  beforeAll(installTestI18n);
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sets up a socket, with its timeout, and sends exactly that', async () => {
    const { user, calls } = renderCard(view());
    expect((await screen.findByTestId('studio-storage-scanner-state')).textContent).toContain('Not set up');
    await user.click(screen.getByTestId('studio-storage-scanner-edit'));
    const save = screen.getByTestId('studio-storage-scanner-save');
    expect((save as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByTestId('studio-storage-scanner-path'), '/run/clamav/clamd.ctl');
    await user.clear(screen.getByTestId('studio-storage-scanner-timeout'));
    await user.type(screen.getByTestId('studio-storage-scanner-timeout'), '45');
    await user.click(save);
    await waitFor(() => expect((screen.getByTestId('studio-storage-scanner-state')).textContent).toContain('Answering'));
    expect(calls.find((call) => call.method === 'PUT')?.body).toEqual({ setting: { via: 'socket', path: '/run/clamav/clamd.ctl' }, timeoutSeconds: 45 });
    expect((screen.getByTestId('studio-storage-scanner-where')).textContent).toContain(`/run/clamav/clamd.ctl · ${VERSION}`);
  });

  it('tests a draft before it is saved, and says it works', async () => {
    const { user, calls } = renderCard(view());
    await user.click(await screen.findByTestId('studio-storage-scanner-edit'));
    await user.selectOptions(screen.getByTestId('studio-storage-scanner-via'), 'host');
    await user.type(screen.getByTestId('studio-storage-scanner-host'), 'clamav.internal');
    await user.click(screen.getByTestId('studio-storage-scanner-test-draft'));
    expect((await screen.findByTestId('studio-storage-scanner-check')).textContent).toContain('found the standard test file');
    expect(calls.find((call) => call.url.endsWith('/test'))?.body).toEqual({ setting: { via: 'host', host: 'clamav.internal', port: 3310 } });
  });

  it('tells a scanner that answers and finds nothing from one that does not answer', async () => {
    const saved = view({ setting: { via: 'host', host: 'clamav.internal', port: 3310 }, health: { state: 'down', version: null, reason: 'refused', checkedAt: 1 } });
    const missed = renderCard(saved, { ok: false, version: VERSION, detects: false, reason: null });
    await missed.user.click(await screen.findByTestId('studio-storage-scanner-test'));
    expect((await screen.findByTestId('studio-storage-scanner-check')).textContent).toContain('It answers, but found nothing');
    expect(missed.calls.find((call) => call.url.endsWith('/test'))?.body).toEqual({});
    expect((screen.getByTestId('studio-storage-scanner-where')).textContent).toContain('Nothing is listening there');
  });

  it('warns while files are being kept unscanned', async () => {
    renderCard(view({ setting: { via: 'socket', path: '/run/clamav/clamd.ctl' }, health: { state: 'down', version: null, reason: 'no-socket', checkedAt: 1 }, toldAt: Date.UTC(2026, 11, 13, 9, 30) }));
    expect((await screen.findByTestId('studio-storage-scanner-unscanned')).textContent).toContain('Files are being kept without a scan');
    expect((screen.getByTestId('studio-storage-scanner-state')).textContent).toContain('Not answering');
  });

  it('counts and names the files the rescan passed over', async () => {
    const files = [
      { id: 'fil_2', name: 'site-photos.zip', createdAt: 2 },
      { id: 'fil_1', name: 'invoice-2207.pdf', createdAt: 1 },
    ];
    renderCard(view({ setting: { via: 'socket', path: '/run/clamav/clamd.ctl' }, health: { state: 'ok', version: VERSION, reason: null, checkedAt: 1 }, unscannable: { count: 2, files } }));
    const alert = await screen.findByTestId('studio-storage-scanner-skipped');
    expect(alert.textContent).toContain('2 files could not be scanned');
    expect(alert.textContent).toContain('site-photos.zip and invoice-2207.pdf');
  });

  it('says a draft that did not answer as clamd the same way, saved or tested', async () => {
    const { user } = renderCard(view(), { ok: false, version: null, detects: null, reason: 'unreachable' }, undefined, true);
    await user.click(await screen.findByTestId('studio-storage-scanner-edit'));
    await user.type(screen.getByTestId('studio-storage-scanner-path'), '/run/clamav/clamd.ctl');
    await user.click(screen.getByTestId('studio-storage-scanner-test-draft'));
    expect((await screen.findByTestId('studio-storage-scanner-check')).textContent).toContain('Nothing answering as clamd was found there');
    await user.click(screen.getByTestId('studio-storage-scanner-save'));
    expect((await screen.findByTestId('studio-storage-scanner-error')).textContent).toContain('Nothing answering as clamd was found there');
  });

  it('is drawn at once while its health is still being asked, and fills it in when the answer comes', async () => {
    let answer!: (health: ScannerHealth) => void;
    const slow = new Promise<ScannerHealth>((resolve) => (answer = resolve));
    renderCard(view({ setting: { via: 'host', host: 'clamav.internal', port: 3310 }, health: null }), undefined, slow);
    // The card and its buttons are there before the host has answered.
    expect((await screen.findByTestId('studio-storage-scanner-state')).textContent).toContain('Checking…');
    expect((screen.getByTestId('studio-storage-scanner-where')).textContent).toContain('clamav.internal:3310');
    expect((screen.getByTestId('studio-storage-scanner-test') as HTMLButtonElement).disabled).toBe(false);
    answer({ state: 'down', version: null, reason: 'timeout', checkedAt: 2 });
    await waitFor(() => expect((screen.getByTestId('studio-storage-scanner-state')).textContent).toContain('Not answering'));
    expect((screen.getByTestId('studio-storage-scanner-where')).textContent).toContain('It did not answer in time.');
  });

  it('shows the last answer kept until the live one comes', async () => {
    const slow = new Promise<ScannerHealth>(() => undefined);
    renderCard(view({ setting: { via: 'socket', path: '/run/clamav/clamd.ctl' }, health: { state: 'ok', version: VERSION, reason: null, checkedAt: 1 } }), undefined, slow);
    expect((await screen.findByTestId('studio-storage-scanner-state')).textContent).toContain('Answering');
    expect((screen.getByTestId('studio-storage-scanner-where')).textContent).toContain(VERSION);
  });

  it('offers no socket under a strict network, and nothing to set up on a trial', async () => {
    const strict = renderCard(view({ socketAllowed: false }));
    await strict.user.click(await screen.findByTestId('studio-storage-scanner-edit'));
    expect(screen.queryByTestId('studio-storage-scanner-path')).toBeNull();
    expect(screen.getByTestId('studio-storage-scanner-host')).not.toBeNull();
  });

  it('on a trial: the switch is the operator’s', async () => {
    renderCard(view({ allowed: false }));
    expect((await screen.findByTestId('studio-storage-scanner-edit') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('off-by-operator-note')).textContent).toContain('switched the malware scanner off');
  });

  it('reads a draft only as what the server takes', () => {
    const draft = { via: 'socket' as const, path: 'clamd.ctl', host: '', port: '3310', timeoutSeconds: '30' };
    expect(settingFromDraft(draft)).toBeNull();
    expect(settingFromDraft({ ...draft, via: 'host', host: 'clamav.internal', port: '70000' })).toBeNull();
    expect(timeoutFromDraft({ ...draft, timeoutSeconds: '4' })).toBeNull();
    expect(timeoutFromDraft({ ...draft, timeoutSeconds: '300' })).toBe(300);
  });
});
