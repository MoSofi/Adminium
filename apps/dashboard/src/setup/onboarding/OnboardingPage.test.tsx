// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The wizard, assembled.
 *
 * The cases here are the ones no step body can be responsible for on its own:
 * what Continue means on each screen, and what happens on the two failures the
 * step-3 transition can produce — one of which leaves the person signed in with
 * a database that would not answer, which is the state the whole R1 ordering
 * was chosen to make recoverable.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { ThemeProvider } from '@adminium/ui';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse } from '../../test/fixtures.js';
import { forgetWelcomeEmail } from '../setupApi.js';
import { OnboardingPage } from './OnboardingPage.js';

const clear = vi.fn();
vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({
    options: { context: { queryClient: { clear } } },
    history: { push: (path: string) => pushed.push(path) },
  }),
}));

const pushed: string[] = [];

const submit = vi.fn();
const telemetry = vi.fn();
const savedWizardState = vi.fn();
vi.mock('../../about/desktopAbout.js', () => ({
  setTelemetry: (next: unknown) => {
    telemetry(next);
    return Promise.resolve(next);
  },
}));
vi.mock('../../studio/connect/wizardState.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../studio/connect/wizardState.js')>();
  return { ...actual, saveWizardState: (state: unknown) => savedWizardState(state) };
});
vi.mock('./submitHeldAnswers.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./submitHeldAnswers.js')>();
  return { ...actual, submitHeldAnswers: (...args: unknown[]) => submit(...args) };
});

let restoreI18n: () => void;
const realFetch = globalThis.fetch;
/** Whether `/system/info` lists "Connect Supabase" (the operator set a connect address). */
let offerSupabase = false;
/** The session the operator's start prompt runs in, where the server has one waiting. */
let startPromptSession: string | null = null;
/** What `POST /designer/start-prompt` answers instead of starting: a refusal. */
let startPromptRefusal: { status: number; code: string; message: string; details?: unknown } | null = null;
/** `/system/info`'s `designer.startPromptWaitsUntil`: the run waits for the operator's AI cap. */
let startPromptWaitsUntil: number | null = null;
/** `/system/info`'s `designer.startTemplate`, and what `POST /designer/start-template` answers (a session, or a refusal). */
let startTemplate: { sessionId: string } | 'refused' | null = null;
/** `/system/info` says this is a trial. */
let trialOn = false;
beforeAll(() => {
  restoreI18n = installTestI18n();
  // Hermetic: once the account exists the page asks where the meta store is,
  // and an unstubbed test would open a real socket to answer it.
  globalThis.fetch = vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes('/api/v1/meta/placement')) {
      return jsonResponse(200, {
        data: { source: 'embedded', engine: 'sqlite', embedded: true, canRelocate: true },
      });
    }
    if (url.includes('/api/v1/system/info')) {
      return jsonResponse(200, {
        version: '0.3.57',
        designer: { mode: 'live', link: false, startPrompt: startPromptSession !== null && startPromptWaitsUntil === null, startPromptWaitsUntil, startTemplate: startTemplate !== null },
        node: 'v22',
        dialect: 'sqlite',
        runtime: 'self-host',
        smtpConfigured: false,
        networkFeaturesAllowed: true,
        lanShare: false,
        desktopDemo: false,
        connect: offerSupabase ? [{ provider: 'supabase' }] : [],
        ...(trialOn ? { trial: { on: true, endsAt: '2026-12-03T00:00:00Z', daysLeft: 14, upgradeUrl: null } } : {}),
      });
    }
    const offered = startTemplate;
    if (url.includes('/api/v1/designer/start-template') && offered !== null) {
      if (offered === 'refused') return jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'The templates list does not offer it now.', requestId: 'req_x', details: { reason: 'NOT_LISTED' } } });
      return jsonResponse(201, { sessionId: offered.sessionId, appKey: 'pizzeria' });
    }
    if (url.includes('/api/v1/designer/start-prompt') && startPromptRefusal !== null) {
      return jsonResponse(startPromptRefusal.status, { error: { code: startPromptRefusal.code, message: startPromptRefusal.message, requestId: 'req_x', details: startPromptRefusal.details } });
    }
    if (url.includes('/api/v1/designer/start-prompt') && startPromptSession !== null) {
      return jsonResponse(201, { sessionId: startPromptSession, turn: 1 });
    }
    if (url.includes('/api/v1/setup/probe')) {
      return jsonResponse(200, {
        data: { reachable: true, reason: null, tables: [], occupied: [], secretMatches: null },
      });
    }
    return jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'no', requestId: 'req_x' } });
  }) as typeof globalThis.fetch;
});
afterAll(() => {
  restoreI18n();
  globalThis.fetch = realFetch;
});
afterEach(() => {
  submit.mockReset();
  clear.mockReset();
  telemetry.mockReset();
  savedWizardState.mockReset();
  pushed.length = 0;
  offerSupabase = false;
  startPromptSession = null;
  startPromptRefusal = null;
  startPromptWaitsUntil = null;
  startTemplate = null;
  trialOn = false;
  forgetWelcomeEmail();
});

