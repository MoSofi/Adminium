// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Analytics place's route: `/analytics`, mounted under the signed-in app by `app/router.tsx`.
 *
 * LAZY, as the other occasionally opened surfaces are: this factory is imported by the router, so the place itself
 * (its tabs, its period control, the Overview's board) is a chunk of its own, paid for on the first open. Only the
 * address's check (`search.ts`) is here.
 *
 * No role check in the browser: the rail offers the row to whoever may open a board or see visitors, and the
 * server checks every read the place makes.
 */
import { createRoute, type AnyRoute } from '@tanstack/react-router';
import { Suspense, lazy } from 'react';

import { validateAnalyticsSearch } from './search.js';

const AnalyticsPlaceLazy = lazy(async () => {
  const mod = await import('./AnalyticsPlace.js');
  return { default: mod.AnalyticsPlace };
});

function AnalyticsRouteComponent() {
  return (
    <Suspense fallback={null}>
      <AnalyticsPlaceLazy />
    </Suspense>
  );
}

export function analyticsRoutes(parent: AnyRoute): AnyRoute[] {
  return [
    createRoute({
      getParentRoute: () => parent,
      path: '/analytics',
      validateSearch: validateAnalyticsSearch,
      component: AnalyticsRouteComponent,
    }),
  ];
}
