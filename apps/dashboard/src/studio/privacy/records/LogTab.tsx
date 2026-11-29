// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Who opened what" (comp lines 264–309, export dialog 506–515). It shows that
 * something was opened, never the value. A confidential title reads "A
 * confidential document" for anyone but that table's very reader, which
 * the server decides. Reading this page is itself logged.
 */
import { keepPreviousData, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { Database, Download, EyeOff, File, FileText, FilterX, Hash, ScrollText, Search, ShieldAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Alert, Button, DateInput, Modal, ModalBody, ModalFooter, ModalHeader, Select, Skeleton } from '@adminium/ui';

import { ApiError } from '../../../app/api.js';
import { t } from '../../../i18n/t.js';
import { useAppToasts } from '../../../pages/toasts.js';
import { momentWords, numberWords } from './recordWords.js';
import { RECORD_LOG_KEY, exportLog, readLogPage, type LogFilters, type LogKind, type LogRow } from './recordsApi.js';

const GRID = 'grid gap-x-3.5 gap-y-2.5 border-b border-border px-[var(--card-pad)] py-3.5 last:border-b-0 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1.25fr)_minmax(0,1.1fr)_minmax(0,1.8fr)_minmax(0,.8fr)] md:gap-3.5 md:py-3 max-md:grid-cols-2';
const CELL_LABEL = 'mb-[3px] block text-[10px] font-bold uppercase tracking-[var(--ls)] text-fg-subtle md:hidden';
const HEAD = 'min-w-0 text-[10.5px] font-bold uppercase tracking-[var(--ls)] text-fg-subtle';
const FIELD_LABEL = 'text-[11.5px] font-bold';

function kindWords(door: LogKind): string {
  if (door === 'file') return t('studio:privacy.records.kindFile', 'File');
  if (door === 'export' || door === 'zip') return t('studio:privacy.records.kindExport', 'Export');
  if (door === 'list') return t('studio:privacy.records.kindList', 'List');
  if (door === 'privacy') return t('studio:privacy.records.kindPrivacy', 'A person’s data');
  if (door === 'read-log') return t('studio:privacy.records.kindLog', 'This log');
  if (door === 'count') return t('studio:privacy.records.kindCount', 'Count');
  return t('studio:privacy.records.kindRecord', 'Record');
}

function KindIcon({ door }: { door: LogKind }): ReactNode {
  const Icon = door === 'file' ? File : door === 'export' || door === 'zip' ? Download : door === 'list' ? Database : door === 'read-log' ? ScrollText : door === 'count' ? Hash : FileText;
  return <Icon aria-hidden className="size-3.5" />;
}

function whatWords(row: LogRow): string {
  if (row.door === 'zip') return t('studio:privacy.records.whatZip', 'The whole database');
  // Adminium counted a table's rows for an expiry notice: how many, and no row.
  if (row.door === 'count') return t('studio:privacy.records.whatCount', '{count, plural, one {Counted # row for an expiry notice} other {Counted # rows for an expiry notice}}', { count: Number(/^expiry-notice:(\d+)$/.exec(row.row)?.[1] ?? 0) });
  if (row.door === 'read-log') return row.row === 'export' ? t('studio:privacy.records.whatLogExport', 'An export of this log') : t('studio:privacy.records.whatLogPage', 'A page of this log');
  return row.title ?? t('studio:privacy.records.confidential', 'A confidential document');
}

function whoseWords(row: LogRow): string {
  if (row.door === 'zip' || row.door === 'read-log') return t('studio:privacy.records.everyone', 'Everyone in the export');
  if (row.door === 'count') return t('studio:privacy.records.nobodyNamed', 'No one named');
  return row.whose ?? (row.subject === null ? '—' : t('studio:privacy.records.personUnnamed', 'Person {key}', { key: row.subject }));
}

function LogLine({ row }: { row: LogRow }): ReactNode {
  return (
    <div role="row" className={GRID}>
      <div role="cell" className="min-w-0">
        <span className={CELL_LABEL}>{t('studio:privacy.records.colWhen', 'When')}</span>
        <div className="font-mono text-[12px] font-medium text-fg-muted">{momentWords(row.at)}</div>
      </div>
      <div role="cell" className="min-w-0">
        <span className={CELL_LABEL}>{t('studio:privacy.records.colWho', 'Who')}</span>
        <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] font-bold">
          {row.actorLabel}
          {row.top ? (
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-[20px] bg-warn-soft px-2 py-0.5 text-[10.5px] font-bold text-warn">
              <ShieldAlert aria-hidden className="size-[11px]" />
              {t('studio:privacy.records.topAdmin', 'Top administrator')}
            </span>
          ) : null}
        </div>
      </div>
      <div role="cell" className="min-w-0">
        <span className={CELL_LABEL}>{t('studio:privacy.records.colWhose', 'Whose record')}</span>
        <div className={`text-[12.5px] ${row.door === 'zip' || row.door === 'read-log' || row.door === 'count' ? 'text-fg-muted' : 'text-fg'}`}>{whoseWords(row)}</div>
      </div>
      <div role="cell" className="min-w-0 max-md:col-span-2">
        <span className={CELL_LABEL}>{t('studio:privacy.records.colWhat', 'What was opened')}</span>
        <div className="flex min-w-0 items-center gap-[7px] text-[12.5px]">
          <span className="inline-flex shrink-0 text-fg-muted">
            <KindIcon door={row.door} />
          </span>
          <span className="shrink-0 text-fg-muted">{`${kindWords(row.door)} ·`}</span>
          <span className="min-w-0 [overflow-wrap:anywhere]">{whatWords(row)}</span>
        </div>
      </div>
      <div role="cell" className="min-w-0">
        <span className={CELL_LABEL}>{t('studio:privacy.records.colApp', 'App')}</span>
        <div className="text-[12px] text-fg-muted">{row.app ?? '—'}</div>
      </div>
    </div>
  );
}

