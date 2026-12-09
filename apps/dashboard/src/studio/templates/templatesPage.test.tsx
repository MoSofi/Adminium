// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio › Templates: the cards (credit, line, live demo in a new tab, the Designer's Remix), "Remix needs Adminium
 * Designer" where this server or person has no Designer, Remix opening the new session, a refused remix, and the
 * list switched off (with the switch, or vetoed).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { bootstrapQuery } from '../../app/bootstrap.js';
import { systemInfoQuery, type SystemInfo } from '../../app/capabilities.js';
import { installTestI18n } from '../../i18n/testing.js';
import { makeBootstrap } from '../../test/fixtures.js';
import type { ListedTemplate, TemplatesList } from './templatesApi.js';
import { TemplatesPage } from './TemplatesPage.js';

const PIZZA: ListedTemplate = {
  key: 'template-pizzeria',
  version: '1.0.0',
  name: { en: 'Pizzeria', de: 'Pizzeria' },
  tagline: { en: 'A menu from a table and a booking form.' },
  author: { name: 'Adminium' },
  languages: ['en', 'de'],
  shots: [{ src: 'https://adminium.dev/t/pizzeria.png', thumb: 'https://adminium.dev/t/pizzeria-thumb.png' }],
  page: 'https://adminium.dev/marketplace/templates/template-pizzeria/',
  demo: 'https://demo.adminium.dev/template-pizzeria/',
  bundled: false,
};
const CAFE: ListedTemplate = { ...PIZZA, key: 'template-corner-cafe', name: { en: 'Corner Café' }, author: { name: 'Halden Studio' }, shots: [], demo: undefined } as unknown as ListedTemplate;

let listReply: TemplatesList;
let remixReply: { session: { id: string }; appKey: string } | Error;
const remixed: unknown[] = [];
const switched: unknown[] = [];
const navigate = vi.fn(async () => undefined);

vi.mock('@tanstack/react-router', async (importOriginal) => ({ ...(await importOriginal<typeof import('@tanstack/react-router')>()), useNavigate: () => navigate }));

vi.mock('../../app/api.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../app/api.js')>();
  return {
    ...real,
    api: {
      ...real.api,
      get: async (path: string) => {
        if (path === '/api/v1/templates/catalog?refresh=true') return { data: listReply };
        throw new real.ApiError(404, 'NOT_FOUND', `no ${path}`, null);
      },
      put: async (path: string, body: { enabled: boolean }) => {
        switched.push(body);
        listReply = { ...listReply, enabled: body.enabled, templates: [PIZZA] };
        return { data: { enabled: body.enabled, vetoed: false } };
      },
      post: async (path: string, body: unknown) => {
        if (path !== '/api/v1/designer/remix') throw new real.ApiError(404, 'NOT_FOUND', 'no', null);
        remixed.push(body);
        if (remixReply instanceof Error) throw remixReply;
        return remixReply;
      },
    },
  };
});

beforeAll(() => {
  installTestI18n();
});

beforeEach(() => {
  listReply = { enabled: true, vetoed: false, fetchedAt: 1000, refusal: null, templates: [PIZZA, CAFE] };
  remixReply = { session: { id: 's9' }, appKey: 'pizzeria' };
  remixed.length = 0;
  switched.length = 0;
  navigate.mockClear();
});

function renderPage(opts: { designer?: 'live' | 'local' | 'off'; mayDesign?: boolean } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(bootstrapQuery().queryKey, makeBootstrap({ systemActions: opts.mayDesign === false ? ['manifests.manage'] : ['manifests.manage', 'designer.use'] }));
  client.setQueryData(systemInfoQuery().queryKey, { designer: { mode: opts.designer ?? 'live', link: false }, sites: true } as unknown as SystemInfo);
  return render(
    <QueryClientProvider client={client}>
      <TemplatesPage />
    </QueryClientProvider>,
  );
}

