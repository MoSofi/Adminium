// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Workspace branding client — the white-label chrome (name, logo, version
 * chip) that every shell surface paints itself with.
 *
 * SYNC NOTE: mirrors `apps/server/src/routes/branding/schema.ts` (type-only
 * copy, same convention as app/bootstrap.ts) — change both together.
 *
 * WHY ITS OWN QUERY AND NOT PART OF BOOTSTRAP: the sign-in screen, the 404 and
 * the error/offline heroes all render with no session, and `/bootstrap` 401s
 * for exactly those visitors. `GET /branding` is public, so one query serves
 * every surface — signed in or out — and there is no second copy of the same
 * fact to drift. It is small, cached indefinitely, and invalidated by the
 * `config-changed` realtime event a branding write publishes.
 */
import { queryOptions } from '@tanstack/react-query';

import { api } from './api.js';

export interface BrandingData {
  appName: string;
  /** `/api/v1/branding/logo?v=<fileId>`, or null for the built-in mark. */
  logoUrl: string | null;
  /** Whether the sidebar shows the `v<version>` chip. */
  showVersion: boolean;
  /**
   * On an address mapped to an app's staff screens: the app, its name, and
   * the venue's (null while the workspace keeps its default name).
   */
  surface?: { appKey: string; appName: string; name: string | null } | undefined;
}

export const BRANDING_QUERY_KEY = ['branding'] as const;

/** What every surface falls back to before the query resolves, or if it fails. */
export const DEFAULT_BRANDING: BrandingData = {
  appName: 'Adminium',
  logoUrl: null,
  showVersion: true,
};

export function brandingQuery() {
  return queryOptions({
    queryKey: BRANDING_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: BrandingData }>('/api/v1/branding')).data,
    // Chrome, not data: it changes when an admin changes it, and that write
    // publishes `config-changed`. Refetching it on every window focus would
    // be pure noise on the one query that is on screen 100% of the time.
    staleTime: Infinity,
  });
}
