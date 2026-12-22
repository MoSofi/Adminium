// SPDX-License-Identifier: MIT
/**
 * Setting up a second factor on `/account/security`: the code to scan is the
 * server's own drawing, shown from the reply and fetched from nowhere, beside
 * the key and the link for whoever cannot scan.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../app/query.js';
import { createAppRouter } from '../app/router.js';
import { installTestI18n } from '../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../test/fixtures.js';

class FakeWebSocket {
  readyState = 0;
  send(): void {}
  close(): void {}
}

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M4 4h1v1h-1z"/></svg>';
let qrSvg: string | null;
let asked: string[];

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => {
  restoreI18n();
});
beforeEach(() => {
  qrSvg = SVG;
  asked = [];
  vi.stubGlobal('WebSocket', FakeWebSocket);
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown) => {
      const url = String(input);
      asked.push(url);
      if (url.startsWith('/api/v1/bootstrap')) return Promise.resolve(jsonResponse(200, { data: makeBootstrap({ nav: { groups: [] } }) }));
      if (url.startsWith('/api/v1/auth/sessions')) return Promise.resolve(jsonResponse(200, { data: { sessions: [] } }));
      if (url === '/api/v1/auth/2fa/enroll') return Promise.resolve(jsonResponse(200, { data: { secret: 'JBSWY3DP', otpauthUrl: 'otpauth://totp/Adminium:a?secret=JBSWY3DP', qrSvg } }));
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'nope', requestId: 'r' } }));
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

async function enrol() {
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, { history: createMemoryHistory({ initialEntries: ['/account/security'] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  const button = await screen.findByTestId('security-2fa-enroll');
  await userEvent.type(button.closest('form')!.querySelector('input')!, 'a-test-password');
  await userEvent.click(button);
  await screen.findByText('otpauth://totp/Adminium:a?secret=JBSWY3DP');
  return queryClient;
}

describe('setting up a second factor', () => {
  it('shows the server’s code to scan, from the reply itself, and keeps none of it', async () => {
    const queryClient = await enrol();
    const code = screen.getByRole('img', { name: 'QR code to scan with your authenticator app' }) as HTMLImageElement;
    expect(decodeURIComponent(code.src)).toBe(`data:image/svg+xml;utf8,${SVG}`);
    expect(screen.getByText(/Scan this code with an authenticator app/)).toBeTruthy();
    // Drawn here: nothing left this server to draw it.
    expect(asked.filter((url) => !url.startsWith('/api/v1/'))).toEqual([]);
    const kept = JSON.stringify([queryClient.getQueryCache().getAll().map((query) => query.state.data), queryClient.getMutationCache().getAll().map((mutation) => mutation.state.data)]);
    expect(kept).not.toContain('JBSWY3DP');
    expect(kept).not.toContain('<svg');
  });

  it('leaves the key and the link where there is no code', async () => {
    qrSvg = null;
    await enrol();
    expect(screen.queryByTestId('security-2fa-qr')).toBeNull();
    expect(screen.getByText('Setup key')).toBeTruthy();
  });

  it('asks for no Figma connection on a server without the Designer', async () => {
    await enrol();
    expect(asked.some((url) => url.includes('/designer/'))).toBe(false);
  });
});
