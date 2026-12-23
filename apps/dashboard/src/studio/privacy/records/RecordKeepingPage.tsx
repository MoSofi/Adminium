// SPDX-License-Identifier: MIT
/**
 * `/studio/privacy/records` — Record keeping (comp `Record Keeping.dc.html`):
 * what is kept and for how long, who is on hold, and who opened what. Each tab
 * has its own address (`?tab=keep|holds|log|files`).
 *
 * It opens to `privacy.records` or `privacy.manage`. Changing a period and
 * retrying the sweep take `privacy.manage`: someone without it sees those
 * controls explained, not hidden. The files left behind are a Super Admin's
 * alone, tab and all: a file's name may be a person's.
 */
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Info, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, Tabs, TabsContent, TabsList, TabsTrigger } from '@adminium/ui';

import { bootstrapQuery, holdsSystemAction } from '../../../app/bootstrap.js';
import { t } from '../../../i18n/t.js';
import { PageActions } from '../../../shell/PageActionsProvider.js';
import { PageSurface } from '../../../shell/PageSurface.js';
import { HoldsTab } from './HoldsTab.js';
import { KeepTab } from './KeepTab.js';
import { LeftFilesTab } from './LeftFilesTab.js';
import { LogTab } from './LogTab.js';
import { recordHoldsQuery } from './recordsApi.js';

const TABS = ['keep', 'holds', 'log', 'files'] as const;
type RecordsTab = (typeof TABS)[number];

const tabOf = (value: unknown): RecordsTab => (TABS.includes(value as RecordsTab) ? (value as RecordsTab) : 'keep');

const SUPER_ADMIN_ROLE = 'super-admin';

/** The comp's tab: 13/700, 10×14, accent when on; 44 high on a phone. */
const TAB = 'whitespace-nowrap px-3.5 pb-2.5 pt-2.5 font-bold data-[state=active]:text-accent max-sm:min-h-11 max-sm:px-3';

export function RecordKeepingPage(): ReactNode {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { tab?: unknown };
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  const isSuperAdmin = bootstrap.roles.includes(SUPER_ADMIN_ROLE);
  const asked = tabOf(search.tab);
  const tab = asked === 'files' && !isSuperAdmin ? 'keep' : asked;
  const manages = holdsSystemAction(bootstrap, 'privacy.manage');
  const erases = manages || holdsSystemAction(bootstrap, 'privacy.people');
  const title = t('studio:privacy.records.title', 'Record keeping');
  const holds = useQuery(recordHoldsQuery());
  const holdCount = holds.data?.holds.length ?? 0;

  return (
    <>
      <PageActions title={title} subtitle={t('studio:privacy.records.subtitle', 'What’s kept, for how long, and who opened what')} backTo={manages ? '/studio/privacy' : '/'}>
        {erases ? (
          <Button asChild variant="secondary" size="sm" className="max-sm:min-h-11">
            <Link to="/studio/privacy" search={{ tab: 'person' } as never}>
              <Trash2 aria-hidden />
              {t('studio:privacy.records.erasePerson', 'Erase a person…')}
            </Link>
          </Button>
        ) : null}
      </PageActions>
      <PageSurface width="full" className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 leading-[normal]" testId="record-keeping-page">
        <div role="note" className="flex items-start gap-2.5 rounded-[12px] bg-info-soft px-3.5 py-[11px] text-fg">
          <Info aria-hidden className="mt-px size-[17px] shrink-0 text-info" />
          <p className="text-[13px] font-semibold leading-normal [text-wrap:pretty]">{t('studio:privacy.records.banner', 'These periods are starting points, not legal advice. Check them with your adviser.')}</p>
        </div>
        <Tabs value={tab} onValueChange={(next) => void navigate({ to: '/studio/privacy/records', search: { tab: next } as never, replace: true })}>
          <TabsList aria-label={title} className="gap-1 overflow-x-auto overflow-y-hidden">
            <TabsTrigger value="keep" className={TAB}>
              {t('studio:privacy.records.tabKeep', 'What we keep')}
            </TabsTrigger>
            <TabsTrigger value="holds" className={TAB}>
              {t('studio:privacy.records.tabHolds', 'Holds')}
              {holdCount > 0 ? <span className="ms-1.5 rounded-[20px] bg-surface-3 px-1.5 py-px font-mono text-[11px] font-semibold text-fg-muted">{holdCount}</span> : null}
            </TabsTrigger>
            <TabsTrigger value="log" className={TAB}>
              {t('studio:privacy.records.tabLog', 'Who opened what')}
            </TabsTrigger>
            {isSuperAdmin ? (
              <TabsTrigger value="files" className={TAB}>
                {t('studio:privacy.records.tabFiles', 'Files left behind')}
              </TabsTrigger>
            ) : null}
          </TabsList>
          <TabsContent value="keep" className="flex flex-col gap-4 pt-4">
            <KeepTab manages={manages} />
          </TabsContent>
          <TabsContent value="holds" className="flex flex-col gap-4 pt-4">
            <HoldsTab />
          </TabsContent>
          <TabsContent value="log" className="flex flex-col gap-4 pt-4">
            <LogTab />
          </TabsContent>
          {isSuperAdmin ? (
            <TabsContent value="files" className="flex flex-col gap-4 pt-4">
              <LeftFilesTab />
            </TabsContent>
          ) : null}
        </Tabs>
      </PageSurface>
    </>
  );
}
