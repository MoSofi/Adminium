// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Landing pages in the new format": a Pages add-on still writing version 1
 * is named to update, an app whose shop reads pages the old way to update,
 * a copy of the server's own to rebuild with the Designer's recipe; nothing
 * at all on a server without sites (the route answers 404) or with nothing
 * left to do.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse } from '../../test/fixtures.js';
import { PageFormatNote, pageFormatLines, type PageFormatNotes } from './PageFormatNote.js';

let restore: () => void;
beforeAll(() => {
  restore = installTestI18n();
});
afterAll(() => restore());
afterEach(() => vi.unstubAllGlobals());

const NOTES: PageFormatNotes = {
  addOns: [{ key: 'pages', name: 'Pages', installId: 'man_1', version: '1.0.39', connectionId: 'c1' }],
  apps: [
    { key: 'maker', name: 'Maker shop', installId: 'man_2', address: 'maker', copy: false, why: 'contract' },
    { key: 'my-shop', name: 'My shop', installId: 'man_3', address: 'my-shop', copy: true, why: 'asked' },
  ],
};

function draw(status: number, body: unknown, only?: 'apps') {
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(status, body)));
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <PageFormatNote {...(only === undefined ? {} : { only })} />
    </QueryClientProvider>,
  );
}

describe('landing pages in the new format', () => {
  it('names the add-on to update, the app to update and the copy to rebuild', async () => {
    draw(200, { data: NOTES });
    expect(await screen.findByText('Landing pages in the new format')).toBeTruthy();
    expect(screen.getByText(/Pages still writes its pages in the old format/)).toBeTruthy();
    expect(screen.getByText('Maker shop shows no landing pages in its shop until it is updated.')).toBeTruthy();
    expect(screen.getByText(/My shop is your own copy: .*“Move this copy to the new page format”/)).toBeTruthy();
  });

  it('leaves the add-ons out where asked, and says nothing with nothing to do', () => {
    expect(pageFormatLines(NOTES, 'apps')).toHaveLength(2);
    expect(pageFormatLines({ addOns: [], apps: [] })).toEqual([]);
  });

  it('shows nothing on a server without sites', async () => {
    const drawn = draw(404, { error: { code: 'NOT_FOUND', message: 'Nothing is served at this address.', requestId: 'r' } });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(drawn.container.querySelector('[data-part="page-format-note"]')).toBeNull();
  });
});
