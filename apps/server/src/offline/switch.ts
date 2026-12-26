// SPDX-License-Identifier: MIT
/**
 * THE SWITCH OF THE PAGES THAT OPEN WITHOUT A SIGNAL (`offline.pages`, on by
 * default), and whether one sign-in may leave anything on its device.
 *
 * Off, nothing says `offline` any more: the bootstrap and a side's config
 * leave the word out, the list of files is empty, and both worker addresses
 * answer the worker that empties itself. A setting that can't be read is off.
 */
import { settingsRepo, type MetaDb, type Session } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';

import { isPersistentSession, sessionIdleMs } from '../auth/sessions.js';

export async function offlinePagesOn(meta: MetaDb): Promise<boolean> {
  return await settingsRepo(meta)
    .get('offline.pages')
    .catch(() => false);
}

/**
 * Whether this request's sign-in may leave a page on the device: a person's
 * own session, kept beyond the browser's window. Somebody who signed in with
 * "Keep me signed in" unticked said this device is not theirs; a demo's
 * visitor is on a stranger's.
 */
export function mayKeep(request: FastifyRequest): request is FastifyRequest & { session: Session } {
  return request.user !== null && request.user !== undefined && request.session != null && isPersistentSession(request.session) && (request.demoVisitor ?? null) === null;
}

/** How long this session could still stand with no further call, in milliseconds. */
export function sessionLeft(session: Session, now: number): number {
  return Math.max(0, Math.min(session.expiresAt, session.lastSeenAt + sessionIdleMs(session)) - now);
}
