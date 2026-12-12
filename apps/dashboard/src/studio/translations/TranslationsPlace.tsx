// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio › Translations: every package's words, per language.
 *
 * One lazy chunk for the whole place, its addresses read here:
 *
 * - `/studio/translations`: two tabs, each an address (`?tab=`): Packages, the
 *   matrix of every package by language, and Languages, the server's languages
 *   (`&manage=1` opens the screen where a language is added or turned off);
 * - `/studio/translations/<scope>`: a package's page; a site's is
 *   `site:<key>`, read from the matrix, since a site has no words here;
 * - `/studio/translations/<scope>/<tag>`: the word editor of one package in one
 *   language (`?install=&part=&q=&state=`);
 * - `/studio/translations/<scope>/<tag>/export`: Export for Adminium, that
 *   package's changed words in that language as a file to send back.
 *
 * Whoever lacks `translations.manage` reads a refusal that names the grant, with
 * no controls and no people named; the server refuses every read regardless.
 */
import { useSuspenseQuery } from '@tanstack/react-query';
import { Link, useLocation, useParams, useSearch } from '@tanstack/react-router';
import { ArrowLeft, Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { buttonVariants, cn } from '@adminium/ui';

import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { useCommonWords } from '../../i18n/commonWords.js';
import { t } from '../../i18n/t.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { PageSurface } from '../../shell/PageSurface.js';
import { CARD, EmptyState, PLACE } from './atoms.js';
import { ExportPage, exportsWords } from './ExportPage.js';
import { LanguagesTab } from './LanguagesTab.js';
import { PackagePage } from './PackagePage.js';
import { PackagesTab } from './PackagesTab.js';
import { SitePage } from './SitePage.js';
import { WordEditor } from './WordEditor.js';

/** The place, refused. The grant is named; nobody is. */
export function Refusal(): ReactNode {
  return (
    <>
      <PageActions title={t('studio:translations.title', 'Translations')} />
      <PageSurface className="leading-[normal]" testId="translations-refused">
        <section className={CARD}>
          <EmptyState
            icon={Lock}
            title={t('studio:translations.refused.title', 'You can’t open Translations')}
            body={
              <p>
                {t(
                  'studio:translations.refused.body',
                  'It needs “Edit, import and export translations”, which your role doesn’t have. Ask the people who look after this server if a word needs changing.',
                )}
              </p>
            }
          >
            <Link to="/" className={cn(buttonVariants({ variant: 'secondary' }), 'gap-[7px]')}>
              <ArrowLeft aria-hidden="true" className="size-4 rtl:-scale-x-100" />
              {t('studio:translations.refused.back', 'Back to the start')}
            </Link>
          </EmptyState>
        </section>
      </PageSurface>
    </>
  );
}

function PlaceTabs(): ReactNode {
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const tab = search['tab'] === 'languages' ? 'languages' : 'packages';
  const tabs = [
    { id: 'packages', label: t('studio:translations.tab.packages', 'Packages') },
    { id: 'languages', label: t('studio:translations.tab.languages', 'Languages') },
  ] as const;
  return (
    <div className="flex flex-col gap-4" data-tab-body={tab}>
      <nav aria-label={t('studio:translations.title', 'Translations')} className="-mt-1 flex gap-[22px] border-b border-border">
        {tabs.map((one) => (
          <Link
            key={one.id}
            to={PLACE}
            search={(one.id === 'packages' ? {} : { tab: one.id }) as never}
            replace
            // The router would mark both tabs current (one path, two searches): the tab says which it is itself.
            activeProps={{ 'aria-current': one.id === tab ? 'page' : undefined }}
            inactiveProps={{ 'aria-current': one.id === tab ? 'page' : undefined }}
            className="inline-flex items-center border-b-2 border-transparent px-0.5 pb-2.5 pt-1 text-[13px] font-bold text-fg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-[on=true]:border-accent data-[on=true]:text-accent"
            data-on={one.id === tab}
            data-tab={one.id}
          >
            {one.label}
          </Link>
        ))}
      </nav>
      {tab === 'packages' ? <PackagesTab /> : <LanguagesTab manage={search['manage'] === '1' || search['manage'] === 1} />}
    </div>
  );
}

export function TranslationsPlace(): ReactNode {
  // The locked-word dialog and the languages screen say their words from the deferred `settings` group of `common`.
  useCommonWords();
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  const params = useParams({ strict: false }) as { scope?: string; tag?: string };
  const exporting = useLocation().pathname.endsWith('/export');
  if (!holdsSystemAction(bootstrap, 'translations.manage')) return <Refusal />;
  const scope = params.scope === undefined ? undefined : safeDecode(params.scope);
  const tag = params.tag === undefined ? undefined : safeDecode(params.tag);

  let body: ReactNode;
  if (scope !== undefined && tag !== undefined && exporting && exportsWords(scope)) body = <ExportPage key={`${scope}/${tag}/export`} scope={scope} tag={tag} />;
  else if (scope !== undefined && tag !== undefined) body = <WordEditor key={`${scope}/${tag}`} scope={scope} tag={tag} />;
  else if (scope?.startsWith('site:') === true) body = <SitePage siteKey={scope.slice('site:'.length)} />;
  else if (scope !== undefined) body = <PackagePage key={scope} scope={scope} />;
  else body = <PlaceTabs />;

  return (
    <PageSurface className="leading-[normal]" testId="translations-place">
      {body}
    </PageSurface>
  );
}

/** A route param may still carry its escapes (`app%3Ashop`): the router hands some back as they were written. */
function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
