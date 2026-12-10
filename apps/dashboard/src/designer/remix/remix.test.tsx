// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Starting a site from a template, and the Remix card.
 *
 * What it must hold to: the home offers a site only where the server makes
 * sites; a template is picked, then remixed, and the page opens the session
 * that waits on its card; the card says what the site shows, takes and sends
 * and the add-ons it needs, none installed unless ticked; a file's template
 * says it was not reviewed; a taken key says so and asks for another; a no
 * leaves the session; a yes reads the session's site again; where the
 * Designer does not run, the card says where a remix is made.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse } from '../../test/fixtures.js';
import { AppToastProvider } from '../../pages/toasts.js';
import type { DesignerSession, RemixCard, SiteTemplate } from '../api.js';
import { PendingRemix } from './PendingRemix.js';
import { RemixCardSheet } from './RemixCardSheet.js';
import { RemixNeedsDesigner, remixCommand } from './RemixTemplateAction.js';
import { matchingTemplates, StartASite } from './StartASite.js';

const navigate = vi.fn();
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }));

const PIZZERIA: SiteTemplate = { key: 'template-pizzeria', version: '1.2.0', name: 'Pizzeria', author: 'Halden Studio', line: 'A pizza place, with its menu.' };
const BAKERY: SiteTemplate = { key: 'template-bakery', version: '0.3.0', name: 'Bakery', author: 'Oven Works', line: 'Bread and cakes to order.' };
const CARD: RemixCard = {
  template: { key: 'template-pizzeria', version: '1.2.0', name: 'Pizzeria', author: 'Halden Studio', reviewed: true },
  name: 'Pizzeria',
  appKey: 'pizzeria',
  shows: [{ table: 'dishes', columns: ['id', 'name', 'price'] }],
  takes: [{ table: 'messages', columns: ['name', 'email', 'message'] }],
  sends: [{ rule: 'tell-staff', table: 'messages' }],
  addOns: [{ key: 'loyalty', name: 'Loyalty stamps', publisher: 'Halden Studio' }],
  sampleRows: 3,
};

let posted: { url: string; body: unknown }[];
let answers: Response[];
let listed: { sites: boolean; templates: SiteTemplate[] };

const wrap = (node: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider>);

let restoreI18n: () => void;
beforeAll(() => {
  restoreI18n = installTestI18n();
});
afterAll(() => {
  restoreI18n();
});
beforeEach(() => {
  posted = [];
  answers = [];
  listed = { sites: true, templates: [PIZZERIA, BAKERY] };
  navigate.mockReset();
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === 'POST') posted.push({ url, body: JSON.parse(String(init.body)) });
      if (url.endsWith('/designer/templates')) return Promise.resolve(jsonResponse(200, listed));
      if (url.endsWith('/designer/remix')) return Promise.resolve(jsonResponse(201, { session: { id: 'ds_remix' }, appKey: 'pizzeria' }));
      if (url.endsWith('/sessions/ds_remix/remix')) return Promise.resolve(answers.shift() ?? jsonResponse(200, { declined: true }));
      return Promise.resolve(jsonResponse(404, { error: { code: 'NOT_FOUND', message: 'nope', requestId: 'r' } }));
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a site on the Designer’s home', () => {
  it('is offered only where the server makes sites', async () => {
    listed = { sites: false, templates: [] };
    const { container } = wrap(<StartASite model={{ connectionId: 'env:ollama', model: 'm' }} />);
    await waitFor(() => expect(posted).toEqual([]));
    expect(container.textContent).toBe('');
  });

  it('starts from a template: picked, remixed, and the session that waits on its card opens', async () => {
    wrap(<StartASite model={{ connectionId: 'env:ollama', model: 'm' }} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Start from a template' }));
    await userEvent.type(screen.getByLabelText('Search templates'), 'bread');
    expect(screen.queryByRole('radio', { name: /Pizzeria/ })).toBeNull();
    await userEvent.clear(screen.getByLabelText('Search templates'));
    await userEvent.click(screen.getByRole('radio', { name: /Pizzeria/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Remix' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/design/$sessionId', params: { sessionId: 'ds_remix' } }));
    expect(posted).toEqual([{ url: expect.stringContaining('/designer/remix'), body: { template: { key: 'template-pizzeria', version: '1.2.0' }, connectionId: 'env:ollama', model: 'm' } }]);
  });

  it('finds templates by every word of the search, in their name, author or line', () => {
    expect(matchingTemplates([PIZZERIA, BAKERY], 'oven').map((one) => one.key)).toEqual(['template-bakery']);
    expect(matchingTemplates([PIZZERIA, BAKERY], 'pizza halden').map((one) => one.key)).toEqual(['template-pizzeria']);
    expect(matchingTemplates([PIZZERIA, BAKERY], '')).toHaveLength(2);
  });
});

