// SPDX-License-Identifier: AGPL-3.0-only
/** Every move of a leave request, by the verb the door names it with. */
import { AppError, NotFoundError } from '../../errors.js';
import { backEarlyAsk, backEarlyConfirm } from './back-early.js';
import { cancel } from './cancel.js';
import { changeAsk, changeDecide } from './change.js';
import { decide } from './decide.js';
import type { VerbHandler } from './shared.js';
import { sickConfirmReturn, sickEnd, sickExtend } from './sick.js';
import { withdraw } from './withdraw.js';

export { assertSeen, LeaveRetried, sampleRefusal, type VerbCall } from './shared.js';

export const LEAVE_VERBS: Readonly<Record<string, VerbHandler>> = { cancel, decide, withdraw, 'change/ask': changeAsk, 'change/decide': changeDecide, 'back-early/ask': backEarlyAsk, 'back-early/confirm': backEarlyConfirm, 'sick/extend': sickExtend, 'sick/end': sickEnd, 'sick/confirm-return': sickConfirmReturn };

/** The move on the card each verb answers to: a verb the card does not offer this person is refused. */
export function moveOfVerb(verb: string, data: Readonly<Record<string, unknown>> | undefined): string | null {
  const declining = data?.['to'] === 'declined';
  switch (verb) {
    case 'decide':
      return declining ? 'decline' : 'approve';
    case 'change/decide':
      return declining ? 'decline-change' : 'approve-change';
    case 'back-early/confirm':
      return 'approve-change';
    case 'change/ask':
      return data?.['cancel'] === true ? 'ask-cancel' : 'change';
    case 'back-early/ask':
      return 'back-early';
    case 'sick/extend':
      return 'sick-extend';
    case 'sick/end':
      return 'sick-end';
    case 'sick/confirm-return':
      return 'confirm-return';
    case 'cancel':
    case 'withdraw':
      return verb;
    default:
      return null;
  }
}

/** A move the card does not offer: 403 to somebody it shows a card, and "not there" to anybody else. */
export const notOffered = (hasCard: boolean): AppError => (hasCard ? new AppError(403, 'LEAVE_NOT_DECIDER', 'This request does not offer you that.') : new NotFoundError('Record not found.'));
