// SPDX-License-Identifier: MIT
/**
 * The branded 404, fetched when an address leads nowhere: nobody's first
 * paint waits for it, and everybody's was carrying it. A fetch that fails
 * (the server went away since) draws the plain "not found" state, which is
 * in the first load like every other state.
 */
import { lazy, Suspense, type ComponentType } from 'react';

import type { NotFoundPageProps } from './NotFoundPage.js';
import { StateHero } from './StateHero.js';
import { SYSTEM_STATES } from './stateMap.js';

const Page = lazy(async (): Promise<{ default: ComponentType<NotFoundPageProps> }> =>
  import('./NotFoundPage.js').then(
    (mod) => ({ default: mod.NotFoundPage }),
    () => ({ default: ({ requestId }) => <StateHero spec={SYSTEM_STATES['not-found']} requestId={requestId} /> }),
  ),
);

export function NotFound(props: NotFoundPageProps) {
  return (
    <Suspense fallback={null}>
      <Page {...props} />
    </Suspense>
  );
}
