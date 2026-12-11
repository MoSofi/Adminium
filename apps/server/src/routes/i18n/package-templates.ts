// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN APP'S E-MAILS AND TEXTS, LISTED UNDER IT.
 *
 * An app ships its e-mails and texts in every language it speaks, and they
 * are kept per install as rows of their own (`apps/manifest-outbox.ts`,
 * `apps/manifest-text-templates.ts`), edited where every e-mail and text is
 * edited. Translations lists them under the app they came with: each in each
 * language, whether somebody changed it since the app wrote it, and the route
 * it is changed through. Nothing is copied into the translation store, so an
 * edit made in either place is the one edit.
 */
import { BARE_SLUG, emailTemplatesRepo, textTemplatesRepo, type MetaDb } from '@adminium/meta';

import { contentHashOf } from '../../apps/manifest-outbox.js';
import { hashOf } from '../../apps/manifest-text-templates.js';
import { INSTALL_SLUG_SEPARATOR } from '../../installs/resolve.js';

export interface PackageTemplate {
  kind: 'email' | 'text';
  key: string;
  locale: string;
  name: string;
  /** Somebody changed it since the app wrote it (an update then leaves it as they left it). */
  edited: boolean;
  /** The route it is changed through. */
  edit: { method: 'PUT'; path: string };
}

/**
 * The install a grant key names (`shop`, `shop~kiln`), or null when the app has
 * no such install. `''` names every install.
 */
async function installIdOf(meta: MetaDb, appKey: string, install: string): Promise<string | null | undefined> {
  if (install === '') return undefined;
  const separator = install.indexOf(INSTALL_SLUG_SEPARATOR);
  const key = separator < 0 ? install : install.slice(0, separator);
  if (key !== appKey) return null;
  const slug = separator < 0 ? BARE_SLUG : install.slice(separator + 1);
  const row = await meta.db
    .selectFrom('adminium_manifests')
    .select(['id'])
    .where('manifestKey', '=', appKey)
    .where('kind', '=', 'app')
    .where('instanceSlug', '=', slug)
    .executeTakeFirst();
  return row?.id ?? null;
}

/** An app's e-mails and texts, of one install or of every install, by kind, key and language. */
export async function packageTemplates(meta: MetaDb, appKey: string, install: string): Promise<PackageTemplate[] | null> {
  const installId = await installIdOf(meta, appKey, install);
  if (installId === null) return null;
  const out: PackageTemplate[] = [];
  for (const row of await emailTemplatesRepo(meta).listManagedBy(appKey, installId)) {
    if (row.archivedAt !== null) continue;
    out.push({
      kind: 'email',
      key: row.key,
      locale: row.locale,
      name: row.name,
      edited: row.contentHash !== null && row.contentHash !== contentHashOf(row),
      edit: { method: 'PUT', path: `/api/v1/email-templates/${encodeURIComponent(row.id)}` },
    });
  }
  for (const row of await textTemplatesRepo(meta).listManagedBy(appKey, installId)) {
    out.push({
      kind: 'text',
      key: row.key,
      locale: row.locale,
      name: row.name,
      edited: row.contentHash !== null && row.contentHash !== hashOf(row),
      edit: { method: 'PUT', path: `/api/v1/sms/text-templates/${encodeURIComponent(row.key)}/${encodeURIComponent(row.locale)}` },
    });
  }
  return out;
}
