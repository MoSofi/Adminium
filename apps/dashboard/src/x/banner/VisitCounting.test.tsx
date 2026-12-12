// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Visit counting drawn on its own, as a site's page mounts it: the measuring script is loaded only on a site's page
 * (and, for its clicks alone, on a landing page it can name), only after a yes to measuring, and only where the server
 * says its measures or clicks count; and the slot draws nothing until
 * its read has words and something to show. The panel marks a "yes" apart from a "no", and "Say no" is a full-size
 * target, as the comp draws them.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { visitBannerWords } from '@adminium/legal-kit';

import VisitCounting from './VisitCounting.js';
import { drawsAnything, VisitCountingSlot } from './VisitCountingSlot.js';
import type { VisitChoice } from './visitChoice.js';

const startMeasuring = vi.fn();
vi.mock('./measure.js', () => ({ startMeasuring: (door: string, what: unknown, _now: unknown, page?: string) => (page === undefined ? startMeasuring(door, what) : startMeasuring(door, what, page)) }));

const WORDS = visitBannerWords('en-US');
const HELD: VisitChoice & { words: typeof WORDS } = {
  ask: [],
  groups: ['measure'],
  said: { measure: 'yes' },
  optOut: false,
  gpc: false,
  footer: true,
  notice: false,
  decisions: { views: 'count', measure: 'count' },
  held: true,
  since: {},
  awaitingLegalRead: false,
  words: WORDS,
};

beforeEach(() => {
  startMeasuring.mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the measuring script', () => {
  it('is loaded on a site\'s page after a yes, where measuring counts', async () => {
    render(<VisitCounting first={HELD} door="site:marrow-lane" language="en-US" privacyNotice={null} />);
    await waitFor(() => expect(startMeasuring).toHaveBeenCalledWith('site:marrow-lane', { sizes: true, clicks: false }));
  });

  it('measures clicks alone where only clicks count', async () => {
    render(<VisitCounting first={{ ...HELD, decisions: { views: 'count', measure: 'ask', clicks: 'count' } }} door="site:marrow-lane" language="en-US" privacyNotice={null} />);
    await waitFor(() => expect(startMeasuring).toHaveBeenCalledWith('site:marrow-lane', { sizes: false, clicks: true }));
  });

  it('measures a landing page\'s clicks alone, sent with its address, where clicks count', async () => {
    render(<VisitCounting first={{ ...HELD, decisions: { views: 'count', measure: 'count', clicks: 'count' } }} door="pages" page="open-day" language="en-US" privacyNotice={null} />);
    await waitFor(() => expect(startMeasuring).toHaveBeenCalledWith('pages', { sizes: false, clicks: true }, 'open-day'));
  });

  it('is not loaded on a landing page where clicks are not counted, nor on one it cannot name', async () => {
    for (const [page, first] of [
      ['open-day', HELD],
      [undefined, { ...HELD, decisions: { views: 'count', clicks: 'count' } }],
      ['open-day', { ...HELD, said: { measure: 'no' as const }, decisions: { views: 'count', clicks: 'count' } }],
    ] as const) {
      render(<VisitCounting first={first} door="pages" page={page} language="en-US" privacyNotice={null} />);
      await act(async () => {
        await Promise.resolve();
      });
      cleanup();
    }
    expect(startMeasuring).not.toHaveBeenCalled();
  });

  it('is never loaded on a form\'s page, without a yes, where measuring is not counted, or after "Don\'t measure my visits"', async () => {
    for (const [door, first] of [
      ['forms', HELD],
      ['site:marrow-lane', { ...HELD, said: { measure: 'no' as const } }],
      ['site:marrow-lane', { ...HELD, decisions: { views: 'count', measure: 'ask' } }],
      ['site:marrow-lane', { ...HELD, optOut: true }],
    ] as const) {
      render(<VisitCounting first={first} door={door} language="en-US" privacyNotice={null} />);
      await act(async () => {
        await Promise.resolve();
      });
      cleanup();
    }
    expect(startMeasuring).not.toHaveBeenCalled();
  });
});

describe('the slot', () => {
  it('draws only a read with words and something to show', () => {
    expect(drawsAnything(null)).toBe(false);
    expect(drawsAnything({ ...HELD, words: undefined })).toBe(false);
    expect(drawsAnything({ ...HELD, held: false, footer: false })).toBe(false);
    expect(drawsAnything({ ...HELD, held: false, footer: false, notice: true })).toBe(true);
    expect(drawsAnything(HELD)).toBe(true);
  });

  it('on a site\'s page, without a shell to dock in, the band stands at the foot of the page', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ...HELD, ask: ['measure'], said: {}, held: false }), { status: 200 })));
    render(<VisitCountingSlot door="site:marrow-lane" language="en-US" privacyNotice={null} />);
    const band = await screen.findByTestId('x-banner');
    expect(band.hasAttribute('data-docked')).toBe(false);
    expect(vi.mocked(fetch).mock.calls[0]![0]).toBe('/x/choice?door=site%3Amarrow-lane&language=en-US');
  });
});

describe('as the comp draws it', () => {
  it('marks a "yes" in the panel apart from a "no"', () => {
    render(<VisitCounting first={{ ...HELD, groups: ['measure', 'link'], said: { measure: 'yes', link: 'no' }, since: { measure: Date.UTC(2026, 11, 8) } }} door="forms" language="en-US" privacyNotice={null} />);
    fireEvent.click(screen.getByRole('button', { name: WORDS.footerLink }));
    const answers = [...screen.getByTestId('x-visit-panel').querySelectorAll('dd')];
    expect(answers.map((one) => one.hasAttribute('data-yes'))).toEqual([true, false]);
    expect(answers[1]!.textContent).toBe(WORDS.no);
  });

  it('draws "Say no" on the notice line as a full-size target', () => {
    render(<VisitCounting first={{ ...HELD, said: {}, notice: true, held: false }} door="forms" language="en-US" privacyNotice="https://shop.example/privacy" />);
    expect(screen.getByRole('button', { name: WORDS.sayNo }).classList.contains('x-vc-say')).toBe(true);
  });
});
