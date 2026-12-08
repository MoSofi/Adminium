// SPDX-License-Identifier: AGPL-3.0-only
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
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { findNode, type SiteDocument } from '@adminium/site';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../app/api.js';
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
let sent: { baseRev: number; ops: readonly unknown[]; undo?: boolean }[] = [];
/** The site route's answer; null: this server has no route yet (404). */
let route: { document: SiteDocument; rev: number } | null = null;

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
      site: async () => {
        if (route === null) throw new ApiError(404, 'NOT_FOUND', 'Not found', null);
        return { ...route, published: null };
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

beforeAll(() => installTestI18n());
beforeEach(() => {
  files = [{ path: 'apps/pizza/site/site.json', content: JSON.stringify(sampleSite()) }];
  saves = [];
  sent = [];
  refuse = false;
  route = null;
});

const session = { id: 's1', kind: 'site' } as DesignerSession;

function renderArea(more: { aiOps?: AiChange[]; agent?: boolean } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const draw = (aiOps: AiChange[] | undefined) => (
    <QueryClientProvider client={client}>
      <div className="h-[800px]">
        <SiteWorkArea session={session} working={false} turnsDone={0} {...(aiOps === undefined ? {} : { aiOps })} {...(more.agent === true ? { agent: <p>The chat</p> } : {})} />
      </div>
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
