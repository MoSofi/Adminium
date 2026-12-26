// SPDX-License-Identifier: MIT
/**
 * AROUND A PAGE THAT OPENED WITHOUT A SIGNAL, in place of the dashboard's
 * shell: one line that says since when the page is, and the page. No menu, no
 * search and no account: they would all need the server.
 *
 * It stays for as long as this page is open, with a signal too, so that what
 * is being typed is never drawn away; the rest of the dashboard comes with
 * the link, or the next time a page is opened.
 */
import { Outlet, useRouterState } from '@tanstack/react-router';
import { WifiOff } from 'lucide-react';
import { Suspense, use, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button, EmptyState } from '@adminium/ui';

import { addOnMessagesReady } from '../add-ons/addOnMessages.js';
import { useLocaleTag } from '../add-ons/locale.js';
import { t, useWordsRevision } from '../i18n/t.js';
import { AppToastProvider } from '../pages/toasts.js';
import { PageActionsProvider, usePageTitle } from '../shell/PageActionsProvider.js';
import { comeBack, keptAsOf, keptPageOf, onSignal, signalNow } from './open.js';

/** How often the server is tried while the page is open without it. */
const AGAIN = 30_000;

function timeOf(at: Date, locale: string): string {
  const today = at.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', ...(today ? {} : { day: 'numeric', month: 'short' }) }).format(at);
}

function Head(): ReactNode {
  const signal = useSyncExternalStore(onSignal, signalNow);
  const locale = useLocaleTag();
  const title = usePageTitle();
  const at = keptAsOf();
  useEffect(() => {
    if (title !== null) document.title = title;
  }, [title]);
  return (
    <header className="flex flex-col gap-1 border-b border-border bg-surface px-4 py-3">
      <h1 className="text-[16px] font-bold">{title}</h1>
      {signal === 'away' ? (
        <p role="status" className="flex items-center gap-2 text-[13px] text-fg-muted" data-testid="kept-away">
          <WifiOff className="size-[15px] shrink-0" aria-hidden="true" />
          {t('addOns:kept.away', 'No signal. This page opened from your phone, as of {time}.', { time: at === null ? '' : timeOf(at, locale) })}
        </p>
      ) : signal === 'back' ? (
        <p role="status" className="flex flex-wrap items-center gap-x-3 text-[13px] text-fg-muted" data-testid="kept-back">
          {t('addOns:kept.back', 'The signal is back.')}
          {/* A plain link: the whole of the dashboard is loaded, as it starts with a signal. */}
          <a className="inline-flex min-h-11 items-center font-semibold text-accent underline" href="/">
            {t('addOns:kept.whole', 'Open all of Adminium')}
          </a>
        </p>
      ) : null}
    </header>
  );
}

function Body(): ReactNode {
  use(addOnMessagesReady());
  useWordsRevision();
  const signal = useSyncExternalStore(onSignal, signalNow);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // The one page that was opened: any other address needs the dashboard, and so the server.
  const [opened] = useState(() => ({ page: keptPageOf(pathname), pathname }));
  const elsewhere = keptPageOf(pathname) !== opened.page;

  useEffect(() => {
    const again = () => void comeBack();
    const seen = () => {
      if (document.visibilityState === 'visible') again();
    };
    const timer = setInterval(again, AGAIN);
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', seen);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', again);
      document.removeEventListener('visibilitychange', seen);
    };
  }, []);
  useEffect(() => {
    if (elsewhere && signal === 'back') window.location.reload();
  }, [elsewhere, signal]);

  if (signal === 'refused') {
    const returnTo = `${pathname}${window.location.search}`;
    return (
      <EmptyState
        title={t('addOns:kept.refused.title', 'Sign in again')}
        body={t('addOns:kept.refused.body', 'What was kept on this phone is gone. Saves that were not sent are still here, and go once you are signed in as the same person.')}
        actions={<Button onClick={() => window.location.assign(`/login?returnTo=${encodeURIComponent(returnTo)}`)}>{t('addOns:kept.refused.open', 'Sign in')}</Button>}
      />
    );
  }
  if (elsewhere) {
    return (
      <EmptyState
        title={t('addOns:kept.elsewhere.title', 'This page needs a connection')}
        body={t('addOns:kept.elsewhere.body', 'There is no signal just now. What was kept on this phone opens without one.')}
        actions={<Button onClick={() => window.location.assign(opened.pathname)}>{t('addOns:kept.elsewhere.open', 'Open what was kept')}</Button>}
      />
    );
  }
  return (
    <>
      <Head />
      <main className="min-h-0 flex-1">
        <Suspense fallback={null}>
          <Outlet />
        </Suspense>
      </main>
    </>
  );
}

export function KeptShell(): ReactNode {
  return (
    <AppToastProvider>
      <PageActionsProvider>
        <div className="flex min-h-dvh flex-col bg-bg text-fg" data-testid="kept-shell">
          <Suspense fallback={null}>
            <Body />
          </Suspense>
        </div>
      </PageActionsProvider>
    </AppToastProvider>
  );
}
