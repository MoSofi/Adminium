// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Landing mode:
 *
 *  1. A version 1 row opens converted, with the one-time older-page note; a version 2 row opens as it is; an
 *     unreadable draft falls back to the published copy and says so at Publish.
 *  2. A change is written once still (the row's draft), never per key; another person's save under a waiting
 *     change says "Changed by someone else: reload", and Reload takes the row's copy.
 *  3. Publish: Milo's marks stop it with "Not ready to publish" and Show me; a clean page goes live through the
 *     add-on's own write; the seal's refusal is shown as its problem.
 *  4. The reader role reads: the band, no Publish, no Undo, no tool bar.
 *  5. Milo's draft goes in as operations, its sections marked "Milo · check" until "Looks right".
 *  6. The apps whose shop still reads pages the old way are named, each to update or (a copy) to rebuild.
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { AddOnLandingCanvasProps, AddOnLandingPageRow } from '@adminium/add-on-contracts/runtime';
import { aiMarked } from '@adminium/site';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../../app/api.js';
import { installTestI18n } from '../../../i18n/testing.js';
import { SAMPLE_V1, sampleLanding } from '../canvas.fixture.js';
import { draftOps, openLanding, publishProblems } from './landingDoc.js';
import { LandingCanvas } from './LandingCanvas.js';
import { PageActions, PageActionsProvider, usePageTitle } from '../../../shell/PageActionsProvider.js';

const posted: { path: string; body: unknown }[] = [];
let draftReply: unknown = null;
let formatReply: unknown = { data: { addOns: [], apps: [] } };
vi.mock('../../../app/api.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../app/api.js')>();
  return {
    ...real,
    api: {
      ...real.api,
      get: vi.fn(async (path: string) => (path === '/api/v1/landing/page-format' ? formatReply : { data: { forms: [] } })),
      post: vi.fn(async (path: string, body: unknown) => {
        posted.push({ path, body });
        return draftReply;
      }),
    },
  };
});

beforeAll(() => installTestI18n());
beforeEach(() => {
  posted.length = 0;
  draftReply = null;
  formatReply = { data: { addOns: [], apps: [] } };
});

function row(over: Partial<AddOnLandingPageRow> = {}): AddOnLandingPageRow {
  return { key: 'spring', name: 'Spring open day', slug: 'spring-open-day', state: 'draft', language: 'en', draft: SAMPLE_V1, published: null, publishedAt: null, updatedAt: '2026-12-08T10:00:00Z', ...over };
}

function setup(over: Partial<AddOnLandingCanvasProps> = {}, page = row()) {
  const written: Record<string, unknown>[] = [];
  let n = 0;
  const write = vi.fn(async (values: Record<string, unknown>) => {
    written.push(values);
    n += 1;
    return { ...page, ...(values as Partial<AddOnLandingPageRow>), updatedAt: `2026-12-08T10:00:0${n}Z` };
  });
  const props: AddOnLandingCanvasProps = {
    addOn: 'pages',
    page,
    canEdit: true,
    canDraft: true,
    write,
    reload: vi.fn(async () => page),
    onBack: vi.fn(),
    addressOf: (slug) => `https://shop.example/x/pages/${slug}`,
    ...over,
  };
  const view = render(<LandingCanvas {...props} />);
  return { props, write, written, view };
}

describe('the shell around it', () => {
  it('names the page in the top bar while it is open, and gives the add-on its title back when it goes', async () => {
    function Title() {
      return <output data-testid="title">{usePageTitle() ?? 'Home'}</output>;
    }
    const props: AddOnLandingCanvasProps = { addOn: 'pages', page: row(), canEdit: true, canDraft: false, write: vi.fn(), reload: vi.fn(), onBack: vi.fn(), addressOf: (slug) => `/x/pages/${slug}` };
    const tree = (open: boolean) => (
      <PageActionsProvider>
        <Title />
        <PageActions title="Landing pages" />
        {open ? <LandingCanvas {...props} /> : null}
      </PageActionsProvider>
    );
    const view = render(tree(true));
    await waitFor(() => expect(screen.getByTestId('title').textContent).toBe('Spring open day'));
    view.rerender(tree(false));
    await waitFor(() => expect(screen.getByTestId('title').textContent).toBe('Landing pages'));
  });
});

