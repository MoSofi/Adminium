// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LEGAL TEXTS A MAIL PRINTS.
 *
 * `{{<row>.legal.<kind>}}` — for a row a message reads (`order`, `booking`)
 * whose table keeps the legal texts it was placed under (`rules.legalVersion`):
 * the texts of THAT version, as it was published, whatever was published
 * since. `<kind>` is `terms`, `privacy`, `withdrawal_info`, `legal_notice` or `accessibility`;
 * beside them `{{<row>.legal.version}}` (its number) and
 * `{{<row>.legal.accepted_at}}` (when the customer accepted it, as the row's
 * own column prints it).
 *
 * Never today's texts in their place:
 *  - a row that names no version (placed before the rule, or while nothing
 *    was published) prints them empty, so a block shown only with them
 *    (`showWhen`) is left out and `{{x|…}}` says its other words;
 *  - a row that names a version this install does not hold prints one fixed
 *    line in each: the texts are kept by the business, ask for a copy.
 *
 * `{{legal.<kind>}}`, `{{legal.version}}` and `{{legal.business.name}}`
 * (`address`, `email`, `phone`) — the install's texts as published now and
 * the business its customers deal with, for a mail about no order (a
 * receipt, a reminder). Only for an app that keeps its texts with Adminium.
 */
import { LEGAL_KINDS, legalTextsRepo, type MetaDb } from '@adminium/meta';

import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { identityOf, type IdentityDeps } from './identity.js';
import { legalVersionColumnOf } from './order-version.js';
import { shownSet, type LegalInstall } from './store.js';

/** What a mail prints for a version this install does not hold: never another text in its place. */
export function keptByLine(business: string): string {
  return `The terms you accepted with this order are kept by ${business}; ask us for a copy.`;
}

/** Each `<prefix>.legal.*` for one row a message reads; nothing for a table that keeps no version. */
export async function rowLegalVars(meta: MetaDb, installId: string, prefix: string, table: ResolvedTable, record: Row, vars: Readonly<Record<string, string>>, business: string): Promise<Record<string, string>> {
  const found = legalVersionColumnOf(table.table);
  if (found === null) return {};
  const out: Record<string, string> = {};
  const fill = (text: (kind: string) => string, version: string): void => {
    for (const kind of LEGAL_KINDS) out[`${prefix}.legal.${kind}`] = text(kind);
    out[`${prefix}.legal.version`] = version;
    out[`${prefix}.legal.accepted_at`] = found.acceptedAt === undefined ? '' : (vars[`${prefix}.${found.acceptedAt}`] ?? '');
  };
  const id = record[found.column];
  if (id === null || id === undefined || id === '') {
    fill(() => '', '');
    return out;
  }
  const repo = legalTextsRepo(meta);
  const [version, source] = await Promise.all([repo.versionById(String(id)), repo.sourceOfInstall(installId)]);
  // Only this install's own versions: another install's id in this column is not a record of what this shop showed.
  if (version === null || source === null || version.scope !== source.scope) {
    fill(() => keptByLine(business), '');
    return out;
  }
  fill((kind) => version.texts.find((text) => text.kind === kind)?.body ?? '', String(version.number));
  return out;
}

/** `legal.*`: the install's texts as published now, and its business. */
export async function installLegalVars(deps: IdentityDeps, install: LegalInstall): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const shown = await shownSet(deps.meta, install.id);
  for (const kind of LEGAL_KINDS) out[`legal.${kind}`] = shown?.texts.find((text) => text.kind === kind)?.body ?? '';
  out['legal.version'] = shown === null ? '' : String(shown.number);
  const identity = (await identityOf(deps, install))?.identity ?? null;
  for (const field of ['name', 'address', 'email', 'phone'] as const) out[`legal.business.${field}`] = identity?.[field] ?? '';
  return out;
}
