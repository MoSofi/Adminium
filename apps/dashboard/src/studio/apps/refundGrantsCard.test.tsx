// SPDX-License-Identifier: MIT
/**
 * The install check's refund card: each role the app gives its refund right
 * starts ticked, and unticking one says so; an update that newly gives the
 * right says it among what the roles are given more.
 */
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { beforeAll, describe, expect, it } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import { RoleGrantsAddedCard } from './PrivacyGrantsCard.js';
import { RefundGrantsCard } from './RefundGrantsCard.js';
import type { AppInstallPlan } from './appsApi.js';
import { asksGrants } from './UpdateReviewDialog.js';

const GRANTS = [
  { role: 'counter-manager', roleName: 'Manager' },
  { role: 'counter-deputy', roleName: 'Deputy' },
];

function Harness({ seen }: { seen: (unticked: string[]) => void }) {
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(() => new Set());
  return (
    <RefundGrantsCard
      grants={GRANTS}
      unticked={unticked}
      onTick={(role, given) =>
        setUnticked((now) => {
          const next = new Set(now);
          if (given) next.delete(role);
          else next.add(role);
          seen([...next]);
          return next;
        })
      }
    />
  );
}

describe('the refund card', () => {
  beforeAll(async () => {
    await installTestI18n();
  });

  it('starts every role ticked, and says which one was unticked', async () => {
    let last: string[] = [];
    render(<Harness seen={(unticked) => (last = unticked)} />);
    expect(screen.getByTestId('refund-grants').textContent).toContain('Who may refund online payments');
    const deputy = screen.getByTestId('refund-grant-counter-deputy');
    expect(deputy.getAttribute('aria-checked') ?? deputy.getAttribute('data-state')).toMatch(/true|checked/);
    await userEvent.setup().click(deputy);
    expect(last).toEqual(['counter-deputy']);
  });

  it('shows nothing when no role refunds', () => {
    const { container } = render(<RefundGrantsCard grants={[]} unticked={new Set()} onTick={() => undefined} />);
    expect(container.textContent).toBe('');
  });

  it('says which roles an update lets buy labels, ask for refunds or declare customs', () => {
    render(
      <RoleGrantsAddedCard
        privacy={[]}
        addOn={[]}
        shipping={[
          { role: 'shop-packer', roleName: 'Packer', action: 'book' },
          { role: 'shop-owner', roleName: 'Owner', action: 'cancel' },
          { role: 'shop-owner', roleName: 'Owner', action: 'customs' },
        ]}
      />,
    );
    expect(screen.getByText('Packer can buy shipping labels, within the limits you set.')).toBeTruthy();
    expect(screen.getByText('Owner can ask for a shipping label to be refunded.')).toBeTruthy();
    expect(screen.getByText('Owner can declare customs for a parcel.')).toBeTruthy();
  });

  it('says whom an update newly lets record payments by hand, and opens the check for it', () => {
    const recordByAdded: NonNullable<AppInstallPlan['recordByAdded']> = [
      { table: 'orders', by: 'roles', roleNames: ['Till'] },
      { table: 'rentals', by: 'roles', roleNames: ['Till', 'Floor'] },
      { table: 'repairs', by: 'refund', roleNames: [] },
      { table: 'lessons', by: 'anyone', roleNames: [] },
    ];
    render(<RoleGrantsAddedCard privacy={[]} addOn={[]} recordBy={recordByAdded} />);
    expect([...screen.getByTestId('role-grants-added').querySelectorAll('p')].map((line) => line.textContent)).toEqual([
      'Till and Floor can record payments by hand.',
      'Whoever may give refunds in this app can also record payments by hand.',
      'Whoever may change a record that is paid for can now record payments on it by hand.',
    ]);
    expect(asksGrants({ recordByAdded } as AppInstallPlan)).toBe(true);
    expect(asksGrants({} as AppInstallPlan)).toBe(false);
  });

  it('names a role an update newly lets refund', () => {
    render(<RoleGrantsAddedCard privacy={[]} addOn={[]} refund={[{ role: 'counter-manager', roleName: 'Manager' }]} />);
    expect(screen.getByTestId('role-grants-added').textContent).toContain('Manager can give back money customers paid online');
  });
});
