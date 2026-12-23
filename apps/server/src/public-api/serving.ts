// SPDX-License-Identifier: MIT
/**
 * Whether this server serves the public API, and what its environment lacks
 * for it. Decided once, at boot: the runtime switch (`publicApi.enabled`)
 * comes after, and turns on nothing that was never registered.
 */
import { SELF_ORIGIN_SENTINEL, type Env } from '../config/env.js';

export function isLoopbackHost(host: string): boolean {
  const h = host.trim().toLowerCase().replace(/^\[|\]$/g, '');
  return h === '127.0.0.1' || h === '::1' || h === 'localhost';
}

/**
 * Why registration is refused, or `null` when it may proceed.
 *
 * Returns a SENTENCE rather than a boolean because this is the one failure an
 * operator meets before anything works, and "the public API did not start" with
 * no reason is the shape of bug that gets filed as "it is broken".
 */
export function publicApiRegistrationBlocked(env: Env): string | null {
  if (env.ADMINIUM_PUBLIC_API_ORIGINS === undefined) {
    return 'ADMINIUM_PUBLIC_API_ORIGINS is unset';
  }
  if (!env.ADMINIUM_TRUST_PROXY && !isLoopbackHost(env.HOST)) {
    return (
      `the public API needs ADMINIUM_TRUST_PROXY=1 when HOST is ${env.HOST}. ` +
      'Without it every anonymous caller behind a reverse proxy shares one rate-limit bucket, ' +
      'so one scraper starves every customer while the limiter appears to work. ' +
      'Set ADMINIUM_TRUST_PROXY=1 (you are behind a proxy), or bind to 127.0.0.1 for local use.'
    );
  }
  return null;
}

/**
 * What this server's own pages (an app's customer side) lack to call the public API: settings of the
 * environment, each with a restart. `origins`: `ADMINIUM_PUBLIC_API_ORIGINS` is unset. `self`: it is
 * set and does not list `self`. `proxy`: the server listens beyond this computer and was not told of a
 * proxy in front ({@link publicApiRegistrationBlocked}). Empty when only the runtime switch decides.
 */
export type PublicApiMissing = 'origins' | 'self' | 'proxy';

export function publicApiMissing(env: Env): PublicApiMissing[] {
  const origins = env.ADMINIUM_PUBLIC_API_ORIGINS;
  const missing: PublicApiMissing[] = [];
  if (origins === undefined) missing.push('origins');
  else if (!origins.includes(SELF_ORIGIN_SENTINEL)) missing.push('self');
  if (!env.ADMINIUM_TRUST_PROXY && !isLoopbackHost(env.HOST)) missing.push('proxy');
  return missing;
}
