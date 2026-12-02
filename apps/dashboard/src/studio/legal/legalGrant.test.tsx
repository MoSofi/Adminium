// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The legal grant (`legal:@:edit`) is said at install as well as at update,
 * in the same words: the install review's card and the update dialog's line
 * name the same roles with the same sentence.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { LegalGrantsCard, RoleGrantsAddedCard } from '../apps/PrivacyGrantsCard.js';

afterEach(() => {
  cleanup();
});

const GRANTS = [
  { role: 'owner', roleName: 'Shop owner' },
  { role: 'manager', roleName: 'Manager' },
];

describe('the legal grant', () => {
  it('is said at install, by role name', () => {
    render(<LegalGrantsCard grants={GRANTS} />);
    const card = screen.getByTestId('legal-grants');
    expect(within(card).getByRole('heading', { name: 'A role can write the legal texts' })).toBeTruthy();
    expect(card.textContent).toContain('Shop owner and Manager can write and publish this app’s legal texts and the business its customers read.');
  });

  it('says nothing when no role is given it', () => {
    const { container } = render(<LegalGrantsCard grants={[]} />);
    expect(container.textContent).toBe('');
  });

  it('uses the update dialog’s own sentence', () => {
    render(<LegalGrantsCard grants={GRANTS} />);
    const atInstall = screen.getByTestId('legal-grants').querySelector('p')!.textContent;
    cleanup();
    render(<RoleGrantsAddedCard privacy={[]} addOn={[]} legal={GRANTS} />);
    expect(screen.getByText(atInstall!)).toBeTruthy();
  });
});
