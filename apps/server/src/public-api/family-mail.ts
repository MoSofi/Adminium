// SPDX-License-Identifier: MIT
/**
 * HOW MUCH MAIL ONE PERSON MAY HAVE A STUDIO SEND TO OTHERS.
 *
 * A guardian names an address and Adminium, or the app, writes to it: a
 * child's own sign-in, an invitation to follow a child. The caps on an
 * address protect that address; nothing kept one signed-in person from
 * writing to a new stranger every second, in the studio's name. So both kinds
 * are counted on who asks: five a day and twenty in thirty days, whatever
 * became of the earlier ones. Taking one back, or ending it, frees nothing.
 *
 * Each count is one conditional step on one row, so of fifteen asked for at
 * once five are counted and ten refused. Counted before the address is looked
 * up: the answer never says whose it is.
 */
import { createHash } from 'node:crypto';

import type { PublicChallengesRepo } from '@adminium/meta';

import { normalisedAddress } from '../memberships/signup.js';

const DAY_MS = 86_400_000;
export const FAMILY_MAILS_DAY = 5;
export const FAMILY_MAILS_MONTH = 20;
const PURPOSE = 'family-mail';

/** Who asks, whichever session or device they ask from: the mailbox they sign in with, so `me+1@` and `me+2@` are one. */
export const familyMailSubject = (connectionId: string, tableId: string, address: string): string => `family:${createHash('sha256').update(JSON.stringify([connectionId, tableId, normalisedAddress(address)])).digest('hex')}`;

/** Counts one mail against who asks. False, and nothing counted, when they have had their share. */
export async function countFamilyMail(challenges: Pick<PublicChallengesRepo, 'chargeWindow' | 'refundWindow'>, keyId: string, subject: string, now: number): Promise<boolean> {
  const day = { purpose: PURPOSE, windowMs: DAY_MS };
  if (!(await challenges.chargeWindow(subject, keyId, { ...day, max: FAMILY_MAILS_DAY }, now))) return false;
  if (await challenges.chargeWindow(subject, keyId, { purpose: PURPOSE, windowMs: 30 * DAY_MS, max: FAMILY_MAILS_MONTH }, now)) return true;
  await challenges.refundWindow(subject, day, now);
  return false;
}
