// SPDX-License-Identifier: AGPL-3.0-only
/** Every move of a leave request, by the verb the door names it with. */
import { backEarlyAsk, backEarlyConfirm } from './back-early.js';
import { cancel } from './cancel.js';
import { changeAsk, changeDecide } from './change.js';
import { decide } from './decide.js';
import type { VerbHandler } from './shared.js';
import { sickConfirmReturn, sickEnd, sickExtend } from './sick.js';
import { withdraw } from './withdraw.js';

export { LeaveRetried, sampleRefusal, type VerbCall } from './shared.js';

export const LEAVE_VERBS: Readonly<Record<string, VerbHandler>> = { cancel, decide, withdraw, 'change/ask': changeAsk, 'change/decide': changeDecide, 'back-early/ask': backEarlyAsk, 'back-early/confirm': backEarlyConfirm, 'sick/extend': sickExtend, 'sick/end': sickEnd, 'sick/confirm-return': sickConfirmReturn };
