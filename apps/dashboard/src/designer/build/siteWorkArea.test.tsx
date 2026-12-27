// SPDX-License-Identifier: MIT
/**
 * A site session's work area:
 *
 *  1. It reads the session's `site/site.json` and draws it on the canvas.
 *  2. A change is written once, a moment after the last one, with the hash it read; the next write names the new hash.
 *  3. A file changed elsewhere is a conflict, and the line says so.
 *  4. A session without a readable site says so.
 *  4b. With the site route the site is read with its rev and kept through the operations route, based on the rev the
 *      Designer's last change made; without it, the file.
 *  6. The Designer's changes (`site-ops` events) are drawn once each, carry the AI mark, and its own Undo takes them back;
 *     the Agent tab talks about the selected element.
 *  5. The operations store sends a burst's operations with the rev it is based on, moves past the Designer's
 *     changes, keeps a failed write's operations for the next one, and calls a stale rev a conflict.
 *  7. Publishing: "Not online yet" until the first Publish; the dialog lists the AI's marks and asks for "I've looked at
 *     these", says what anyone can see and where forms go; its Publish clears the marks, waits for the save and
 *     publishes that rev, then "Published · live to visitors" until the next change. A server without the route says
 *     so; a refusal lists the site check's reasons; the latest `site-published` event counts as published.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { findNode, type SiteDocument } from '@adminium/site';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../app/api.js';
import { AppToastProvider } from '../../pages/toasts.js';
import { installTestI18n } from '../../i18n/testing.js';
import type { DesignerSession } from '../api.js';
import type { AiChange } from '../canvas/site/SiteEditor.js';
import { sampleSite } from '../canvas/canvas.fixture.js';

interface Saved {
  path: string;
  content: string;
  base: string;
}
let files: { path: string; content: string }[] = [];
let saves: Saved[] = [];
let refuse = false;
let formEntries: { table: string; writable: readonly string[]; requires: readonly string[] }[] = [];
let sent: { baseRev: number; ops: readonly unknown[]; undo?: boolean }[] = [];
/** The site route's answer; null: this server has no route yet (404). */
let route: { document: SiteDocument; rev: number } | null = null;
/** The publish route: what it answers; null: this server has none (404). */
let publishReply: { rev: number } | ApiError | null = null;
let published: { rev: number }[] = [];
/** The published read: the copy visitors see; null: none, or no route yet (404). */
let publishedCopy: { rev: number; document: SiteDocument; at?: string } | null = null;
/** The privacy page's reach check; null: it can't be read. */
let reachState: string | null = null;
/** The server's Designer mode; null: no system info. */
let designerMode: 'local' | 'live' | null = null;
/** The session's picture spots. */
let spots: unknown[] = [];
/** The render reports the canvas sent. */
let rendered: Record<string, unknown>[] = [];

vi.mock('../../app/api.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../app/api.js')>();
  return {
    ...real,
    api: {
      ...real.api,
      get: async (path: string) => {
        if (path === '/api/v1/sites/pizza') return { published: false, rev: null, anyone: [{ table: 'Menu items', columns: ['name', 'price'] }], formsInto: [{ table: 'Messages' }] };
        if (path === '/api/v1/system/info') {
          if (designerMode === null) throw new real.ApiError(404, 'NOT_FOUND', 'Not found', null);
          return { designer: { mode: designerMode, link: false } };
        }
        if (path === '/api/v1/privacy/reach') {
          if (reachState === null) throw new real.ApiError(403, 'FORBIDDEN', 'Not yours', null);
          return { data: { state: reachState, origin: null, checkedAt: '2026-12-08T12:00:00Z', proxyUnchecked: false } };
        }
        if (path === '/api/v1/designer/sessions/s1/site/published') {
          if (publishedCopy === null) throw new real.ApiError(404, 'SITE_UNPUBLISHED', 'Not published', null);
          return publishedCopy;
        }
        return real.api.get(path);
      },
      put: async (path: string, body: unknown) => {
        if (path !== '/api/v1/designer/sessions/s1/site/rendered') return real.api.put(path, body);
        rendered.push(body as Record<string, unknown>);
        return undefined;
      },
      post: async (path: string, body: unknown) => {
        if (path !== '/api/v1/designer/sessions/s1/site/publish') return real.api.post(path, body);
        if (publishReply === null) throw new real.ApiError(404, 'NOT_FOUND', 'Not found', null);
        if (publishReply instanceof Error) throw publishReply;
        published.push(body as { rev: number });
        return { published: publishReply };
      },
    },
  };
});