function renderPage(): void {
  // The page asks where the meta store lives — a query, and one that only fires
  // once the account exists. It still needs a client to be inert against.
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ThemeProvider resolveDir={() => 'ltr'}>
        <OnboardingPage passwordMinLength={10} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

async function fillAccount(): Promise<void> {
  await userEvent.type(screen.getByLabelText(/Email/), 'ada@example.com');
  await userEvent.type(screen.getByLabelText(/^Password/), 'correct-horse-1');
  await userEvent.type(screen.getByLabelText(/Confirm password/), 'correct-horse-1');
}

/** start → connect → account, answering nothing. */
async function walkToAccount(): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
  await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
}

describe('the walk', () => {
  it('opens on the starting point, with Blank canvas chosen', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'What will you build first?' })).toBeDefined();
    expect(screen.getByText('Step 1 of 6')).toBeDefined();
  });

  it('walks to the account step and asks for the account there', async () => {
    renderPage();
    await walkToAccount();
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeDefined();
    expect(screen.getByRole('button', { name: /Create account/ })).toBeDefined();
  });

  it('will not continue past a connection string that cannot be one', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
    await userEvent.type(screen.getByLabelText('Connection string'), 'mongodb://host/db');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: /Continue/ }).disabled).toBe(true);
    // Skip is still offered: not answering is always allowed here.
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Skip' }).disabled).toBe(false);
  });
});

describe('the check on the connection string', () => {
  it('a Continue pressed during the check waits for its answer, then moves on by itself', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
    await userEvent.type(screen.getByLabelText('Connection string'), 'postgres://u@h:5432/db');

    // Pressed inside the debounce: it used to do nothing, so the person had to
    // press it again once the check had run.
    await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
    expect(screen.getByRole('heading', { name: 'Connect your database' })).toBeDefined();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Skip' }).disabled).toBe(true);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Create your account' })).toBeDefined();
    });
  });

  it('stays on this screen when the check finds an Adminium already in there', async () => {
    const fetchMock = vi.mocked(globalThis.fetch);
    const normal = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (input, init) => {
      if (String(input).includes('/api/v1/setup/probe')) {
        return jsonResponse(200, {
          data: { reachable: true, reason: null, tables: [], occupied: ['adminium_users'], secretMatches: true },
        });
      }
      return normal!(input, init);
    });
    try {
      renderPage();
      await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
      await userEvent.type(screen.getByLabelText('Connection string'), 'postgres://u@h:5432/taken');
      await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
      // The answer is on THIS screen, before the account is asked for.
      await waitFor(() => {
        expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Skip' }).disabled).toBe(false);
      });
      expect(screen.getByRole('heading', { name: 'Connect your database' })).toBeDefined();
      expect(screen.queryByRole('heading', { name: 'Create your account' })).toBeNull();
    } finally {
      fetchMock.mockImplementation(normal!);
    }
  });

  it('does not wait on a string that is not a DSN yet', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
    await userEvent.type(screen.getByLabelText('Connection string'), 'postgres://');
    // Nothing to ask about: the shape error is the answer.
    expect(screen.getByText(/Add the host and database/)).toBeDefined();
  });
});