describe('opening a row', () => {
  it('converts a version 1 page and keeps a version 2 one', () => {
    const v1 = openLanding(row());
    expect(v1.from).toBe('v1');
    expect(aiMarked(v1.document)).toHaveLength(1);
    const v2 = openLanding(row({ draft: sampleLanding() }));
    expect(v2.from).toBe('v2');
    const broken = openLanding(row({ draft: '{not json', published: SAMPLE_V1 }));
    expect(broken).toMatchObject({ from: 'v1', unreadable: true });
    expect(openLanding(row({ draft: null })).from).toBe('empty');
  });

  it('lists what stops a publish', () => {
    const doc = openLanding(row()).document;
    expect(publishProblems(doc, 'spring-open-day', false)).toEqual(['marked']);
    expect(publishProblems(doc, 'API', true)).toEqual(['marked', 'slug', 'unreadable']);
  });

  it('turns Milo’s draft into operations that replace the sections', () => {
    const doc = sampleLanding();
    const ops = draftOps(doc, { v: 1, title: 'x', description: 'y', blocks: [{ id: 'one', kind: 'heading', text: 'Hello', milo: true }] }, 'en')!;
    expect(ops.filter((op) => op.op === 'remove')).toHaveLength(doc.pages[0]!.sections.length);
    expect(ops.filter((op) => op.op === 'insert')).toHaveLength(1);
    expect(draftOps(doc, { nope: true }, 'en')).toBeNull();
  });

  it('says once that the page was made in the older editor', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByText(/made in the older editor/)).toBeNull();
    expect(screen.getByDisplayValue('Spring open day')).toBeTruthy();
  });
});

describe('saving', () => {
  it('writes the draft once the change is still, and says All changes saved', async () => {
    const user = userEvent.setup();
    const { written } = setup({}, row({ draft: sampleLanding() }));
    const title = screen.getByRole('textbox', { name: 'Title' });
    await user.type(title, 'abc');
    expect(screen.getByText('Saving')).toBeTruthy();
    await waitFor(() => expect(written).toHaveLength(1), { timeout: 2000 });
    expect(written[0]).toHaveProperty('draft');
    expect((written[0]!['draft'] as { v: number }).v).toBe(2);
    await waitFor(() => expect(screen.getByText('All changes saved')).toBeTruthy());
  });

  it('says another person’s save under a waiting change, and reloads', async () => {
    const user = userEvent.setup();
    const { props, view } = setup({}, row({ draft: sampleLanding() }));
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'x');
    view.rerender(<LandingCanvas {...props} page={row({ draft: sampleLanding(), updatedAt: '2026-12-08T11:00:00Z' })} />);
    expect(screen.getByRole('alert').textContent).toContain('Changed by someone else: reload');
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    expect(props.reload).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByText('Changed by someone else: reload')).toBeNull());
  });
});

