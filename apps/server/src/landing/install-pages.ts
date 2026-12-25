// SPDX-License-Identifier: MIT
/**
 * AN INSTALL'S OWN LANDING PAGES, FOR ITS STAFF (from 0.3.91): every page of
 * each landing pages add-on attached to one install of an app, whatever its
 * state, with where the dashboard opens it.
 *
 * The customer side lists only the live pages it may show (`shop-pages.ts`).
 * An app's staff side (a manager's Skin pane) also wants the drafts and the
 * pages switched off, and a way into the Landing pages editor on one of them.
 * So this reads, as the system, the pages table of each add-on attached to
 * the install and switched on there, installed on the install's own database:
 * the add-on, the page's key, its name, its address (slug), its state as
 * stored (`draft`, `live`, `off`), its language and when it was last changed
 * and published. Never a page's content. A reader held to some rows of the
 * pages table, or a pages table kept private or read-logged, is told of none
 * of its pages, as the other landing reads do.
 *
 * WHERE IT OPENS. The dashboard serves an add-on's page at
 * `/add-ons/<add-on address>/<page ref>` and hands that page the rest of the
 * path (`AddOnPageHost`); `<add-on address>` is the add-on's key, `<key>~<slug>`
 * for a later copy. A landing pages add-on's code page is the one whose ref is
 * its key (as the forms add-on's is, `forms/answer.ts`), else its first; its
 * editor opens one page at `<page ref>/page/<row key>` (the Landing pages
 * add-on's own `pageAt`). Both are given only to a reader who can open them:
 * somebody who may use the dashboard (not screens-only), reads the pages
 * table, and holds the page's own `page:<ref>:view` where the add-on keeps
 * its pages behind it. Otherwise `null`.
 */
import { addOnManifestSchema } from '@adminium/manifest';
import { BARE_SLUG, inIdOrder, type MetaDb } from '@adminium/meta';

import { addOnPagePermission, pagesAreGated } from '../add-ons/page-gate.js';
import type { AddOnInstalls } from '../apps/table-ref.js';
import type { DataHandle } from '../connections/manager.js';
import { instantOf } from '../crud/states.js';
import { landingAddOnOn } from './installed.js';

/** The most pages read of one add-on. */
export const INSTALL_PAGES_MAX = 500;

/** The install of an app whose pages are read. */
export interface PagesInstall {
  appKey: string;
  installId: string;
  connectionId: string | null;
}

/** One landing pages add-on attached to the install. */
export interface InstallPagesAddOn {
  /** The add-on's key, and its address in the dashboard (`<key>~<slug>` for a later copy). */
  key: string;
  address: string;
  name: string;
  /** The editor's list of pages in the dashboard, or null when this reader cannot open it. */
  href: string | null;
}

/** One page of it. */
export interface InstallPage {
  addOn: string;
  /** The page row's key, as text. */
  key: string;
  /** Staff's own name for the page. */
  title: string;
  /** Its address (`/x/pages/<address>`, a customer side's `_pages/<address>`), as stored; null when it has none. */
  address: string | null;
  /** As stored: `draft`, `live` or `off` for the Landing pages add-on. */
  state: string;
  language: string | null;
  /** Milliseconds since the epoch; null when the row does not say. */
  updatedAt: number | null;
  publishedAt: number | null;
  /** The editor on this page in the dashboard, or null when this reader cannot open it. */
  href: string | null;
}

export interface InstallPagesDeps {
  meta: MetaDb;
  installs: AddOnInstalls;
  data: (connectionId: string) => Promise<Pick<DataHandle, 'db'>>;
  /** Whether the reader holds a grant. */
  can: (permission: string) => Promise<boolean>;
  /** Whether the reader may use the dashboard at all (a screens-only role may not). */
  dashboard: boolean;
  /** Whether nothing limits which rows of a table the reader reaches (`requestReadsWhole`): a private or read-logged table limits everybody. */
  readsWhole: (connectionId: string, table: string) => Promise<boolean>;
}

const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