vi.mock('../api.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../api.js')>();
  return {
    ...real,
    designerApi: {
      ...real.designerApi,
      files: async () => ({ groups: [{ id: 'app', files: files.map((file) => ({ path: file.path, name: file.path, hash: 'h0' })) }] }),
      fileContent: async (_id: string, path: string) => {
        const file = files.find((one) => one.path === path);
        if (file === undefined) throw new ApiError(404, 'NOT_FOUND', 'Not found', null);
        return { path, content: file.content, hash: 'h0' };
      },
      pictures: async () => ({ spots }),
      site: async () => {
        if (route === null) throw new ApiError(404, 'NOT_FOUND', 'Not found', null);
        return { ...route, published: null };
      },
      siteFormEntry: async (_id: string, body: { table: string; writable: readonly string[]; requires: readonly string[] }) => {
        formEntries.push(body);
        return { applied: true, version: 2 };
      },
      siteOps: async (_id: string, save: { baseRev: number; ops: readonly unknown[]; undo?: boolean }) => {
        if (refuse) throw new ApiError(409, 'SITE_REV', 'the site is at rev 9', null);
        sent.push(save);
        return { rev: save.baseRev + 1 };
      },
      saveFiles: async (_id: string, written: readonly Saved[]) => {
        if (refuse) throw new ApiError(409, 'FILE_CHANGED', 'Changed', null);
        saves.push(...written);
        return { files: written.map((file) => ({ path: file.path, hash: `h${String(saves.length)}` })) };
      },
    },
  };
});

const { readSite, SiteWorkArea, siteOpsOf } = await import('./SiteWorkArea.js');
const { useSiteSave } = await import('../canvas/site/siteSave.js');
const { sitePublishedOf } = await import('../canvas/site/sitePublish.js');
const { sitePictures } = await import('./SiteWorkArea.js');
const { publishedWhen } = await import('./SiteWorkArea.js');
const { forgetDesktopProject } = await import('../parts/DesktopProject.js');

beforeAll(() => {
  installTestI18n();
  // No canvas here: contrast is not measured (jsdom has none to read a colour with).
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
});
beforeEach(() => {
  files = [{ path: 'apps/pizza/site/site.json', content: JSON.stringify(sampleSite()) }];
  saves = [];
  sent = [];
  refuse = false;
  formEntries = [];
  route = null;
  publishReply = null;
  published = [];
  publishedCopy = null;
  reachState = null;
  designerMode = null;
  rendered = [];
  spots = [];
  forgetDesktopProject();
  Reflect.deleteProperty(window, 'adminiumDesktop');
});

const session = { id: 's1', kind: 'site', site: { appKey: 'pizza' } } as DesignerSession;

function renderArea(more: { aiOps?: AiChange[]; agent?: boolean; publishedRev?: number } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const draw = (aiOps: AiChange[] | undefined) => (
    <QueryClientProvider client={client}>
      <AppToastProvider>
        <div className="h-[800px]">
          <SiteWorkArea
            session={session}
            working={false}
            turnsDone={0}
            {...(aiOps === undefined ? {} : { aiOps })}
            {...(more.agent === true ? { agent: <p>The chat</p> } : {})}
            {...(more.publishedRev === undefined ? {} : { publishedRev: more.publishedRev })}
          />
        </div>
      </AppToastProvider>
    </QueryClientProvider>
  );
  const view = render(draw(more.aiOps));
  return { ...view, again: (aiOps: AiChange[]) => view.rerender(draw(aiOps)) };
}

const nodeIn = (id: string) => screen.getByRole('group', { name: 'Desktop frame, editing' }).querySelector(`[data-node-id="${id}"]`)!;

