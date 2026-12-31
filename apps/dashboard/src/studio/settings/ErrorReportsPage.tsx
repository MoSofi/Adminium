// SPDX-License-Identifier: MIT
/**
 * Settings → Error reports (`/settings/error-reports`), on a server somebody
 * operates for its owner: whether it sends its operator anonymous error
 * reports, what is in one, and every one it sent, word for word.
 *
 * There is no switch here. Whoever holds the operator's account decides, on
 * the operator's own page, where the question and its exact words are kept
 * with the answer; a settings admin of the server may be somebody else.
 */
import { useInfiniteQuery } from '@tanstack/react-query';
import { ChevronRight, ExternalLink, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Alert, Badge, Button, Card, IconTile } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { getI18nInstance, t } from '../../i18n/t.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { PageSurface } from '../../shell/PageSurface.js';
import { errorReportsQuery, type SentBatch } from './errorReportsApi.js';

const dateTime = (at: number): string => new Intl.DateTimeFormat(getI18nInstance()?.language ?? 'en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(at));

function List({ heading, items }: { heading: string; items: string[] }): ReactNode {
  return (
    <div className="min-w-0 flex-1 basis-64">
      <h3 className="text-section text-fg">{heading}</h3>
      <ul className="mt-2 flex list-disc flex-col gap-1 ps-5 text-body-sm text-fg-muted">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function Sent({ row }: { row: SentBatch }): ReactNode {
  const errors = row.batch.errors.reduce((sum, one) => sum + one.count, 0);
  return (
    <details className="group px-[var(--card-pad)] py-3" data-part="sent-batch">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-body-sm text-fg [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-fg-subtle transition-transform group-open:rotate-90 rtl:-scale-x-100" />
        <span className="font-medium">{dateTime(row.at)}</span>
        <span className="text-fg-muted">
          {t('studio:errorReports.sent.row', 'Errors: {errors} · Speed lines: {speed}', { errors: String(errors), speed: String(row.batch.speed.length) })}
        </span>
      </summary>
      <pre dir="ltr" className="mt-2 max-h-96 overflow-auto rounded-[var(--radius-md)] bg-surface-2 p-3 text-start font-mono text-caption text-fg" tabIndex={0}>
        {JSON.stringify(row.batch, null, 2)}
      </pre>
    </details>
  );
}

export function ErrorReportsPage(): ReactNode {
  const query = useInfiniteQuery(errorReportsQuery());
  const title = <PageActions title={t('studio:errorReports.title', 'Error reports')} subtitle={t('studio:errorReports.subtitle', 'What this server tells the company that runs it when something breaks.')} />;

  // Nobody operates this server for its owner: there is nobody it could tell.
  if (query.error instanceof ApiError && query.error.status === 404) {
    return (
      <PageSurface width="page" className="flex flex-col gap-4">
        {title}
        <Alert tone="info" title={t('studio:errorReports.none', 'This server sends no error reports')}>
          {t('studio:errorReports.noneBody', 'You run it yourself, so nobody else is told when something breaks. Errors are only written to this server’s own log.')}
        </Alert>
      </PageSurface>
    );
  }
  if (query.data === undefined) {
    return (
      <PageSurface width="page" className="flex flex-col gap-4">
        {title}
        {query.isError ? <Alert tone="danger" title={t('studio:errorReports.loadFailed', 'The error reports could not be read. Reload the page.')} /> : null}
      </PageSurface>
    );
  }

  // The newest part says how things stand now; the older ones only add to the list.
  const { on, visitors, changedAt, accountUrl, total } = query.data.pages[0]!;
  const sent = query.data.pages.flatMap((page) => page.sent);
  return (
    <PageSurface width="page" className="flex flex-col gap-4">
      {title}

      <Card data-part="error-reports-state" className="flex flex-wrap items-start gap-3">
        <IconTile tone="accent" size="md" icon={<ShieldCheck />} />
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="flex flex-wrap items-center gap-2 text-section text-fg">
            {on ? t('studio:errorReports.on', 'Error reports are on') : t('studio:errorReports.off', 'Error reports are off')}
            <Badge tone={on ? 'pos' : 'neutral'}>{on ? t('studio:errorReports.badgeOn', 'On') : t('studio:errorReports.badgeOff', 'Off')}</Badge>
          </h3>
          <div className="mt-1 flex flex-col gap-1.5 text-body-sm text-fg-muted">
            <p>
              {on
                ? t('studio:errorReports.onBody', 'When something breaks, this server sends a short, anonymous report, so the problem can be fixed. It never contains your data.')
                : t('studio:errorReports.offBody', 'No error reports are sent. Errors in the dashboard are only written to this server’s own log.')}
            </p>
            {on ? (
              <p data-part="error-reports-visitors">
                {visitors
                  ? t('studio:errorReports.visitorsOn', 'Errors in the browsers of people who visit your public pages are included.')
                  : t('studio:errorReports.visitorsOff', 'Errors in the browsers of people who visit your public pages are not included.')}
              </p>
            ) : null}
            {changedAt === null ? null : <p>{t('studio:errorReports.changed', 'Last changed: {date}', { date: dateTime(changedAt) })}</p>}
            <p>{t('studio:errorReports.where', 'Only the holder of the account can switch this on or off, on the account page.')}</p>
          </div>
        </div>
        {accountUrl === null ? null : (
          <Button asChild variant="secondary" size="sm">
            <a href={accountUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink aria-hidden="true" />
              {t('studio:errorReports.openAccount', 'Open the account page')}
            </a>
          </Button>
        )}
      </Card>

      <Card className="flex flex-wrap gap-6">
        <List
          heading={t('studio:errorReports.has.heading', 'What is in a report')}
          items={[
            t('studio:errorReports.has.kind', 'The kind of error, for example “TypeError”, and how often it happened'),
            t('studio:errorReports.has.place', 'Where in Adminium’s own code it happened'),
            t('studio:errorReports.has.route', 'On which screen or in which part of our server, without names or numbers from its address'),
            t('studio:errorReports.has.version', 'The Adminium version, and the app’s if it is in the public catalogue'),
            t('studio:errorReports.has.browser', 'Which browser, for example “Safari 26”'),
            t('studio:errorReports.has.speed', 'How many requests the server answered in an hour, and how long it took'),
          ]}
        />
        <List
          heading={t('studio:errorReports.never.heading', 'What is never in it')}
          items={[
            t('studio:errorReports.never.message', 'The error’s message'),
            t('studio:errorReports.never.people', 'Names, email addresses, internet addresses or anything else about a person'),
            t('studio:errorReports.never.data', 'What is stored or typed, and the names of your tables and columns'),
            t('studio:errorReports.never.addresses', 'Page addresses, passwords, keys and cookies'),
            t('studio:errorReports.never.sender', 'Which server or customer it came from'),
          ]}
        />
      </Card>

      <Card padded={false} data-part="error-reports-sent">
        <div className="px-[var(--card-pad)] pb-3 pt-[var(--card-pad)]">
          <h3 className="text-section text-fg">{t('studio:errorReports.sent.heading', 'Everything that was sent')}</h3>
          <p className="mt-1 text-body-sm text-fg-muted">
            {sent.length === 0
              ? t('studio:errorReports.sent.none', 'Nothing was sent yet.')
              : t('studio:errorReports.sent.body', 'Open a line to read exactly what left this server. The newest {shown} of {total} are shown; they are kept for 90 days.', { shown: String(sent.length), total: String(total) })}
          </p>
        </div>
        {sent.length === 0 ? null : (
          <div className="divide-y divide-border border-t border-border">
            {sent.map((row, index) => (
              <Sent key={`${String(row.at)}-${String(index)}`} row={row} />
            ))}
          </div>
        )}
        {query.hasNextPage ? (
          <div className="flex justify-center border-t border-border px-[var(--card-pad)] py-3">
            <Button variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
              {t('studio:errorReports.sent.more', 'Show more')}
            </Button>
          </div>
        ) : null}
      </Card>
    </PageSurface>
  );
}
