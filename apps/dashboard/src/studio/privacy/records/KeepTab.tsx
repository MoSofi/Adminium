// SPDX-License-Identifier: MIT
/**
 * "What we keep": last night's sweep, this server's own logs, then one card
 * per app with its record classes (comp lines 130–227). The change drawer is
 * `PeriodDrawer.tsx`.
 *
 * Departures from the comp, each because the comp's version would mislead:
 *  - the server's logs are one group of their own, above the apps, since no
 *    app owns them, and sign-in events have no Change button;
 *  - the sweep also says "Hasn't run yet" and "Didn't run last night", so a
 *    sweep that never ran does not read as a clean one;
 *  - "Next sweep" is always the next nightly run, with a class's first due
 *    date under it when that is later;
 *  - someone without `privacy.manage` sees Change disabled, and why.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Archive, CalendarClock, ChevronDown, CircleAlert, CircleCheck, Eraser, Info, Lock, RefreshCw, Server, Store, Trash2, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Alert, Button, Skeleton } from '@adminium/ui';

import { ApiError } from '../../../app/api.js';
import { t } from '../../../i18n/t.js';
import { useAppToasts } from '../../../pages/toasts.js';
import { PeriodDrawer, type DrawerTarget } from './PeriodDrawer.js';
import { dayWords, labelFor, momentWords, numberWords, periodWords, thenWords } from './recordWords.js';
import { RECORD_CLASSES_KEY, RECORD_SWEEP_KEY, recordClassesQuery, recordSweepQuery, retrySweep, type RecordApp, type RecordClasses, type RecordClassRow, type ServerRecordRow, type SweepReport } from './recordsApi.js';

const CARD = 'rounded-[14px] border border-border bg-surface shadow-[var(--shadow)]';
const GRID = 'grid gap-x-3.5 gap-y-2.5 border-b border-border px-[var(--card-pad)] py-3.5 md:grid-cols-[minmax(0,2.3fr)_minmax(0,1.25fr)_minmax(0,1.5fr)_minmax(0,1.05fr)_minmax(0,1fr)_84px] md:gap-3.5 md:py-3 max-md:grid-cols-2';
const HEAD = 'text-[10.5px] font-bold uppercase tracking-[var(--ls)] text-fg-subtle';
const CELL_LABEL = 'mb-[3px] block text-[10px] font-bold uppercase tracking-[var(--ls)] text-fg-subtle md:hidden';
const FULL = 'min-w-0 max-md:col-span-2';

function ColumnHeads(): ReactNode {
  return (
    <div role="row" className="hidden items-end gap-3.5 border-b border-border bg-surface-2 px-[var(--card-pad)] py-[9px] md:grid md:grid-cols-[minmax(0,2.3fr)_minmax(0,1.25fr)_minmax(0,1.5fr)_minmax(0,1.05fr)_minmax(0,1fr)_84px]">
      {[
        t('studio:privacy.records.colClass', 'Record class'),
        t('studio:privacy.records.colRows', 'Rows'),
        t('studio:privacy.records.colKeep', 'Keep for'),
        t('studio:privacy.records.colThen', 'Then'),
        t('studio:privacy.records.colNext', 'Next sweep'),
      ].map((label) => (
        <div key={label} role="columnheader" className={`${HEAD} min-w-0`}>
          {label}
        </div>
      ))}
      <div role="columnheader" className="min-w-0">
        <span className="sr-only">{t('studio:privacy.records.change', 'Change')}</span>
      </div>
    </div>
  );
}

function ChangeButton({ manages, label, onOpen }: { manages: boolean; label: string; onOpen: () => void }): ReactNode {
  const why = t('studio:privacy.records.changeNeeds', 'Changing a period needs the permission to manage privacy.');
  return (
    <Button variant="secondary" size="sm" className="max-sm:min-h-11" disabled={!manages} title={manages ? undefined : why} aria-label={label} onClick={onOpen}>
      {t('studio:privacy.records.change', 'Change')}
    </Button>
  );
}

function ThenChip({ then }: { then: 'delete' | 'empty' | 'bundle' }): ReactNode {
  const Icon = then === 'empty' ? Eraser : Trash2;
  return (
    <span className="inline-flex items-center gap-[5px] rounded-[20px] bg-surface-3 px-[9px] py-[3px] text-[11.5px] font-bold text-fg">
      <Icon aria-hidden className="size-3" />
      {thenWords(then)}
    </span>
  );
}

function NextSweep({ nextAt, firstDue }: { nextAt: number | null; firstDue: string | null }): ReactNode {
  const later = firstDue !== null && nextAt !== null && new Date(`${firstDue}T23:59:59`).getTime() > nextAt;
  return (
    <div className="text-[12px] text-fg-muted">
      {nextAt === null ? '—' : <span className="font-mono font-medium">{momentWords(nextAt)}</span>}
      {later ? <div className="mt-[3px] text-[11px] text-fg-subtle">{t('studio:privacy.records.firstDue', 'First due {day}', { day: dayWords(firstDue) })}</div> : null}
    </div>
  );
}

function ClassRow({ app, entry, nextAt, manages, onChange }: { app: RecordApp; entry: RecordClassRow; nextAt: number | null; manages: boolean; onChange: (target: DrawerTarget) => void }): ReactNode {
  const name = labelFor(entry.label, entry.key);
  const what = entry.what === null ? '' : labelFor(entry.what);
  const isDefault = entry.keep.n === entry.declared.n && entry.keep.unit === entry.declared.unit;
  return (
    <div role="row" className={GRID}>
      <div role="cell" className={FULL}>
        <div className="flex flex-wrap items-center gap-[7px]">
          <span className="text-[13.5px] font-bold">{name}</span>
          {entry.logged ? (
            <span className="inline-flex items-center gap-1 rounded-[20px] bg-surface-3 px-2 py-0.5 text-[10.5px] font-bold text-fg-muted">
              <Lock aria-hidden className="size-[11px]" />
              {t('studio:privacy.records.private', 'Private')}
            </span>
          ) : null}
        </div>
        {what === '' ? null : <p className="mt-[3px] text-[12px] leading-[1.45] text-fg-muted [text-wrap:pretty]">{what}</p>}
        {entry.waits != null ? (
          <p className="mt-[5px] flex items-start gap-1.5 text-[11.5px] leading-[1.45] text-warn [text-wrap:pretty]" data-testid="record-class-waits">
            <Info aria-hidden className="mt-px size-[13px] shrink-0" />
            <span>
              {entry.waits.of === undefined || entry.waits.of.length === 0
                ? t('studio:privacy.records.countedOnly', '{count, plural, =0 {No rows are} one {# row is} other {# rows are}} due on {day} and {count, plural, one {stays as it is} other {stay as they are}} until then. Keep them longer if that is wrong.', { day: dayWords(entry.waits.from), count: entry.waits.rows })
                : t('studio:privacy.records.countedOnlyOf', '{count, plural, one {# row is} other {# rows are}} due on {day} ({tables}) and {count, plural, one {stays as it is} other {stay as they are}} until then. Keep them longer, or place a hold, if that is wrong.', {
                    day: dayWords(entry.waits.from),
                    count: entry.waits.rows,
                    tables: entry.waits.of.map((one) => `${one.label}: ${numberWords(one.rows)}`).join(', '),
                  })}
            </span>
          </p>
        ) : null}
        {entry.stays != null ? (
          <p className="mt-[5px] flex items-start gap-1.5 text-[11.5px] leading-[1.45] text-warn [text-wrap:pretty]" data-testid="record-class-stays">
            <Info aria-hidden className="mt-px size-[13px] shrink-0" />
            <span>
              {entry.stays.by.length === 0
                ? t('studio:privacy.records.staysBehind', '{count, plural, one {# row is} other {# rows are}} past their time but can’t be deleted: other records still need them.', { count: entry.stays.rows })
                : t('studio:privacy.records.staysBehindBy', '{count, plural, one {# row is} other {# rows are}} past their time but can’t be deleted: other records still need them ({tables}).', { count: entry.stays.rows, tables: entry.stays.by.join(', ') })}
            </span>
          </p>
        ) : null}
        {entry.together != null ? (
          <p className="mt-[5px] flex items-start gap-1.5 text-[11.5px] leading-[1.45] text-fg-subtle [text-wrap:pretty]" data-testid="record-class-together">
            <Info aria-hidden className="mt-px size-[13px] shrink-0" />
            <span>
              {t('studio:privacy.records.goesTogether', '{count, plural, one {# row is past its time and goes} other {# rows are past their time and go}} together with other records, once those are due: {tables}.', { count: entry.together.rows, tables: entry.together.by.join(', ') })}
            </span>
          </p>
        ) : null}
        {(entry.filesLeft ?? 0) > 0 ? (
          <p className="mt-[5px] flex items-start gap-1.5 text-[11.5px] leading-[1.45] text-fg-subtle [text-wrap:pretty]" data-testid="record-class-files-left">
            <Info aria-hidden className="mt-px size-[13px] shrink-0" />
            <span>
              {t('studio:privacy.records.filesLeft', 'Files of rows that are no longer there: {count}. Nothing deletes them by itself.', { count: numberWords(entry.filesLeft ?? 0) })}
            </span>
          </p>
        ) : null}
        {entry.copiesHeld != null ? (
          <p className="mt-[5px] flex items-start gap-1.5 text-[11.5px] leading-[1.45] text-fg-subtle [text-wrap:pretty]" data-testid="record-class-copies-held">
            <Info aria-hidden className="mt-px size-[13px] shrink-0" />
            <span>
              {t('studio:privacy.records.copiesHeld', '{count, plural, one {# row at an add-on stays} other {# rows at add-ons stay}} past the time because somebody is on hold and it may be about them: {tables}. {count, plural, one {It goes} other {They go}} once the hold is lifted.', { count: entry.copiesHeld.rows, tables: entry.copiesHeld.by.join(', ') })}
            </span>
          </p>
        ) : null}
        {entry.then === 'bundle' ? (
          <p className="mt-[5px] flex items-start gap-1.5 text-[11.5px] leading-[1.45] text-fg-subtle [text-wrap:pretty]">
            <Info aria-hidden className="mt-px size-[13px] shrink-0" />
            <span>{t('studio:privacy.records.bundleNote', 'Deleted as one closed year at a time, never row by row, so totals stay true.')}</span>
          </p>
        ) : null}
      </div>
      <div role="cell" className="min-w-0">
        <span className={CELL_LABEL}>{t('studio:privacy.records.colRows', 'Rows')}</span>
        {entry.counts.length === 0 ? (
          <div className="text-[12.5px] text-fg-subtle">—</div>
        ) : (
          entry.counts.map((count, index) => (
            <div key={count.ref} className={`text-[12.5px] leading-[1.55] ${index === 0 ? 'text-fg' : 'text-fg-muted'}`}>
              <span className={`font-mono ${index === 0 ? 'font-semibold' : 'font-medium'}`}>{count.rows === null ? '—' : numberWords(count.rows)}</span> {count.label}
            </div>
          ))
        )}
      </div>
      <div role="cell" className="min-w-0">
        <span className={CELL_LABEL}>{t('studio:privacy.records.colKeep', 'Keep for')}</span>
        <div className="font-mono text-[12.5px] font-semibold leading-[1.45]">{periodWords(entry.keep)}</div>
        {isDefault ? (
          <div className="mt-[3px] text-[11px] font-medium text-fg-subtle">{t('studio:privacy.records.appDefault', 'App default')}</div>
        ) : (
          <div className="mt-[3px] text-[11px] font-bold text-warn">{t('studio:privacy.records.changedDefault', 'Changed · default {period}', { period: periodWords(entry.declared) })}</div>
        )}
      </div>
      <div role="cell" className="min-w-0">
        <span className={CELL_LABEL}>{t('studio:privacy.records.colThen', 'Then')}</span>
        <ThenChip then={entry.then} />
      </div>
      <div role="cell" className="min-w-0">
        <span className={CELL_LABEL}>{t('studio:privacy.records.colNext', 'Next sweep')}</span>
        <NextSweep nextAt={nextAt} firstDue={entry.firstDue} />
      </div>
      <div role="cell" className="flex min-w-0 md:justify-end max-md:col-span-2">
        <ChangeButton
          manages={manages}
          label={t('studio:privacy.records.changeAria', 'Change how long we keep {name}', { name })}
          onOpen={() => onChange({ kind: 'class', app: app.app, appName: labelFor(app.name, app.app), connectionId: app.connectionId, entry, nextAt })}
        />
      </div>
    </div>
  );
}

function serverWords(row: ServerRecordRow): { name: string; what: string } {
  if (row.key === 'read-log') return { name: t('studio:privacy.records.readLog', 'Who opened what (the read log)'), what: t('studio:privacy.records.readLogWhat', 'Every time someone opens a private record, a file or an export.') };
  if (row.key === 'sign-in-events') return { name: t('studio:privacy.records.signIns', 'Sign-in events'), what: t('studio:privacy.records.signInsWhat', 'For people who only use an app’s screens. Fixed, so it can’t be made longer.') };
  return { name: t('studio:privacy.records.activity', 'The activity log'), what: t('studio:privacy.records.activityWhat', 'Who changed what, across the whole server.') };
}

function ServerRow({ row, nextAt, manages, onChange }: { row: ServerRecordRow; nextAt: number | null; manages: boolean; onChange: (target: DrawerTarget) => void }): ReactNode {
  const words = serverWords(row);
  const raised = row.floorDays !== null && row.setting < row.floorDays;
  return (
    <div role="row" className={GRID}>
      <div role="cell" className={FULL}>
        <span className="text-[13.5px] font-bold">{words.name}</span>
        <p className="mt-[3px] text-[12px] leading-[1.45] text-fg-muted [text-wrap:pretty]">{words.what}</p>
      </div>
      <div role="cell" className="min-w-0">
        <span className={CELL_LABEL}>{t('studio:privacy.records.colRows', 'Rows')}</span>
        <div className="text-[12.5px] text-fg-subtle">—</div>
      </div>
      <div role="cell" className="min-w-0">
        <span className={CELL_LABEL}>{t('studio:privacy.records.colKeep', 'Keep for')}</span>
        <div className="font-mono text-[12.5px] font-semibold leading-[1.45]">{periodWords({ n: row.days, unit: 'days' })}</div>
        {row.floorDays === null ? null : (
          <div className={`mt-[3px] text-[11px] ${raised ? 'font-bold text-warn' : 'font-medium text-fg-subtle'}`}>{t('studio:privacy.records.floor', 'Never under {period} here', { period: periodWords({ n: row.floorDays, unit: 'days' }) })}</div>
        )}
      </div>
      <div role="cell" className="min-w-0">
        <span className={CELL_LABEL}>{t('studio:privacy.records.colThen', 'Then')}</span>
        <ThenChip then="delete" />
      </div>
      <div role="cell" className="min-w-0">
        <span className={CELL_LABEL}>{t('studio:privacy.records.colNext', 'Next sweep')}</span>
        <NextSweep nextAt={nextAt} firstDue={null} />
      </div>
      <div role="cell" className="flex min-w-0 md:justify-end max-md:col-span-2">
        {row.key === 'sign-in-events' ? null : (
          <ChangeButton
            manages={manages}
            label={t('studio:privacy.records.changeAria', 'Change how long we keep {name}', { name: words.name })}
            onOpen={() => onChange({ kind: 'server', key: row.key as 'read-log' | 'activity-log', name: words.name, days: row.setting, floorDays: row.floorDays, nextAt })}
          />
        )}
      </div>
    </div>
  );
}

function GroupCard({ id, icon, name, count, children }: { id: string; icon: ReactNode; name: string; count: number; children: ReactNode }): ReactNode {
  const [open, setOpen] = useState(true);
  return (
    <section aria-labelledby={id} className={`${CARD} overflow-hidden`}>
      <h2 id={id} className="text-[14.5px] font-bold tracking-[-0.01em]">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full cursor-pointer items-center gap-3 border-none bg-transparent px-[var(--card-pad)] py-3.5 text-start text-fg [font:inherit]">
          <span className="flex size-[30px] shrink-0 items-center justify-center rounded-[9px] bg-accent-soft text-accent [&_svg]:size-4">{icon}</span>
          <span className="min-w-0 flex-1">{name}</span>
          <span className="text-[12px] font-semibold text-fg-muted">
            {t('studio:privacy.records.classCount', '{count, plural, one {# record class} other {# record classes}}', { count })}
          </span>
          <ChevronDown aria-hidden className={`size-4 text-fg-muted motion-safe:transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      {open ? (
        <div role="table" aria-label={name} className="border-t border-border [&>[role=row]:last-child]:border-b-0">
          <ColumnHeads />
          {children}
        </div>
      ) : null}
    </section>
  );
}

function sweepLineName(name: string, classes: RecordClasses): { name: string; app: string } {
  const [connectionId, appKey, classKey] = name.split('/');
  const app = classes.apps.find((one) => one.connectionId === connectionId && one.app === appKey);
  const entry = app?.classes.find((one) => one.key === classKey);
  return { name: entry === undefined ? (classKey ?? name) : labelFor(entry.label, entry.key), app: app === undefined ? (appKey ?? '') : labelFor(app.name, app.app) };
}

function SweepPanel({ sweep, classes, manages }: { sweep: SweepReport; classes: RecordClasses; manages: boolean }): ReactNode {
  const [open, setOpen] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const queryClient = useQueryClient();
  const toasts = useAppToasts();
  const lines = Object.entries(sweep.classes).filter(([, one]) => one.failed || (one.action !== 'bundle' && one.count > 0));
  const failed = lines.filter(([, one]) => one.failed);
  const ran = sweep.state === 'ran' || sweep.state === 'partial';
  const chip =
    sweep.state === 'never-ran'
      ? { tone: 'bg-surface-3 text-fg-muted', icon: null, text: t('studio:privacy.records.sweepNever', 'Hasn’t run yet') }
      : sweep.state === 'did-not-run'
        ? { tone: 'bg-danger-soft text-danger', icon: <TriangleAlert aria-hidden className="size-[13px]" />, text: t('studio:privacy.records.sweepDidNotRun', 'Didn’t run last night') }
        : failed.length > 0
          ? { tone: 'bg-danger-soft text-danger', icon: <TriangleAlert aria-hidden className="size-[13px]" />, text: t('studio:privacy.records.sweepFailed', '{count, plural, one {# failed} other {# failed}}', { count: failed.length }) }
          : { tone: 'bg-pos-soft text-pos', icon: <CircleCheck aria-hidden className="size-[13px]" />, text: t('studio:privacy.records.sweepOk', 'Nothing failed') };

  async function retry(): Promise<void> {
    setRetrying(true);
    try {
      const result = await retrySweep();
      await queryClient.invalidateQueries({ queryKey: RECORD_SWEEP_KEY });
      toasts.push(
        result.state === 'partial'
          ? { variant: 'error', title: t('studio:privacy.records.retryStillFailed', 'Retried. Something still couldn’t be done.') }
          : { variant: 'success', title: t('studio:privacy.records.retried', 'Retried. Nothing failed.') },
      );
    } catch (error) {
      toasts.push({ variant: 'error', title: error instanceof ApiError ? error.message : t('studio:privacy.records.retryError', 'The retry didn’t go through. Nothing was deleted.') });
    } finally {
      setRetrying(false);
    }
  }

  return (
    <section aria-labelledby="rk-sw-h" className={CARD} data-testid="record-sweep">
      <div className="flex flex-wrap items-center gap-3 px-[var(--card-pad)] py-3.5">
        <div className="flex size-[34px] shrink-0 items-center justify-center rounded-[10px] bg-surface-3 text-fg-muted">
          <CalendarClock aria-hidden className="size-[17px]" />
        </div>
        <div className="min-w-[180px] flex-1">
          <h2 id="rk-sw-h" className="text-[14.5px] font-bold tracking-[-0.01em]">
            {t('studio:privacy.records.sweepTitle', 'Last night’s sweep')}
          </h2>
          <p className="mt-0.5 text-[12px] text-fg-muted">
            {sweep.at === null ? (
              t('studio:privacy.records.sweepFirst', 'The first one runs {when}.', { when: classes.nextSweepAt === null ? '—' : momentWords(classes.nextSweepAt) })
            ) : (
              <>
                <span className="font-mono font-medium">{momentWords(sweep.at)}</span> · {t('studio:privacy.records.allApps', 'all apps')}
              </>
            )}
          </p>
        </div>
        <span className={`inline-flex items-center gap-[5px] rounded-[20px] px-2.5 py-[3px] text-[11.5px] font-bold ${chip.tone}`}>
          {chip.icon}
          {chip.text}
        </span>
        {ran ? (
          <button type="button" aria-expanded={open} aria-controls="rk-sw-body" onClick={() => setOpen(!open)} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[9px] border-none bg-transparent px-2.5 py-1.5 text-[12.5px] font-bold text-accent max-sm:min-h-11">
            {open ? t('studio:privacy.records.hide', 'Hide') : t('studio:privacy.records.seeDeleted', 'See what was deleted')}
            <ChevronDown aria-hidden className={`size-3.5 motion-safe:transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        ) : null}
      </div>
      {sweep.state === 'did-not-run' ? (
        <div className="border-t border-border px-[var(--card-pad)] py-3.5">
          <div role="alert" className="flex items-start gap-2.5 rounded-[12px] bg-danger-soft px-3.5 py-3">
            <CircleAlert aria-hidden className="mt-px size-[17px] shrink-0 text-danger" />
            <p className="text-[13px] font-bold">{t('studio:privacy.records.sweepDidNotRunWhy', 'The people on hold couldn’t be read, so nothing was deleted. It tries again tonight.')}</p>
          </div>
        </div>
      ) : null}
      {ran && open ? (
        <div id="rk-sw-body" className="flex flex-col gap-2.5 border-t border-border px-[var(--card-pad)] pb-3.5 pt-1.5">
          {lines.length > 0 ? (
            <ul aria-label={t('studio:privacy.records.sweepList', 'What the sweep did, by record class')}>
              {lines.map(([key, one]) => {
                const words = sweepLineName(key, classes);
                return (
                  <li key={key} className="flex flex-wrap items-center gap-3 border-b border-border py-[9px]">
                    <div className="min-w-0 flex-[1_1_200px]">
                      <div className="text-[13px] font-bold">{words.name}</div>
                      <div className="mt-px text-[11.5px] text-fg-subtle">{words.app}</div>
                    </div>
                    <span className={`min-w-[80px] text-[11.5px] font-bold ${one.failed ? 'text-danger' : 'text-fg-muted'}`}>
                      {one.failed && one.count === 0 ? t('studio:privacy.records.notDeleted', 'Not deleted') : one.action === 'empty' ? t('studio:privacy.records.emptied', 'Emptied') : t('studio:privacy.records.deleted', 'Deleted')}
                    </span>
                    <span className={`min-w-[72px] text-end font-mono text-[13px] font-semibold ${one.failed ? 'text-danger' : 'text-fg'}`}>{numberWords(one.count)}</span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {failed.length > 0 ? (
            <div role="alert" className="flex flex-wrap items-start gap-2.5 rounded-[12px] bg-danger-soft px-3.5 py-3">
              <CircleAlert aria-hidden className="mt-px size-[17px] shrink-0 text-danger" />
              <div className="min-w-0 flex-[1_1_240px]">
                <p className="text-[13px] font-bold">{t('studio:privacy.records.failedLine', '{names}: couldn’t be finished.', { names: failed.map(([key]) => sweepLineName(key, classes).name).join(', ') })}</p>
                <p className="mt-[3px] text-[12px] text-fg-muted">{t('studio:privacy.records.failWhy', 'What was due is still there; nothing else was affected.')}</p>
              </div>
              <Button variant="secondary" size="sm" className="shrink-0 max-sm:min-h-11" disabled={retrying || !manages} title={manages ? undefined : t('studio:privacy.records.retryNeeds', 'Retrying needs the permission to manage privacy.')} onClick={() => void retry()}>
                <RefreshCw aria-hidden className={retrying ? 'motion-safe:animate-spin' : ''} />
                {retrying ? t('studio:privacy.records.retrying', 'Retrying…') : t('studio:privacy.records.retry', 'Retry now')}
              </Button>
            </div>
          ) : null}
          <p className="text-[12px] text-fg-subtle">{lines.length === 0 ? t('studio:privacy.records.nothingDue', 'Nothing was due.') : t('studio:privacy.records.nothingElse', 'Nothing else was due.')}</p>
        </div>
      ) : null}
    </section>
  );
}

export function KeepTab({ manages }: { manages: boolean }): ReactNode {
  const classes = useQuery(recordClassesQuery());
  const sweep = useQuery(recordSweepQuery());
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<DrawerTarget | null>(null);

  if (classes.isError || sweep.isError) {
    return (
      <Alert tone="danger" title={t('studio:privacy.records.keepLoadFailed', 'Couldn’t load What we keep')}>
        <p>{t('studio:privacy.records.loadWhy', 'The server didn’t answer. Nothing has changed.')}</p>
        <Button variant="secondary" size="sm" className="mt-2" onClick={() => void queryClient.invalidateQueries({ queryKey: ['privacy', 'records'] })}>
          {t('studio:privacy.records.tryAgain', 'Try again')}
        </Button>
      </Alert>
    );
  }
  if (classes.data === undefined || sweep.data === undefined) return <Skeleton className="h-[320px] w-full" />;
  const data = classes.data;

  return (
    <>
      <SweepPanel sweep={sweep.data} classes={data} manages={manages} />
      <GroupCard id="rk-server-h" icon={<Server aria-hidden />} name={t('studio:privacy.records.thisServer', 'This server')} count={data.server.length}>
        {data.server.map((row) => (
          <ServerRow key={row.key} row={row} nextAt={data.nextSweepAt} manages={manages} onChange={setTarget} />
        ))}
      </GroupCard>
      {data.apps.length === 0 ? (
        <section aria-labelledby="rk-nc-h" className={`${CARD} flex flex-col items-center gap-2 px-6 py-11 text-center`}>
          <div className="mb-1.5 flex size-12 items-center justify-center rounded-[14px] bg-accent-soft text-accent">
            <Archive aria-hidden className="size-[22px]" />
          </div>
          <h2 id="rk-nc-h" className="text-[17px] font-extrabold tracking-[-0.015em]">
            {t('studio:privacy.records.noClasses', 'No app keeps records here yet')}
          </h2>
          <p className="max-w-[440px] text-[13px] leading-[1.55] text-fg-muted [text-wrap:pretty]">{t('studio:privacy.records.noClassesBody', 'When an installed app declares its record classes, they show up here with how long each is kept and what happens then.')}</p>
          <Button asChild variant="secondary" size="sm" className="mt-2.5 max-sm:min-h-11">
            <Link to="/studio/apps">
              <Store aria-hidden />
              {t('studio:privacy.records.seeApps', 'See installed apps')}
            </Link>
          </Button>
        </section>
      ) : (
        data.apps.map((app) => (
          <GroupCard key={`${app.connectionId}/${app.app}`} id={`rk-app-${app.app}`} icon={<Archive aria-hidden />} name={labelFor(app.name, app.app)} count={app.classes.length}>
            {app.classes.map((entry) => (
              <ClassRow key={entry.key} app={app} entry={entry} nextAt={data.nextSweepAt} manages={manages} onChange={setTarget} />
            ))}
          </GroupCard>
        ))
      )}
      {target === null ? null : (
        <PeriodDrawer
          target={target}
          onClose={() => setTarget(null)}
          onSaved={() => {
            setTarget(null);
            void queryClient.invalidateQueries({ queryKey: RECORD_CLASSES_KEY });
          }}
        />
      )}
    </>
  );
}
