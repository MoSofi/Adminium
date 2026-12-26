// SPDX-License-Identifier: MIT
/**
 * /studio/settings integration: workspace identity for super admins with the
 * review-then-confirm save modal (changed fields listed, branding PUT), the
 * admin fallback (no settings fetch, danger zone still present), and the
 * danger-zone type-to-confirm connection delete. Router-mounted like the
 * GlobalDefaultsPage suite.
 *
 * The `auth.*` security section rides the SAME form: one Save button, one
 * review modal, two section-puts. The 2FA toggle carries the advisory note
 * (`require2fa.note`) because the switch's own label promises a perimeter the
 * server does not enforce — see `auth.require2fa` in
 * packages/meta/src/schema/settings-registry.ts.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { createAppRouter } from '../../app/router.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../../test/fixtures.js';
import type { ConnectionDto } from '../api.js';
import type { LegalNeeds } from '../legal/legalApi.js';
import type {
  EmailSettings,
  SecuritySettings,
  WorkspaceBranding,
  WorkspaceSettingsData,
} from './workspaceApi.js';
import type { MarketingSettings } from '../marketing/marketingApi.js';

class FakeWebSocket {
  onopen: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = 0;
  send(): void {}
  close(): void {}
}

function makeWorkspace(overrides: Partial<WorkspaceSettingsData> = {}): WorkspaceSettingsData {
  return {
    branding: { appName: 'Adminium', logoUrl: null, showVersion: true },
    ...overrides,
  };
}

function makeSecurity(overrides: Partial<SecuritySettings> = {}): SecuritySettings {
  return { sessionTtlHours: 720, require2fa: false, passwordMinLength: 10, ...overrides };
}

/** Unconfigured is the DEFAULT here because it is the state every fresh install is in. */
function makeEmail(overrides: Partial<EmailSettings> = {}): EmailSettings {
  return {
    configured: false,
    host: null,
    port: null,
    user: null,
    from: null,
    secure: null,
    senders: [],
    maxAttachmentBytes: 10 * 1024 * 1024,
    publicOrigin: null,
    ...overrides,
  };
}

