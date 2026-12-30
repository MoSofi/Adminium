// SPDX-License-Identifier: MIT
/**
 * The dashboard's own errors, given to the server it came from: only on a
 * server somebody operates for its owner (`operated` in the bootstrap), where
 * they reach the owner's Logs page and, if the owner's switch is on, an
 * anonymous report (`apps/server/src/error-reports/`). The server keeps none
 * of an error's words in a report and checks everything sent here again.
 *
 * Loaded by the entry when the first error happens, never before.
 */
import { isMissingFile } from '@adminium/app-kit/screens';

import { api, ApiError } from './api.js';
import { isNetworkFailure } from './query.js';

/** An error is told once a minute at most, and this many in one sitting. */
const AGAIN_AFTER_MS = 60_000;
const MOST = 30;

const told = new Map<string, number>();
let sent = 0;

/** Tell the server of one error on `screen` (the route's pattern). A failure to tell it is let go: it must never become an error itself. */
export async function tellError(error: unknown, screen: string | undefined, now: number = Date.now()): Promise<void> {
  // What the server answered it knows already; a lost connection or a file an update took away is nobody's fault here.
  if (!(error instanceof Error) || error instanceof ApiError || error.name === 'AbortError' || isMissingFile(error) || isNetworkFailure(error)) return;
  const stack = error.stack ?? '';
  const key = `${error.name} ${stack.slice(0, 1_000)}`;
  if (stack === '' || sent >= MOST || now - (told.get(key) ?? -AGAIN_AFTER_MS) < AGAIN_AFTER_MS) return;
  told.set(key, now);
  sent += 1;
  await api
    .post('/api/v1/error-reports/browser', {
      name: error.name.slice(0, 100),
      message: error.message.slice(0, 2_000),
      stack: stack.slice(0, 16_000),
      ...(screen === undefined ? {} : { screen: screen.slice(0, 200) }),
    })
    .catch(() => undefined);
}
