// SPDX-License-Identifier: MIT
import type { FastifyRequest } from 'fastify';

/** True when the request arrived over TLS (directly or via trusted proxy). */
export function isSecureRequest(request: FastifyRequest): boolean {
  return request.protocol === 'https';
}
