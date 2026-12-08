// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site app's own card on its Studio page (the site pane of the templates
 * comp, frames F·2 and F·3): whether visitors can see the site, what anyone
 * can see of the app's tables, where its forms go, its address, and, when
 * visitors cannot reach this server, why.
 *
 *  - "Visitors can see this site" is the app's customer side, switched as the
 *    Sets of screens card switches it (that card leaves the side out for a
 *    site app). A site never published cannot be switched on: "Not online
 *    yet: publish it in the Designer."
 *  - "Anyone can see" and "Forms go into" are the server's own compiled
 *    entries (`GET /api/v1/sites/:app`), never the manifest read again here.
 *  - The reach is the privacy page's own check (`GET /api/v1/privacy/reach`),
 *    the same the site door answers by.
 *
 * Departures from the comp: the remix credit and "Open in Designer" come
 * with the tasks that make them true (a remix, the Designer's site mode).
 */
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowRight, Globe, TriangleAlert } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Alert, Skeleton, Switch } from '@adminium/ui';

import { t } from '../../i18n/t.js';
import type { ReachabilityState } from '../payments/paymentsApi.js';
import { reachQuery } from '../privacy/privacyApi.js';
import { CARD, CardTitle } from './appPageParts.js';
import { siteFactsQuery, type AppSettingsView, type InstalledApp, type patchAppSettings } from './appsApi.js';

/** The states that mean "no public https address", as the privacy page groups them. */
const NO_ADDRESS: ReadonlySet<ReachabilityState> = new Set(['not-set', 'this-computer', 'private-network', 'dot-local', 'not-https']);

const LINK = 'inline-flex items-center gap-1 self-start font-bold text-accent hover:underline';

/** "menu_items" → "Menu items", as a table reads in a sentence. */
export function tableWords(name: string): string {
  const spaced = name.replace(/[_-]+/g, ' ').trim();
  return spaced.charAt(0).toLocaleUpperCase() + spaced.slice(1);
}

/** "unit_price" → "unit price", as a column reads in a list. */
export function columnWords(name: string): string {
  return name.replace(/[_-]+/g, ' ').trim();
}

/** Why visitors cannot reach this server, in a line; null while they can. */
export function siteReachReason(state: ReachabilityState): string | null {
  switch (state) {
    case 'reachable':
      return null;
    case 'proxy-hidden':
      return t('studio:apps.site.reason.proxy', 'This server is behind a proxy that hides visitors’ addresses.');
    case 'network-off':
      return t('studio:apps.site.reason.networkOff', 'This server is set to work without the internet.');
    case 'desktop':
      return t('studio:apps.site.reason.thisComputer', 'This server runs on this computer only.');
    case 'operator-off':
      return t('studio:apps.site.reason.operatorOff', 'Your host has switched public pages off on this server.');
    default:
      return t('studio:apps.site.reason.noAddress', 'This server has no public https address.');
  }
}

