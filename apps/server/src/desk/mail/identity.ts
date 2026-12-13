// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHO A DESK'S AUTOMATIC MAIL IS FROM, AND WHERE ITS LINKS GO.
 *
 * The name is the install's own business identity (the one its legal pages
 * carry), never the server's: two desks on one server each speak as their
 * own business. Links go to the install's customer side on its surface's
 * primary host, never the host a request came in on. No host: no link is
 * made, and the mail that needs one is not sent.
 */
import type { MetaDb } from '@adminium/meta';

import { businessName } from '../../privacy/business.js';
import { guestBase } from '../../public-api/guest-base.js';

/** The page a confirm link opens on the customer side; the token rides in the fragment, never sent to a server by the browser. */
export const DESK_CONFIRM_PATH = '/confirm';

export interface DeskMailIdentity {
  business: string;
  /** The customer side's base (`https://help.example.com`), or null when it has no address. */
  base: string | null;
}

export async function deskMailIdentity(
  deps: { meta: MetaDb; hostFor?: ((appKey: string) => Promise<string | undefined>) | undefined },
  input: { app: string; connectionId: string },
): Promise<DeskMailIdentity> {
  const install = await deps.meta.db
    .selectFrom('adminium_manifests')
    .select(['id', 'instanceSlug'])
    .where('manifestKey', '=', input.app)
    .where('kind', '=', 'app')
    .where('connectionId', '=', input.connectionId)
    .executeTakeFirst();
  const business = await businessName(deps.meta, { installId: install?.id ?? null });
  const base = install === undefined ? null : await guestBase(deps, input.app, install.instanceSlug ?? '');
  return { business, base };
}

/** The page a personal link opens on the customer side: the request, its code in the fragment as a confirm token is. */
export const DESK_REQUEST_PATH = '/request';

/** A personal link on a customer side. */
export function requestLinkOf(base: string, code: string): string {
  return `${base.replace(/\/+$/, '')}${DESK_REQUEST_PATH}#${code}`;
}

/** A confirm link on a customer side. */
export function confirmLinkOf(base: string, token: string): string {
  return `${base.replace(/\/+$/, '')}${DESK_CONFIRM_PATH}#${token}`;
}
