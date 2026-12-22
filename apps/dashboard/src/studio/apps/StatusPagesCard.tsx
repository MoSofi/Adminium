// SPDX-License-Identifier: MIT
/**
 * The install check's word on a package whose status pages show personal
 * data (a name, an address) to whoever holds a row's private link: said
 * before anyone agrees, page by page: the label the page shows, and the
 * column it really is.
 */
import { Eye } from 'lucide-react';

import { t } from '../../i18n/t.js';
import { manifestWords, namesList } from './addOnWords.js';

/** Mirrors the plan's `personalStatusPages`: each text in every language the package has. */
export interface PersonalStatusPage {
  page: string;
  title: Record<string, string>;
  shows: { label: Record<string, string>; column: string }[];
}

export function StatusPagesCard({ pages }: { pages: readonly PersonalStatusPage[] }) {
  if (pages.length === 0) return null;
  return (
    <section className="rounded-[14px] border border-warn/30 bg-warn-soft p-[14px]" data-testid="personal-status-pages">
      <h3 className="flex items-center gap-[9px] text-[13px] font-extrabold">
        <Eye aria-hidden className="size-4 text-warn" />
        {t('studio:statusPages.title', 'A status page shows personal data')}
      </h3>
      <p className="mt-1 text-[12px] leading-[1.5] text-fg-muted">{t('studio:statusPages.body', 'Anyone who has the private link of a record sees this, without an account:')}</p>
      <ul className="mt-1 list-disc ps-5 text-[12px] leading-[1.5] text-fg-muted">
        {pages.map((page, index) => (
          <li key={index}>{t('studio:statusPages.line', '{page}: {fields}', { page: manifestWords(page.title), fields: namesList(page.shows.map((one) => `${manifestWords(one.label)} (${one.column})`)) })}</li>
        ))}
      </ul>
    </section>
  );
}
