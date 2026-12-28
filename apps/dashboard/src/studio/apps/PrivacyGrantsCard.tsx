// SPDX-License-Identifier: MIT
/**
 * The install check's word on the app's roles that may find, download and
 * erase a person's data (`privacy:@:people`). That right reaches everything
 * the workspace keeps about one address, past every role's limits, so it is
 * said before anyone agrees, by role name.
 */
import { ShieldAlert } from 'lucide-react';

import { t } from '../../i18n/t.js';
import { namesList } from './addOnWords.js';
import { DeskRightLines, type DeskRight } from './DeskGrantsCard.js';

export function PrivacyGrantsCard({ grants }: { grants: readonly { role: string; roleName: string }[] }) {
  if (grants.length === 0) return null;
  return (
    <section className="rounded-[14px] border border-warn/30 bg-warn-soft p-[14px]" data-testid="privacy-grants">
      <h3 className="flex items-center gap-[9px] text-[13px] font-extrabold">
        <ShieldAlert aria-hidden className="size-4 text-warn" />
        {t('studio:hostedApps.install.privacyGrants.title', 'A role can erase people')}
      </h3>
      <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
        {t('studio:hostedApps.install.privacyGrants.body', '{roles} can find, download and erase everything this server keeps about a person, on the privacy page.', {
          roles: namesList(grants.map((grant) => grant.roleName)),
        })}
      </p>
    </section>
  );
}

/** The roles that would invite and stop the app's staff: said before anyone agrees to install it. */
export function PeopleGrantsCard({ grants }: { grants: readonly { role: string; roleName: string }[] }) {
  if (grants.length === 0) return null;
  return (
    <section className="rounded-[14px] border border-warn/30 bg-warn-soft p-[14px]" data-testid="people-grants">
      <h3 className="flex items-center gap-[9px] text-[13px] font-extrabold">
        <ShieldAlert aria-hidden className="size-4 text-warn" />
        {t('studio:hostedApps.install.peopleGrants.title', 'A role can manage staff accounts')}
      </h3>
      <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
        {t('studio:hostedApps.install.peopleGrants.body', '{roles} can invite this app’s staff, suspend them and issue them new sign-in links. They can’t give anyone a role.', {
          roles: namesList(grants.map((grant) => grant.roleName)),
        })}
      </p>
    </section>
  );
}

/** The roles that would make the accountant's leave report (`leave:@:report`): said before anyone agrees to install it. */
export function LeaveReportGrantsCard({ grants }: { grants: readonly { role: string; roleName: string }[] }) {
  if (grants.length === 0) return null;
  return (
    <section className="rounded-[14px] border border-warn/30 bg-warn-soft p-[14px]" data-testid="leave-report-grants">
      <h3 className="flex items-center gap-[9px] text-[13px] font-extrabold">
        <ShieldAlert aria-hidden className="size-4 text-warn" />
        {t('studio:hostedApps.install.leaveReportGrants.title', 'A role can make the accountant’s leave report')}
      </h3>
      <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
        {t('studio:hostedApps.install.leaveReportGrants.body', '{roles} can download every staff member’s leave for a period, sick days included, as a file for payroll. Each report is kept in the read log.', {
          roles: namesList(grants.map((grant) => grant.roleName)),
        })}
      </p>
    </section>
  );
}

/**
 * The roles that would write and publish the install's legal texts
 * (`legal:@:edit`): said before anyone agrees to install it, in the update's
 * own words for the same grant.
 */
export function LegalGrantsCard({ grants }: { grants: readonly { role: string; roleName: string }[] }) {
  if (grants.length === 0) return null;
  return (
    <section className="rounded-[14px] border border-warn/30 bg-warn-soft p-[14px]" data-testid="legal-grants">
      <h3 className="flex items-center gap-[9px] text-[13px] font-extrabold">
        <ShieldAlert aria-hidden className="size-4 text-warn" />
        {t('studio:hostedApps.install.legalGrants.title', 'A role can write the legal texts')}
      </h3>
      <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
        {t('studio:hostedApps.update.grantsAdded.legal', '{roles} can write and publish this app’s legal texts and the business its customers read.', {
          roles: namesList(grants.map((grant) => grant.roleName)),
        })}
      </p>
    </section>
  );
}

/**
 * An update's word on the grants its roles are given that the running
 * version's were not: finding and erasing people's data, or an add-on's
 * settings that every app it serves shares. Each is given once, so the update
 * would hand it over unasked; pressing Update is the say (`roleGrants`).
 */
