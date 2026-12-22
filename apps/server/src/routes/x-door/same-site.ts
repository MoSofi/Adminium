// SPDX-License-Identifier: MIT
/** Whether a door's own page makes this call: one from another site is refused before it reads anything. */
import type { FastifyRequest } from 'fastify';

export function sameSite(request: Pick<FastifyRequest, 'headers' | 'host'>): boolean {
  if (request.headers['sec-fetch-site'] === 'cross-site') return false;
  const origin = request.headers.origin;
  if (origin === undefined) return true;
  try {
    return new URL(origin).host === request.host;
  } catch {
    return false;
  }
}
