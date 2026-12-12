// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The install check's word on what the app's roles may do at its desk beyond
 * answering a ticket (`desk:@:assign|merge|release|macros|reports|settings`):
 * handing tickets to others, merging them, letting held mail through, the
 * macros, the reports and the desk's settings. Said by role name before
 * anyone agrees; an update that adds one says it again on its review.
 */
import { ShieldAlert } from 'lucide-react';

import { t } from '../../i18n/t.js';
import { namesList } from './addOnWords.js';

export type DeskRight = 'assign' | 'merge' | 'release' | 'macros' | 'reports' | 'settings';

export const DESK_RIGHTS: readonly DeskRight[] = ['assign', 'merge', 'release', 'macros', 'reports', 'settings'];

/** One right, said with the roles that hold it. */
export function deskRightSentence(action: DeskRight, roles: string): string {
  if (action === 'assign') return t('studio:hostedApps.install.deskGrants.assign', '{roles} can hand tickets to other people at the desk.', { roles });
  if (action === 'merge') return t('studio:hostedApps.install.deskGrants.merge', '{roles} can merge tickets and undo a merge.', { roles });
  if (action === 'release') return t('studio:hostedApps.install.deskGrants.release', '{roles} can let held mail through to the desk.', { roles });
  if (action === 'macros') return t('studio:hostedApps.install.deskGrants.macros', '{roles} can edit the desk’s saved replies.', { roles });
  if (action === 'reports') return t('studio:hostedApps.install.deskGrants.reports', '{roles} can read the desk’s reports.', { roles });
  return t('studio:hostedApps.install.deskGrants.settings', '{roles} can change the desk’s settings.', { roles });
}

/** The sentences for a list of grants, one per right that any role holds. */
export function DeskRightLines({ grants }: { grants: readonly { roleName: string; action: DeskRight }[] }) {
  return (
    <>
      {DESK_RIGHTS.map((action) => {
        const roles = [...new Set(grants.filter((grant) => grant.action === action).map((grant) => grant.roleName))];
        return roles.length === 0 ? null : (
          <p key={action} className="mt-1 text-[12px] leading-[1.5] text-fg-muted">
            {deskRightSentence(action, namesList(roles))}
          </p>
        );
      })}
    </>
  );
}

export function DeskGrantsCard({ grants }: { grants: readonly { role: string; roleName: string; action: DeskRight }[] }) {
  if (grants.length === 0) return null;
  return (
    <section className="rounded-[14px] border border-warn/30 bg-warn-soft p-[14px]" data-testid="desk-grants">
      <h3 className="flex items-center gap-[9px] text-[13px] font-extrabold">
        <ShieldAlert aria-hidden className="size-4 text-warn" />
        {t('studio:hostedApps.install.deskGrants.title', 'Some roles can do more at the desk')}
      </h3>
      <DeskRightLines grants={grants} />
    </section>
  );
}
