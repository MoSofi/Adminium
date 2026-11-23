// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHETHER A NOTICE IS PROVED TO HAVE REACHED SOMEBODY.
 *
 * The person opening it proves it. Failing that, the relay accepting it does,
 * but only once nothing could still say otherwise: the grace period is over,
 * the address is not on the stop list, and a mail service's notices really are
 * arriving here, because a bounce nobody can hear of proves nothing.
 *
 * A "seen" soon after somebody else was issued a sign-in link for this person
 * is not proof (D30): whoever holds the link could have done the seeing.
 */
import type { MetaDb } from '@adminium/meta';

import type { ConsentService } from '../consent/index.js';
import { createNoticeEndpoints } from './notices/endpoints.js';

/** How long after an issued sign-in link a "seen" proves nothing. */
export const SEEN_AFTER_ISSUED_LINK_MS = 14 * 86_400_000;

export interface MailProofDeps {
  meta: MetaDb;
  secret: string;
  consent: { stop: Pick<ConsentService['stop'], 'has'> };
}

export interface NoticeProofInput {
  seenAt: number | null;
  /** When a sign-in link for this person was last issued by somebody else; null when none was. */
  linkIssuedAt?: number | null | undefined;
  relayAcceptedAt: number | null;
  address: string;
  graceEndsAt: number;
  now: number;
}

export interface NoticeProof {
  proved: boolean;
  by: 'seen' | 'relay' | null;
  missing: 'no-provider' | 'not-accepted' | 'grace' | 'stopped' | null;
}

function seenProves(seenAt: number | null, linkIssuedAt: number | null | undefined): boolean {
  if (seenAt === null) return false;
  if (linkIssuedAt === null || linkIssuedAt === undefined) return true;
  // Seen before the link existed: the link cannot have done it.
  return seenAt < linkIssuedAt || seenAt - linkIssuedAt > SEEN_AFTER_ISSUED_LINK_MS;
}

/** What proves this notice, or the first thing missing. A store that cannot be read throws: no answer is never a proof. */
export async function noticeProof(deps: MailProofDeps, input: NoticeProofInput): Promise<NoticeProof> {
  if (seenProves(input.seenAt, input.linkIssuedAt)) return { proved: true, by: 'seen', missing: null };
  const missing = (why: NonNullable<NoticeProof['missing']>): NoticeProof => ({ proved: false, by: null, missing: why });
  if (!(await createNoticeEndpoints({ meta: deps.meta, secret: deps.secret }).anyLive())) return missing('no-provider');
  if (input.relayAcceptedAt === null) return missing('not-accepted');
  // Before the grace: waiting does not take an address off the list.
  if (await deps.consent.stop.has(input.address)) return missing('stopped');
  if (input.now < input.graceEndsAt) return missing('grace');
  return { proved: true, by: 'relay', missing: null };
}