export function RoleGrantsAddedCard({
  privacy,
  addOn,
  refund = [],
  people = [],
  leaveReport = [],
  legal = [],
  shipping = [],
  desk = [],
  recordBy = [],
}: {
  privacy: readonly { role: string; roleName: string }[];
  addOn: readonly { role: string; roleName: string; addOn: string }[];
  /** Roles newly given the app's refund right (`payments:@:refund`). */
  refund?: readonly { role: string; roleName: string }[];
  /** Roles newly given the app's people door (`people:@:manage`). */
  people?: readonly { role: string; roleName: string }[];
  /** Roles newly given the app's accountant's leave report (`leave:@:report`). */
  leaveReport?: readonly { role: string; roleName: string }[];
  /** Roles newly given the app's legal texts (`legal:@:edit`). */
  legal?: readonly { role: string; roleName: string }[];
  /** Roles newly given a right on the app's own labels (`shipping:@:book`, `:cancel`, `:customs`). */
  shipping?: readonly { role: string; roleName: string; action: 'book' | 'cancel' | 'customs' }[];
  /** Roles newly given a right at the app's desk (`desk:@:assign`, `:merge`, …). */
  desk?: readonly { role: string; roleName: string; action: DeskRight }[];
  /** Whom the version newly lets record payments by hand, table by table. */
  recordBy?: readonly { by: 'anyone' | 'refund' | 'roles'; roleNames: readonly string[] }[];
}) {
  if (privacy.length === 0 && addOn.length === 0 && refund.length === 0 && people.length === 0 && leaveReport.length === 0 && legal.length === 0 && shipping.length === 0 && desk.length === 0 && recordBy.length === 0) return null;
  const shippers = (action: 'book' | 'cancel' | 'customs') => [...new Set(shipping.filter((grant) => grant.action === action).map((grant) => grant.roleName))];
  const recorders = [...new Set(recordBy.flatMap((entry) => entry.roleNames))];
  const addOns = [...new Set(addOn.map((grant) => grant.addOn))];
  return (
    <section className="rounded-[14px] border border-warn/30 bg-warn-soft p-[14px]" data-testid="role-grants-added">
      <h3 className="flex items-center gap-[9px] text-[13px] font-extrabold">
        <ShieldAlert aria-hidden className="size-4 text-warn" />
        {t('studio:hostedApps.update.grantsAdded.title', 'This version gives its roles more')}
      </h3>
      {privacy.length === 0 ? null : (
        <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
          {t('studio:hostedApps.install.privacyGrants.body', '{roles} can find, download and erase everything this server keeps about a person, on the privacy page.', {
            roles: namesList(privacy.map((grant) => grant.roleName)),
          })}
        </p>
      )}
      {refund.length === 0 ? null : (
        <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
          {t('studio:hostedApps.update.grantsAdded.refund', '{roles} can give back money customers paid online for this app’s records.', {
            roles: namesList(refund.map((grant) => grant.roleName)),
          })}
        </p>
      )}
      {recorders.length === 0 ? null : (
        <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
          {t('studio:hostedApps.update.grantsAdded.recordByRoles', '{roles} can record payments by hand.', { roles: namesList(recorders) })}
        </p>
      )}
      {recordBy.some((entry) => entry.by === 'refund') ? (
        <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
          {t('studio:hostedApps.update.grantsAdded.recordByRefund', 'Whoever may give refunds in this app can also record payments by hand.')}
        </p>
      ) : null}
      {recordBy.some((entry) => entry.by === 'anyone') ? (
        <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
          {t('studio:hostedApps.update.grantsAdded.recordByAnyone', 'Whoever may change a record that is paid for can now record payments on it by hand.')}
        </p>
      ) : null}
      {people.length === 0 ? null : (
        <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
          {t('studio:hostedApps.install.peopleGrants.body', '{roles} can invite this app’s staff, suspend them and issue them new sign-in links. They can’t give anyone a role.', {
            roles: namesList(people.map((grant) => grant.roleName)),
          })}
        </p>
      )}
      {leaveReport.length === 0 ? null : (
        <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
          {t('studio:hostedApps.install.leaveReportGrants.body', '{roles} can download every staff member’s leave for a period, sick days included, as a file for payroll. Each report is kept in the read log.', {
            roles: namesList(leaveReport.map((grant) => grant.roleName)),
          })}
        </p>
      )}
      {legal.length === 0 ? null : (
        <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
          {t('studio:hostedApps.update.grantsAdded.legal', '{roles} can write and publish this app’s legal texts and the business its customers read.', {
            roles: namesList(legal.map((grant) => grant.roleName)),
          })}
        </p>
      )}
      {shippers('book').length === 0 ? null : (
        <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
          {t('studio:hostedApps.update.grantsAdded.shippingBook', '{roles} can buy shipping labels, within the limits you set.', { roles: namesList(shippers('book')) })}
        </p>
      )}
      {shippers('cancel').length === 0 ? null : (
        <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
          {t('studio:hostedApps.update.grantsAdded.shippingCancel', '{roles} can ask for a shipping label to be refunded.', { roles: namesList(shippers('cancel')) })}
        </p>
      )}
      {shippers('customs').length === 0 ? null : (
        <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
          {t('studio:hostedApps.update.grantsAdded.shippingCustoms', '{roles} can declare customs for a parcel.', { roles: namesList(shippers('customs')) })}
        </p>
      )}
      <DeskRightLines grants={desk} />
      {addOns.map((key) => (
        <p key={key} className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
          {t('studio:hostedApps.update.grantsAdded.addOnSettings', '{roles} can change the settings of {addOn}, which every app it serves shares.', {
            roles: namesList(addOn.filter((grant) => grant.addOn === key).map((grant) => grant.roleName)),
            addOn: key,
          })}
        </p>
      ))}
    </section>
  );
}
