// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHETHER AN EXPIRY NOTICE REACHED ITS PERSON, asked of the mail proof each
 * time the gate reads it. The relay's stamp and the address are read live from
 * the outbox row the notice names (`expiry_notices.outbox_id`) and never kept
 * beside it: a bounce takes the stamp off that row, and so takes the proof away.
 * A "seen" soon after somebody else was handed a sign-in link for this person
 * proves nothing: whoever was handed the link could have done the seeing.
 * Whether it bounced is read beside the proof: its mail failed with no relay's
 * stamp, or its address is on the stop list.
 */
import type { Outbox } from '@adminium/manifest';
import { appOutboxesRepo, usersRepo } from '@adminium/meta';

import { instantOf } from '../../crud/states.js';
import type { Row } from '../../crud/mask.js';
import { noticeProof, type MailProofDeps } from '../../email/mail-proof.js';
import type { PeriodDeps } from './types.js';

export type NoticeProver = NonNullable<PeriodDeps['proveNotice']>;

export function noticeProver(deps: MailProofDeps & { appKeyOf: (connectionId: string, tableId: string) => Promise<string | null> }): NoticeProver {
  return async (target, db, input) => {
    let mail: { acceptedAt: number | null; address: string; failed: boolean } | null = null;
    if (input.outboxId !== null) {
      const appKey = await deps.appKeyOf(target.connectionId, target.table.id);
      const stored = appKey === null ? null : await appOutboxesRepo(deps.meta).findOnConnection(appKey, target.connectionId);
      const definition = stored === null ? null : (JSON.parse(stored.definition) as Outbox);
      const outbox = definition === null ? null : target.view.table(definition.table);
      const key = outbox?.primaryKey[0];
      if (definition !== null && outbox !== null && key !== undefined) {
        const whole = ['integer', 'bigint'].includes(outbox.columns.get(key)?.logicalType ?? '');
        const found = whole && !/^\d{1,18}$/.test(input.outboxId) ? undefined : ((await db.selectFrom(outbox.id as never).selectAll().where(db.dynamic.ref(key), '=', (whole ? Number(input.outboxId) : input.outboxId) as never).limit(1).executeTakeFirst()) as Row | undefined);
        const stamp = definition.columns.relayAcceptedAt;
        if (found !== undefined) {
          const acceptedAt = stamp === undefined ? null : instantOf(found[stamp]);
          mail = { acceptedAt, address: String(found[definition.columns.to] ?? ''), failed: acceptedAt === null && String(found[definition.columns.status] ?? '') === 'failed' };
        }
      }
    }
    const issued = input.userId === null ? null : ((await usersRepo(deps.meta).findById(input.userId))?.credentialIssuedAt ?? null);
    const proof = await noticeProof(deps, { seenAt: input.seenAt, linkIssuedAt: issued, relayAcceptedAt: mail?.acceptedAt ?? null, address: mail?.address ?? '', graceEndsAt: input.graceEndsAt, now: input.now });
    // A bounce is read with or without a mail service reporting here: the relay refused it, or the address is stopped.
    const bounced = !proof.proved && mail !== null && (mail.failed || (mail.address !== '' && (await deps.consent.stop.has(mail.address))));
    return { proved: proof.proved, missing: proof.missing, bounced };
  };
}
