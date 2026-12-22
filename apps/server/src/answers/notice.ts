// SPDX-License-Identifier: MIT
/**
 * Telling the owner that a row would not take what an add-on answered: which
 * table, which row, why, and a link to it. Every active Super Admin, in their
 * own language, through the notifications system; one notice a day for each
 * rule, however many rows refused (each is in the audit log). Best effort: a
 * notice that cannot be written changes nothing.
 */
import { paymentSettingsRepo, rolesRepo, usersRepo, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import { recordPagePath } from '../automations/record-link.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { translatorFor } from '../i18n/server-i18n.js';
import { notify, type NotificationPublisher } from '../notifications/notify.js';
import { NOTICE_CLAIM_PREFIX } from '../payments/notices.js';

/** The notice's kind (what a person's notification settings switch). */
export const ANSWER_NOTICE_KIND = 'answers.refused';

const claimSchema = z.object({ at: z.number() }).strict();

export interface AnswerRefused {
  connectionId: string;
  view: SnapshotView;
  table: ResolvedTable;
  posting: string;
  /** The add-on that answered, by its key: its name is read from the catalogue. */
  addOn: string;
  addOnName: string;
  row: string;
  pk: Record<string, unknown>;
  /** The sentence the save was refused with; null when it is none a person reads. */
  reason: string | null;
}

/** How many were told; 0 when this rule's refusals were told today already. */
export async function tellAnswerRefused(deps: { meta: MetaDb; hub?: NotificationPublisher | undefined }, refused: AnswerRefused, at: number): Promise<number> {
  const { meta } = deps;
  const docs = paymentSettingsRepo(meta);
  const name = `${NOTICE_CLAIM_PREFIX}answers:${refused.connectionId}:${refused.table.id}:${refused.posting}:${new Date(at).toISOString().slice(0, 10)}`;
  let told = 0;
  try {
    const superAdmin = await rolesRepo(meta).findBySlug('super-admin');
    const people = superAdmin === null ? [] : await rolesRepo(meta).usersInRole(superAdmin.id);
    if (people.length === 0 || !(await docs.claim(name, claimSchema, { at }, at))) return 0;
    const table = refused.table.table?.label ?? refused.table.name;
    const actionUrl = await recordPagePath({ meta, source: { connectionId: refused.connectionId, table: refused.table, record: { pk: refused.pk } } as never }).catch(() => null);
    for (const userId of people) {
      try {
        if ((await usersRepo(meta).findById(userId))?.status !== 'active') continue;
        const i18n = await translatorFor(meta, userId);
        const values = { table, addOn: refused.addOnName, row: refused.row, reason: refused.reason ?? '' };
        await notify(
          meta,
          {
            userId,
            kind: ANSWER_NOTICE_KIND,
            title: i18n.t('addOns:answers.refused.title', { defaultValue: 'A record could not be updated from {addOn}', ...values }),
            body:
              refused.reason === null
                ? i18n.t('addOns:answers.refused.body', { defaultValue: '{table}, record {row}: the database refused what {addOn} reported. {addOn} itself is up to date. The audit log lists every record this happened to.', ...values })
                : i18n.t('addOns:answers.refused.bodyReason', { defaultValue: '{table}, record {row}: {reason} {addOn} itself is up to date. The audit log lists every record this happened to.', ...values }),
            entity: { connectionId: refused.connectionId, table: refused.table.id, pk: refused.pk },
            ...(actionUrl === null ? {} : { actionUrl }),
          },
          { at, ...(deps.hub === undefined ? {} : { hub: deps.hub }) },
        );
        told += 1;
      } catch {
        // One person's notice failing never stops the others'.
      }
    }
  } catch {
    return told;
  }
  // Told to nobody: let the day's claim go, so the next refusal tries again.
  if (told === 0) await docs.remove(name).catch(() => undefined);
  return told;
}