describe('publishing', () => {
  it('stops a marked page and shows the marked section', async () => {
    const user = userEvent.setup();
    const { write } = setup();
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    const pop = screen.getByRole('alertdialog', { name: 'Not ready to publish' });
    expect(within(pop).getByText('Some sections still carry Milo’s mark. Look at each one, or press “Looks right”.')).toBeTruthy();
    await user.click(within(pop).getByRole('button', { name: 'Show me' }));
    expect(screen.getByRole('button', { name: 'Looks right' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Looks right' }));
    expect(write).not.toHaveBeenCalledWith(expect.objectContaining({ state: 'live' }));
  });

  it('publishes a clean page through the add-on’s write, and shows the seal’s refusal', async () => {
    const user = userEvent.setup();
    const { write, written } = setup({}, row({ draft: sampleLanding() }));
    // The sample's questions section carries a mark: look at it first.
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    await user.click(screen.getByRole('button', { name: 'Show me' }));
    await user.click(screen.getByRole('button', { name: 'Looks right' }));
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Publish this page?' })).getByRole('button', { name: 'Publish now' }));
    await waitFor(() => expect(written.some((one) => one['state'] === 'live')).toBe(true));
    expect(screen.getByRole('dialog', { name: 'Live' })).toBeTruthy();

    write.mockRejectedValueOnce(new ApiError(422, 'VALIDATION_FAILED', 'no', null, { reason: 'landing-unparsable' }));
    await user.click(screen.getByRole('button', { name: 'Publish the changes' }));
    await waitFor(() => expect(screen.getByRole('alertdialog', { name: 'Not ready to publish' })).toBeTruthy());
    expect(screen.getByText('This page can’t be published: Adminium can’t draw it as it is. Check each section.')).toBeTruthy();
  });
});

describe('the reader role', () => {
  it('reads only', () => {
    setup({ canEdit: false });
    expect(screen.getByText('You can read this page. People with the editor role change it.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Draft with Milo' })).toBeNull();
  });
});

describe('Milo', () => {
  it('drafts the page into marked sections', async () => {
    const user = userEvent.setup();
    draftReply = { data: { page: { v: 1, title: 'Open day', description: 'Come in on Saturday.', blocks: [{ id: 'h', kind: 'heading', text: 'Come and taste', milo: true }] }, left: [{ what: 'quote', block: 'q' }], tokens: 10 } };
    setup({}, row({ draft: sampleLanding() }));
    await user.click(screen.getByRole('button', { name: 'Draft with Milo' }));
    await user.type(screen.getByRole('textbox', { name: 'What is the page for?' }), 'An open day');
    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Draft it' }));
    });
    expect(posted[0]).toMatchObject({ path: '/api/v1/landing/pages/draft', body: { description: 'An open day', language: 'en', pageKey: 'spring' } });
    await waitFor(() => expect(screen.getByText('Milo drafted the page. Check each section.')).toBeTruthy());
    expect(screen.getByText(/Milo left out quotes/)).toBeTruthy();
    expect(screen.getAllByRole('treeitem').filter((item) => item.getAttribute('aria-label')?.includes('. Milo · check. Shown on ')).length).toBeGreaterThan(0);
  });
});

describe('the apps still reading pages the old way', () => {
  it('names each, to update or to rebuild, until Got it', async () => {
    const user = userEvent.setup();
    formatReply = { data: { addOns: [], apps: [{ key: 'maker', name: 'Maker shop', installId: 'm1', address: 'maker', copy: false, why: 'contract' }, { key: 'mine', name: 'My shop', installId: 'm2', address: 'mine', copy: true, why: 'asked' }] } };
    setup({}, row({ draft: sampleLanding() }));
    const band = await screen.findByText(/Maker shop shows no landing pages in its shop until it is updated\. My shop is your own copy/);
    expect(band.textContent).toContain('“Move this copy to the new page format”');
    await user.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByText(/Maker shop shows no landing pages/)).toBeNull();
  });

  it('is not asked for by the reader role', async () => {
    const { api } = await import('../../../app/api.js');
    vi.mocked(api.get).mockClear();
    setup({ canEdit: false }, row({ draft: sampleLanding() }));
    expect(vi.mocked(api.get).mock.calls.map(([path]) => path)).not.toContain('/api/v1/landing/page-format');
  });
});

describe('opening with Milo', () => {
  it('shows Milo’s panel at once when asked, for someone who may draft, and the page as always otherwise', () => {
    setup({ openMilo: true }, row({ draft: sampleLanding() }));
    expect(screen.getByRole('textbox', { name: 'What is the page for?' })).toBeTruthy();
  });

  it('opens as always for someone who may not draft', () => {
    setup({ openMilo: true, canDraft: false }, row({ draft: sampleLanding() }));
    expect(screen.queryByRole('textbox', { name: 'What is the page for?' })).toBeNull();
  });
});
