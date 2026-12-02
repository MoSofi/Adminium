// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Where a sign-in lands someone who opens only an app's own screens (a till's
 * cashier): straight on those screens, not through the dashboard.
 *
 * The dashboard's bootstrap refuses them with 403 `APP_SCREENS_ONLY` and the
 * address of their screens (`details.openUrl`, apps/screens-only.ts on the
 * server), and the router follows it. Reached by pushing `/` after a sign-in,
 * that drew the dashboard on the way: so a sign-in that would push into the
 * dashboard asks the bootstrap once first. For everybody else the answer is
 * the bootstrap the dashboard reads next, kept, so it is not asked twice.
 */
import type { QueryClient } from '@tanstack/react-query';

import { ApiError } from '../app/api.js';
import { bootstrapQuery } from '../app/bootstrap.js';
import { isLocalPath } from './nextTarget.js';

/**
 * The address of someone's screens as the server sent it, when it is one to
 * follow: a path of this origin (`/apps/<key>/staff/`), or an app's own staff
 * address (`https://till.example.com/`, http or https, no user or password in
 * it). Anything else is null.
 */
export function screensOpenUrl(value: unknown): string | null {
  if (isLocalPath(value)) return value;
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.username === '' && url.password === '' ? value : null;
  } catch {
    return null;
  }
}

/** Where someone who opens only an app's screens goes after signing in, or null for everybody else. */
export async function screensOnlyLanding(client: QueryClient): Promise<string | null> {
  try {
    // Not retried: a bootstrap that fails here is asked again by the dashboard, which says what went wrong.
    await client.fetchQuery({ ...bootstrapQuery(), retry: false });
    return null;
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'APP_SCREENS_ONLY') return null;
    return screensOpenUrl((error.details as { openUrl?: unknown } | null)?.openUrl);
  }
}
