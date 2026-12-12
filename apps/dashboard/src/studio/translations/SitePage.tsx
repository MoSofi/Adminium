// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site's page. A site keeps its words in the site itself, edited in the
 * Designer on the page where they show; this place only lists the site's
 * languages, first language first. A site is never sent to Adminium.
 */
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { PenTool, Send } from 'lucide-react';
import type { ReactNode } from 'react';
import { Spinner, buttonVariants, cn } from '@adminium/ui';

import { t } from '../../i18n/t.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { CARD, Chip, HEAD_CELL, PLACE } from './atoms.js';
import { packagesQuery } from './PackagesTab.js';

export function SitePage({ siteKey }: { siteKey: string }): ReactNode {
  const matrix = useQuery(packagesQuery());
  const data = matrix.data;
  if (data === undefined) {
    return (
      <div className="flex justify-center p-10">
        <Spinner size="md" />
      </div>
    );
  }
  const site = data.groups.flatMap((group) => group.packages).find((row) => row.status === 'site' && row.key === siteKey);
  if (site === undefined) {
    return (
      <>
        <PageActions title={t('studio:translations.title', 'Translations')} backTo={PLACE} />
        <p role="alert" className="text-[12.5px] font-semibold text-danger">
          {t('studio:translations.site.missing', 'There is no such site on this server.')}
        </p>
      </>
    );
  }
  const names = new Map(data.languages.map((one) => [one.tag, one]));
  const languages = site.site?.languages ?? [];
  const pages = site.site?.pages ?? 0;
  return (
    <div className="flex flex-col gap-4" data-testid="translations-site">
      <PageActions
        title={site.name}
        backTo={PLACE}
        subtitle={[
          t('studio:translations.pages', '{n, plural, one {# page} other {# pages}}', { n: pages }),
          languages.map((tag) => names.get(tag)?.name ?? tag).join(', '),
        ].join(' · ')}
        titleAdornment={<Chip tone="muted">{t('studio:translations.kind.site', 'Site')}</Chip>}
      />
      <section className={cn(CARD, 'flex flex-wrap items-start gap-[18px] p-5')} aria-labelledby="translations-site-head">
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-accent-soft-solid text-accent">
          <PenTool className="size-5" />
        </span>
        <div className="flex min-w-[260px] flex-1 flex-col items-start gap-2">
          <h2 id="translations-site-head" className="text-[14.5px] font-bold text-fg">
            {t('studio:translations.site.title', 'This site keeps its words in the site itself')}
          </h2>
          <p className="text-[12.5px] leading-[1.5] text-fg-muted">
            {t(
              'studio:translations.site.body',
              'Edit them in the Designer, on the page where they show. The Designer also fills a missing language for every page at once, so this place only lists the site’s languages.',
            )}
          </p>
          <Link to="/design" className={cn(buttonVariants({ variant: 'primary' }), 'mt-1 gap-[7px]')}>
            <PenTool aria-hidden="true" className="size-[15px]" />
            {t('studio:translations.site.designer', 'Edit words in the Designer')}
          </Link>
        </div>
      </section>
      <section className={CARD} aria-label={t('studio:translations.site.languages', 'The site’s languages')}>
        <div role="table" aria-label={t('studio:translations.site.languages', 'The site’s languages')}>
          <div role="row" className="border-b border-border bg-surface-2 px-5 py-[9px]">
            <span role="columnheader" className={HEAD_CELL}>
              {t('studio:translations.col.language', 'Language')}
            </span>
          </div>
          {languages.map((tag, i) => {
            const language = names.get(tag);
            return (
              <div key={tag} role="row" className="border-b border-border px-5 py-2.5 last:border-b-0">
                <span role="rowheader" className="flex flex-col gap-0.5">
                  <b lang={tag} dir={language?.dir ?? 'ltr'} className="self-start text-[13px] font-bold text-fg">
                    {language?.name ?? tag}
                  </b>
                  <small className="font-mono text-[11px] font-medium text-fg-subtle">
                    <span lang="en" dir="ltr">
                      {tag}
                    </span>
                    {i === 0 ? ` · ${t('studio:translations.site.first', 'the site’s first language')}` : null}
                  </small>
                </span>
              </div>
            );
          })}
        </div>
      </section>
      <p className="flex items-start gap-2 rounded-[12px] border border-border bg-surface-2 px-3.5 py-3 text-[12.5px] leading-[1.5] text-fg-muted">
        <Send aria-hidden="true" className="mt-px size-4 shrink-0 rtl:-scale-x-100" />
        <span>
          <strong className="text-fg">{t('studio:translations.site.neverTitle', 'A site is never sent to Adminium.')}</strong>{' '}
          {t('studio:translations.site.never', 'After a remix and your edits, its words are your business’s own.')}
        </span>
      </p>
    </div>
  );
}
