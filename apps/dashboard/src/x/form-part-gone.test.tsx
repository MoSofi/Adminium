// SPDX-License-Identifier: MIT
/**
 * A form's page that is older than its server: an update took the file its
 * questions come in away. The page loads itself anew once, by itself; where
 * that did not help, "Try again" loads the page and not the old file's name.
 * Without a connection it asks again as before.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@adminium/i18n/react';

import { routeOf } from './route.js';
import { initXWords } from './words.js';
import { XApp } from './XApp.js';

vi.mock('./FormBody.js', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

const PAGE = {
  state: 'live',
  business: { name: 'Meridian', legalName: null, email: null, privacyNotice: null, hasLogo: false },
  accent: 'teal',
  today: '2026-11-01',
  form: { kind: 'form', language: 'en-US', languages: ['en-US'], anonymous: false, definition: { v: 1, kind: 'form', languages: ['en-US'], defaultLanguage: 'en-US', title: { 'en-US': 'Visit' }, questions: [], ending: { kind: 'words', words: { 'en-US': 'Thanks.' } } } },
};
const reload = vi.fn();
let online = true;
let asked = 0;

async function open(came: string | undefined): Promise<void> {
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue((came === undefined ? [] : [{ type: came }]) as never);
  const i18n = await initXWords('en_US');
  await act(async () => {
    render(
      <I18nProvider i18n={i18n}>
        <XApp route={routeOf('/x/forms/visit', '')} />
      </I18nProvider>,
    );
  });
}

beforeEach(() => {
  reload.mockClear();
  online = true;
  asked = 0;
  vi.stubGlobal('location', { ...window.location, reload });
  vi.stubGlobal('fetch', vi.fn(async () => {
    asked += 1;
    if (!online) throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(PAGE), { status: 200 });
  }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('a form whose questions no longer come', () => {
  it('loads the page anew by itself, once', async () => {
    await open('navigate');
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('This page could not be reached.')).toBeNull();
  });

  it.each([['it was loaded anew already', 'reload'], ['it cannot tell', undefined]])('says so where %s, and "Try again" loads the page', async (_when, came) => {
    await open(came);
    expect(await screen.findByText('This page could not be reached.')).toBeTruthy();
    expect(reload).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(asked).toBe(1);
  });

  it('asks for the form again, and never loads the page, without a connection', async () => {
    online = false;
    await open('navigate');
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await vi.waitFor(() => expect(asked).toBe(2));
    expect(reload).not.toHaveBeenCalled();
  });
});