describe('the account submit', () => {
  it('validates before it sends anything', async () => {
    renderPage();
    await walkToAccount();
    await userEvent.type(screen.getByLabelText(/Email/), 'not-an-email');
    await userEvent.click(screen.getByRole('button', { name: /Create account/ }));
    expect(screen.getByText('Enter a valid email address.')).toBeDefined();
    expect(submit).not.toHaveBeenCalled();
  });

  it('advances to the storage step and drops the query cache', async () => {
    submit.mockResolvedValue({ kind: 'ok', connection: null });
    renderPage();
    await walkToAccount();
    await fillAccount();
    await userEvent.click(screen.getByRole('button', { name: /Create account/ }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Where Adminium keeps its own data' })).toBeDefined();
    });
    expect(clear).toHaveBeenCalled();
  });

  it('explains a 409 without moving', async () => {
    const { ApiError } = await import('../../app/api.js');
    submit.mockResolvedValue({
      kind: 'account-failed',
      cause: new ApiError(409, 'CONFLICT', 'Setup has already been completed.', 'req_1'),
    });
    renderPage();
    await walkToAccount();
    await fillAccount();
    await userEvent.click(screen.getByRole('button', { name: /Create account/ }));
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent ?? '').toContain('already been set up');
    });
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeDefined();
  });

  it('sends you back to the connection — and says the account survived', async () => {
    submit.mockResolvedValue({
      kind: 'connection-failed',
      cause: { message: 'password authentication failed' },
    });
    renderPage();
    await walkToAccount();
    await fillAccount();
    await userEvent.click(screen.getByRole('button', { name: /Create account/ }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Connect your database' })).toBeDefined();
    });
    const alert = screen.getByRole('alert').textContent ?? '';
    expect(alert).toContain('signed in');
    expect(alert).toContain('password authentication failed');
  });
});

describe('the retry after a database that would not answer', () => {
  it('lands the connection without creating the account twice', async () => {
    submit.mockResolvedValue({ kind: 'connection-failed', cause: { message: 'password authentication failed' } });
    renderPage();
    await walkToAccount();
    await fillAccount();
    await userEvent.click(screen.getByRole('button', { name: /Create account/ }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Connect your database' })).toBeDefined();
    });

    // Fix the string and go on. A second `createSuperAdmin` would 409 against
    // the instance's own new admin and strand the operator in the wizard.
    submit.mockResolvedValue({ kind: 'ok', connection: null });
    await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Where Adminium keeps its own data' })).toBeDefined();
    });
    expect(submit).toHaveBeenLastCalledWith(expect.objectContaining({ accountExists: true }));
  });

  it('does not walk back into the account step, whichever way you ask', async () => {
    submit.mockResolvedValue({ kind: 'connection-failed', cause: { message: 'nope' } });
    renderPage();
    await walkToAccount();
    await fillAccount();
    await userEvent.click(screen.getByRole('button', { name: /Create account/ }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Connect your database' })).toBeDefined();
    });
    // Skipping the connect step means "no database" — and must still not send
    // the operator to a screen whose only button would 409.
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByRole('heading', { name: 'Where Adminium keeps its own data' })).toBeDefined();
  });
});

describe('once the account exists', () => {
  it('refuses to walk the rail back into it — a second submit would 409', async () => {
    submit.mockResolvedValue({ kind: 'ok', connection: null });
    renderPage();
    await walkToAccount();
    await fillAccount();
    await userEvent.click(screen.getByRole('button', { name: /Create account/ }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Where Adminium keeps its own data' })).toBeDefined();
    });
    await userEvent.click(screen.getByText('Your account'));
    expect(screen.getByRole('heading', { name: 'Where Adminium keeps its own data' })).toBeDefined();
  });
});

/** start → connect → account (submitted) → meta → team → done. */
async function walkToDone(connection: unknown): Promise<void> {
  submit.mockResolvedValue({ kind: 'ok', connection });
  renderPage();
  await walkToAccount();
  await fillAccount();
  await userEvent.click(screen.getByRole('button', { name: /Create account/ }));
  await waitFor(() => {
    expect(screen.getByRole('heading', { name: 'Where Adminium keeps its own data' })).toBeDefined();
  });
  // Keep the local file, skip the team, land on the last screen.
  await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
  await waitFor(() => {
    expect(screen.getByRole('heading', { name: 'Bring your team' })).toBeDefined();
  });
  await userEvent.click(screen.getByRole('button', { name: 'Skip' }));
  await waitFor(() => {
    expect(screen.getByRole('heading', { name: /You’re all set/ })).toBeDefined();
  });
}

