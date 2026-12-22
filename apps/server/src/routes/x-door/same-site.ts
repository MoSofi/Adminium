// SPDX-License-Identifier: MIT
/** Whether a door's own page makes this call: one from another site is refused before it reads anything. */
import type { FastifyRequest } from 'fastify';

/**
 * `own`: the address this server gives out for the page, where the door has
 * one. A proxy in front may pass a host name of its own, so that the page's
 * address is not the request's host; it is this server's page all the same.
 */
export function sameSite(request: Pick<FastifyRequest, 'headers' | 'host'>, own: string | null = null): boolean {
  if (request.headers['sec-fetch-site'] === 'cross-site') return false;
  const origin = request.headers.origin;
  if (origin === undefined) return true;
  try {
    const from = new URL(origin);
    return from.host === request.host || (own !== null && from.origin === new URL(own).origin);
  } catch {
    return false;
  }
}