describe('the site work area', () => {
  it('draws the session’s site and writes a change with the hash it read', async () => {
    const user = userEvent.setup();
    renderArea();
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    fireEvent.click(nodeIn('hero'));
    await user.click(screen.getByRole('button', { name: 'Looks right' }));
    expect(screen.getByText('Saving…')).toBeTruthy();
    await waitFor(() => expect(saves).toHaveLength(1), { timeout: 3000 });
    expect(saves[0]!.path).toBe('apps/pizza/site/site.json');
    expect(saves[0]!.base).toBe('h0');
    const written = JSON.parse(saves[0]!.content) as SiteDocument;
    expect(written.pages[0]!.sections[0]!.ai).toBeUndefined();
    await screen.findByText('Saved');
  });

  it('says so when the file changed elsewhere', async () => {
    refuse = true;
    const user = userEvent.setup();
    renderArea();
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    fireEvent.click(nodeIn('hero'));
    await user.click(screen.getByRole('button', { name: 'Looks right' }));
    await screen.findByText('The site changed elsewhere. Reload it to go on.', undefined, { timeout: 3000 });
  });

  it('says so when the session has no site to read', async () => {
    files = [];
    renderArea();
    expect((await screen.findByRole('alert')).textContent).toBe('This session’s site can’t be read. Ask the Designer to check it.');
  });
});

describe('a site’s pictures', () => {
  const spot = (id: string, more: Record<string, unknown> = {}) => ({ id, label: `The ${id}`, thumb: `/files/${id}.webp`, licence: { code: 'own', name: '', title: '', creator: '' }, ...more });

  it('are drawn by their file, under the document’s own alt text, and one with no file is left to its description', () => {
    const site = { ...sampleSite(), logo: { src: 'oven', alt: 'site.name' } } as SiteDocument;
    const { slot, tiles } = sitePictures([spot('oven'), spot('door'), spot('empty', { thumb: null, licence: null })] as never, site);
    const { container } = render(<>{slot({ src: 'oven', alt: 'site.name' }, { alt: 'An oven', decorative: false })}</>);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/files/oven.webp');
    expect(container.querySelector('img')?.getAttribute('alt')).toBe('An oven');
    expect(slot({ src: 'empty', decorative: true }, { alt: '', decorative: true })).toBeNull();
    expect(slot({ src: 'gone', decorative: true }, { alt: '', decorative: true })).toBeNull();
    // A tile puts the picture as the site already words it, or as one that only decorates.
    expect(tiles.map((one) => [one.id, one.picture])).toEqual([
      ['oven', { src: 'oven', alt: 'site.name' }],
      ['door', { src: 'door', decorative: true }],
    ]);
  });

  it('are listed under Assets', async () => {
    spots = [spot('oven')];
    const user = userEvent.setup();
    renderArea();
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    await user.click(screen.getByRole('tab', { name: 'Assets' }));
    expect(await screen.findByText('The oven')).toBeTruthy();
    expect(screen.queryByText('No pictures yet.')).toBeNull();
  });
});

describe('keeping a site', () => {
  it('writes once after the last change, and names the hash the last write gave', async () => {
    const { fileStore } = await import('../canvas/site/siteSave.js');
    const store = fileStore('s1', 'site/site.json', 'h0');
    const { result } = renderHook(() => useSiteSave(store, 5));
    const one = sampleSite();
    act(() => {
      result.current.schedule(one);
      result.current.schedule({ ...one, rev: 2 });
    });
    await waitFor(() => expect(result.current.state).toBe('saved'));
    expect(saves).toHaveLength(1);
    expect((JSON.parse(saves[0]!.content) as SiteDocument).rev).toBe(2);
    act(() => result.current.schedule({ ...one, rev: 3 }));
    await waitFor(() => expect(saves).toHaveLength(2));
    expect(saves[1]!.base).toBe('h1');
  });
});

