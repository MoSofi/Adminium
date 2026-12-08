// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site session's work area:
 *
 *  1. It reads the session's `site/site.json` and draws it on the canvas.
 *  2. A change is written once, a moment after the last one, with the hash it read; the next write names the new hash.
 *  3. A file changed elsewhere is a conflict, and the line says so.
 *  4. A session without a readable site says so.
 *  5. The operations store sends a burst's operations with the rev it is based on, moves past the Designer's
 *     changes, keeps a failed write's operations for the next one, and calls a stale rev a conflict.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { SiteDocument } from '@adminium/site';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../app/api.js';
import { installTestI18n } from '../../i18n/testing.js';
import type { DesignerSession } from '../api.js';
import { sampleSite } from '../canvas/canvas.fixture.js';

interface Saved {
  path: string;
  content: string;
  base: string;
}
let files: { path: string; content: string }[] = [];
let saves: Saved[] = [];
let refuse = false;
let sent: { baseRev: number; ops: readonly unknown[] }[] = [];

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
      siteOps: async (_id: string, save: { baseRev: number; ops: readonly unknown[] }) => {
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

const { SiteWorkArea } = await import('./SiteWorkArea.js');
const { useSiteSave } = await import('../canvas/site/siteSave.js');

beforeAll(() => installTestI18n());
beforeEach(() => {
  files = [{ path: 'apps/pizza/site/site.json', content: JSON.stringify(sampleSite()) }];
  saves = [];
  sent = [];
  refuse = false;
});

const session = { id: 's1', kind: 'site' } as DesignerSession;

function renderArea() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <div className="h-[800px]">
        <SiteWorkArea session={session} working={false} turnsDone={0} />
      </div>
    </QueryClientProvider>,
  );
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
    expect(sent[0]).toEqual({ baseRev: 4, ops: [op('a'), op('b')] });
    store.seen(7);
    act(() => result.current.schedule(sampleSite(), [op('c')]));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]!.baseRev).toBe(7);
    expect(store.rev()).toBe(8);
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
