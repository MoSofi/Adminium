// SPDX-License-Identifier: MIT
/**
 * WHICH ADD-ONS KEEP THEIR PAGES BEHIND A PERMISSION.
 *
 * An add-on built for a server that installs it like an app (its floor says
 * so) is seen through its own roles: each page of its code is opened only by
 * somebody who holds `page:<ref>:view`, and the page's ref starts with the
 * add-on's key, so no two add-ons share one. An add-on from before — every
 * one released until now — keeps its page open to anybody signed in, exactly
 * as it was.
 *
 * One question, asked by the rail (what a reader is told of) and by the route
 * that serves a page's code (what a reader is given); and, beside it, where
 * an add-on's pages are at all (`pagesOnDashboard`).
 */
import { ACCOUNTING_FILE_CONTRACT, ACCOUNTING_PROVIDER_CONTRACT } from '@adminium/add-on-contracts';
import { ADD_ON_INSTALL_FLOOR, compareSemver } from '@adminium/manifest';
import type { MetaDb } from '@adminium/meta';

import { PERMISSIONS } from '../rbac/permissions.js';

export function pagesAreGated(manifest: { compatibility: { minAdminiumVersion: string } }): boolean {
  return compareSemver(manifest.compatibility.minAdminiumVersion, ADD_ON_INSTALL_FLOOR) >= 0;
}

/** The permission that opens one page of an add-on's code. */
export const addOnPagePermission = (ref: string): string => `page:${ref}:view`;

/** What an add-on says it does for others, as far as these questions go. */
interface PagesOwner {
  addOn: { pages?: readonly { ref: string }[] | undefined; provides?: readonly { contract: string }[] | undefined };
}

/** Whether an add-on is one for the books: it speaks to an accounting service, or writes the file one reads. */
export const isForTheBooks = (manifest: PagesOwner): boolean =>
  (manifest.addOn.provides ?? []).some((entry) => entry.contract === ACCOUNTING_PROVIDER_CONTRACT || entry.contract === ACCOUNTING_FILE_CONTRACT);

/**
 * Whether a reader may open one page of an add-on kept behind permissions:
 * they hold the page's own, or the add-on is one for the books and they may
 * see the books. Its pages show nothing else, and each route behind them asks
 * again, so whoever looks after the books needs no second role for them.
 */
export async function mayOpenAddOnPage(can: (permission: never) => Promise<boolean>, manifest: PagesOwner, ref: string): Promise<boolean> {
  if (await can(addOnPagePermission(ref) as never)) return true;
  return isForTheBooks(manifest) && (manifest.addOn.pages ?? []).some((page) => page.ref === ref) && (await can(PERMISSIONS.booksRead as never));
}

/** The host an add-on's pages are mounted on when it names the dashboard. */
const DASHBOARD = 'dashboard';

/** One of an add-on's attachments, as far as where its pages are is concerned. */
export interface PageHostAttachment {
  attachedTo: string;
  disabledAt: unknown;
}

/**
 * WHETHER AN ADD-ON'S PAGES ARE ON THE DASHBOARD.
 *
 * An add-on that names the dashboard among its hosts is mounted there at
 * install, and that attachment decides: switched off for the dashboard, its
 * pages are not there for anybody. An add-on made for certain apps only (a
 * design kit that names the two shops it serves) has no such attachment, and
 * its pages would be declared, listed nowhere and unreachable; it has them
 * while one of those apps is installed and switched on, with the add-on
 * connected and switched on there. Who may open each page is asked apart,
 * by its own permission.
 */
export function pagesOnDashboard(attachments: readonly PageHostAttachment[], appsOn: ReadonlySet<string>): boolean {
  const dashboard = attachments.find((attachment) => attachment.attachedTo === DASHBOARD);
  if (dashboard !== undefined) return dashboard.disabledAt === null;
  return attachments.some((attachment) => attachment.disabledAt === null && appsOn.has(attachment.attachedTo));
}

/** The apps installed and switched on: the hosts whose add-ons' pages are on the dashboard. */
export async function appsSwitchedOn(meta: MetaDb): Promise<Set<string>> {
  const rows = await meta.db.selectFrom('adminium_manifests').select('manifestKey').where('kind', '=', 'app').where('status', '=', 'installed').execute();
  return new Set(rows.map((row) => row.manifestKey));
}

/** The kinds of file a page may fetch from beside its code, by extension: fonts, pictures, and the licences that come with them. */
export const PAGE_FILE_TYPES: Readonly<Record<string, string>> = {
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  otf: 'font/otf',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  txt: 'text/plain; charset=utf-8',
};

/** The folder a page's code is in, `''` at the package's root: the files it may fetch lie in it or below. */
export const pageFolderOf = (client: string): string => (client.includes('/') ? client.slice(0, client.lastIndexOf('/') + 1) : '');

/** The type a file shipped beside a page's code is served as; undefined for a kind no page draws with. */
export const pageFileType = (file: string): string | undefined => PAGE_FILE_TYPES[(/\.([a-z0-9]+)$/i.exec(file)?.[1] ?? '').toLowerCase()];