describe('the operations store', () => {
  const op = (value: string) => ({ op: 'set' as const, target: { node: 'about-p' }, key: 'name', value });

  it('sends the operations of a burst with the rev it is based on', async () => {
    const { opsStore } = await import('../canvas/site/siteSave.js');
    const store = opsStore('s1', 4);
    const { result } = renderHook(() => useSiteSave(store, 5));
    act(() => {
      result.current.schedule(sampleSite(), [op('a')]);
      result.current.schedule(sampleSite(), [op('b')]);
    });
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({ baseRev: 4, ops: [op('a'), op('b')], undo: true });
    store.seen(7);
    act(() => result.current.schedule(sampleSite(), [op('c')]));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]!.baseRev).toBe(7);
    expect(store.rev()).toBe(8);
  });

  it('sends a long burst 500 operations at a time, each on the rev the last gave', async () => {
    const { opsStore, SITE_OPS_PER_WRITE } = await import('../canvas/site/siteSave.js');
    const ops = Array.from({ length: SITE_OPS_PER_WRITE + 2 }, (_, at) => op(String(at)));
    expect(await opsStore('s1', 4).save({ document: sampleSite(), ops })).toBe('saved');
    expect(sent.map((one) => [one.baseRev, one.ops.length])).toEqual([
      [4, SITE_OPS_PER_WRITE],
      [5, 2],
    ]);
  });

  it('calls a stale rev a conflict', async () => {
    refuse = true;
    const { opsStore } = await import('../canvas/site/siteSave.js');
    expect(await opsStore('s1', 4).save({ document: sampleSite(), ops: [op('a')] })).toBe('conflict');
  });

  it('keeps a failed write’s operations for the next one', async () => {
    let fail = true;
    const tried: unknown[][] = [];
    const store = {
      save: async ({ ops }: { ops: unknown[] }) => {
        tried.push(ops);
        if (fail) throw new Error('offline');
        return 'saved' as const;
      },
    };
    const { result } = renderHook(() => useSiteSave(store, 5));
    act(() => result.current.schedule(sampleSite(), [op('a')]));
    await waitFor(() => expect(result.current.state).toBe('failed'));
    fail = false;
    act(() => result.current.schedule(sampleSite(), [op('b')]));
    await waitFor(() => expect(result.current.state).toBe('saved'));
    expect(tried.at(-1)).toEqual([op('a'), op('b')]);
  });
});

