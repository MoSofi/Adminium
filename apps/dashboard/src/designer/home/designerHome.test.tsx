// SPDX-License-Identifier: MIT
/**
 * Designer Home, mounted through the real `/design` route.
 *
 *  1. With no model the box is off and says how to add one; sending is off.
 *  2. A model that cannot build: the line under the box is an alert, and
 *     sending stays off.
 *  3. Enter sends, Shift+Enter makes a line; what is sent names the app from
 *     the request and carries the target and the model; the page then moves
 *     to the session.
 *  4. An example fills the box; the refresh button shows the next four.
 *  5. "Your apps" lists the folder's apps; Continue opens the newest session,
 *     and an app no session built gets one, with no first message.
 *  6. "Start with an app" is not on the page yet.
 *  7. What to build has four choices, the last a phone app; a dashboard-only
 *     app and a phone app have no style to pick, and send none.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { createAppRouter } from '../../app/router.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse, makeBootstrap } from '../../test/fixtures.js';
import type { DesignerModels, DesignerStyle, YourApp } from '../api.js';
import { EXAMPLES, nameFromRequest, type Example } from './examples.js';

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
  body?: unknown;
}

const SESSION = {
  id: 'ds_000000000000000000000001',
  appKey: 'repair-shop',
  title: 'Repair shop',
  target: 'auto',
  connectionId: 'env:anthropic',
  model: 'claude-test',
  createdAt: 1,
  updatedAt: 1,
  turns: 1,
  version: null,
  createdApp: true,
  tokens: { in: 0, out: 0 },
};

const WITH_MODEL: DesignerModels = {
  connections: [{ id: 'env:anthropic', provider: 'anthropic', source: 'environment', state: 'ok', models: [{ id: 'claude-test', label: 'Claude Test' }] }],
  selected: { connectionId: 'env:anthropic', model: 'claude-test' },
  verdicts: [],
  canAdd: true,
};

let calls: Call[];
let models: DesignerModels;
let apps: YourApp[];
/** The styles the server offers; null is a server asked for none (the route answers 404, as before styles were tested here). */
let styles: DesignerStyle[] | null;

let designerMode: 'local' | 'live' = 'local';
/** The project's HTML sites, as the listing gives them. */
let htmlSites: { name: string; usable: boolean }[] = [];
beforeEach(() => {
  htmlSites = [];
  designerMode = 'local';
  calls = [];
  models = WITH_MODEL;
  apps = [];
  styles = null;
  window.localStorage.clear();
});

function stubFetch(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
      calls.push({ method, url, ...(body === undefined ? {} : { body }) });
      if (url.startsWith('/api/v1/bootstrap')) return Promise.resolve(jsonResponse(200, { data: makeBootstrap({ nav: { groups: [] }, roles: ['super-admin'] }) }));
      if (url === '/api/v1/system/info') {
        return Promise.resolve(jsonResponse(200, { runtime: 'self-host', smtpConfigured: false, networkFeaturesAllowed: true, lanShare: false, desktopDemo: false, designer: { mode: designerMode, link: true } }));
      }
      if (url === '/api/v1/designer/live') return Promise.resolve(jsonResponse(200, { on: true }));
      if (url === '/api/v1/designer/models') return Promise.resolve(jsonResponse(200, models));
      if (url === '/api/v1/designer/sessions' && method === 'GET') return Promise.resolve(jsonResponse(200, { apps }));
      if (url === '/api/v1/designer/sessions' && method === 'POST') {
        const sent = body as { appKey?: string; text?: string };
        return Promise.resolve(jsonResponse(201, { session: { ...SESSION, appKey: sent.appKey ?? SESSION.appKey }, turn: sent.text === undefined ? null : 1 }));
      }
      if (url === '/api/v1/designer/styles' && styles !== null) return Promise.resolve(jsonResponse(200, { styles }));
      if (url === '/api/v1/designer/apps') return Promise.resolve(jsonResponse(200, { state: 'ok', apps: [] }));
      if (url === '/api/v1/auth/design-session') return Promise.resolve(jsonResponse(200, { ok: true }));
      if (url === '/api/v1/designer/html-sites') return Promise.resolve(jsonResponse(200, { templates: htmlSites, more: 0, note: null }));
      if (url === `/api/v1/designer/sessions/${SESSION.id}/attachments/site-from-project`) {
        return Promise.resolve(jsonResponse(201, { attachment: { id: 'att_00000000000000000005', label: 'harbor-bakery', kind: 'site', mediaType: 'application/zip', bytes: 1, pages: 1, files: 2, leftOut: [], leftOutCount: 0 } }));
      }
      if (url === `/api/v1/designer/sessions/${SESSION.id}/turns`) return Promise.resolve(jsonResponse(202, { turn: 1 }));
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'nope', requestId: 'req_t' } }));
    }),
  );
}

