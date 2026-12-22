// SPDX-License-Identifier: MIT
/**
 * What the owner is told before a package's status pages show personal data
 * to whoever holds a link: named on the install's check, and asked about on
 * an update that shows more than the running version did.
 */
import { statusPersonal, type StatusPage, type StatusShown } from '@adminium/manifest';

import type { PublicWidening } from '../add-ons/public-wider.js';

interface WithStatusPages {
  key?: string;
  statusPages?: readonly StatusPage[] | undefined;
}

export interface PersonalStatusPage {
  page: string;
  /** In every language the package has. */
  title: Record<string, string>;
  /** Each personal thing the page shows: the label it shows it under, and the column it really is. */
  shows: { label: Record<string, string>; column: string }[];
}

/** The pages of a manifest that show personal data. */
export function personalStatusPages(manifest: unknown): PersonalStatusPage[] {
  return ((manifest as WithStatusPages).statusPages ?? []).flatMap((page) => {
    const of = (table: string, entries: readonly StatusShown[]) => entries.filter((entry) => entry.personal === true).map((entry) => ({ label: { ...entry.label }, column: `${table}.${entry.column}` }));
    const shows = [...of(page.table, page.show ?? []), ...(page.lines === undefined ? [] : of(page.lines.table, page.lines.show)), ...(page.answers?.show === undefined ? [] : of(page.answers.table, page.answers.show))];
    return shows.length === 0 ? [] : [{ page: page.id, title: { ...page.title }, shows }];
  });
}

/** What a version's status pages would show of people that the running copies' do not, each of them. */
export function statusWidenings(running: readonly unknown[], next: unknown): PublicWidening[] {
  const named = (one: { page: string; table: string; column: string }) => `${one.page}:${one.table}.${one.column}`;
  const shown = running.map((copy) => new Set(statusPersonal((copy ?? {}) as WithStatusPages).map(named)));
  const out = new Map<string, PublicWidening>();
  for (const one of statusPersonal(next as WithStatusPages)) {
    if (shown.every((copy) => copy.has(named(one)))) continue;
    const held = out.get(one.page) ?? { ref: one.page, owner: (next as WithStatusPages).key ?? '', columns: [], methods: [], rows: false, reasons: [`the status page "${one.page}" would show personal data to whoever holds a link`] };
    held.columns.push(`${one.table}.${one.column}`);
    out.set(one.page, held);
  }
  return [...out.values()];
}