export function SiteCard({
  app,
  settings,
  busy,
  address,
  onPatch,
}: {
  app: InstalledApp;
  settings: AppSettingsView;
  busy: boolean;
  /** The customer side's address, whole. */
  address: string;
  onPatch: (change: Parameters<typeof patchAppSettings>[1]) => void;
}): ReactNode {
  const ids = useId();
  const facts = useQuery(siteFactsQuery(app.key));
  const reach = useQuery(reachQuery());
  const on = !settings.off.includes('customer');
  const disabled = app.status === 'disabled';
  const neverPublished = facts.data?.published === false;
  const reason = reach.data === undefined ? null : siteReachReason(reach.data.state);
  const help = disabled
    ? t('studio:appSettings.sideAppOff', 'The whole app is switched off.')
    : neverPublished
      ? t('studio:apps.site.neverPublished', 'Not online yet: publish it in the Designer.')
      : on
        ? null
        : t('studio:appSettings.customerOffHelp', 'Customers see “not available”. Nothing was deleted.');

  return (
    <section className={CARD} aria-labelledby={`${ids}-title`} data-testid="app-site">
      <CardTitle icon={<Globe />} id={`${ids}-title`}>
        {t('studio:apps.site.title', 'Site')}
      </CardTitle>
      <div className="flex flex-col divide-y divide-border">
        <div className="flex items-start gap-3 pb-3">
          <div className="min-w-0 flex-1">
            <div id={`${ids}-visible`} className="text-[13.5px] font-bold leading-[normal]">
              {t('studio:apps.site.visible', 'Visitors can see this site')}
            </div>
            {help === null ? null : (
              <p id={`${ids}-help`} className="mt-[3px] text-xs leading-[1.5] text-fg-muted" data-testid="app-site-help">
                {help}
              </p>
            )}
          </div>
          <Switch
            checked={on && !neverPublished}
            disabled={busy || disabled || neverPublished || facts.data === undefined}
            aria-labelledby={`${ids}-visible`}
            {...(help === null ? {} : { 'aria-describedby': `${ids}-help` })}
            onCheckedChange={(next) => onPatch({ off: next ? settings.off.filter((side) => side !== 'customer') : [...settings.off, 'customer'] })}
            data-testid="app-site-switch"
          />
        </div>
        {facts.isError ? (
          <div className="py-3">
            <Alert tone="danger" title={t('studio:apps.site.loadFailed', 'What this site shows could not be loaded. Try again.')} />
          </div>
        ) : facts.data === undefined ? (
          <div className="py-3">
            <Skeleton className="h-10 w-full" />
          </div>
        ) : (
          <>
            <p className="py-3 text-[13px] leading-[1.5]" data-testid="app-site-anyone">
              <b>{t('studio:apps.site.anyone', 'Anyone can see:')}</b>{' '}
              {facts.data.anyone.length === 0
                ? t('studio:apps.site.anyoneNone', 'nothing from your tables')
                : facts.data.anyone.map((one) => `${tableWords(one.table)}: ${one.columns.map(columnWords).join(', ')}`).join('; ')}
            </p>
            {facts.data.formsInto.length === 0 ? null : (
              <p className="py-3 text-[13px] leading-[1.5]" data-testid="app-site-forms">
                <b>{t('studio:apps.site.formsInto', 'Forms go into:')}</b> {facts.data.formsInto.map((one) => tableWords(one.table)).join(', ')}
              </p>
            )}
          </>
        )}
        <p className="flex items-center gap-2 py-3 text-[12.5px]">
          <Globe aria-hidden className="size-3.5 text-fg-subtle" />
          <span dir="ltr" className="font-mono" data-testid="app-site-address">
            {address}
          </span>
        </p>
        {reason === null ? null : (
          <div className="pt-3">
            <div role="note" className="flex items-start gap-2.5 rounded-[12px] border border-warn/25 bg-warn-soft px-3.5 py-3" data-testid="app-site-reach">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warn" />
              <div className="flex min-w-0 flex-1 flex-col gap-1 text-[12.5px] leading-[1.5]">
                <span className="font-bold text-fg">{t('studio:apps.site.cantReach', 'Visitors can’t reach this server yet')}</span>
                <span className="text-fg-muted">{reason}</span>
                {/* No public address: the setting itself (the comp's link); any other reason: the privacy page's reach card says what to change. */}
                {reach.data !== undefined && NO_ADDRESS.has(reach.data.state) ? (
                  <Link to="/studio/settings" hash="email-link-origin" className={LINK} data-testid="app-site-reach-link">
                    {t('studio:apps.site.openAddress', 'Open the address settings')}
                    <ArrowRight aria-hidden className="size-3.5 rtl:-scale-x-100" />
                  </Link>
                ) : (
                  <Link to="/studio/privacy" search={{ tab: 'websites' } as never} className={LINK} data-testid="app-site-reach-link">
                    {t('studio:apps.site.openReach', 'See what to change')}
                    <ArrowRight aria-hidden className="size-3.5 rtl:-scale-x-100" />
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