function makeConnection(overrides: Partial<ConnectionDto> = {}): ConnectionDto {
  return {
    id: 'conn_1',
    name: 'Production Postgres',
    engine: 'postgres',
    sourceKind: 'dsn',
    dsnMasked: 'postgres://ava@db.acme.io:5432/prod',
    readOnly: true,
    status: 'connected',
    lastTestedAt: null,
    lastLatencyMs: 42,
    lastError: null,
    lastErrorHint: null,
    timezone: null,
    timezoneSource: null,
    serverTimezone: 'UTC',
    currency: null,
    disabled: false,
    disabledAt: null,
    snapshot: null,
    tableCount: 14,
    pageCount: 9,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

interface Call {
  method: string;
  url: string;
  body: unknown;
}

/**
 * The session's `system:` keys, for the tests about what the hub offers. Unset
 * (the default) the fixture predates the field and the role alone decides.
 */
let systemActions: string[] | undefined;

/** `GET /public-api` as the server holds it; a PUT merges into it. */
let publicApi = { enabled: true, registered: true, origins: ['https://shop.example.com'], docsEnabled: false };

/** `GET /email/marketing`: no senders, nothing set, unless a test says otherwise. */
let marketing: MarketingSettings = { postalAddress: null, replyTo: null, publicOrigin: null, senders: [] };
/** What `GET /legal/needs` answers: the installs that still need a legal text. */
let legalNeeds: LegalNeeds[] = [];
let openPoints: unknown[] = [];
/** How a sign-in to send mail answers: started, refused for want of an app, or ended. */
let emailSignIn: { start: 'ok' | 'no-app'; outcome: string | null } = { start: 'ok', outcome: 'connected' };

function stubFetch(
  roles: string[],
  connections: ConnectionDto[] = [makeConnection()],
  branding: WorkspaceBranding = makeWorkspace().branding,
  security: SecuritySettings = makeSecurity(),
  email: EmailSettings = makeEmail(),
) {
  const calls: Call[] = [];
  const fetchMock = vi.fn().mockImplementation((input: unknown, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : null;
    calls.push({ method, url, body });
    if (url.startsWith('/api/v1/bootstrap')) {
      return Promise.resolve(
        jsonResponse(200, {
          data: makeBootstrap({
            roles,
            nav: { groups: [] },
            ...(systemActions === undefined ? {} : { systemActions }),
          }),
        }),
      );
    }
    if (url === '/api/v1/settings/workspace' && method === 'GET') {
      return Promise.resolve(jsonResponse(200, { data: { branding } }));
    }
    if (url === '/api/v1/settings/branding' && method === 'PUT') {
      const put = body as { appName: string; showVersion: boolean };
      return Promise.resolve(
        jsonResponse(200, {
          data: makeWorkspace({ branding: { ...put, logoUrl: null } }),
        }),
      );
    }
    if (url === '/api/v1/settings/security' && method === 'GET') {
      return Promise.resolve(jsonResponse(200, { data: security }));
    }
    if (url === '/api/v1/settings/security' && method === 'PUT') {
      // The route is a full-object write, so the reply is the body.
      return Promise.resolve(jsonResponse(200, { data: body }));
    }
    if (url === '/api/v1/settings/email/sign-in' && method === 'POST') {
      if (emailSignIn.start === 'no-app') return Promise.resolve(jsonResponse(409, { error: { code: 'CONFLICT', message: 'Save the app’s details first.', details: { reason: 'no-app' } } }));
      return Promise.resolve(jsonResponse(200, { data: { id: 'mbs_1', authorizeUrl: 'https://login.example/authorize?state=x' } }));
    }
    if (url === '/api/v1/settings/email/sign-in/mbs_1' && method === 'GET') {
      return Promise.resolve(jsonResponse(200, { data: { state: emailSignIn.outcome === null ? 'waiting' : 'ended', outcome: emailSignIn.outcome, signedInAs: 'mail@acme.io', mailboxId: null, signInEndsAt: null } }));
    }
    if (url === '/api/v1/settings/email' && method === 'GET') {
      return Promise.resolve(jsonResponse(200, { data: email }));
    }
    if (url === '/api/v1/settings/email' && method === 'PUT') {
      // Mirrors the route: the reply is the password-free view of what landed;
      // an absent key leaves that part as it was.
      const put = body as {
        smtp?: Record<string, unknown> | null;
        senders?: EmailSettings['senders'];
        maxAttachmentBytes?: number;
        publicOrigin?: string | null;
      };
      const extras = {
        senders: put.senders ?? email.senders,
        maxAttachmentBytes: put.maxAttachmentBytes ?? email.maxAttachmentBytes,
        publicOrigin: put.publicOrigin === undefined ? email.publicOrigin : put.publicOrigin,
      };
      const smtp = put.smtp;
      return Promise.resolve(
        jsonResponse(200, {
          data:
            smtp === undefined
              ? { ...email, ...extras }
              : smtp === null
                ? makeEmail(extras)
                : {
                    ...extras,
                    configured: true,
                    host: smtp['host'],
                    port: smtp['port'],
                    user: smtp['user'],
                    from: smtp['from'],
                    secure: smtp['secure'],
                  },
        }),
      );
    }
    if (url === '/api/v1/branding' && method === 'GET') {
      return Promise.resolve(jsonResponse(200, { data: branding }));
    }
    if (url.startsWith('/api/v1/branding/logo')) {
      return Promise.resolve(
        jsonResponse(method === 'POST' ? 201 : 200, {
          data: {
            ...branding,
            logoUrl: method === 'DELETE' ? null : '/api/v1/branding/logo?v=file_new',
          },
        }),
      );
    }
    if (url === '/api/v1/public-api' && method === 'GET') {
      return Promise.resolve(jsonResponse(200, publicApi));
    }
    if (url === '/api/v1/public-api' && method === 'PUT') {
      publicApi = { ...publicApi, ...(body as Partial<typeof publicApi>) };
      return Promise.resolve(jsonResponse(200, publicApi));
    }
    if (url === '/api/v1/connections' && method === 'GET') {
      return Promise.resolve(jsonResponse(200, { connections }));
    }
    if (url === '/api/v1/email/marketing' && method === 'GET') {
      return Promise.resolve(jsonResponse(200, { data: marketing }));
    }
    if (url === '/api/v1/email/marketing/check' && method === 'POST') {
      return Promise.resolve(jsonResponse(200, { data: { dmarc: { policy: 'quarantine', recordDomain: 'meridian.example' }, dkim: 'found', refusals: [] } }));
    }
    if (url === '/api/v1/email/notice-endpoints' && method === 'GET') {
      const services = ['ses', 'postmark', 'mailgun', 'brevo', 'sendgrid', 'other'].map((service) => ({
        service,
        opened: false,
        secretRow: 'copy-credentials',
        ready: false,
        secretSetAt: null,
        confirmedAt: null,
        lastNoticeAt: null,
        noticeCount: 0,
        address: null,
      }));
      return Promise.resolve(jsonResponse(200, { data: { publicOrigin: null, suggested: null, services } }));
    }
    if (url === '/api/v1/points/open') return Promise.resolve(jsonResponse(200, { data: { installs: openPoints } }));
    if (url === '/api/v1/legal/needs') return Promise.resolve(jsonResponse(200, { data: { installs: legalNeeds } }));
    if (method === 'DELETE' && url.startsWith('/api/v1/connections/')) {
      return Promise.resolve(jsonResponse(200, { ok: true }));
    }
    return Promise.resolve(
      jsonResponse(404, { error: { code: 'NOT_FOUND', message: `no route: ${method} ${url}` } }),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

async function renderPage(
  roles: string[] = ['super-admin'],
  connections?: ConnectionDto[],
  branding?: WorkspaceBranding,
  security?: SecuritySettings,
  email?: EmailSettings,
  path = '/studio/settings',
) {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  const stub = stubFetch(roles, connections, branding, security, email);
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, {
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...stub, queryClient, router };
}

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => {
  restoreI18n();
});
afterEach(() => {
  vi.unstubAllGlobals();
  systemActions = undefined;
  publicApi = { enabled: true, registered: true, origins: ['https://shop.example.com'], docsEnabled: false };
  marketing = { postalAddress: null, replyTo: null, publicOrigin: null, senders: [] };
  legalNeeds = [];
  openPoints = [];
  emailSignIn = { start: 'ok', outcome: 'connected' };
});

describe('StudioSettingsPage', () => {
  it('renders workspace identity from the workspace payload for a super admin', async () => {
    await renderPage();
    expect(await screen.findByRole('heading', { name: 'Server settings' })).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Server identity' })).toBeDefined();
    expect((screen.getByLabelText('Application name') as HTMLInputElement).value).toBe('Adminium');
    // Pristine form — nothing to save yet.
    expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled')).toBe(true);
  });

  it('renders the security section bound to /settings/security', async () => {
    await renderPage(['super-admin'], undefined, undefined, {
      sessionTtlHours: 24,
      require2fa: true,
      passwordMinLength: 16,
    });
    await screen.findByRole('heading', { name: 'Security' });

    const toggle = screen.getByRole('switch', { name: 'Require two-factor auth' });
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect((screen.getByLabelText('Session lifetime (hours)') as HTMLInputElement).value).toBe('24');
    expect((screen.getByLabelText('Minimum password length') as HTMLInputElement).value).toBe('16');
  });

  it('states the 2FA boundary beside the toggle, since the label overpromises', async () => {
    await renderPage();
    await screen.findByRole('heading', { name: 'Security' });
    // The label and its description both read as a perimeter; the server only
    // signals un-enrolled accounts and refuses `POST /auth/2fa/disable`. If
    // this note ever disappears the screen is lying about what the switch does.
    expect(
      screen.getByText(/Advisory, not a barrier/, { exact: false }).textContent,
    ).toContain('API keys are unaffected');
  });

  it('switches the pages that open without a signal off, and sends it only when it was changed', async () => {
    const user = userEvent.setup();
    const { calls } = await renderPage(['super-admin'], undefined, undefined, { sessionTtlHours: 720, require2fa: false, passwordMinLength: 10, offlinePages: true });
    await screen.findByRole('heading', { name: 'Security' });
    expect(screen.getByText(/lock their phone/, { exact: false })).toBeDefined();
    const toggle = screen.getByRole('switch', { name: 'Pages that open without a signal' });
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    await user.click(toggle);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('On → Off')).toBeDefined();
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Server settings updated');
    expect(calls.find((c) => c.method === 'PUT' && c.url.endsWith('/settings/security'))?.body).toEqual({ sessionTtlHours: 720, require2fa: false, passwordMinLength: 10, offlinePages: false });
  });

  it('offers no such switch on a server that knows none', async () => {
    await renderPage();
    await screen.findByRole('heading', { name: 'Security' });
    expect(screen.queryByRole('switch', { name: 'Pages that open without a signal' })).toBeNull();
  });

  it('refuses an out-of-range number instead of PUTting it', async () => {
    const user = userEvent.setup();
    const { calls } = await renderPage();
    await screen.findByRole('heading', { name: 'Security' });

    const ttl = screen.getByLabelText('Session lifetime (hours)');
    await user.clear(ttl);
    await user.type(ttl, '9000');
    // 8760 is the registry ceiling — the client mirrors it so the refusal
    // lands on the field rather than as a 422 over the whole save.
    expect(screen.getByText('Between 1 and 8,760 hours.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled')).toBe(true);

    // An emptied box is still an edit, so it must read as invalid, not pristine.
    await user.clear(ttl);
    expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled')).toBe(true);
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
  });

  it('saves security through the one shared review modal, as its own section-put', async () => {
    const user = userEvent.setup();
    const { calls } = await renderPage();
    await screen.findByRole('heading', { name: 'Security' });

    await user.click(screen.getByRole('switch', { name: 'Require two-factor auth' }));
    const passwordMin = screen.getByLabelText('Minimum password length');
    await user.clear(passwordMin);
    await user.type(passwordMin, '14');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Off → On')).toBeDefined();
    expect(within(dialog).getByText('10 → 14')).toBeDefined();

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Server settings updated');

    const put = calls.find((c) => c.method === 'PUT' && c.url.endsWith('/settings/security'));
    expect(put?.body).toEqual({ sessionTtlHours: 720, require2fa: true, passwordMinLength: 14 });
    // Untouched sections stay untouched: one Save button, but still two puts.
    expect(calls.some((c) => c.method === 'PUT' && c.url.endsWith('/settings/branding'))).toBe(
      false,
    );
  });

  it('review-then-confirm: lists exactly the changed field, then PUTs branding', async () => {
    const user = userEvent.setup();
    const { calls } = await renderPage();
    await screen.findByRole('heading', { name: 'Server settings' });

    const nameInput = screen.getByLabelText('Application name');
    await user.clear(nameInput);
    await user.type(nameInput, 'Acme Ops');

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Review your changes before saving.')).toBeDefined();
    // Only the dirty field appears in the review list.
    expect(within(dialog).getByText('Adminium → Acme Ops')).toBeDefined();

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Server settings updated');

    const brandingPut = calls.find((c) => c.method === 'PUT' && c.url.endsWith('/settings/branding'));
    expect(brandingPut?.body).toEqual({ appName: 'Acme Ops', showVersion: true });
    // …and the security section, being pristine, is read but never written.
    expect(calls.some((c) => c.method === 'PUT' && c.url.endsWith('/settings/security'))).toBe(
      false,
    );
  });

  /**
   * The SMTP card. Before it existed the transport behind password reset, user
   * invites and scheduled reports could only be set by hand-writing
   * `PUT /api/v1/settings/email` or importing a config bundle.
   */
  describe('email (SMTP)', () => {
    it('says what an unconfigured workspace cannot do, and starts pristine', async () => {
      await renderPage();
      await screen.findByRole('heading', { name: 'Email (SMTP)' });
      expect(
        screen.getByText(/cannot send password resets, user invites or scheduled reports/),
      ).toBeDefined();
      // Empty boxes and a suggested port are not an error state — a first-time
      // admin must not be greeted by three red fields.
      expect((screen.getByLabelText('Port') as HTMLInputElement).value).toBe('587');
      expect(screen.queryByText('Enter an email address.')).toBeNull();
      expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled')).toBe(true);
    });

    it('binds a configured transport, and never renders the password', async () => {
      await renderPage(['super-admin'], undefined, undefined, undefined, makeEmail({
        configured: true,
        host: 'smtp.acme.io',
        port: 465,
        user: 'postmaster@acme.io',
        from: 'Adminium <ops@acme.io>',
        secure: true,
      }));
      await screen.findByRole('heading', { name: 'Email (SMTP)' });
      expect((screen.getByLabelText('SMTP host') as HTMLInputElement).value).toBe('smtp.acme.io');
      expect((screen.getByLabelText('Port') as HTMLInputElement).value).toBe('465');
      expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('postmaster@acme.io');
      expect((screen.getByLabelText('From address') as HTMLInputElement).value).toBe('Adminium <ops@acme.io>');
      expect(screen.getByRole('switch', { name: 'Implicit TLS' }).getAttribute('aria-checked')).toBe('true');
      // The GET carries no password in any form, so the box is empty and means
      // "keep the stored one".
      expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('');
      expect(screen.queryByText(/cannot send password resets/)).toBeNull();
    });

    it('warns a server that signs in to Microsoft 365 with a password, and says what to do', async () => {
      await renderPage(['super-admin'], undefined, undefined, undefined, makeEmail({
        configured: true,
        host: 'smtp.office365.com',
        port: 587,
        user: 'mail@acme.io',
        from: 'mail@acme.io',
        secure: false,
      }));
      await screen.findByRole('heading', { name: 'Email (SMTP)' });
      expect(screen.getByText('Microsoft 365 is changing password sign-in for mail')).toBeDefined();
      expect(screen.getByText(/end of December 2026/)).toBeDefined();
      expect(screen.getByText(/keep SMTP AUTH on for this mailbox for now/)).toBeDefined();
      expect(screen.getByRole('link', { name: /How to prepare/ }).getAttribute('href')).toContain(
        'guides/email#sending-through-microsoft-365',
      );
    });

    it('points the Microsoft 365 warning to signing in with Microsoft, which sends without a password', async () => {
      const user = userEvent.setup();
      const opened = vi.fn();
      vi.stubGlobal('open', opened);
      const { calls } = await renderPage(['super-admin'], undefined, undefined, undefined, makeEmail({
        configured: true,
        host: 'smtp.office365.com',
        port: 587,
        user: 'mail@acme.io',
        from: 'mail@acme.io',
        secure: false,
        signIn: null,
        signInApps: ['microsoft'],
      }));
      await screen.findByRole('heading', { name: 'Email (SMTP)' });
      expect(screen.getByText(/Sign in with Microsoft to keep sending/)).toBeDefined();
      expect(screen.getByText('You already registered a Microsoft app for your mailboxes. Sending can use the same one.')).toBeDefined();
      await user.click(screen.getByRole('button', { name: 'Sign in with Microsoft' }));
      expect(calls.find((c) => c.method === 'POST' && c.url === '/api/v1/settings/email/sign-in')?.body).toEqual({ provider: 'microsoft', address: 'mail@acme.io' });
      expect(opened).toHaveBeenCalledWith('https://login.example/authorize?state=x', '_blank', 'noopener,noreferrer');
      expect(await screen.findByText('Signed in. Mail now goes out as mail@acme.io.', undefined, { timeout: 5000 })).toBeDefined();
    });

    it('says why a sign-in to send cannot start, and where to fix it', async () => {
      const user = userEvent.setup();
      emailSignIn = { start: 'no-app', outcome: null };
      await renderPage(['super-admin'], undefined, undefined, undefined, makeEmail({ signIn: null, signInApps: [] }));
      await screen.findByRole('heading', { name: 'Email (SMTP)' });
      await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
      expect(await screen.findByText(/Register your Google app under Mailboxes first/)).toBeDefined();
    });

    it('shows mail going out through a sign-in in place of the password fields, and a password instead on request', async () => {
      const user = userEvent.setup();
      await renderPage(['super-admin'], undefined, undefined, undefined, makeEmail({
        configured: true,
        host: 'graph.microsoft.com',
        port: 443,
        user: 'mail@acme.io',
        from: 'Acme <mail@acme.io>',
        secure: true,
        signIn: { provider: 'microsoft', account: 'mail@acme.io', signInEndsAt: null, error: 'signed-out', errorAt: 1 },
        signInApps: ['microsoft'],
      }));
      await screen.findByRole('heading', { name: 'Email (SMTP)' });
      expect(screen.getByText('Mail goes out as mail@acme.io, signed in with Microsoft')).toBeDefined();
      expect(screen.getByText('Mail from this server is not going out')).toBeDefined();
      expect(screen.getByRole('button', { name: 'Sign in again' })).toBeDefined();
      expect(screen.queryByLabelText('SMTP host')).toBeNull();
      expect(screen.queryByText('Microsoft 365 is changing password sign-in for mail')).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Use a mail server and password instead' }));
      expect((screen.getByLabelText('SMTP host') as HTMLInputElement).value).toBe('');
      expect(screen.queryByText(/Mail goes out as/)).toBeNull();
    });

    it('does not warn a server on another mail host', async () => {
      await renderPage(['super-admin'], undefined, undefined, undefined, makeEmail({
        configured: true,
        host: 'smtp.postmarkapp.com',
        port: 587,
        user: 'token',
        from: 'mail@acme.io',
        secure: false,
      }));
      await screen.findByRole('heading', { name: 'Email (SMTP)' });
      expect(screen.queryByText('Microsoft 365 is changing password sign-in for mail')).toBeNull();
    });

    it('does not warn a Microsoft host that sends without signing in', async () => {
      await renderPage(['super-admin'], undefined, undefined, undefined, makeEmail({
        configured: true,
        host: 'smtp.office365.com',
        port: 25,
        user: '',
        from: 'mail@acme.io',
        secure: false,
      }));
      await screen.findByRole('heading', { name: 'Email (SMTP)' });
      expect(screen.queryByText('Microsoft 365 is changing password sign-in for mail')).toBeNull();
    });

    it('saves a first configuration through the shared review modal', async () => {
      const user = userEvent.setup();
      const { calls } = await renderPage();
      await screen.findByRole('heading', { name: 'Email (SMTP)' });

      await user.type(screen.getByLabelText('SMTP host'), 'smtp.acme.io');
      await user.type(screen.getByLabelText('Username'), 'postmaster@acme.io');
      await user.type(screen.getByLabelText('Password'), 'hunter2');
      await user.type(screen.getByLabelText('From address'), 'ops@acme.io');

      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('— → smtp.acme.io')).toBeDefined();
      // The password has no before, and its after must never be on screen.
      expect(within(dialog).getByText('Replaced')).toBeDefined();
      expect(within(dialog).queryByText(/hunter2/)).toBeNull();

      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await screen.findByText('Server settings updated');

      const put = calls.find((c) => c.method === 'PUT' && c.url.endsWith('/settings/email'));
      expect(put?.body).toEqual({
        smtp: {
          host: 'smtp.acme.io',
          port: 587,
          user: 'postmaster@acme.io',
          from: 'ops@acme.io',
          secure: false,
          pass: 'hunter2',
        },
      });
      // Untouched sections stay untouched — three section-puts, one Save.
      expect(calls.some((c) => c.method === 'PUT' && c.url.endsWith('/settings/branding'))).toBe(false);
      expect(calls.some((c) => c.method === 'PUT' && c.url.endsWith('/settings/security'))).toBe(false);
    });

    it('omits the password when it was not retyped, so a port change keeps the secret', async () => {
      const user = userEvent.setup();
      const { calls } = await renderPage(['super-admin'], undefined, undefined, undefined, makeEmail({
        configured: true,
        host: 'smtp.acme.io',
        port: 587,
        user: 'postmaster@acme.io',
        from: 'ops@acme.io',
        secure: false,
      }));
      await screen.findByRole('heading', { name: 'Email (SMTP)' });

      const port = screen.getByLabelText('Port');
      await user.clear(port);
      await user.type(port, '465');
      await user.click(screen.getByRole('switch', { name: 'Implicit TLS' }));

      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('587 → 465')).toBeDefined();
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await screen.findByText('Server settings updated');

      const put = calls.find((c) => c.method === 'PUT' && c.url.endsWith('/settings/email'));
      // No `pass` key at all: absent means "keep the stored one", which is what
      // stops a port change from making someone retype a production secret.
      expect(put?.body).toEqual({
        smtp: {
          host: 'smtp.acme.io',
          port: 465,
          user: 'postmaster@acme.io',
          from: 'ops@acme.io',
          secure: true,
        },
      });
    });

    it('refuses a pasted URL, a bad port and a from without an @ before any PUT', async () => {
      const user = userEvent.setup();
      const { calls } = await renderPage();
      await screen.findByRole('heading', { name: 'Email (SMTP)' });

      // The exact paste this guard exists for — a scheme and a port in the host
      // box. SMTP is line-oriented, so this is a server-side refusal too.
      await user.type(screen.getByLabelText('SMTP host'), 'smtp://smtp.acme.io:587');
      expect(screen.getByText(/no scheme, port or credentials/)).toBeDefined();
      expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled')).toBe(true);

      await user.clear(screen.getByLabelText('SMTP host'));
      await user.type(screen.getByLabelText('SMTP host'), 'smtp.acme.io');
      await user.clear(screen.getByLabelText('Port'));
      await user.type(screen.getByLabelText('Port'), '70000');
      expect(screen.getByText('Between 1 and 65,535.')).toBeDefined();

      await user.clear(screen.getByLabelText('Port'));
      await user.type(screen.getByLabelText('Port'), '587');
      await user.type(screen.getByLabelText('From address'), 'ops-at-acme.io');
      expect(screen.getByText('Enter an email address.')).toBeDefined();
      expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled')).toBe(true);
      expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    });

    it('mirrors the server rule that a username needs a password', async () => {
      const user = userEvent.setup();
      await renderPage();
      await screen.findByRole('heading', { name: 'Email (SMTP)' });

      await user.type(screen.getByLabelText('SMTP host'), 'smtp.acme.io');
      await user.type(screen.getByLabelText('From address'), 'ops@acme.io');
      await user.type(screen.getByLabelText('Username'), 'postmaster');
      expect(screen.getByText('This username needs a password.')).toBeDefined();
      expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled')).toBe(true);

      await user.type(screen.getByLabelText('Password'), 'hunter2');
      expect(screen.queryByText('This username needs a password.')).toBeNull();
      expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled')).toBe(false);
    });

    it('clears a stored password when the username is emptied', async () => {
      const user = userEvent.setup();
      const { calls } = await renderPage(['super-admin'], undefined, undefined, undefined, makeEmail({
        configured: true,
        host: 'smtp.acme.io',
        port: 587,
        user: 'postmaster@acme.io',
        from: 'ops@acme.io',
        secure: false,
      }));
      await screen.findByRole('heading', { name: 'Email (SMTP)' });

      // Switching to an unauthenticated relay: an encrypted secret nothing can
      // use any more is one nobody will remember to revoke.
      await user.clear(screen.getByLabelText('Username'));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await screen.findByText('Server settings updated');

      const put = calls.find((c) => c.method === 'PUT' && c.url.endsWith('/settings/email'));
      expect((put?.body as { smtp: { pass: string; user: string } }).smtp.user).toBe('');
      expect((put?.body as { smtp: { pass: string } }).smtp.pass).toBe('');
    });

    it('stages a removal and sends the null the route defines for it', async () => {
      const user = userEvent.setup();
      const { calls } = await renderPage(['super-admin'], undefined, undefined, undefined, makeEmail({
        configured: true,
        host: 'smtp.acme.io',
        port: 587,
        user: '',
        from: 'ops@acme.io',
        secure: false,
      }));
      await screen.findByRole('heading', { name: 'Email (SMTP)' });

      await user.click(screen.getByRole('button', { name: 'Remove mail server' }));
      // Staged, like the logo: nothing has left the browser yet.
      expect(calls.some((c) => c.method === 'PUT')).toBe(false);

      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('Removed')).toBeDefined();
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await screen.findByText('Server settings updated');

      const put = calls.find((c) => c.method === 'PUT' && c.url.endsWith('/settings/email'));
      expect(put?.body).toEqual({ smtp: null });
    });
  });

  it('offers the built-in Admin only the rows its keys open, and no danger zone without connections', async () => {
    // The built-in Admin's seed: none of pages/storage/manifests/api-keys.
    systemActions = ['users.manage', 'audit.read', 'schema.remap', 'llm.run', 'project.read'];
    await renderPage(['admin']);
    expect(await screen.findByRole('button', { name: 'Open AI settings' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Open lists' })).toBeDefined();
    for (const refused of ['Manage pages', 'Open storage', 'Open add-ons', 'Open document mappings', 'Open API keys']) {
      expect(screen.queryByRole('button', { name: refused }), refused).toBeNull();
    }
    expect(screen.queryByRole('heading', { name: 'Danger zone' })).toBeNull();
  });

  it('offers a row as soon as its key is granted, whatever the role', async () => {
    systemActions = ['pages.manage', 'connections.manage'];
    await renderPage(['admin']);
    expect(await screen.findByRole('button', { name: 'Manage pages' })).toBeDefined();
    expect(await screen.findByRole('heading', { name: 'Danger zone' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Open storage' })).toBeNull();
  });

  it('offers Payments to either payments key, and to no one else', async () => {
    systemActions = ['payments.view'];
    await renderPage(['admin']);
    expect(await screen.findByRole('button', { name: 'Open payments' })).toBeDefined();
  });

  it('hides Payments from an Admin who holds neither payments key', async () => {
    systemActions = ['users.manage', 'storage.manage'];
    await renderPage(['admin']);
    expect(await screen.findByRole('button', { name: 'Open storage' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Open payments' })).toBeNull();
  });

  it('offers Texts to sms.manage, right after Payments, and opens /studio/texts', async () => {
    systemActions = ['settings.manage', 'payments.manage', 'sms.manage', 'shipping.manage'];
    const { router } = await renderPage(['admin']);
    const open = await screen.findByRole('button', { name: 'Open texts' });
    const order = screen.getAllByRole('button').map((button) => button.textContent);
    expect(order.indexOf('Open payments')).toBeLessThan(order.indexOf('Open texts'));
    expect(order.indexOf('Open texts')).toBeLessThan(order.indexOf('Open shipping'));
    expect(screen.getByText('Send customers short texts from your own Twilio or Telnyx account.')).toBeDefined();
    open.click();
    await waitFor(() => expect(router.state.location.pathname).toBe('/studio/texts'));
  });

  it('hides Texts from someone who holds neither texts key', async () => {
    systemActions = ['settings.manage', 'payments.manage'];
    await renderPage(['admin']);
    expect(await screen.findByRole('button', { name: 'Open payments' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Open texts' })).toBeNull();
  });

  it('offers "Privacy & public pages" to privacy.manage alone, after Payments and before API keys', async () => {
    systemActions = ['settings.manage', 'payments.manage', 'api-keys.manage', 'privacy.manage'];
    await renderPage(['super-admin']);
    const privacy = await screen.findByRole('button', { name: 'Open privacy' });
    const order = screen.getAllByRole('button').map((button) => button.textContent);
    expect(order.indexOf('Open payments')).toBeLessThan(order.indexOf('Open privacy'));
    expect(order.indexOf('Open privacy')).toBeLessThan(order.indexOf('Open API keys'));
    expect(screen.getByRole('heading', { name: 'Privacy & public pages' })).toBeDefined();
    expect(privacy).toBeDefined();
  });

  it('offers Legal texts beside Privacy to privacy.manage, with one warning for every install that still needs a text', async () => {
    systemActions = ['settings.manage', 'privacy.manage'];
    legalNeeds = [
      { scope: 'mf_shop', key: 'shop', address: 'shop', name: 'Online Shop', number: null, eu: true, missing: ['legal_notice', 'withdrawal_info'], identityMissing: false },
      { scope: 'mf_book', key: 'bookings', address: 'bookings', name: 'Bookings', number: 2, eu: false, missing: [], identityMissing: true },
    ];
    const { router } = await renderPage(['super-admin']);
    const open = await screen.findByRole('button', { name: 'Open legal texts' });
    const order = screen.getAllByRole('button').map((button) => button.textContent);
    expect(order.indexOf('Open privacy')).toBeLessThan(order.indexOf('Open legal texts'));
    const warning = await screen.findByRole('region', { name: 'Some apps are missing legal texts' });
    // One line per empty needed kind per install, and never a pause.
    expect(within(warning).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Online Shop (shop): no legal notice',
      'Online Shop (shop): no withdrawal information',
      'Bookings (bookings): no business identity',
    ]);
    expect(within(warning).getByText('Orders keep coming in. Nothing is paused.')).toBeDefined();
    await userEvent.click(open);
    await waitFor(() => expect(router.state.location.pathname).toBe('/studio/legal'));
  });

  it('offers Points to check beside Legal texts once an app names one', async () => {
    systemActions = ['settings.manage', 'privacy.manage'];
    await renderPage(['super-admin']);
    await screen.findByRole('button', { name: 'Open legal texts' });
    expect(screen.queryByRole('button', { name: 'Open points to check' })).toBeNull();
    cleanup();
    openPoints = [{ installId: 'mf_shop', kind: 'app', address: 'shop', open: 0 }];
    const { router } = await renderPage(['super-admin']);
    await userEvent.click(await screen.findByRole('button', { name: 'Open points to check' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/studio/points'));
  });

  it('asks nothing of legal texts without privacy.manage', async () => {
    systemActions = ['settings.manage'];
    const { calls } = await renderPage(['marketing']);
    expect(await screen.findByRole('button', { name: 'Open lists' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Open legal texts' })).toBeNull();
    expect(calls.some((call) => call.url === '/api/v1/legal/needs')).toBe(false);
  });

  it.each([
    ['the built-in Admin', ['admin'], ['users.manage', 'audit.read', 'connections.manage', 'schema.remap', 'llm.run', 'project.read']],
    ['a marketer with settings.manage', ['marketing'], ['settings.manage']],
  ])('hides "Privacy & public pages" from %s', async (_who, roles, actions) => {
    systemActions = actions;
    await renderPage(roles);
    expect(await screen.findByRole('button', { name: 'Open lists' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Open privacy' })).toBeNull();
  });

  it('opens /studio/payments for payments.view alone, and refuses it without either key', async () => {
    systemActions = ['payments.view'];
    await renderPage(['viewer'], undefined, undefined, undefined, undefined, '/studio/payments');
    expect(await screen.findByRole('tab', { name: 'Setup' })).toBeDefined();
    cleanup();
    systemActions = ['users.manage'];
    await renderPage(['admin'], undefined, undefined, undefined, undefined, '/studio/payments');
    expect(await screen.findByText('You don’t have access')).toBeDefined();
    expect(screen.queryByRole('tab', { name: 'Setup' })).toBeNull();
  });

  it('admins get the super-admin notice, no settings fetch, but keep the danger zone', async () => {
    // The built-in Admin holds connections.manage and not settings.manage.
    systemActions = ['users.manage', 'audit.read', 'connections.manage', 'schema.remap', 'llm.run', 'project.read'];
    const { fetchMock } = await renderPage(['admin']);
    expect(
      await screen.findByText('Only a super admin can change the server’s identity and security settings.'),
    ).toBeDefined();
    expect(await screen.findByRole('heading', { name: 'Danger zone' })).toBeDefined();
    expect(
      fetchMock.mock.calls.filter((call) => String(call[0]) === '/api/v1/settings/workspace'),
    ).toHaveLength(0);
  });

  it('review-then-confirm covers the version chip too', async () => {
    const user = userEvent.setup();
    const { calls } = await renderPage();
    await screen.findByRole('heading', { name: 'Server settings' });

    await user.click(screen.getByRole('switch', { name: 'Version in the sidebar' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Shown → Hidden')).toBeDefined();

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Server settings updated');
    const put = calls.find((c) => c.method === 'PUT' && c.url.endsWith('/settings/branding'));
    expect(put?.body).toEqual({ appName: 'Adminium', showVersion: false });
  });

  it('stages a picked logo and uploads it only on save', async () => {
    const user = userEvent.setup();
    const { calls } = await renderPage();
    await screen.findByRole('heading', { name: 'Server identity' });

    const input = document.querySelector('[data-testid="branding-logo-input"]');
    await user.upload(
      input as HTMLInputElement,
      new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'mark.png', { type: 'image/png' }),
    );

    // Nothing has left the browser yet: a half-finished edit must not already
    // be live on every screen of the app.
    const posted = () => calls.some((c) => c.url.startsWith('/api/v1/branding/logo'));
    expect(posted()).toBe(false);
    expect(screen.getByRole('button', { name: 'Replace logo' })).toBeDefined();

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const dialog = await screen.findByRole('dialog');
    // Bytes have no before → after, so the file's own name is the review row.
    expect(within(dialog).getByText('mark.png')).toBeDefined();

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Server settings updated');
    const post = calls.find((c) => c.method === 'POST' && c.url.startsWith('/api/v1/branding/logo'));
    expect(post?.url).toContain('filename=mark.png');
  });

  it('accepts a dropped image anywhere in the logo row', async () => {
    const user = userEvent.setup();
    await renderPage();
    await screen.findByRole('heading', { name: 'Server identity' });

    const zone = document.querySelector('[data-part="branding-logo-dropzone"]') as HTMLElement;
    // The whole row is the target, not just the preview square — a drop that
    // lands beside a 44px tile navigates the browser to the image instead.
    expect(zone.contains(screen.getByRole('button', { name: 'Upload logo' }))).toBe(true);
    const file = new File([new Uint8Array([0x89, 0x50])], 'dropped.svg', { type: 'image/svg+xml' });
    // jsdom has no drag session and user-event has no drag API, so the drop is
    // fired with the one thing the handler reads off it.
    fireEvent.dragOver(zone);
    fireEvent.drop(zone, { dataTransfer: { files: [file] } });

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(within(await screen.findByRole('dialog')).getByText('dropped.svg')).toBeDefined();
  });

  it('offers Remove only once a logo exists, and DELETEs it on save', async () => {
    const user = userEvent.setup();
    const { calls } = await renderPage(['super-admin'], undefined, {
      appName: 'Adminium',
      logoUrl: '/api/v1/branding/logo?v=file_1',
      showVersion: true,
    });
    await screen.findByRole('heading', { name: 'Server identity' });
    expect(screen.getByRole('button', { name: 'Replace logo' })).toBeDefined();

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    // A staged logo cannot be typed back, so there is one explicit way out.
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDefined();

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Server settings updated');
    expect(calls.some((c) => c.method === 'DELETE' && c.url === '/api/v1/branding/logo')).toBe(true);
  });

  it('Undo puts a staged logo back and leaves nothing to save', async () => {
    const user = userEvent.setup();
    await renderPage(['super-admin'], undefined, {
      appName: 'Adminium',
      logoUrl: '/api/v1/branding/logo?v=file_1',
      showVersion: true,
    });
    await screen.findByRole('heading', { name: 'Server identity' });

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: 'Remove' })).toBeDefined();
  });

  it('names itself in the topbar, not in the page body', async () => {
    await renderPage();
    const heading = await screen.findByRole('heading', { name: 'Server settings' });
    expect(heading.closest('[data-part="topbar"]')).not.toBeNull();
    // The shell falls back to "Home" for any page that publishes no title, so
    // this is what stops the header contradicting the page under it.
    expect(document.querySelector('main')?.querySelectorAll('h1')).toHaveLength(0);
  });

  it('gathers the cross-links into one card with no trailing divider', async () => {
    await renderPage();
    const card = (await screen.findByRole('button', { name: 'Manage pages' })).closest('.divide-y');
    expect(card).not.toBeNull();
    // Every cross-link is a row of that one card…
    for (const cta of [
      'Open AI settings',
      'Open add-ons',
      'Open API keys',
      'Open global defaults',
      'Open translations',
    ]) {
      expect(screen.getByRole('button', { name: cta }).closest('.divide-y')).toBe(card);
    }
    // …and `divide-y` draws its hairlines as top borders on every row but the
    // first, so the last row can never carry one below it — whichever rows the
    // super-admin gate leaves out.
    expect(card?.className).toContain('divide-y');
  });

  it('routes a plain admin to the page manager', async () => {
    // `/studio/pages` is not in the avatar menu, so this card is its only
    // discoverable entry point — if it stops navigating, the whole surface
    // becomes URL-only. Admin, not super-admin: page management is an Admin+
    // capability and the card must not be hidden behind the super-admin gate
    // the identity form sits behind.
    const user = userEvent.setup();
    const { router } = await renderPage(['admin']);
    await user.click(await screen.findByRole('button', { name: 'Manage pages' }));
    expect(router.state.location.pathname).toBe('/studio/pages');
  });

  it('routes a plain admin to the add-ons surface', async () => {
    // `/studio/add-ons` shipped with a route and NO inbound link: the avatar
    // menu lists only `/studio` and `/studio/settings`, and no other page
    // navigated to it — so the whole 26/32 surface was reachable only by
    // typing the URL, while the docs told operators to open "Studio → Add-ons".
    // This row is that door; if it stops navigating the surface goes dark again.
    // Admin, not super-admin: the routes guard on `system:manifests:manage`,
    // which an admin can hold.
    const user = userEvent.setup();
    const { router } = await renderPage(['admin']);
    await user.click(await screen.findByRole('button', { name: 'Open add-ons' }));
    expect(router.state.location.pathname).toBe('/studio/add-ons');
  });

  it('routes a plain admin to the document mappings', async () => {
    // `/studio/documents` had a route and no inbound link at all: with the
    // invoices add-on installed, mapping a table to it meant knowing the address.
    const user = userEvent.setup();
    const { router } = await renderPage(['admin']);
    await user.click(await screen.findByRole('button', { name: 'Open document mappings' }));
    expect(router.state.location.pathname).toBe('/studio/documents');
  });

  it('routes a plain admin to the public API surface', async () => {
    // `/studio/public-api` had ONE inbound link: inline prose on the Hosted
    // apps page, rendered only for a customer-side surface with no key bound.
    // So it was unreachable without hosted surfaces — and binding the key it
    // sent you to mint removed the link. This row does not come and go.
    const user = userEvent.setup();
    const { router } = await renderPage(['admin']);
    await user.click(await screen.findByRole('button', { name: 'Open API keys' }));
    expect(router.state.location.pathname).toBe('/studio/public-api');
  });

  it('danger zone: type-to-confirm gating before the DELETE fires', async () => {
    const user = userEvent.setup();
    const { calls } = await renderPage();
    await screen.findByRole('heading', { name: 'Danger zone' });

    await user.click(screen.getByRole('button', { name: 'Delete connection' }));
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Delete connection' });
    expect(confirm.hasAttribute('disabled')).toBe(true);

    await user.type(within(dialog).getByRole('textbox'), 'Production Postgres');
    expect(confirm.hasAttribute('disabled')).toBe(false);
    await user.click(confirm);

    await screen.findByText('Connection “Production Postgres” deleted');
    const del = calls.find((c) => c.method === 'DELETE');
    expect(del?.url).toBe('/api/v1/connections/conn_1');
    expect(del?.body).toEqual({ confirmName: 'Production Postgres' });
  });

  it('shows the empty danger zone note without connections', async () => {
    await renderPage(['super-admin'], []);
    expect(await screen.findByText('Nothing to delete — no connections yet.')).toBeDefined();
  });

  describe('senders and the attachment cap', () => {
    const configured = () =>
      makeEmail({ configured: true, host: 'smtp.acme.io', port: 587, user: 'ops', from: 'Acme <ops@acme.io>', secure: false });

    it('shows the SMTP From as the implicit sender, adds one, and PUTs only the senders', async () => {
      const user = userEvent.setup();
      const { calls } = await renderPage(undefined, undefined, undefined, undefined, configured());
      await screen.findByRole('heading', { name: 'Senders' });
      expect(screen.getByText('Acme <ops@acme.io>')).toBeDefined();
      // The implicit first entry cannot be removed — there is no row for it.
      expect(screen.queryByRole('button', { name: 'Remove sender' })).toBeNull();

      await user.click(screen.getByRole('button', { name: 'Add sender' }));
      await user.type(screen.getByLabelText('Display name'), 'News');
      await user.type(screen.getByLabelText('Address'), 'news@acme.io');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('— → news@acme.io')).toBeDefined();
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await screen.findByText('Server settings updated');

      const put = calls.find((c) => c.method === 'PUT' && c.url === '/api/v1/settings/email');
      // The transport is absent from the body: untouched on the wire.
      expect(put?.body).toEqual({ senders: [{ name: 'News', address: 'news@acme.io' }] });
    });

    it('removes a configured sender, changes the cap, and refuses an address without an @', async () => {
      const user = userEvent.setup();
      const { calls } = await renderPage(
        undefined,
        undefined,
        undefined,
        undefined,
        makeEmail({ ...configured(), senders: [{ name: 'News', address: 'news@acme.io' }] }),
      );
      await screen.findByRole('heading', { name: 'Senders' });
      expect((screen.getByLabelText('Attachment limit (MB)') as HTMLInputElement).value).toBe('10');

      await user.click(screen.getByRole('button', { name: 'Remove sender' }));
      await user.clear(screen.getByLabelText('Attachment limit (MB)'));
      await user.type(screen.getByLabelText('Attachment limit (MB)'), '5');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('news@acme.io → —')).toBeDefined();
      expect(within(dialog).getByText('10 → 5')).toBeDefined();
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await screen.findByText('Server settings updated');
      const put = calls.find((c) => c.method === 'PUT' && c.url === '/api/v1/settings/email');
      expect(put?.body).toEqual({ senders: [], maxAttachmentBytes: 5 * 1024 * 1024 });

      // A half-typed sender blocks Save with the field's own error, and nothing is PUT.
      await user.click(screen.getByRole('button', { name: 'Add sender' }));
      await user.type(screen.getByLabelText('Address'), 'nope');
      expect(await screen.findByText('Enter an email address.')).toBeDefined();
      expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled')).toBe(true);
    });

    describe('the address in email links', () => {
      const LABEL = 'Address in email links';

      it('saves a typed address normalized, on its own, and names the change', async () => {
        const user = userEvent.setup();
        const { calls } = await renderPage();
        await screen.findByRole('heading', { name: 'Senders' });
        const field = screen.getByLabelText(LABEL) as HTMLInputElement;
        expect(field.value).toBe('');

        await user.type(field, 'HTTPS://Admin.Example.com/');
        await user.click(screen.getByRole('button', { name: 'Save changes' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('— → https://admin.example.com')).toBeDefined();
        await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
        await screen.findByText('Server settings updated');

        const put = calls.find((c) => c.method === 'PUT' && c.url === '/api/v1/settings/email');
        // No relay on this instance, and none needed: the address saves alone.
        expect(put?.body).toEqual({ publicOrigin: 'https://admin.example.com' });
      });

      it('treats a respelling of the stored address as no edit, and clears it on empty', async () => {
        const user = userEvent.setup();
        const { calls } = await renderPage(
          undefined,
          undefined,
          undefined,
          undefined,
          makeEmail({ publicOrigin: 'https://admin.example.com' }),
        );
        await screen.findByRole('heading', { name: 'Senders' });
        const field = screen.getByLabelText(LABEL) as HTMLInputElement;
        expect(field.value).toBe('https://admin.example.com');

        await user.type(field, '/');
        expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled')).toBe(true);

        await user.clear(field);
        await user.click(screen.getByRole('button', { name: 'Save changes' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('https://admin.example.com → —')).toBeDefined();
        await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
        await screen.findByText('Server settings updated');

        const put = calls.find((c) => c.method === 'PUT' && c.url === '/api/v1/settings/email');
        expect(put?.body).toEqual({ publicOrigin: null });
      });

      it('refuses anything but an origin under the field, and saves nothing', async () => {
        const user = userEvent.setup();
        const { calls } = await renderPage();
        await screen.findByRole('heading', { name: 'Senders' });
        const field = screen.getByLabelText(LABEL);

        for (const value of ['admin.example.com', 'https://admin.example.com/admin', 'https://ops@admin.example.com']) {
          await user.clear(field);
          await user.type(field, value);
          expect(
            await screen.findByText('Enter an address such as https://admin.example.com, with no path.'),
            value,
          ).toBeDefined();
          expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled'), value).toBe(true);
        }
        expect(calls.some((c) => c.method === 'PUT')).toBe(false);
      });

      it('set by the operator: read-only with the chip and who set it, typing changes nothing, never sent', async () => {
        const user = userEvent.setup();
        const { calls } = await renderPage(
          undefined,
          undefined,
          undefined,
          undefined,
          makeEmail({ publicOrigin: 'https://hollis.try.example.com', locks: { publicOrigin: { allowed: false, reason: 'trial-mode' } } }),
        );
        await screen.findByRole('heading', { name: 'Senders' });
        const field = screen.getByLabelText(LABEL) as HTMLInputElement;
        expect(field.value).toBe('https://hollis.try.example.com');
        // In the tab order, said to be unavailable, and described by the operator's line.
        expect(field.getAttribute('aria-disabled')).toBe('true');
        expect(field.hasAttribute('disabled')).toBe(false);
        expect(field.readOnly).toBe(true);
        const line = document.getElementById(field.getAttribute('aria-describedby') ?? '');
        expect(line?.textContent).toBe('The server’s operator set this address. Password-reset and invitation links always open it.');
        expect(within(screen.getByTestId('link-origin-locked')).getByText('Set by the operator')).toBeDefined();

        await user.type(field, 'https://evil.example');
        expect(field.value).toBe('https://hollis.try.example.com');
        // Another change saves without it.
        await user.clear(screen.getByLabelText('Attachment limit (MB)'));
        await user.type(screen.getByLabelText('Attachment limit (MB)'), '5');
        await user.click(screen.getByRole('button', { name: 'Save changes' }));
        await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Save changes' }));
        await screen.findByText('Server settings updated');
        const put = calls.find((c) => c.method === 'PUT' && c.url === '/api/v1/settings/email');
        expect(put?.body).not.toHaveProperty('publicOrigin');
      });
    });

    it('scrolls the SMTP card into view for /studio/settings#email', async () => {
      const spy = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
      await renderPage(undefined, undefined, undefined, undefined, undefined, '/studio/settings#email');
      await screen.findByRole('heading', { name: 'Email (SMTP)' });
      await waitFor(() => expect(spy).toHaveBeenCalledWith({ block: 'start' }));
      expect((spy.mock.contexts[0] as HTMLElement).id).toBe('email');
      spy.mockRestore();
    });
  });
});

describe('the Public API card', () => {
  it('flips each switch on the click, alone, with no Save', async () => {
    systemActions = ['api-keys.manage'];
    const user = userEvent.setup();
    const { calls } = await renderPage(['admin']);
    const docs = await screen.findByRole('switch', { name: 'API documentation page' });
    const api = screen.getByRole('switch', { name: 'Public API' });
    expect(api.getAttribute('aria-checked')).toBe('true');
    expect(docs.getAttribute('aria-checked')).toBe('false');
    // Outside the Save form: an admin has no form at all here.
    expect(api.closest('form')).toBeNull();

    await user.click(docs);
    await waitFor(() => expect(screen.getByRole('switch', { name: 'API documentation page' }).getAttribute('aria-checked')).toBe('true'));
    await user.click(screen.getByRole('switch', { name: 'Public API' }));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Public API' }).getAttribute('aria-checked')).toBe('false'));

    const puts = calls.filter((c) => c.url === '/api/v1/public-api' && c.method === 'PUT').map((c) => c.body);
    expect(puts).toEqual([{ docsEnabled: true }, { enabled: false }]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('states level 1 as a fact beside the switches', async () => {
    systemActions = ['api-keys.manage'];
    publicApi = { ...publicApi, registered: false };
    await renderPage(['admin']);
    expect(await screen.findByText('Not enabled on this server')).toBeTruthy();
    expect(screen.getByText('ADMINIUM_PUBLIC_API_ORIGINS=self')).toBeTruthy();
  });

  it('is not drawn, and not fetched, without api-keys.manage', async () => {
    systemActions = ['pages.manage'];
    const { calls } = await renderPage(['admin']);
    await screen.findByRole('button', { name: 'Manage pages' });
    expect(screen.queryByRole('switch', { name: 'API documentation page' })).toBeNull();
    expect(calls.some((c) => c.url === '/api/v1/public-api')).toBe(false);
  });
});
