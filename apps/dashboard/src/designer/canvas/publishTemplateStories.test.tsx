// SPDX-License-Identifier: AGPL-3.0-only
/** The Publish as template stories draw (a story that throws reads as a VRT timeout). */
import { render, screen, within } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import { Check, Describe, PackSubmitClosed, Submit } from './publishTemplate.stories.js';

vi.mock('../../app/api.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../app/api.js')>();
  return { ...real, api: { ...real.api, get: async () => Promise.reject(new real.ApiError(503, 'OFFLINE', 'No server in a story', null)) } };
});

beforeAll(() => {
  installTestI18n();
});

describe('Publish as template stories', () => {
  it('draws Check with its findings and their buttons', async () => {
    render(Check.render());
    const dialog = await screen.findByRole('dialog', { name: 'Publish as template' });
    expect(within(dialog).getByText('1 to fix · 2 to look at · 1 note')).toBeTruthy();
    for (const name of ['Fix it', 'Add them', 'I confirm']) expect(within(dialog).getByRole('button', { name })).toBeTruthy();
  });

  it('draws Describe as a new version', async () => {
    render(Describe.render());
    const dialog = await screen.findByRole('dialog', { name: 'Publish as template' });
    expect(within(dialog).getByRole('status').textContent).toBe('New version of Pepperwell Pizza 1.0.0');
  });

  it('draws Pack with Submit closed and why', async () => {
    render(PackSubmitClosed.render());
    const dialog = await screen.findByRole('dialog', { name: 'Publish as template' });
    const submit = within(dialog).getByRole('button', { name: 'Submit to the catalog' });
    expect(submit.hasAttribute('disabled')).toBe(true);
    expect(within(dialog).getByText(/^Fix 1 thing first: A sample row/)).toBeTruthy();
    expect(within(dialog).getByText('template-pepperwell-pizza-1.0.1.tgz')).toBeTruthy();
  });

  it('draws Submit', async () => {
    render(Submit.render());
    expect(await screen.findByRole('dialog', { name: 'Submit Pepperwell Pizza to adminium.dev' })).toBeTruthy();
  });
});
