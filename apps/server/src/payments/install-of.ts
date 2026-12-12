// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE INSTALL A PAYABLE BELONGS TO: the app that keeps its table, on the
 * payable's own database. What the pay page and the payment mails name the
 * business by, so a partner's customer pays a business they know. Null for
 * a payable no app keeps (a hand-made table, a staff test, a document).
 */
import { payableProfilesRepo, type MetaDb, type PayableRef } from '@adminium/meta';

import { installOnConnection, installsOf } from '../installs/resolve.js';

export async function installOfPayable(meta: MetaDb, ref: PayableRef): Promise<string | null> {
  if (ref.connectionId === null || ref.tableName === null || (ref.kind !== 'profile' && ref.kind !== 'shape')) return null;
  const profile = await payableProfilesRepo(meta).byTable(ref.connectionId, ref.tableName).catch(() => null);
  if (profile === null || profile.ownerApp === null) return null;
  const install = await installOnConnection(installsOf(meta), profile.ownerApp, ref.connectionId).catch(() => null);
  return install?.row.id ?? null;
}
