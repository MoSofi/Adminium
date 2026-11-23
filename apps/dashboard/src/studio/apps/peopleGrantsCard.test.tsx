// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Who may invite and stop an app's staff is said before anyone installs it, and
 * an update that newly gives it says so and is what sends `roleGrants`.
 */
import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import type { AppInstallPlan } from './appsApi.js';
import { PeopleGrantsCard, RoleGrantsAddedCard } from './PrivacyGrantsCard.js';
import { asksGrants, grantsAddedOf } from './UpdateReviewDialog.js';

const HR = { role: 'hr-hr', roleName: 'HR' };
const plan = (peopleGrants: AppInstallPlan['peopleGrants']): AppInstallPlan => ({ peopleGrants }) as AppInstallPlan;

describe('who may manage an app\'s staff', () => {
  beforeAll(async () => {
    await installTestI18n();
  });

  it('is said on the install check, with what they cannot do', () => {
    render(<PeopleGrantsCard grants={[HR]} />);
    const card = screen.getByTestId('people-grants').textContent;
    expect(card).toContain('A role can manage staff accounts');
    expect(card).toContain('HR can invite this app’s staff');
    expect(card).toContain('They can’t give anyone a role');
  });

  it('shows nothing when no role holds it', () => {
    const { container } = render(<PeopleGrantsCard grants={[]} />);
    expect(container.textContent).toBe('');
  });

  it('an update that newly gives it says so', () => {
    render(<RoleGrantsAddedCard privacy={[]} addOn={[]} people={[HR]} />);
    expect(screen.getByTestId('role-grants-added').textContent).toContain('HR can invite this app’s staff');
  });

  it('an update asks only for a role newly given it', () => {
    expect(asksGrants(plan([{ ...HR, added: true }]))).toBe(true);
    expect(grantsAddedOf(plan([{ ...HR, added: true }])).people).toHaveLength(1);
    expect(asksGrants(plan([HR]))).toBe(false);
    expect(asksGrants(plan(undefined))).toBe(false);
  });
});
