// SPDX-License-Identifier: AGPL-3.0-only
/** The Studio › Templates stories draw (a story that throws reads as a VRT timeout). */
import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import meta, { WithDesigner, WithoutDesigner } from './templates.stories.js';

beforeAll(() => {
  installTestI18n();
});

describe('Studio › Templates stories', () => {
  it('lists only the two stories, not their helper', () => {
    expect(meta.excludeStories).toEqual(['TemplatesGrid']);
  });

  it('draws the cards with the Designer’s Remix', async () => {
    render(WithDesigner.render());
    expect(await screen.findAllByRole('button', { name: 'Remix' })).toHaveLength(3);
    expect(screen.getAllByRole('article')).toHaveLength(3);
  });

  it('draws the cards without the Designer', async () => {
    render(WithoutDesigner.render());
    expect(await screen.findAllByText('Remix needs Adminium Designer')).toHaveLength(3);
    expect(screen.getByText((_, el) => el?.tagName === 'CODE' && el.textContent === 'adminium new my-site --from template-pizzeria@1.0.0')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remix' })).toBeNull();
  });
});
