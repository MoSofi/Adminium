// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The key a desk's customer side is served under on the desk's database: the
 * newest live one of its app. A confirm link is made under it, and its page
 * presses with it; without one, no confirm can be made at all.
 */
import { publicKeysRepo, type MetaDb } from '@adminium/meta';

import type { ResolvedTable } from '../crud/identifiers.js';
import { appKeyOfTable } from '../leave/runtime.js';

export async function deskCustomerKeyOf(meta: MetaDb, target: { connectionId: string; tickets: Pick<ResolvedTable, 'id'> }): Promise<string | null> {
  const app = await appKeyOfTable(meta, target.connectionId, target.tickets.id);
  if (app === null) return null;
  return (await publicKeysRepo(meta).newestLiveByAppAndConnection(app, 'customer', target.connectionId))?.id ?? null;
}
