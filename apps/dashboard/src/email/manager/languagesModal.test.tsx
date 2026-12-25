// SPDX-License-Identifier: MIT
/** The Email languages dialog: what is kept is ticked, and Save posts the whole list, in the server's order. */
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from '../../app/query.js';
import { installTestI18n } from '../../i18n/testing.js';
import { jsonResponse } from '../../test/fixtures.js';
import { LanguagesModal } from './LanguagesModal.js';

const REPLY = {
  languages: [
    { locale: 'en_US', kept: false, edited: 0 },
    { locale: 'de_DE', kept: true, edited: 2 },
    { locale: 'fr_FR', kept: false, edited: 0 },
  ],
  defaultLocale: 'de_DE',
};

let restore: () => void;
beforeAll(() => {
  restore = installTestI18n();
});
afterAll(() => restore());
afterEach(() => vi.unstubAllGlobals());

function show() {
  const puts: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((_input: unknown, init?: RequestInit) => {
      if (init?.method === 'PUT') puts.push(JSON.parse(String(init.body)));
      return Promise.resolve(jsonResponse(200, REPLY));
    }),
  );
  const onSaved = vi.fn();
  render(
    <QueryClientProvider client={createQueryClient()}>
      <LanguagesModal onClose={() => undefined} onSaved={onSaved} />
    </QueryClientProvider>,
  );
  return { puts, onSaved };
}

const save = () => screen.getByTestId('email-languages-save') as HTMLButtonElement;

describe('LanguagesModal', () => {
  it('ticks what is kept, and saves the list with the one added', async () => {
    const user = userEvent.setup();
    const { puts, onSaved } = show();
    const german = await screen.findByTestId('email-language-de_DE');
    expect(german.getAttribute('aria-checked')).toBe('true');
    expect(german.textContent).toContain('Your server’s language');
    expect(save().disabled).toBe(true);
    await user.click(screen.getByTestId('email-language-fr_FR'));
    await user.click(save());
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(puts).toEqual([{ locales: ['de_DE', 'fr_FR'] }]);
  });

  it('selects all, says that edited templates stay, and never saves none', async () => {
    const user = userEvent.setup();
    const { puts } = show();
    const german = await screen.findByTestId('email-language-de_DE');
    await user.click(german);
    expect(german.textContent).toContain('Templates you edited in this language stay');
    expect(screen.getByRole('alert').textContent).toBe('Keep at least one language.');
    expect(save().disabled).toBe(true);
    await user.click(screen.getByTestId('email-languages-all'));
    await user.click(save());
    await waitFor(() => expect(puts).toEqual([{ locales: ['en_US', 'de_DE', 'fr_FR'] }]));
  });
});