describe('finishing', () => {
  it('writes the consent answers that were asked on the LAST screen, not the account one', async () => {
    await walkToDone(null);
    // The account was created with both consents off — the question had not
    // been put yet when that request went out.
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ consent: { telemetry: false, updateCheck: false } }),
    );
    await userEvent.click(screen.getByRole('button', { name: /Go to dashboard/ }));
    await waitFor(() => expect(telemetry).toHaveBeenCalled());
    expect(telemetry).toHaveBeenCalledWith({ telemetry: false, updateCheck: false });
  });

  it('goes home when nothing was connected, seeding no wizard', async () => {
    vi.mocked(globalThis.fetch).mockClear();
    await walkToDone(null);
    await userEvent.click(screen.getByRole('button', { name: /Go to dashboard/ }));
    await waitFor(() => expect(pushed).toContain('/'));
    expect(savedWizardState).not.toHaveBeenCalled();
    // No start prompt waits on this server: the wizard does not ask for one.
    expect(vi.mocked(globalThis.fetch).mock.calls.some(([input]) => String(input).includes('/api/v1/designer/start-prompt'))).toBe(false);
  });

  it('opens the Designer on the operator’s start prompt, where the server has one waiting', async () => {
    startPromptSession = 'ds_0123456789abcdef01234567';
    await walkToDone(null);
    await userEvent.click(screen.getByRole('button', { name: /Go to dashboard/ }));
    await waitFor(() => expect(pushed).toContain('/design/ds_0123456789abcdef01234567'));
    expect(vi.mocked(globalThis.fetch).mock.calls.some(([input, init]) => String(input).includes('/api/v1/designer/start-prompt') && init?.method === 'POST')).toBe(true);
  });

  it('opens the start template’s Remix card in place of the start prompt, where the server has one', async () => {
    startPromptSession = 'ds_0123456789abcdef01234567';
    startTemplate = { sessionId: 'ds_remix0123456789abcdef0123' };
    vi.mocked(globalThis.fetch).mockClear();
    await walkToDone(null);
    await userEvent.click(screen.getByRole('button', { name: /Go to dashboard/ }));
    await waitFor(() => expect(pushed).toContain('/design/ds_remix0123456789abcdef0123'));
    const posted = (path: string): boolean => vi.mocked(globalThis.fetch).mock.calls.some(([input, init]) => String(input).includes(path) && init?.method === 'POST');
    expect(posted('/api/v1/designer/start-template')).toBe(true);
    expect(posted('/api/v1/designer/start-prompt')).toBe(false);
  });

  it('goes on to the start prompt when the start template can’t be offered now', async () => {
    startPromptSession = 'ds_0123456789abcdef01234567';
    startTemplate = 'refused';
    await walkToDone(null);
    await userEvent.click(screen.getByRole('button', { name: /Go to dashboard/ }));
    await waitFor(() => expect(pushed).toContain('/design/ds_0123456789abcdef01234567'));
  });

  it('a start prompt that cannot start says so, with Try again and Continue without it', async () => {
    startPromptSession = 'ds_0123456789abcdef01234567';
    startPromptRefusal = { status: 409, code: 'CONFLICT', message: 'There is no model to run the start prompt on.', details: { reason: 'NO_MODEL' } };
    await walkToDone(null);
    await userEvent.click(screen.getByRole('button', { name: /Go to dashboard/ }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Your first build could not start'));
    expect(pushed).toEqual([]);
    // Try again asks once more; still refused, still here.
    const posts = (): number => vi.mocked(globalThis.fetch).mock.calls.filter(([input, init]) => String(input).includes('/api/v1/designer/start-prompt') && init?.method === 'POST').length;
    const before = posts();
    await userEvent.click(screen.getByRole('button', { name: /Try again/ }));
    await waitFor(() => expect(posts()).toBe(before + 1));
    expect(pushed).toEqual([]);
    // It starts this time.
    startPromptRefusal = null;
    await userEvent.click(screen.getByRole('button', { name: /Try again/ }));
    await waitFor(() => expect(pushed).toContain('/design/ds_0123456789abcdef01234567'));
  });

  it('Continue without it leaves for the dashboard', async () => {
    startPromptSession = 'ds_0123456789abcdef01234567';
    startPromptRefusal = { status: 502, code: 'PROVIDER_ERROR', message: 'The model could not be reached.' };
    await walkToDone(null);
    await userEvent.click(screen.getByRole('button', { name: /Go to dashboard/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Continue without it' }));
    expect(pushed).toEqual(['/']);
  });

  it('a start prompt waiting for the AI’s cap says when it starts, and starts nothing', async () => {
    startPromptSession = 'ds_0123456789abcdef01234567';
    startPromptWaitsUntil = Date.UTC(2026, 10, 20, 0, 15);
    vi.mocked(globalThis.fetch).mockClear();
    await walkToDone(null);
    await userEvent.click(screen.getByRole('button', { name: /Go to dashboard/ }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Your build starts by itself at'));
    expect(vi.mocked(globalThis.fetch).mock.calls.some(([input, init]) => String(input).includes('/api/v1/designer/start-prompt') && init?.method === 'POST')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: /Go to dashboard/ }));
    expect(pushed).toEqual(['/']);
  });

  it('hands "Connect Supabase" to the Studio wizard, which starts the sign-in once the account exists', async () => {
    offerSupabase = true;
    submit.mockResolvedValue({ kind: 'ok', connection: null });
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
    // Picking it IS the answer: on to the account, nothing sent.
    await userEvent.click(await screen.findByRole('button', { name: 'Connect Supabase' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Create your account' })).toBeDefined();
    });
    await fillAccount();
    await userEvent.click(screen.getByRole('button', { name: /Create account/ }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Where Adminium keeps its own data' })).toBeDefined();
    });
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ held: expect.objectContaining({ dsn: '', provider: 'supabase' }) }));
    await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }));
    await userEvent.click(await screen.findByRole('button', { name: /Go to dashboard/ }));
    await waitFor(() => expect(pushed).toContain('/studio/connect'));
    expect(savedWizardState).toHaveBeenCalledWith(expect.objectContaining({ step: 'source', providerStart: 'supabase', metaAsked: true, connectionId: null }));
  });

  it('hands a connection to the Studio wizard, resumed at the tables step', async () => {
    // Blank canvas is the default, so pick something that generates.
    submit.mockResolvedValue({ kind: 'ok', connection: null });
    renderPage();
    await userEvent.click(screen.getByRole('radio', { name: /CRUD tables/ }));
    await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
    await userEvent.type(screen.getByLabelText('Connection string'), 'postgres://u@h:5432/shop');
    // Continue waits for the check, then moves on by itself.
    await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Create your account' })).toBeDefined();
    });
    submit.mockResolvedValue({
      kind: 'ok',
      connection: {
        connectionId: 'con_9',
        engine: 'postgres',
        tableCount: 14,
        serverVersion: 'PostgreSQL 16',
        latencyMs: 9,
        readOnly: false,
        privileges: null,
      },
    });
    await fillAccount();
    await userEvent.click(screen.getByRole('button', { name: /Create account/ }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Where Adminium keeps its own data' })).toBeDefined();
    });
    await userEvent.click(screen.getByRole('button', { name: /Continue/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }));
    await waitFor(() => {
      expect(screen.getByText(/14 tables found/)).toBeDefined();
    });
    await userEvent.click(screen.getByRole('button', { name: /Go to dashboard/ }));
    await waitFor(() => expect(pushed).toContain('/studio/connect'));
    expect(savedWizardState).toHaveBeenCalledWith(
      expect.objectContaining({
        step: 'tables',
        intent: 'crud',
        connectionId: 'con_9',
        dsn: 'postgres://u@h:5432/shop',
        name: 'shop',
      }),
    );
  });
});

describe('a trial', () => {
  it('fills in the address the welcome link was sent to, and leaves out storage and the team', async () => {
    trialOn = true;
    window.history.replaceState(null, '', '/setup#email=ada%40example.com');
    submit.mockResolvedValue({ kind: 'ok', connection: null });
    renderPage();
    await walkToAccount();
    expect((screen.getByLabelText(/Email/) as HTMLInputElement).value).toBe('ada@example.com');
    // The fragment is gone from the address bar.
    expect(window.location.hash).toBe('');
    await userEvent.type(screen.getByLabelText(/^Password/), 'correct-horse-1');
    await userEvent.type(screen.getByLabelText(/Confirm password/), 'correct-horse-1');
    await userEvent.click(screen.getByRole('button', { name: /Create account/ }));
    // Straight to the last screen: no storage step, no team step.
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /You’re all set/ })).toBeDefined();
    });
    expect(screen.queryByText('Where Adminium keeps its own data')).toBeNull();
    expect(screen.queryByText('Bring your team')).toBeNull();
  });
});