describe('the Designer’s changes and the Agent tab', () => {
  const named = (value: string): AiChange => ({ id: value, ops: [{ op: 'set', target: { node: 'about-p' }, key: 'name', value }] });
  const agentTab = () => screen.getByRole('tab', { name: 'Agent' });

  it('reads them from the session’s events', () => {
    const events = [
      { seq: 3, kind: 'text' },
      { seq: 4, kind: 'site-ops', ops: named('x').ops, rev: 5, ai: true },
      { seq: 5, kind: 'site-ops', ops: 'not a list', ai: true },
      // The person's own save, come back: drawn already.
      { seq: 6, kind: 'site-ops', ops: named('y').ops, rev: 6 },
    ];
    expect(siteOpsOf(events)).toEqual([{ id: '4', ops: named('x').ops, rev: 5 }]);
  });

  it('draws each once with its mark, and takes the latest back from the Agent tab', async () => {
    const user = userEvent.setup();
    const { again } = renderArea({ agent: true });
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    again([named('First')]);
    again([named('First'), named('Second')]);
    again([named('First'), named('Second')]);
    await waitFor(() => expect(saves.length + sent.length).toBe(0));
    await user.click(agentTab());
    expect(screen.getByText('The chat')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo the Designer’s change' }));
    // Taking it back is the person's change, written like one.
    await waitFor(() => expect(saves).toHaveLength(1), { timeout: 3000 });
    const kept = JSON.parse(saves[0]!.content) as SiteDocument;
    expect(findNode(kept, 'about-p')!.node.name).toBe('First');
    expect(findNode(kept, 'about-p')!.node.ai).toBe(true);
  });

  it('talks about the selected element, and Clear takes it off', async () => {
    const user = userEvent.setup();
    renderArea({ agent: true });
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    fireEvent.click(nodeIn('hero-h'));
    await user.click(screen.getByRole('button', { name: 'Ask the Designer' }));
    expect(agentTab().getAttribute('aria-selected')).toBe('true');
    const panel = screen.getByRole('tabpanel', { name: 'Agent' });
    expect(within(panel).getByText('Talking about: Heading · H1 on Home')).toBeTruthy();
    await user.click(within(panel).getByRole('button', { name: 'Clear “Heading · H1 on Home”' }));
    expect(within(panel).queryByText('Talking about: Heading · H1 on Home')).toBeNull();
  });
});

describe('the site route', () => {
  it('reads the site with its rev, or the file where there is no route', async () => {
    expect((await readSite('s1')).from).toBe('file');
    route = { document: sampleSite(), rev: 4 };
    expect(await readSite('s1')).toMatchObject({ from: 'route', rev: 4, tag: 'rev-4' });
  });

  it('keeps a change through the operations route, based on the Designer’s last rev', async () => {
    route = { document: sampleSite(), rev: 4 };
    const user = userEvent.setup();
    const { again } = renderArea();
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    again([{ id: '9', ops: [{ op: 'set', target: { node: 'about-p' }, key: 'name', value: 'Designer’s' }], rev: 7 }]);
    fireEvent.click(nodeIn('hero'));
    await user.click(screen.getByRole('button', { name: 'Looks right' }));
    await waitFor(() => expect(sent).toHaveLength(1), { timeout: 3000 });
    expect(sent[0]!.baseRev).toBe(7);
    expect(sent[0]!.ops).toEqual([{ op: 'set', target: { node: 'hero' }, key: 'ai' }]);
    expect(saves).toHaveLength(0);
  });
});

describe('publishing', () => {
  const bar = () => screen.getByRole('group', { name: 'Publishing' });
  const publishIn = (where: HTMLElement) => within(where).getByRole('button', { name: 'Publish' });

  it('clears the AI’s marks, waits for the save, and publishes that rev', async () => {
    route = { document: sampleSite(), rev: 4 };
    publishReply = { rev: 5 };
    const user = userEvent.setup();
    renderArea();
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    expect(within(bar()).getByText('Not online yet')).toBeTruthy();
    await user.click(publishIn(bar()));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('This site isn’t online yet. Publishing opens it to anyone who has the address.')).toBeTruthy();
    expect(within(dialog).getByText('The AI changed 1 part since you last published')).toBeTruthy();
    expect(await within(dialog).findByText('Anyone can see: Menu items: name, price')).toBeTruthy();
    expect(within(dialog).getByText('Forms go into: Messages')).toBeTruthy();
    expect((publishIn(dialog) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(dialog).getByRole('checkbox', { name: 'I’ve looked at these' }));
    await user.click(publishIn(dialog));
    await waitFor(() => expect(published).toEqual([{ rev: 5 }]));
    // The marks were cleared as the person's change, saved before the publish.
    expect(sent).toEqual([{ baseRev: 4, ops: [{ op: 'set', target: { node: 'hero' }, key: 'ai' }], undo: true }]);
    expect(await screen.findByText('Published: visitors see it now.')).toBeTruthy();
    await waitFor(() => expect(within(bar()).getByText('Published · live to visitors')).toBeTruthy());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows a marked part from the dialog', async () => {
    route = { document: sampleSite(), rev: 4 };
    const user = userEvent.setup();
    renderArea();
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    await user.click(publishIn(bar()));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /^Show Home: / }));
    expect(screen.queryByRole('dialog')).toBeNull();
    // Selected: its mark's card is open.
    expect(screen.getByRole('button', { name: 'Looks right' })).toBeTruthy();
  });

  it('says so where the server has no publish route yet', async () => {
    route = { document: sampleSite(), rev: 4 };
    const user = userEvent.setup();
    renderArea();
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    await user.click(publishIn(bar()));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: 'I’ve looked at these' }));
    await user.click(publishIn(dialog));
    expect(await screen.findByText('Publishing isn’t on this server yet.')).toBeTruthy();
    expect(within(bar()).getByText('Not online yet')).toBeTruthy();
  });

  it('lists the site check’s reasons when the server refuses', async () => {
    route = { document: sampleSite(), rev: 4 };
    publishReply = new ApiError(422, 'VALIDATION_FAILED', 'The site can’t be published yet', null, {
      reason: 'SITE_CHECK',
      rev: 4,
      blocking: [
        { code: 'data', where: 'hero', words: 'The hero reads a setting the app does not have.' },
        { code: 'words', where: 'de-DE', words: '2 words missing in de-DE.' },
      ],
      advice: [],
    });
    const user = userEvent.setup();
    renderArea({ agent: true });
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    await user.click(publishIn(bar()));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: 'I’ve looked at these' }));
    await user.click(publishIn(dialog));
    expect(await screen.findByText('The hero reads a setting the app does not have.')).toBeTruthy();
    expect(screen.getByText('2 words missing in de-DE.')).toBeTruthy();
    const refused = screen.getByRole('alertdialog', { name: 'Not published. Fix these first:' });
    // Show me only where the reason is on the canvas: the hero, not a language. It selects it.
    expect(within(refused).getAllByRole('button', { name: 'Show me' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Ask the Designer' })).toBeNull();
    await user.click(within(refused).getByRole('button', { name: 'Show me' }));
    expect(await screen.findByRole('button', { name: 'Ask the Designer' })).toBeTruthy();
  });

  it('offers a form\'s missing forms entry on the refusal, and takes it as the person', async () => {
    route = { document: sampleSite(), rev: 4 };
    publishReply = new ApiError(422, 'VALIDATION_FAILED', 'The site can’t be published yet', null, {
      reason: 'SITE_CHECK',
      rev: 4,
      blocking: [
        { code: 'data', where: 'hero', words: 'The form writes into bookings, which no forms entry lets it.', fix: { kind: 'form-entry', table: 'bookings', writable: ['name', 'day'], requires: ['name'] } },
        { code: 'words', where: 'de-DE', words: '2 words missing in de-DE.', fix: { kind: 'something-else' } },
      ],
      advice: [],
    });
    const user = userEvent.setup();
    renderArea({ agent: true });
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    await user.click(publishIn(bar()));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: 'I’ve looked at these' }));
    await user.click(publishIn(dialog));
    const refused = await screen.findByRole('alertdialog', { name: 'Not published. Fix these first:' });
    // Only the fix the canvas knows is offered.
    expect(within(refused).getAllByRole('button', { name: 'Let the form write' })).toHaveLength(1);
    await user.click(within(refused).getByRole('button', { name: 'Let the form write' }));
    expect(formEntries).toEqual([{ table: 'bookings', writable: ['name', 'day'], requires: ['name'] }]);
    expect(await screen.findByText('The form can write into bookings now. Publish again.')).toBeTruthy();
    expect(screen.queryByText('The form writes into bookings, which no forms entry lets it.')).toBeNull();
    expect(screen.getByText('2 words missing in de-DE.')).toBeTruthy();
  });

  it('says to publish again when something else is writing', async () => {
    route = { document: sampleSite(), rev: 4 };
    publishReply = new ApiError(409, 'CONFLICT', 'The app is being changed.', null, { reason: 'TURN_RUNNING', busy: 'turn' });
    const user = userEvent.setup();
    renderArea();
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    await user.click(publishIn(bar()));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: 'I’ve looked at these' }));
    await user.click(publishIn(dialog));
    expect(await screen.findByText('The app is being changed. Publish again in a moment.')).toBeTruthy();
  });

  it('draws the published copy in Preview as visitor', async () => {
    route = { document: sampleSite(), rev: 6 };
    publishedCopy = { rev: 4, document: sampleSite() };
    const user = userEvent.setup();
    renderArea({ publishedRev: 4 });
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    expect(within(bar()).getByText('Unpublished changes')).toBeTruthy();
    await waitFor(async () => {
      await user.click(within(bar()).getByRole('button', { name: 'Preview as visitor' }));
      expect(screen.getByText('Preview as visitor: what visitors see now · published as version 4')).toBeTruthy();
    });
    expect(screen.getByRole('main', { name: 'Preview as visitor' })).toBeTruthy();
  });

  it('says when the copy was published where the server gives the time', () => {
    const now = Date.parse('2026-12-08T12:00:00Z');
    expect(publishedWhen({ rev: 4, document: null, at: '2026-12-08T11:55:00Z' }, now)).toBe('5 min. ago');
    expect(publishedWhen({ rev: 4, document: null, at: null }, now)).toBe('as version 4');
    expect(publishedWhen({ rev: 4, document: null, at: 'not a time' }, now)).toBe('as version 4');
  });

  it('says when visitors can’t reach this server, in the Studio site card’s words', async () => {
    route = { document: sampleSite(), rev: 4 };
    reachState = 'this-computer';
    const user = userEvent.setup();
    renderArea();
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    await user.click(await within(bar()).findByRole('button', { name: 'Visitors can’t reach this server yet' }));
    const why = screen.getByRole('dialog', { name: 'Visitors can’t reach this server yet' });
    expect(within(why).getByText('This server has no public https address.')).toBeTruthy();
    expect(within(why).getByRole('link', { name: 'Open the address settings' }).getAttribute('href')).toBe('/studio/settings#email-link-origin');
  });

  it('says nothing of reach while visitors can reach it, or the check can’t be read', async () => {
    route = { document: sampleSite(), rev: 4 };
    renderArea();
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    await waitFor(() => expect(within(bar()).getByText('Not online yet')).toBeTruthy());
    expect(within(bar()).queryByRole('button', { name: 'Visitors can’t reach this server yet' })).toBeNull();
  });

  it('under `adminium design`, shows it at this computer’s address, with nowhere to put it online from a browser', async () => {
    route = { document: sampleSite(), rev: 4 };
    publishReply = { rev: 5 };
    designerMode = 'local';
    const user = userEvent.setup();
    renderArea();
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    const here = await within(bar()).findByRole('button', { name: 'Show it at this computer’s address' });
    expect(within(bar()).queryByRole('button', { name: 'Put it online' })).toBeNull();
    expect(within(bar()).queryByRole('button', { name: 'Publish' })).toBeNull();
    await user.click(here);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: 'I’ve looked at these' }));
    await user.click(publishIn(dialog));
    await waitFor(() => expect(published).toEqual([{ rev: 5 }]));
    // It says where, and opens it there: the preview's name, not the Designer's own.
    const address = `http://localhost${window.location.port === '' ? '' : `:${window.location.port}`}/apps/pizza/customer/`;
    expect(await screen.findByText('Published. It’s at this computer’s address now.')).toBeTruthy();
    expect(screen.getByText(address)).toBeTruthy();
    expect((await within(bar()).findByRole('link', { name: 'Open the site' })).getAttribute('href')).toBe(address);
  });

  it('in the desktop app, puts it online through Share, or Export on an app older than sharing', async () => {
    route = { document: sampleSite(), rev: 4 };
    const project = { info: async () => ({ name: 'Harbor Pizza', displayPath: '~/Adminium/harbor-pizza', mode: 'design' }), share: async () => undefined };
    Object.defineProperty(window, 'adminiumDesktop', { value: { platform: 'darwin', project }, configurable: true });
    const user = userEvent.setup();
    const view = renderArea();
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    await user.click(await within(bar()).findByRole('button', { name: 'Put it online' }));
    expect(await screen.findByRole('dialog', { name: 'Before you share' })).toBeTruthy();
    view.unmount();
    forgetDesktopProject();
    Object.defineProperty(window, 'adminiumDesktop', { value: { platform: 'darwin', project: { info: project.info, export: async () => undefined } }, configurable: true });
    renderArea();
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    await user.click(await within(bar()).findByRole('button', { name: 'Put it online' }));
    expect(await screen.findByRole('dialog', { name: 'Export Harbor Pizza' })).toBeTruthy();
  });

  it('sends what the canvas measured on the frame it drew, with the rev it drew', async () => {
    route = { document: sampleSite(), rev: 4 };
    renderArea();
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    await waitFor(() => expect(rendered).toHaveLength(1), { timeout: 4000 });
    expect(rendered[0]).toMatchObject({ rev: 4, page: 'home', frame: 'desktop', theme: 'light', lang: 'en' });
    expect(Array.isArray(rendered[0]!['findings'])).toBe(true);
  });

  it('reads the latest published rev from the session’s events', () => {
    expect(sitePublishedOf([{ kind: 'text' }])).toBeUndefined();
    expect(sitePublishedOf([{ kind: 'site-published', rev: 3 }, { kind: 'site-ops' }, { kind: 'site-published', rev: 6 }, { kind: 'site-published', rev: 'x' }])).toBe(6);
  });

  it('counts the latest site-published event, and a change after it is unpublished', async () => {
    route = { document: sampleSite(), rev: 4 };
    const user = userEvent.setup();
    renderArea({ publishedRev: 4 });
    await screen.findByRole('group', { name: 'Desktop frame, editing' });
    expect(within(bar()).getByText('Published · live to visitors')).toBeTruthy();
    // A server without the published read: Preview says where visitors see it, not that nothing is published.
    await user.click(within(bar()).getByRole('button', { name: 'Preview as visitor' }));
    expect(await screen.findByText('The published copy can’t be shown here yet. Visitors see it at the site’s address.')).toBeTruthy();
    fireEvent.click(nodeIn('hero'));
    await user.click(screen.getByRole('button', { name: 'Looks right' }));
    expect(within(bar()).getByText('Unpublished changes')).toBeTruthy();
    await waitFor(() => expect(sent).toHaveLength(1), { timeout: 3000 });
    expect(within(bar()).getByText('Unpublished changes')).toBeTruthy();
  });
});
