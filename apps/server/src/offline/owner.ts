// SPDX-License-Identifier: MIT
/**
 * WHOSE A PHONE'S PAGES ARE, said by the server each time it matters.
 *
 * Two things are kept for a page that opens without a signal: rows, and saves
 * that wait. Both outlive the page, and a browser is shared: by then somebody
 * else may be signed in on it, or nobody.
 *
 *  - THE NAME ({@link KEPT_FOR_COOKIE}): the id of the person whose pages this
 *    browser may keep, in a cookie the page's scripts read. It is set with the
 *    list of files a phone may keep and with nothing else, and taken back by
 *    every sign-out, every sign-in as somebody else, and any 401 to a browser
 *    whose session is over. Rows are shown only to the person it names, also
 *    without a signal. An app that signs out by its own call to
 *    `/auth/logout`, and has never heard of any of this, is covered by it.
 *  - THE CALLER'S WORD ({@link ACTING_HEADER}): `<person>[;<install>
 *    [;<connection>]]` on a call that goes for one person. Another person
 *    signed in, the install gone or moved to another database: 401, before
 *    anything is read or written. A save that waited stays where it is.
 *
 * Neither lets anybody in: the session does. They only ever narrow.
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { isSecureRequest } from '../security/secure-request.js';
import { UnauthorizedError } from '../errors.js';

export const KEPT_FOR_COOKIE = 'adminium_kept_for';
export const ACTING_HEADER = 'x-adminium-as';

const cookie = (request: FastifyRequest) => ({ path: '/', httpOnly: false, sameSite: 'lax', secure: isSecureRequest(request) }) as const;

/** Names the person whose pages may be kept here, for as long as their sign-in could stand (`left`, ms). */
export function nameKeeper(reply: FastifyReply, request: FastifyRequest, person: string, left: number): void {
  void reply.setCookie(KEPT_FOR_COOKIE, person, { ...cookie(request), maxAge: Math.floor(left / 1000) });
}

/** Takes the name back, unless it is `stays`: nothing kept on this browser is shown any more. */
export function forgetKeeper(reply: FastifyReply, request: FastifyRequest, stays?: string): void {
  const named = request.cookies?.[KEPT_FOR_COOKIE];
  if (named !== undefined && named !== stays) void reply.clearCookie(KEPT_FOR_COOKIE, cookie(request));
}

/** Refuses a call made for one person, install or connection when another is meant by now. */
export async function heldToCaller(meta: MetaDb, request: FastifyRequest): Promise<void> {
  const said = request.headers[ACTING_HEADER];
  if (said === undefined || request.user === null) return;
  const [person, install = '', connection = ''] = String(said).split(';');
  const other = (): UnauthorizedError => new UnauthorizedError('UNAUTHENTICATED', 'Somebody else is signed in on this browser now.');
  if (person !== request.user.id) throw other();
  if (install === '') return;
  const row = await meta.db.selectFrom('adminium_manifests').select(['connectionId']).where('id', '=', install).executeTakeFirst();
  if (row === undefined || (connection !== '' && row.connectionId !== null && row.connectionId !== connection)) {
    throw new UnauthorizedError('UNAUTHENTICATED', 'This page is of an install that is not here any more.');
  }
}