async function renderHome() {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  stubFetch();
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, { history: createMemoryHistory({ initialEntries: ['/design'] }) });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole('heading', { name: 'What do you want to build?' });
  return router;
}

const box = () => screen.getByRole('textbox', { name: 'Describe your app' }) as HTMLTextAreaElement;
const sendButton = () => screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement;
const created = () => calls.filter((call) => call.method === 'POST' && call.url === '/api/v1/designer/sessions');

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => {
  restoreI18n();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Designer Home with no model', () => {
  it('turns the box off and says how to add one', async () => {
    models = { connections: [], selected: null, verdicts: [], canAdd: true };
    await renderHome();
    await waitFor(() => expect(box().disabled).toBe(true));
    expect(screen.getByText('Adminium Designer uses your own AI model. Add one to begin.')).toBeTruthy();
    expect(box().getAttribute('aria-describedby')).toBe('designer-home-note');
    expect(sendButton().disabled).toBe(true);
    // The model button and the note's link both open the dialog.
    const adds = screen.getAllByRole('button', { name: 'Add a model' });
    expect(adds).toHaveLength(2);
    await userEvent.click(adds[1] as HTMLElement);
    expect(await screen.findByRole('dialog', { name: 'Add a model' })).toBeTruthy();
  });
});

