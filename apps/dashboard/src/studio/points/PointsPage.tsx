// SPDX-License-Identifier: MIT
/**
 * `/studio/points` — Points to check.
 *
 * What each app and add-on decided for every business that runs it, and what
 * a business has a lawyer or a tax adviser look at in its own country. One
 * section per install (`?app=<address>` shows one): the open points of the
 * business's country, the open ones for every country, the checked ones, and
 * folded at the end, never counted, those of other countries.
 *
 * A point says what the app does, why it may be different here, what was
 * chosen, whom to ask and where to look. It is marked as checked with a name
 * and a day, opened again, or a better wording is suggested to the publisher
 * in the person's own browser. Nothing is ever paused for a point.
 *
 * Who gets in is the server's answer: the list holds only the installs this
 * person may mark, so the page needs no guard of its own.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearch } from '@tanstack/react-router';
import { AppWindow, ArrowUpRight, ChevronRight, CircleCheck, ListChecks, MapPin, MessageSquarePlus, Puzzle, RotateCcw } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { Alert, Badge, Button, EmptyState, IconTile, Skeleton } from '@adminium/ui';

import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { PageSurface } from '../../shell/PageSurface.js';
import { legalSearch } from '../legal/legalNav.js';
import { dayOf, kindName } from '../legal/legalWords.js';
import { countryName, locale } from '../payments/paymentsWords.js';
import { editorAddress, partName } from '../translations/atoms.js';
import { MarkDialog, SuggestDialog } from './PointDialogs.js';
import { failureWords, isChanged } from './pointsWords.js';
import { POINTS_QUERY_KEY, pointsQuery, reopenPoint, type InstallPoints, type MarkView, type PlaceView, type PointView } from './pointsApi.js';

const LINK = 'font-bold text-accent underline-offset-2 hover:underline';

export function PointsPage(): ReactNode {
  const search = useSearch({ strict: false }) as { app?: unknown };
  const only = typeof search.app === 'string' && search.app !== '' ? search.app : null;
  const points = useQuery(pointsQuery());
  const installs = points.data ?? [];
  const shown = only === null ? installs : installs.filter((one) => one.address === only);
  return (
    <>
      <PageActions
        title={t('studio:points.title', 'Points to check')}
        subtitle={t('studio:points.subtitle', 'What a lawyer or a tax adviser looks at for your business')}
        backTo="/studio/legal"
      />
      <PageSurface width="full" className="mx-auto flex w-full max-w-[920px] flex-col gap-[18px] leading-[normal]" testId="points-page">
        {points.isError ? (
          <Alert tone="danger" role="alert" title={t('studio:points.loadFailed', 'The points to check could not be loaded. Try again.')} />
        ) : points.data === undefined ? (
          <Skeleton className="h-[320px] w-full" />
        ) : installs.length === 0 ? (
          <EmptyState
            icon={<ListChecks />}
            title={t('studio:points.none.title', 'Nothing to check here')}
            body={t('studio:points.none.body', 'No app or add-on you look after names a point to have checked. An app adds them with an update.')}
          />
        ) : (
          <>
            <div role="note" className="rounded-[12px] border border-accent/25 bg-accent-soft px-[15px] py-[13px] text-[12.5px] leading-[1.55] text-fg" data-testid="points-note">
              <p className="font-bold">{t('studio:points.note.title', 'These are our choices, not legal advice.')}</p>
              <p className="mt-0.5">
                {t(
                  'studio:points.note.body',
                  'We made them with care, but no lawyer and no tax adviser has read them. The law differs from country to country. Have the points below checked by somebody who knows yours. Everything works meanwhile; nothing waits for a check.',
                )}
              </p>
            </div>
            {only !== null && shown.length === 0 ? <Alert tone="warn" role="alert" title={t('studio:points.unknownApp', 'That app has no points to check, or they are not yours to mark.')} /> : null}
            {only !== null && installs.length > 1 ? (
              <Link to="/studio/points" className={`self-start text-[12.5px] ${LINK}`}>
                {t('studio:points.showAll', 'Show every app’s points')}
              </Link>
            ) : null}
            {shown.map((one) => (
              <InstallSection key={one.installId} install={one} />
            ))}
          </>
        )}
      </PageSurface>
    </>
  );
}

// --- one install ------------------------------------------------------------------

function InstallSection({ install }: { install: InstallPoints }): ReactNode {
  const heading = useRef<HTMLHeadingElement>(null);
  const mine = install.points.filter((point) => point.concerns);
  const open = mine.filter((point) => point.checked === null);
  const here = open.filter((point) => point.countries !== null);
  const everywhere = open.filter((point) => point.countries === null);
  const checked = mine.filter((point) => point.checked !== null);
  const elsewhere = install.points.filter((point) => !point.concerns);
  const { code } = install.country;
  const id = `points-${install.installId}`;
  const list = (points: readonly PointView[]): ReactNode => (
    <ul className="flex flex-col gap-2.5">
      {points.map((point) => (
        <PointCard key={point.key} install={install} point={point} onMoved={() => heading.current?.focus()} />
      ))}
    </ul>
  );
  const group = (title: string, points: readonly PointView[], testId: string): ReactNode =>
    points.length === 0 ? null : (
      <div className="flex flex-col gap-2" data-testid={testId}>
        <h3 className="text-[12.5px] font-bold text-fg-muted">{title}</h3>
        {list(points)}
      </div>
    );
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-[14px] border border-border bg-surface p-5 shadow-card max-sm:p-4" data-testid="points-install" data-app={install.address}>
      <div className="flex items-start gap-3">
        <IconTile tone="accent" size="sm" icon={install.kind === 'app' ? <AppWindow /> : <Puzzle />} className="rounded-[8px]" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id={id} ref={heading} tabIndex={-1} className="text-[15px] font-extrabold text-fg outline-none">
            <bdi>{install.name}</bdi>
          </h2>
          <span className="text-[11.5px] font-semibold text-fg-muted">
            <bdi className="font-mono">{install.address}</bdi>
            {' · '}
            {install.version}
          </span>
        </div>
        <Badge tone={open.length === 0 ? 'pos' : 'info'} data-testid="points-count">
          {open.length === 0 ? t('studio:points.allChecked', 'All checked') : t('studio:points.openCount', '{count, plural, one {# to check} other {# to check}}', { count: open.length })}
        </Badge>
      </div>
      <CountryLine install={install} />
      {group(code === null ? t('studio:points.group.some', 'For some countries only') : t('studio:points.group.country', 'For a business in {country}', { country: countryName(code) }), here, 'points-here')}
      {group(t('studio:points.group.every', 'For every country'), everywhere, 'points-everywhere')}
      {group(t('studio:points.group.checked', 'Checked'), checked, 'points-checked')}
      {elsewhere.length === 0 ? null : (
        <details className="group/else" data-testid="points-elsewhere">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-[8px] text-[12.5px] font-bold text-fg-muted max-sm:min-h-11 [&::-webkit-details-marker]:hidden">
            <ChevronRight aria-hidden className="size-3.5 shrink-0 transition-transform group-open/else:rotate-90 rtl:rotate-180 rtl:group-open/else:rotate-90" />
            {t('studio:points.group.elsewhere', 'About other countries ({count})', { count: elsewhere.length })}
          </summary>
          <div className="mt-2">{list(elsewhere)}</div>
        </details>
      )}
    </section>
  );
}

/** Which country the points are held against, and where to set it. */
function CountryLine({ install }: { install: InstallPoints }): ReactNode {
  const bootstrap = useQuery(bootstrapQuery()).data;
  const { code, source } = install.country;
  if (code !== null) {
    return (
      <p className="flex items-start gap-1.5 text-[12.5px] leading-[1.5] text-fg-muted" data-testid="points-country">
        <MapPin aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        {source === 'app'
          ? t('studio:points.country.app', 'Your business is in {country}, as this app’s own settings say.', { country: countryName(code) })
          : t('studio:points.country.server', 'Your business is in {country}, as this server’s payment settings say.', { country: countryName(code) })}
      </p>
    );
  }
  // The server's own country is the first install's alone: a later copy is another business.
  const payments = install.countrySetting === null && !install.address.includes('~');
  const mayPay = bootstrap !== undefined && holdsSystemAction(bootstrap, 'payments.manage');
  return (
    <p className="flex items-start gap-1.5 text-[12.5px] leading-[1.5] text-fg" data-testid="points-country">
      <MapPin aria-hidden className="mt-0.5 size-3.5 shrink-0 text-info" />
      <span>
        {t('studio:points.country.none', 'No country is set for this business, so every point counts.')}
        {install.countrySetting === null && !payments ? null : (
          <>
            {' '}
            {t('studio:points.country.setIn', 'Set it here:')}{' '}
            {install.countrySetting !== null ? (
              <Place place={install.countrySetting} install={install} />
            ) : mayPay ? (
              <Link to="/studio/payments" className={LINK}>
                {t('studio:points.country.payments', 'Studio › Payments')}
              </Link>
            ) : (
              t('studio:points.country.payments', 'Studio › Payments')
            )}
          </>
        )}
      </span>
    </p>
  );
}