/** The code page an add-on's pages open in: the one keyed as the add-on, else its first. */
function codePageOf(manifest: unknown, key: string): { ref: string; gated: boolean } | null {
  const parsed = addOnManifestSchema.safeParse(manifest);
  if (!parsed.success) return null;
  const pages = parsed.data.addOn.pages ?? [];
  const page = pages.find((one) => one.ref === key) ?? pages[0];
  return page === undefined ? null : { ref: page.ref, gated: pagesAreGated(parsed.data) };
}

/** The landing pages add-ons attached to the install and their pages, oldest attachment's add-on first. */
export async function installLandingPages(deps: InstallPagesDeps, install: PagesInstall): Promise<{ addOns: InstallPagesAddOn[]; pages: InstallPage[] }> {
  const addOns: InstallPagesAddOn[] = [];
  const pages: InstallPage[] = [];
  const connectionId = install.connectionId;
  if (connectionId === null) return { addOns, pages };
  // Ids sorted, rows fetched after: a sort carrying the manifests fails on MySQL (`inIdOrder`).
  const order = (
    await deps.meta.db
      .selectFrom('adminium_manifest_attachments as a')
      .innerJoin('adminium_manifests as m', 'm.id', 'a.manifestId')
      .select('m.id')
      .where('a.attachedTo', '=', install.appKey)
      .where('a.hostInstall', '=', install.installId)
      .where('a.disabledAt', 'is', null)
      .where('m.kind', '=', 'add-on')
      .where('m.status', '=', 'installed')
      .where('m.connectionId', '=', connectionId)
      .orderBy('m.installedAt')
      .orderBy('m.manifestKey')
      .execute()
  ).map((row) => row.id);
  if (order.length === 0) return { addOns, pages };
  const attached = inIdOrder(order, await deps.meta.db.selectFrom('adminium_manifests').select(['id', 'manifestKey', 'instanceSlug', 'manifest']).where('id', 'in', order).execute());
  for (const row of attached) {
    const landing = landingAddOnOn(deps.installs, connectionId, row.manifestKey);
    if (landing === null || landing.pages === null || landing.pagesKey === null) continue;
    const address = row.instanceSlug === BARE_SLUG ? row.manifestKey : `${row.manifestKey}~${row.instanceSlug}`;
    const code = codePageOf(typeof row.manifest === 'string' ? JSON.parse(row.manifest) : row.manifest, row.manifestKey);
    const opens =
      code !== null &&
      deps.dashboard &&
      (await deps.can(`table:${connectionId}:${landing.pages}:read`)) &&
      (!code.gated || (await deps.can(addOnPagePermission(code.ref))));
    const base = opens ? `/add-ons/${encodeURIComponent(address)}/${encodeURIComponent(code.ref)}` : null;
    const name = typeof landing.manifest.name === 'string' ? landing.manifest.name : row.manifestKey;
    addOns.push({ key: row.manifestKey, address, name, href: base });
    // Read as the system, so never past a limit: a reader held to some pages, or a private or read-logged pages table, is told of none.
    if (!(await deps.readsWhole(connectionId, landing.pages))) continue;
    let rows: Record<string, unknown>[];
    try {
      const { db } = await deps.data(connectionId);
      rows = (await db
        .selectFrom(landing.pages)
        // The contract's own columns (`LANDING_COLUMNS`): never the documents.
        .select([landing.pagesKey, 'name', 'slug', 'state', 'language', 'updated_at', 'published_at'].map((column) => db.dynamic.ref(column)) as never)
        .orderBy(db.dynamic.ref(landing.pagesKey) as never)
        .limit(INSTALL_PAGES_MAX)
        .execute()) as Record<string, unknown>[];
    } catch {
      // A database switched off or a table that cannot be read: as no pages, never a 500.
      continue;
    }
    for (const page of rows) {
      const raw = page[landing.pagesKey];
      if (typeof raw !== 'string' && typeof raw !== 'number' && typeof raw !== 'bigint') continue;
      const key = String(raw);
      const address = text(page['slug']);
      pages.push({
        addOn: row.manifestKey,
        key,
        title: text(page['name']) ?? address ?? key,
        address,
        state: text(page['state']) ?? 'draft',
        language: text(page['language']),
        updatedAt: instantOf(page['updated_at']),
        publishedAt: instantOf(page['published_at']),
        href: base === null ? null : `${base}/page/${encodeURIComponent(key)}`,
      });
    }
  }
  return { addOns, pages };
}