describe('Designer Home with a model that cannot build', () => {
  it('says so in an alert and keeps sending off', async () => {
    models = { ...WITH_MODEL, verdicts: [{ connectionId: 'env:anthropic', model: 'claude-test', canBuild: false, message: 'no tool call' }] };
    await renderHome();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('This model cannot build apps');
    await userEvent.type(box(), 'A shop');
    expect(sendButton().disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Model: Claude Test. It cannot build apps.' })).toBeTruthy();
  });
});

describe('sending from Designer Home', () => {
  it('starts from an HTML site of the project: the box says so, and the session is made first, then the template, then the message that names it', async () => {
    htmlSites = [{ name: 'harbor-bakery', usable: true }];
    const router = await renderHome();
    await waitFor(() => expect(box().disabled).toBe(false));
    await userEvent.click(await screen.findByRole('button', { name: 'Start from it' }));
    expect(box().value).toBe('Make an app from harbor-bakery.');
    await userEvent.type(box(), '{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe(`/design/${SESSION.id}`));
    // No message with the session: it waits for the template.
    expect(created()[0]?.body).not.toHaveProperty('text');
    const order = calls.filter((call) => call.method === 'POST').map((call) => call.url);
    expect(order).toEqual(['/api/v1/designer/sessions', `/api/v1/designer/sessions/${SESSION.id}/attachments/site-from-project`, `/api/v1/designer/sessions/${SESSION.id}/turns`]);
    expect(calls.find((call) => call.url.endsWith('/turns'))?.body).toMatchObject({ text: 'Make an app from harbor-bakery.', attachments: ['att_00000000000000000005'] });
  });

  it('makes a line on Shift+Enter and sends on Enter, then opens the session', async () => {
    const router = await renderHome();
    await waitFor(() => expect(box().disabled).toBe(false));
    await userEvent.type(box(), 'A repair shop: jobs and parts{Shift>}{Enter}{/Shift}with a message');
    expect(box().value).toBe('A repair shop: jobs and parts\nwith a message');
    expect(created()).toHaveLength(0);

    await userEvent.type(box(), '{Enter}');
    await waitFor(() => expect(created()).toHaveLength(1));
    expect(created()[0]?.body).toEqual({
      title: 'Repair shop',
      target: 'auto',
      connectionId: 'env:anthropic',
      model: 'claude-test',
      text: 'A repair shop: jobs and parts\nwith a message',
      // The page that opens next shows the preview, and will say what it sees of each build.
      sees: true,
    });
    await waitFor(() => expect(router.state.location.pathname).toBe(`/design/${SESSION.id}`));
  });

  it('sends what to build for, as picked in the menu', async () => {
    await renderHome();
    await waitFor(() => expect(box().disabled).toBe(false));
    await userEvent.click(screen.getByRole('button', { name: 'What to build: Auto' }));
    await screen.findByRole('menuitemradio', { name: /Dashboard only/ });
    // Four choices, each with its line; a phone app is the last.
    expect(screen.getAllByRole('menuitemradio').map((row) => row.textContent)).toEqual(['AutoAdminium decides', 'Dashboard onlytables and admin pages', 'Weba staff or customer side', 'Mobilea phone app']);
    expect(screen.getByRole('menuitemradio', { name: /Mobile/ })).toBeTruthy();
    await userEvent.click(screen.getByRole('menuitemradio', { name: /Dashboard only/ }));
    expect(screen.getByRole('button', { name: 'What to build: Dashboard only' })).toBeTruthy();
    await userEvent.type(box(), 'Stock for a nursery');
    await userEvent.click(sendButton());
    await waitFor(() => expect(created()).toHaveLength(1));
    expect((created()[0]?.body as { target: string }).target).toBe('dashboard');
  });
});

describe('a phone app, picked in "What to build"', () => {
  const stylePicker = () => screen.queryByRole('button', { name: /^Style: / });
  async function pick(name: RegExp): Promise<void> {
    await userEvent.click(screen.getByRole('button', { name: /^What to build: / }));
    await userEvent.click(await screen.findByRole('menuitemradio', { name }));
  }

  it('is not offered on a live server, where nothing builds a phone app', async () => {
    designerMode = 'live';
    await renderHome();
    await waitFor(() => expect(box().disabled).toBe(false));
    await userEvent.click(screen.getByRole('button', { name: /^What to build: / }));
    expect(await screen.findByRole('menuitemradio', { name: /Web/ })).toBeTruthy();
    expect(screen.queryByRole('menuitemradio', { name: /Mobile/ })).toBeNull();
  });

  it('is the fourth choice, and is sent as what to build for, with no style', async () => {
    await renderHome();
    await waitFor(() => expect(box().disabled).toBe(false));
    await pick(/Mobile/);
    expect(screen.getByRole('button', { name: 'What to build: Mobile' })).toBeTruthy();
    await userEvent.type(box(), 'A loyalty card for a bakery');
    await userEvent.click(sendButton());
    await waitFor(() => expect(created()).toHaveLength(1));
    expect(created()[0]?.body).toEqual({ title: nameFromRequest('A loyalty card for a bakery'), target: 'mobile', connectionId: 'env:anthropic', model: 'claude-test', text: 'A loyalty card for a bakery', sees: true });
  });

  it('has no style to pick, as a dashboard-only app has none; the web and Auto have', async () => {
    await renderHome();
    await waitFor(() => expect(box().disabled).toBe(false));
    expect(stylePicker()).not.toBeNull();
    await pick(/Mobile/);
    expect(stylePicker()).toBeNull();
    await pick(/Dashboard only/);
    expect(stylePicker()).toBeNull();
    await pick(/Web/);
    expect(stylePicker()).not.toBeNull();
    await pick(/Auto/);
    expect(stylePicker()).not.toBeNull();
  });

  it('does not send a style picked earlier, though the style is kept for when the web is what to build', async () => {
    styles = [{ key: 'warm', title: 'Warm', description: 'Soft and loud', origin: 'built-in', hasTheme: true, hasPreview: false } as DesignerStyle];
    await renderHome();
    await waitFor(() => expect(box().disabled).toBe(false));
    await userEvent.click(screen.getByRole('button', { name: 'Style: Let the Designer choose' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Warm/ }));
    expect(screen.getByRole('button', { name: 'Style: Warm' })).toBeTruthy();

    await pick(/Mobile/);
    expect(stylePicker()).toBeNull();
    // The style was kept, not dropped: it is the phone app that has none.
    await pick(/Web/);
    expect(screen.getByRole('button', { name: 'Style: Warm' })).toBeTruthy();
    await pick(/Mobile/);

    await userEvent.type(box(), 'A loyalty card');
    await userEvent.click(sendButton());
    await waitFor(() => expect(created()).toHaveLength(1));
    const sent = created()[0]?.body as { target: string; style?: string };
    expect(sent.target).toBe('mobile');
    expect('style' in sent).toBe(false);
  });

  it('sends the style picked when the web is what to build', async () => {
    styles = [{ key: 'warm', title: 'Warm', description: 'Soft and loud', origin: 'built-in', hasTheme: true, hasPreview: false } as DesignerStyle];
    await renderHome();
    await waitFor(() => expect(box().disabled).toBe(false));
    await userEvent.click(screen.getByRole('button', { name: 'Style: Let the Designer choose' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Warm/ }));
    await pick(/Web/);
    await userEvent.type(box(), 'A loyalty card');
    await userEvent.click(sendButton());
    await waitFor(() => expect(created()).toHaveLength(1));
    expect(created()[0]?.body).toMatchObject({ target: 'web', style: 'warm' });
  });
});

describe('the examples', () => {
  it('fill the box, and the refresh button shows the next four', async () => {
    await renderHome();
    await waitFor(() => expect(box().disabled).toBe(false));
    const first = EXAMPLES[0] as Example;
    const fifth = EXAMPLES[4] as Example;
    await userEvent.click(screen.getByRole('button', { name: first.label() }));
    expect(box().value).toBe(first.text());
    expect(document.activeElement).toBe(box());

    expect(screen.queryByRole('button', { name: fifth.label() })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Show other examples' }));
    expect(screen.getByRole('button', { name: fifth.label() })).toBeTruthy();
    expect(screen.queryByRole('button', { name: first.label() })).toBeNull();
  });
});

describe('Your apps', () => {
  it('is absent with no apps; "Start with an app" is on the page now that its sheet exists', async () => {
    await renderHome();
    await waitFor(() => expect(box().disabled).toBe(false));
    expect(screen.queryByRole('heading', { name: 'Your apps' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Start with an app' })).toBeTruthy();
  });

  it('opens the newest session, and gives an app no session built a new one with no message', async () => {
    apps = [
      { key: 'repairs', name: 'Repair Desk', version: 4, editedAt: Date.now() - 3 * 60_000, sessionId: SESSION.id, sessions: [{ id: SESSION.id, title: 'Repair Desk', updatedAt: Date.now() - 3 * 60_000, turns: 7 }] },
      { key: 'classes', name: 'Class Sign-ups', version: null, editedAt: null, sessionId: null, sessions: [] },
    ];
    const router = await renderHome();
    await screen.findByRole('heading', { name: 'Your apps' });
    expect(screen.getByText('4 versions')).toBeTruthy();
    expect(screen.getByText('Edited 3 minutes ago')).toBeTruthy();
    expect(screen.getByText('No versions yet')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Continue Repair Desk' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/design/${SESSION.id}`));
    expect(created()).toHaveLength(0);
  });

  it('starts a new session on an app that already has one, and offers none where "Continue" already makes it', async () => {
    apps = [
      { key: 'repairs', name: 'Repair Desk', version: 4, editedAt: Date.now() - 3 * 60_000, sessionId: SESSION.id, sessions: [{ id: SESSION.id, title: 'Repair Desk', updatedAt: Date.now() - 3 * 60_000, turns: 7 }] },
      { key: 'classes', name: 'Class Sign-ups', version: null, editedAt: null, sessionId: null, sessions: [] },
    ];
    await renderHome();
    await waitFor(() => expect(box().disabled).toBe(false));
    expect(screen.queryByRole('button', { name: 'New session on Class Sign-ups' })).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: 'New session on Repair Desk' }));
    await waitFor(() => expect(created()).toHaveLength(1));
    // No message: the session opens empty, on the app's files.
    expect(created()[0]?.body).toEqual({ appKey: 'repairs', name: 'Repair Desk', target: 'auto', connectionId: 'env:anthropic', model: 'claude-test' });
  });

  it('starts a session on an app no session built', async () => {
    apps = [{ key: 'classes', name: 'Class Sign-ups', version: null, editedAt: null, sessionId: null, sessions: [] }];
    await renderHome();
    await waitFor(() => expect(box().disabled).toBe(false));
    await userEvent.click(await screen.findByRole('button', { name: 'Continue Class Sign-ups' }));
    await waitFor(() => expect(created()).toHaveLength(1));
    expect(created()[0]?.body).toEqual({ appKey: 'classes', name: 'Class Sign-ups', target: 'auto', connectionId: 'env:anthropic', model: 'claude-test' });
  });

  it('opens a site made from a file in the visual editor: a site session, not a chat', async () => {
    apps = [{ key: 'pizzeria', name: 'Pizzeria', version: null, editedAt: null, sessionId: null, site: true, sessions: [] }];
    await renderHome();
    await waitFor(() => expect(box().disabled).toBe(false));
    await userEvent.click(await screen.findByRole('button', { name: 'Continue Pizzeria' }));
    await waitFor(() => expect(created()).toHaveLength(1));
    expect(created()[0]?.body).toEqual({ kind: 'site', target: 'web', site: { appKey: 'pizzeria' }, connectionId: 'env:anthropic', model: 'claude-test' });
  });
});

describe('the design link opened on a page already showing the Designer', () => {
  it('is taken out of the address and spent, though the page did not load again', async () => {
    await renderHome();
    window.history.replaceState(null, '', `/design#designToken=${'b'.repeat(64)}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await waitFor(() => expect(calls.filter((call) => call.url === '/api/v1/auth/design-session').map((call) => call.body)).toEqual([{ designToken: 'b'.repeat(64) }]));
    expect(window.location.hash).toBe('');
  });
});
