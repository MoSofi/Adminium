// SPDX-License-Identifier: AGPL-3.0-only
/** Every kind of leave run, by the word HR asks for it with. */
import { closeRun } from './close.js';
import { closureRun } from './closure.js';
import { leaverRun } from './leaver.js';
import { openingRun } from './opening.js';
import { recountRun } from './recount.js';
import { termsRun } from './terms.js';
import type { RunKind } from './types.js';

export const LEAVE_RUN_KINDS: Readonly<Record<string, RunKind>> = { close: closeRun, recount: recountRun, terms: termsRun, leaver: leaverRun, closure: closureRun, opening: openingRun };
