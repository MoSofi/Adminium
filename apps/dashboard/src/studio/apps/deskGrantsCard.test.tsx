// SPDX-License-Identifier: MIT
/**
 * What an app's roles may do at its desk beyond answering is said before
 * anyone installs it, right by right, and an update that newly gives one says
 * so and is what sends `roleGrants`.
 */
import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import type { AppInstallPlan } from './appsApi.js';
import { DeskGrantsCard } from './DeskGrantsCard.js';
import { RoleGrantsAddedCard } from './PrivacyGrantsCard.js';
import { asksGrants, grantsAddedOf } from './UpdateReviewDialog.js';

const LEAD = { role: 'helpdesk-lead', roleName: 'Lead' };
const BOSS = { role: 'helpdesk-boss', roleName: 'Boss' };
const plan = (deskGrants: AppInstallPlan['deskGrants']): AppInstallPlan => ({ deskGrants }) as AppInstallPlan;

describe('what a role may do at the desk', () => {
  beforeAll(async () => {
    await installTestI18n();
  });

  it('is said on the install check, one line per right with every role that holds it', () => {
    render(
      <DeskGrantsCard
        grants={[
          { ...LEAD, action: 'assign' },
          { ...BOSS, action: 'assign' },
          { ...LEAD, action: 'merge' },
          { ...BOSS, action: 'release' },
          { ...BOSS, action: 'macros' },
          { ...BOSS, action: 'reports' },
          { ...BOSS, action: 'settings' },
          { role: 'helpdesk-intake', roleName: 'Intake', action: 'intake' },
        ]}
      />,
    );
    const card = screen.getByTestId('desk-grants');
    expect(card.textContent).toContain('Some roles can do more at the desk');
    expect([...card.querySelectorAll('p')].map((line) => line.textContent)).toEqual([
      'Lead and Boss can hand tickets to other people at the desk.',
      'Lead can merge tickets and undo a merge.',
      'Boss can let held mail through to the desk.',
      'Boss can edit the desk’s saved replies.',
      'Boss can read the desk’s reports.',
      'Boss can change the desk’s settings.',
      'A key made from Intake can open requests at the desk from another service, for people it has signed in and for guests who confirm by email. It reads nothing.',
    ]);
  });

  it('shows nothing when no role holds one', () => {
    const { container } = render(<DeskGrantsCard grants={[]} />);
    expect(container.textContent).toBe('');
  });

  it('an update that newly gives one says so', () => {
    render(<RoleGrantsAddedCard privacy={[]} addOn={[]} desk={[{ ...LEAD, action: 'merge' }]} />);
    expect(screen.getByTestId('role-grants-added').textContent).toContain('Lead can merge tickets and undo a merge.');
  });

  it('an update asks only for a right newly given', () => {
    expect(asksGrants(plan([{ ...LEAD, action: 'reports', added: true }]))).toBe(true);
    expect(grantsAddedOf(plan([{ ...LEAD, action: 'reports', added: true }, { ...LEAD, action: 'assign' }])).desk).toEqual([{ ...LEAD, action: 'reports', added: true }]);
    expect(asksGrants(plan([{ ...LEAD, action: 'assign' }]))).toBe(false);
    expect(asksGrants(plan(undefined))).toBe(false);
  });
});
