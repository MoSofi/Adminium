// SPDX-License-Identifier: AGPL-3.0-only
/** The Studio › Templates stories draw (a story that throws reads as a VRT timeout). */
import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import { WithDesigner, WithoutDesigner } from './templates.stories.js';

beforeAll(() => {
  installTestI18n();
});

describe('Studio › Templates stories', () => {
  it('draws the cards with Remix', () => {
    render(WithDesigner.render());
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.getAllByRole('button', { name: 'Remix' })).toHaveLength(3);
  });

  it('draws the cards without the Designer', () => {
    render(WithoutDesigner.render());
    expect(screen.getAllByText('Remix needs Adminium Designer')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Remix' })).toBeNull();
  });
});