// --- one point --------------------------------------------------------------------

const askWords = (ask: PointView['ask']): string => (ask === 'tax' ? t('studio:points.ask.tax', 'Ask a tax adviser') : t('studio:points.ask.lawyer', 'Ask a lawyer'));

function countriesWords(countries: readonly string[] | null): string {
  if (countries === null) return t('studio:points.countries.every', 'Every country');
  return countries.map((code) => (code === 'EU' ? t('studio:points.countries.eu', 'European Union') : countryName(code))).join(', ');
}

/** A `YYYY-MM-DD` in the reader's words: noon, so that no time zone moves it to another day. */
const checkedDay = (day: string): string => dayOf(Date.parse(`${day}T12:00:00`), locale());

function PointCard({ install, point, onMoved }: { install: InstallPoints; point: PointView; onMoved: () => void }): ReactNode {
  const client = useQueryClient();
  const toasts = useAppToasts();
  const [dialog, setDialog] = useState<'mark' | 'suggest' | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: POINTS_QUERY_KEY });
  const reopen = useMutation({
    mutationFn: () => reopenPoint(install.installId, point.key, point.rev),
    onSuccess: async () => {
      await refresh();
      onMoved();
    },
    onError: async (error) => {
      toasts.push({ variant: 'error', title: failureWords(error) });
      if (isChanged(error)) await refresh();
    },
  });
  const part = (label: string, text: string): ReactNode => (
    <div>
      <dt className="text-[11.5px] font-bold text-fg-muted">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line text-[13px] leading-[1.55] text-fg">{text}</dd>
    </div>
  );
  return (
    <li>
      <details className="group/point rounded-[10px] border border-border-strong bg-surface open:bg-surface-2" data-testid="point" data-point={point.key}>
        <summary className="flex cursor-pointer list-none items-start gap-2.5 rounded-[10px] px-3.5 py-3 [&::-webkit-details-marker]:hidden">
          <ChevronRight aria-hidden className="mt-0.5 size-4 shrink-0 text-fg-subtle transition-transform group-open/point:rotate-90 rtl:rotate-180 rtl:group-open/point:rotate-90" />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-[13.5px] font-bold leading-[1.4] text-fg">{point.title}</span>
            <span className="text-[12px] font-semibold text-fg-muted">
              {askWords(point.ask)}
              {' · '}
              {countriesWords(point.countries)}
            </span>
            {point.checked === null ? null : <MarkLine mark={point.checked} />}
            {point.earlier === null ? null : (
              <span className="text-[12px] leading-[1.5] text-fg" data-testid="point-earlier">
                {t('studio:points.earlier', 'Open again: the text changed after {name} checked it on {date}.', { name: point.earlier.by, date: checkedDay(point.earlier.on) })}
              </span>
            )}
          </span>
        </summary>
        <div className="flex flex-col gap-3.5 border-t border-border px-3.5 pb-3.5 pt-3 sm:ps-10">
          <dl className="flex flex-col gap-3">
            {part(t('studio:points.does', 'What it does'), point.does)}
            {part(t('studio:points.why', 'Why it may be different for you'), point.why)}
            {part(t('studio:points.choice', 'Our choice'), point.choice)}
            {point.where.length === 0 ? null : (
              <div>
                <dt className="text-[11.5px] font-bold text-fg-muted">{t('studio:points.where', 'Where to change it')}</dt>
                <dd className="mt-0.5">
                  <ul className="flex flex-col gap-1 text-[13px]">
                    {point.where.map((place) => (
                      <li key={JSON.stringify(place)}>
                        <Place place={place} install={install} />
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
            {point.checked?.note == null ? null : part(t('studio:points.note.label', 'Note'), point.checked.note)}
          </dl>
          <div className="flex flex-wrap gap-2">
            {point.checked === null ? (
              <Button className="gap-[7px] max-sm:min-h-11" onClick={() => setDialog('mark')} data-testid="point-mark">
                <CircleCheck aria-hidden />
                {t('studio:points.mark', 'Mark as checked')}
              </Button>
            ) : (
              <Button variant="secondary" className="gap-[7px] max-sm:min-h-11" loading={reopen.isPending} onClick={() => reopen.mutate()} data-testid="point-reopen">
                <RotateCcw aria-hidden />
                {t('studio:points.reopen', 'Open again')}
              </Button>
            )}
            {install.repository === null ? null : (
              <Button variant="secondary" className="gap-[7px] max-sm:min-h-11" onClick={() => setDialog('suggest')} data-testid="point-suggest">
                <MessageSquarePlus aria-hidden />
                {t('studio:points.suggest', 'Suggest it for everybody')}
              </Button>
            )}
          </div>
        </div>
      </details>
      {dialog === 'mark' ? (
        <MarkDialog
          install={install}
          point={point}
          onClose={() => setDialog(null)}
          onDone={async () => {
            setDialog(null);
            await refresh();
            onMoved();
          }}
          onChanged={refresh}
        />
      ) : null}
      {dialog === 'suggest' && install.repository !== null ? <SuggestDialog install={install} repository={install.repository} point={point} onClose={() => setDialog(null)} /> : null}
    </li>
  );
}

function MarkLine({ mark }: { mark: MarkView }): ReactNode {
  return (
    <span className="flex items-start gap-1.5 text-[12px] leading-[1.5] text-fg" data-testid="point-checked">
      <CircleCheck aria-hidden className="mt-0.5 size-3.5 shrink-0 text-pos" />
      {mark.markedByName === null
        ? t('studio:points.checkedBy', 'Checked by {name} on {date}', { name: mark.by, date: checkedDay(mark.on) })
        : t('studio:points.checkedByEntered', 'Checked by {name} on {date}, entered by {person}', { name: mark.by, date: checkedDay(mark.on), person: mark.markedByName })}
    </span>
  );
}

// --- where the text or the setting is ---------------------------------------------

/** A place by name: a link for whoever may open it, the name alone for anyone else. */
function Place({ place, install }: { place: PlaceView; install: InstallPoints }): ReactNode {
  const arrow = <ArrowUpRight aria-hidden className="size-3.5 shrink-0 rtl:-scale-x-100" />;
  const link = `inline-flex items-center gap-1 ${LINK}`;
  switch (place.kind) {
    case 'legal':
      return (
        <Link to="/studio/legal" search={legalSearch(install.address, { kind: place.text }) as never} className={link}>
          {t('studio:points.place.legal', 'Legal texts › {name}', { name: kindName(place.text) })}
          {arrow}
        </Link>
      );
    case 'words': {
      const name = t('studio:points.place.words', 'Translations › {part} › {key}', { part: partName(place.part), key: place.key });
      if (!place.mayOpen) return <span className="text-fg">{name}</span>;
      return (
        <Link to={editorAddress(place.scope, place.tag) as never} search={{ part: place.part, q: place.key, ...(install.kind === 'app' ? { install: install.address } : {}) } as never} className={link}>
          {name}
          {arrow}
        </Link>
      );
    }
    case 'email': {
      const name = t('studio:points.place.email', 'E-mail › {name}', { name: place.name });
      if (place.id === null) return <span className="text-fg">{name}</span>;
      return (
        <Link to="/email-templates/$id" params={{ id: place.id }} className={link}>
          {name}
          {arrow}
        </Link>
      );
    }
    case 'setting':
      if (place.page === null) return <bdi className="text-fg">{place.name}</bdi>;
      return (
        <Link to="/p/$slug" params={{ slug: place.page }} className={link}>
          <bdi>{place.name}</bdi>
          {arrow}
        </Link>
      );
  }
}