export function LogTab(): ReactNode {
  const [filters, setFilters] = useState<LogFilters>({});
  const [confirming, setConfirming] = useState(false);
  const [exporting, setExporting] = useState(false);
  const toasts = useAppToasts();
  const queryClient = useQueryClient();
  const log = useInfiniteQuery({
    queryKey: [...RECORD_LOG_KEY, filters],
    queryFn: ({ pageParam }) => readLogPage(filters, pageParam ?? undefined),
    initialPageParam: null as { beforeAt: number; beforeId: string } | null,
    getNextPageParam: (last) => last.next,
    placeholderData: keepPreviousData,
  });
  const set = <K extends keyof LogFilters>(key: K, value: string): void => setFilters((now) => ({ ...now, [key]: value === '' ? undefined : value }));
  const active = Object.values(filters).some((value) => value !== undefined);

  async function runExport(): Promise<void> {
    setExporting(true);
    try {
      await exportLog(filters);
      setConfirming(false);
      toasts.push({ variant: 'success', title: t('studio:privacy.records.exported', 'Exported. The export is in the log too.') });
      void queryClient.invalidateQueries({ queryKey: RECORD_LOG_KEY });
    } catch (failure) {
      toasts.push({ variant: 'error', title: failure instanceof ApiError && failure.status === 503 ? t('studio:privacy.records.logUnavailable', 'The log can’t be written right now, so nothing was exported.') : t('studio:privacy.records.exportFailed', 'The export didn’t go through.') });
    } finally {
      setExporting(false);
    }
  }

  if (log.isError) {
    const unavailable = log.error instanceof ApiError && log.error.status === 503;
    return (
      <Alert tone="danger" title={t('studio:privacy.records.logLoadFailed', 'Couldn’t load Who opened what')}>
        <p>{unavailable ? t('studio:privacy.records.logUnavailableRead', 'The log can’t be written right now, so it can’t be read either.') : t('studio:privacy.records.loadWhy', 'The server didn’t answer. Nothing has changed.')}</p>
        <Button variant="secondary" size="sm" className="mt-2" onClick={() => void log.refetch()}>
          {t('studio:privacy.records.tryAgain', 'Try again')}
        </Button>
      </Alert>
    );
  }
  if (log.data === undefined) return <Skeleton className="h-[320px] w-full" />;
  const first = log.data.pages[0];
  const rows = log.data.pages.flatMap((page) => page.data);
  const total = first?.total ?? 0;
  const all = first?.all ?? 0;
  const options = first?.options ?? { who: [], whose: [] };

  return (
    <section aria-labelledby="rk-l-h" className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-[var(--shadow)]">
      <div className="flex flex-wrap items-start gap-3 px-[var(--card-pad)] pb-3 pt-[var(--card-pad)]">
        <div className="min-w-0 flex-[1_1_260px]">
          <h2 id="rk-l-h" className="text-[14.5px] font-bold tracking-[-0.01em]">
            {t('studio:privacy.records.tabLog', 'Who opened what')}
          </h2>
          <p className="mt-[3px] text-[12.5px] leading-normal text-fg-muted [text-wrap:pretty]">{t('studio:privacy.records.logIntro', 'Every time someone opens a private record, a file or an export.')}</p>
        </div>
        <Button variant="secondary" size="sm" className="whitespace-nowrap max-sm:min-h-11" disabled={rows.length === 0} onClick={() => setConfirming(true)}>
          <Download aria-hidden />
          {t('studio:privacy.records.exportLog', 'Export the log')}
        </Button>
      </div>
      <div role="search" aria-label={t('studio:privacy.records.filterLog', 'Filter the log')} className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] items-end gap-2.5 px-[var(--card-pad)] pb-3.5">
        <label className="flex min-w-0 flex-col gap-[5px]">
          <span className={FIELD_LABEL}>{t('studio:privacy.records.colWhose', 'Whose record')}</span>
          <Select className="text-[12.5px] max-sm:h-11" value={filters.whose ?? ''} onChange={(event) => set('whose', event.target.value)}>
            <option value="">{t('studio:privacy.records.anyone', 'Anyone')}</option>
            {options.whose.map((one) => (
              <option key={one.key} value={one.key}>
                {one.label}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex min-w-0 flex-col gap-[5px]">
          <span className={FIELD_LABEL}>{t('studio:privacy.records.whoOpened', 'Who opened')}</span>
          <Select className="text-[12.5px] max-sm:h-11" value={filters.who ?? ''} onChange={(event) => set('who', event.target.value)}>
            <option value="">{t('studio:privacy.records.anyone', 'Anyone')}</option>
            {options.who.map((one) => (
              <option key={one.id} value={one.id}>
                {one.label}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex min-w-0 flex-col gap-[5px]">
          <span className={FIELD_LABEL}>{t('studio:privacy.records.kind', 'Kind')}</span>
          <Select className="text-[12.5px] max-sm:h-11" value={filters.kind ?? ''} onChange={(event) => set('kind', event.target.value)}>
            <option value="">{t('studio:privacy.records.anyKind', 'Any kind')}</option>
            {(['record', 'list', 'file', 'export', 'privacy', 'read-log', 'count'] as const).map((one) => (
              <option key={one} value={one}>
                {kindWords(one)}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex min-w-0 flex-col gap-[5px]">
          <span className={FIELD_LABEL}>{t('studio:privacy.records.from', 'From')}</span>
          <DateInput dir="ltr" className="max-sm:h-11" value={filters.fromDay ?? ''} onChange={(event) => set('fromDay', event.target.value)} />
        </label>
        <label className="flex min-w-0 flex-col gap-[5px]">
          <span className={FIELD_LABEL}>{t('studio:privacy.records.to', 'To')}</span>
          <DateInput dir="ltr" className="max-sm:h-11" value={filters.toDay ?? ''} onChange={(event) => set('toDay', event.target.value)} />
        </label>
      </div>
      <div className="flex items-center gap-2.5 px-[var(--card-pad)] pb-2.5 text-[12px] text-fg-muted">
        <span aria-live="polite">
          <span className="font-mono font-medium">{numberWords(total)}</span> {t('studio:privacy.records.ofEntries', 'of {all} entries', { all: numberWords(all) })}
        </span>
        {active ? (
          <button type="button" className="inline-flex cursor-pointer items-center gap-[5px] rounded-[7px] border-none bg-transparent px-1.5 py-1 text-[12px] font-bold text-accent max-sm:min-h-11" onClick={() => setFilters({})}>
            <FilterX aria-hidden className="size-[13px]" />
            {t('studio:privacy.records.clearFilters', 'Clear filters')}
          </button>
        ) : null}
      </div>
      {rows.length > 0 ? (
        <div role="table" aria-label={t('studio:privacy.records.tabLog', 'Who opened what')} className="border-t border-border">
          <div role="row" className="hidden items-end gap-3.5 border-b border-border bg-surface-2 px-[var(--card-pad)] py-[9px] md:grid md:grid-cols-[minmax(0,1.05fr)_minmax(0,1.25fr)_minmax(0,1.1fr)_minmax(0,1.8fr)_minmax(0,.8fr)]">
            <div role="columnheader" className={HEAD}>{t('studio:privacy.records.colWhen', 'When')}</div>
            <div role="columnheader" className={HEAD}>{t('studio:privacy.records.colWho', 'Who')}</div>
            <div role="columnheader" className={HEAD}>{t('studio:privacy.records.colWhose', 'Whose record')}</div>
            <div role="columnheader" className={HEAD}>{t('studio:privacy.records.colWhat', 'What was opened')}</div>
            <div role="columnheader" className={HEAD}>{t('studio:privacy.records.colApp', 'App')}</div>
          </div>
          {rows.map((row) => (
            <LogLine key={row.id} row={row} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-1.5 border-t border-border px-6 py-9 text-center">
          <div className="mb-1 flex size-[42px] items-center justify-center rounded-[12px] bg-surface-3 text-fg-muted">
            <Search aria-hidden className="size-[19px]" />
          </div>
          <h3 className="text-[14.5px] font-extrabold">{active ? t('studio:privacy.records.noEntries', 'No entries match') : t('studio:privacy.records.logEmpty', 'Nothing has been opened yet')}</h3>
          <p className="max-w-[380px] text-[12.5px] leading-normal text-fg-muted">{active ? t('studio:privacy.records.noEntriesBody', 'Try a wider date range, or clear the filters.') : t('studio:privacy.records.logEmptyBody', 'When someone opens a private record, a file or an export, it shows here.')}</p>
        </div>
      )}
      {log.hasNextPage ? (
        <div className="flex justify-center border-t border-border p-3">
          <Button variant="secondary" size="sm" className="max-sm:min-h-11" disabled={log.isFetchingNextPage} onClick={() => void log.fetchNextPage()}>
            {t('studio:privacy.records.showMore', 'Show more')}
          </Button>
        </div>
      ) : null}
      <p className="flex items-start gap-[7px] border-t border-border bg-surface-2 px-[var(--card-pad)] py-3 text-[12px] leading-normal text-fg-muted">
        <EyeOff aria-hidden className="mt-px size-3.5 shrink-0" />
        <span>{t('studio:privacy.records.logFoot', 'Shows that something was opened, never the value or the file’s contents. Exporting this log is logged too.')}</span>
      </p>
      {confirming ? (
        <Modal open size="md" className="max-w-[480px] rounded-xl leading-[normal]" onOpenChange={(open) => (open || exporting ? undefined : setConfirming(false))}>
          <ModalHeader title={t('studio:privacy.records.exportTitle', 'Export the log?')} closeLabel={t('studio:privacy.records.cancel', 'Cancel')} />
          <ModalBody>
            <p className="text-[13px] leading-[1.55] text-fg-muted [text-wrap:pretty]">{t('studio:privacy.records.exportBody', '{count, plural, one {You’ll get the # entry that matches these filters.} other {You’ll get the # entries that match these filters.}} The export is itself logged: who, when and which filters.', { count: total })}</p>
          </ModalBody>
          <ModalFooter className="flex-wrap gap-2">
            <Button variant="secondary" size="sm" className="max-sm:min-h-11" onClick={() => setConfirming(false)}>
              {t('studio:privacy.records.cancel', 'Cancel')}
            </Button>
            <Button autoFocus size="sm" className="max-sm:min-h-11" disabled={exporting} onClick={() => void runExport()}>
              <Download aria-hidden />
              {t('studio:privacy.records.export', 'Export')}
            </Button>
          </ModalFooter>
        </Modal>
      ) : null}
    </section>
  );
}