describe('the Remix card', () => {
  const mount = (card: RemixCard = CARD) => {
    const onMade = vi.fn();
    const onDeclined = vi.fn();
    wrap(<RemixCardSheet sessionId="ds_remix" card={card} onMade={onMade} onDeclined={onDeclined} />);
    return { onMade, onDeclined };
  };

  it('says what the site shows, takes and sends, and the add-on it needs, unticked', async () => {
    const { onMade } = mount();
    expect(screen.getByText('Remix Pizzeria?')).toBeTruthy();
    expect(screen.getByText('dishes (id, name, price)')).toBeTruthy();
    expect(screen.getByText('messages (name, email, message)')).toBeTruthy();
    expect(screen.getByText('tell-staff (messages)')).toBeTruthy();
    expect(screen.getByText('Needs Loyalty stamps')).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: 'Install Loyalty stamps' }) as HTMLInputElement).checked).toBe(false);
    answers.push(jsonResponse(200, { session: { id: 'ds_remix', appKey: 'pizzeria' }, appKey: 'pizzeria', applied: true, problems: [] }));
    await userEvent.click(screen.getByRole('button', { name: 'Remix without Loyalty stamps' }));
    await waitFor(() => expect(onMade).toHaveBeenCalled());
    expect(posted.at(-1)?.body).toEqual({ accept: true, name: 'Pizzeria', appKey: 'pizzeria', addOns: [] });
  });

  it('installs an add-on only when it is ticked', async () => {
    mount();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Install Loyalty stamps' }));
    answers.push(jsonResponse(200, { session: { id: 'ds_remix' }, appKey: 'pizzeria', applied: true, problems: [] }));
    await userEvent.click(screen.getByRole('button', { name: 'Remix and install' }));
    await waitFor(() => expect(posted.at(-1)?.body).toEqual({ accept: true, name: 'Pizzeria', appKey: 'pizzeria', addOns: ['loyalty'] }));
  });

  it('says a taken key is taken and asks for another', async () => {
    mount({ ...CARD, addOns: [] });
    answers.push(jsonResponse(409, { error: { code: 'CONFLICT', message: 'taken', requestId: 'r', details: { reason: 'KEY' } } }));
    await userEvent.click(screen.getByRole('button', { name: 'Remix' }));
    expect(await screen.findByText('pizzeria is taken on this server.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Remix' }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.clear(screen.getByLabelText('Key'));
    await userEvent.type(screen.getByLabelText('Key'), 'luigis');
    expect((screen.getByRole('button', { name: 'Remix' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('a template from a file says it was not reviewed; a no leaves the session', async () => {
    const { onDeclined } = mount({ ...CARD, addOns: [], template: { ...CARD.template, reviewed: false, file: 'pizzeria.tgz' } });
    expect(screen.getByText(/Not reviewed by Adminium/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(onDeclined).toHaveBeenCalled());
    expect(posted.at(-1)?.body).toEqual({ accept: false });
  });
});

describe('a remix made from its card', () => {
  it('reads the session’s site again: the page behind the card read it before there was one', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    answers.push(jsonResponse(200, { card: { ...CARD, addOns: [] } }), jsonResponse(200, { session: { id: 'ds_remix', appKey: 'pizzeria' }, appKey: 'pizzeria', applied: true, problems: [] }));
    const session = { id: 'ds_remix', site: { appKey: 'pizzeria', remix: { state: 'asking', key: 'template-pizzeria', version: '1.2.0' } } } as unknown as DesignerSession;
    render(
      <QueryClientProvider client={client}>
        <AppToastProvider>
          <PendingRemix session={session} />
        </AppToastProvider>
      </QueryClientProvider>,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Remix' }));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['designer', 'site', 'ds_remix'] }));
  });
});

describe('a remix where the Designer does not run', () => {
  it('says where a remix is made, with the command that makes one', () => {
    wrap(<RemixNeedsDesigner template={PIZZERIA} openInDesigner="adminium://remix" />);
    expect(screen.getByText('Remix needs Adminium Designer')).toBeTruthy();
    const command = document.querySelector('code');
    expect(command?.textContent).toBe(remixCommand(PIZZERIA));
    // It wraps only between words: the template's name never breaks at its "-".
    expect(Array.from(command?.querySelectorAll('span.whitespace-nowrap') ?? [], (word) => word.textContent)).toEqual(['adminium', 'new', 'my-site', '--from', 'template-pizzeria@1.2.0']);
    expect(remixCommand(PIZZERIA)).toBe('adminium new my-site --from template-pizzeria@1.2.0');
    expect(screen.getByRole('link', { name: 'Open in Adminium Designer' }).getAttribute('href')).toBe('adminium://remix');
  });
});
