// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The `tracking` message namespace is DEFERRED: Tracking's words load with Studio › Privacy › Tracking or with
 * Analytics › Visitors › What is counted, never with the dashboard's first load. Each surface calls
 * {@link useTrackingMessages} under its own Suspense boundary before it draws. The hook is the guarded form: with no
 * i18n instance (a unit test, a story) it does not suspend, and the inline English is drawn.
 */
import { use } from 'react';

import { deferredMessagesReady } from '../i18n/deferredMessages.js';
import { getI18nInstance } from '../i18n/t.js';

/** For a route that waits before it paints. */
export function trackingMessagesReady(): Promise<void> {
  return deferredMessagesReady('tracking');
}

/** Suspends until the messages are in the store; a no-op without i18n. */
export function useTrackingMessages(): void {
  if (getI18nInstance() !== null) use(deferredMessagesReady('tracking'));
}