describe('Studio › Templates', () => {
  it('shows each template with its credit, line, live demo and Remix', async () => {
    renderPage();
    const pizza = await screen.findByRole('article', { name: 'Pizzeria' });
    expect(within(pizza).getByText('Published by Adminium, reviewed and approved by Adminium')).toBeTruthy();
    expect(within(pizza).getByText('A menu from a table and a booking form.')).toBeTruthy();
    const demo = within(pizza).getByRole('link', { name: 'Live demo (opens in a new tab)' });
    expect(demo.getAttribute('href')).toBe(PIZZA.demo);
    expect(demo.getAttribute('target')).toBe('_blank');
    expect(demo.getAttribute('rel')).toBe('noopener noreferrer');
    expect(within(pizza).getByRole('button', { name: 'Remix' })).toBeTruthy();
    // No demo, no picture: the card still says who made it, and offers Remix.
    const cafe = screen.getByRole('article', { name: 'Corner Café' });
    expect(within(cafe).getByText('Published by Halden Studio, reviewed and approved by Adminium')).toBeTruthy();
    expect(within(cafe).queryByRole('link', { name: /Live demo/ })).toBeNull();
    expect(within(cafe).getByRole('button', { name: 'Remix' })).toBeTruthy();
    expect(screen.queryByText('Remix needs Adminium Designer')).toBeNull();
  });

  it('Remix starts a site session from the template and opens it', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(within(await screen.findByRole('article', { name: 'Pizzeria' })).getByRole('button', { name: 'Remix' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/design/$sessionId', params: { sessionId: 's9' } }));
    expect(remixed).toEqual([{ template: { key: 'template-pizzeria', version: '1.0.0' } }]);
  });

  it('says why when the server refuses the remix, and stays', async () => {
    const { ApiError } = await import('../../app/api.js');
    remixReply = new ApiError(409, 'REQUIRES_NEWER_ADMINIUM', 'This template needs Adminium 0.4.0 or newer.', null);
    const user = userEvent.setup();
    renderPage();
    await user.click(within(await screen.findByRole('article', { name: 'Pizzeria' })).getByRole('button', { name: 'Remix' }));
    expect((await screen.findByRole('alert')).textContent).toBe('This template needs Adminium 0.4.0 or newer.');
    expect(navigate).not.toHaveBeenCalled();
  });

  it.each([
    ['no Designer on this server', { designer: 'off' as const }],
    ['a person who may not use the Designer', { mayDesign: false }],
  ])('says "Remix needs Adminium Designer" for %s, with the command', async (_what, opts) => {
    renderPage(opts);
    const pizza = await screen.findByRole('article', { name: 'Pizzeria' });
    expect(within(pizza).getByText('Remix needs Adminium Designer')).toBeTruthy();
    expect(within(pizza).getByText((_, el) => el?.tagName === 'CODE' && el.textContent === 'adminium new my-site --from template-pizzeria@1.0.0')).toBeTruthy();
    expect(within(pizza).queryByRole('button', { name: 'Remix' })).toBeNull();
    expect(within(pizza).getByRole('link', { name: /Live demo/ })).toBeTruthy();
    // No demo and no Remix: the card ends at its note, with no divider over an empty row.
    const cafe = screen.getByRole('article', { name: 'Corner Café' });
    expect(within(cafe).queryByRole('link')).toBeNull();
    expect(cafe.querySelector('.border-t')).toBeNull();
    expect(pizza.querySelector('.border-t')).not.toBeNull();
  });

  it('says the list is off, and turns it on', async () => {
    listReply = { enabled: false, vetoed: false, fetchedAt: null, refusal: null, templates: [] };
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByText('The templates catalog is off on this server.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Turn it on' }));
    expect(switched).toEqual([{ enabled: true }]);
    expect(await screen.findByRole('article', { name: 'Pizzeria' })).toBeTruthy();
  });

  it('offers no switch when the environment keeps network features off', async () => {
    listReply = { enabled: false, vetoed: true, fetchedAt: null, refusal: null, templates: [] };
    renderPage();
    expect(await screen.findByText(/makes no calls to the internet/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Turn it on' })).toBeNull();
  });

  it('shows the kept list when adminium.dev can’t be reached, and says so', async () => {
    listReply = { ...listReply, refusal: 'adminium.dev did not answer' };
    renderPage();
    expect(await screen.findByText('adminium.dev couldn’t be reached: this is the list kept from before.')).toBeTruthy();
    expect(screen.getByRole('article', { name: 'Pizzeria' })).toBeTruthy();
  });

  it('shows the templates that came with Adminium where the list can’t be read, and says they are those', async () => {
    const bundled = { ...PIZZA, bundled: true };
    listReply = { enabled: false, vetoed: true, fetchedAt: null, refusal: null, templates: [bundled] };
    renderPage();
    expect(await screen.findByText('adminium.dev’s list can’t be read here, so these are the templates that came with Adminium.')).toBeTruthy();
    expect(screen.getByRole('article', { name: 'Pizzeria' })).toBeTruthy();
    expect(screen.queryByText(/makes no calls to the internet/)).toBeNull();
    expect(screen.queryByText('adminium.dev couldn’t be reached: this is the list kept from before.')).toBeNull();
  });
});
