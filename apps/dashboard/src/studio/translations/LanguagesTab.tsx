// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Languages tab: the server's languages, each in its own name, with its tag,
 * its direction, its plural forms and how many packages take it. English is
 * the source. "Add a language" opens the languages screen, where a language is
 * added, turned off or deleted, for whoever may change the server's settings.
 */
import { useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Spinner, buttonVariants, cn } from '@adminium/ui';

import { fetchManifest } from '../../api/i18n.js';
import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { resyncOverrides } from '../../i18n/setup.js';
import { t } from '../../i18n/t.js';
import { LocaleManager } from '../../settings/LocaleManager.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { CARD, HEAD_CELL, LINK, PLACE, SOURCE_TAG } from './atoms.js';
import { packagesQuery } from './PackagesTab.js';

const ROW = 'grid grid-cols-[minmax(150px,1fr)_120px_minmax(180px,1.2fr)_92px] items-center gap-3.5 border-b border-border px-5 text-[12.5px]';

/** The languages screen, opened by "Add a language". */
function ManageLanguages(): ReactNode {
  const queryClient = useQueryClient();
  const manifest = useQuery({ queryKey: ['i18n', 'manifest'], queryFn: fetchManifest, staleTime: 30_000 });
  return (
    <div className="flex flex-col gap-4" data-testid="translations-manage-languages">
      <PageActions title={t('studio:translations.languages', 'Languages')} backTo={`${PLACE}?tab=languages`} />
      <Link to={PLACE} search={{ tab: 'languages' } as never} className={LINK}>
        <ArrowLeft aria-hidden="true" className="size-[13px] rtl:-scale-x-100" />
        {t('studio:translations.backToLanguages', 'Back to Languages')}
      </Link>
      {manifest.data === undefined ? (
        <div className="flex justify-center p-10">
          <Spinner size="md" />
        </div>
      ) : (
        <LocaleManager
          locales={manifest.data.locales}
          adding
          onChanged={() => {
            void queryClient.invalidateQueries({ queryKey: ['i18n'] });
            void resyncOverrides();
          }}
        />
      )}
    </div>
  );
}

export function LanguagesTab({ manage }: { manage: boolean }): ReactNode {
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  const matrix = useQuery(packagesQuery());
  const managesLanguages = holdsSystemAction(bootstrap, 'settings.manage');
  if (manage && managesLanguages) return <ManageLanguages />;
  const data = matrix.data;
  // Every package whose words read takes every language of the server: each is a column of its row.
  const packages = (data?.groups ?? []).flatMap((group) => group.packages).filter((row) => row.status === 'ok').length;
  return (
    <>
      <PageActions
        title={t('studio:translations.title', 'Translations')}
        subtitle={
          data === undefined
            ? undefined
            : t('studio:translations.subtitle', 'Every package on this server, in {n, plural, one {# language} other {# languages}}. English is the source.', { n: data.languages.length })
        }
      >
        {managesLanguages ? (
          <Link to={PLACE} search={{ tab: 'languages', manage: '1' } as never} className={cn(buttonVariants({ variant: 'secondary' }), 'gap-[7px]')} data-testid="translations-add-language">
            <Plus aria-hidden="true" className="size-4" />
            {t('studio:translations.addLanguage', 'Add a language')}
          </Link>
        ) : null}
      </PageActions>
      {data === undefined ? (
        <div className="flex justify-center p-10">
          <Spinner size="md" />
        </div>
      ) : (
        <section className={CARD}>
          <div role="table" aria-label={t('studio:translations.languages', 'Languages')} className="overflow-x-auto" data-testid="translations-languages">
            <div role="row" className={cn(ROW, 'min-w-[620px] bg-surface-2 py-[9px]')}>
              <span role="columnheader" className={HEAD_CELL}>
                {t('studio:translations.col.language', 'Language')}
              </span>
              <span role="columnheader" className={HEAD_CELL}>
                {t('studio:translations.col.direction', 'Direction')}
              </span>
              <span role="columnheader" className={HEAD_CELL}>
                {t('studio:translations.col.plurals', 'Plural forms')}
              </span>
              <span role="columnheader" className={HEAD_CELL}>
                {t('studio:translations.col.packages', 'Packages')}
              </span>
            </div>
            {data.languages.map((language) => (
              <div key={language.tag} role="row" className={cn(ROW, 'min-w-[620px] py-3 last:border-b-0')} data-language={language.tag}>
                <span role="rowheader" className="flex flex-col gap-0.5">
                  <b lang={language.tag} dir={language.dir} className="self-start text-[13px] font-bold text-fg">
                    {language.name}
                  </b>
                  <small className="font-mono text-[11px] font-medium text-fg-subtle">
                    <span lang="en" dir="ltr">
                      {language.tag}
                    </span>
                    {language.tag === SOURCE_TAG ? ` · ${t('studio:translations.source', 'the source')}` : null}
                  </small>
                </span>
                <span role="cell" className="text-fg">
                  {language.dir === 'rtl' ? t('studio:translations.dir.rtl', 'Right to left') : t('studio:translations.dir.ltr', 'Left to right')}
                </span>
                <span role="cell" lang="en" dir="ltr" className="font-mono text-[12px] text-fg-muted">
                  {language.plurals.join(', ')}
                </span>
                <span role="cell" className="font-mono text-fg">
                  {packages}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
