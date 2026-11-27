// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Who may invite and stop an app's staff is said before anyone installs it, and
 * an update that newly gives it says so and is what sends `roleGrants`.
 */
import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import type { AppInstallPlan } from './appsApi.js';
import { LeaveReportGrantsCard, PeopleGrantsCard, RoleGrantsAddedCard } from './PrivacyGrantsCard.js';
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

describe('who may make the accountant\'s leave report', () => {
  const leave = (leaveReportGrants: AppInstallPlan['leaveReportGrants'], peopleGrants?: AppInstallPlan['peopleGrants']): AppInstallPlan =>
    ({ leaveReportGrants, peopleGrants }) as AppInstallPlan;

  beforeAll(async () => {
    await installTestI18n();
  });

  it('is said on the install check, sick days and the read log included', () => {
    render(<LeaveReportGrantsCard grants={[HR]} />);
    const card = screen.getByTestId('leave-report-grants').textContent;
    expect(card).toContain('A role can make the accountant’s leave report');
    expect(card).toContain('HR can download every staff member’s leave for a period, sick days included, as a file for payroll. Each report is kept in the read log.');
  });

  it('shows nothing when no role holds it', () => {
    const { container } = render(<LeaveReportGrantsCard grants={[]} />);
    expect(container.textContent).toBe('');
  });

  it('an update that newly gives it says so, alone and beside managing staff', () => {
    const { unmount } = render(<RoleGrantsAddedCard privacy={[]} addOn={[]} leaveReport={[HR]} />);
    expect(screen.getByTestId('role-grants-added').textContent).toContain('HR can download every staff member’s leave for a period, sick days included, as a file for payroll. Each report is kept in the read log.');
    unmount();
    render(<RoleGrantsAddedCard privacy={[]} addOn={[]} people={[HR]} leaveReport={[HR]} />);
    const both = screen.getByTestId('role-grants-added').textContent;
    expect(both).toContain('HR can invite this app’s staff');
    expect(both).toContain('HR can download every staff member’s leave for a period, sick days included, as a file for payroll. Each report is kept in the read log.');
  });

  it('an update asks only for a role newly given it', () => {
    expect(asksGrants(leave([{ ...HR, added: true }]))).toBe(true);
    expect(grantsAddedOf(leave([{ ...HR, added: true }])).leaveReport).toHaveLength(1);
    expect(asksGrants(leave([HR]))).toBe(false);
    expect(asksGrants(leave([HR], [{ ...HR, added: true }]))).toBe(true);
    expect(grantsAddedOf(leave([HR], [{ ...HR, added: true }])).leaveReport).toHaveLength(0);
    expect(asksGrants(leave(undefined))).toBe(false);
  });
});
