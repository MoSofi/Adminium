// SPDX-License-Identifier: MIT
/**
 * "Change how long we keep" (comp lines 319–365): a number and a unit, what
 * happens then (shown, not editable: the app decides it), a warning when the
 * new period is shorter, and a reason once the period actually changes.
 *
 * The server's own logs count in days, and cannot go under their floor.
 */
import { CircleCheck, Eraser, Trash2, TriangleAlert } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Alert, Button, Drawer, DrawerBody, DrawerFooter, DrawerHeader, Input, Select, Textarea } from '@adminium/ui';

import { ApiError } from '../../../app/api.js';
import { t } from '../../../i18n/t.js';
import { useAppToasts } from '../../../pages/toasts.js';
import { labelFor, momentWords, periodDays, periodWords, thenWords, unitWord } from './recordWords.js';
import { putClassPeriod, putServerPeriod, type Period, type PeriodUnit, type RecordClassRow } from './recordsApi.js';

export type DrawerTarget =
  | { kind: 'class'; app: string; appName: string; connectionId: string; entry: RecordClassRow; nextAt: number | null }
  | { kind: 'server'; key: 'read-log' | 'activity-log'; name: string; days: number; floorDays: number | null; nextAt: number | null };

const UNITS: readonly PeriodUnit[] = ['days', 'months', 'years'];

export function PeriodDrawer({ target, onClose, onSaved }: { target: DrawerTarget; onClose: () => void; onSaved: () => void }): ReactNode {
  const toasts = useAppToasts();
  const id = useId();
  const current: Period = target.kind === 'class' ? target.entry.keep : { n: target.days, unit: 'days' };
  const declared: Period | null = target.kind === 'class' ? target.entry.declared : null;
  const [text, setText] = useState(String(current.n));
  const [unit, setUnit] = useState<PeriodUnit>(current.unit);
  const [reason, setReason] = useState('');
  const [missingReason, setMissingReason] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const n = Number.parseInt(text, 10) || 0;
  const next: Period = { n, unit };
  const changed = n !== current.n || unit !== current.unit;
  const isDefault = declared !== null && n === declared.n && unit === declared.unit;
  const baseline = declared ?? current;
  const shorter = n > 0 && periodDays(next) < periodDays(baseline) - 0.5;
  // The app's period is the law's where it says so: nothing shorter is taken.
  const belowLaw = target.kind === 'class' && target.entry.law !== null && shorter;
  const belowFloor = target.kind === 'server' && target.floorDays !== null && n > 0 && n < target.floorDays;
  const appName = target.kind === 'class' ? target.appName : t('studio:privacy.records.thisServer', 'This server');
  const name = target.kind === 'class' ? labelFor(target.entry.label, target.entry.key) : target.name;
  const then = target.kind === 'class' ? target.entry.then : 'delete';
  const ThenIcon = then === 'empty' ? Eraser : Trash2;
  const when = target.nextAt === null ? '—' : momentWords(target.nextAt);

  async function save(): Promise<void> {
    if (n < 1 || belowFloor || belowLaw) return;
    if (!changed) {
      toasts.push({ variant: 'success', title: t('studio:privacy.records.nothingChanged', 'Nothing changed.') });
      onClose();
      return;
    }
    if (reason.trim() === '') {
      setMissingReason(true);
      document.getElementById(`${id}-reason`)?.focus();
      return;
    }
    setBusy(true);
    setRefused(null);
    try {
      if (target.kind === 'class') await putClassPeriod({ app: target.app, key: target.entry.key, connectionId: target.connectionId }, { keep: isDefault ? null : next, reason: reason.trim() });
      else await putServerPeriod(target.key, { days: n, reason: reason.trim() });
      toasts.push({ variant: 'success', title: t('studio:privacy.records.saved', 'Saved. The change is in the activity log.') });
      onSaved();
    } catch (error) {
      setRefused(error instanceof ApiError ? error.message : t('studio:privacy.records.saveFailed', 'That didn’t save. Nothing has changed.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Drawer open size="md" className="md:max-w-[440px]" onOpenChange={(open) => (open ? undefined : onClose())}>
      <DrawerHeader
        title={
          <span>
            <span className="block text-[11px] font-bold uppercase tracking-[var(--ls)] text-fg-subtle">{appName}</span>
            <span className="mt-[3px] block text-[17px] font-extrabold tracking-[-0.015em]">{t('studio:privacy.records.drawerTitle', 'Change how long we keep')}</span>
          </span>
        }
        subtitle={name}
        closeLabel={t('studio:privacy.records.close', 'Close')}
      />
      <DrawerBody className="flex flex-col gap-[18px] leading-[normal]">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-n`} className="text-[12.5px] font-bold">
            {t('studio:privacy.records.keepFor', 'Keep for')}
          </label>
          <div className="flex gap-2">
            <Input
              id={`${id}-n`}
              autoFocus
              dir="ltr"
              inputMode="numeric"
              aria-describedby={`${id}-preview`}
              mono
              className="w-24 shrink-0 text-[13px] font-semibold"
              value={text}
              onChange={(event) => setText(event.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
            />
            <Select aria-label={t('studio:privacy.records.unit', 'Unit')} wrapperClassName="flex-1" className="text-[13px]" value={unit} disabled={target.kind === 'server'} onChange={(event) => setUnit(event.target.value as PeriodUnit)}>
              {UNITS.map((one) => (
                <option key={one} value={one}>
                  {unitWord(one)}
                </option>
              ))}
            </Select>
          </div>
          <p id={`${id}-preview`} className="text-[12.5px] leading-normal text-fg-muted">
            {n > 0 ? t('studio:privacy.records.keptPreview', 'Kept: {period}', { period: periodWords(next) }) : t('studio:privacy.records.enterPeriod', 'Enter a period.')}
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-bold">{t('studio:privacy.records.colThen', 'Then')}</span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-[5px] rounded-[20px] bg-surface-3 px-[9px] py-[3px] text-[11.5px] font-bold">
              <ThenIcon aria-hidden className="size-3" />
              {thenWords(then)}
            </span>
            <span className="text-[12px] text-fg-subtle">{t('studio:privacy.records.setBy', 'Set by {app}', { app: appName })}</span>
          </div>
        </div>
        {belowFloor ? (
          <div role="alert" className="flex items-start gap-2.5 rounded-[12px] bg-danger-soft px-3.5 py-3">
            <TriangleAlert aria-hidden className="mt-px size-[17px] shrink-0 text-danger" />
            <p className="text-[13px] font-bold">{t('studio:privacy.records.belowFloor', 'This log can’t be kept for less than {period} here.', { period: periodWords({ n: target.floorDays ?? 0, unit: 'days' }) })}</p>
          </div>
        ) : belowLaw ? (
          <div role="alert" className="flex items-start gap-2.5 rounded-[12px] bg-danger-soft px-3.5 py-3">
            <TriangleAlert aria-hidden className="mt-px size-[17px] shrink-0 text-danger" />
            <p className="text-[13px] font-bold">{t('studio:privacy.records.belowLaw', 'The law asks that these are kept for {period}. They can be kept longer, not shorter.', { period: periodWords(baseline) })}</p>
          </div>
        ) : shorter ? (
          <div role="alert" className="flex items-start gap-2.5 rounded-[12px] bg-warn-soft px-3.5 py-3">
            <TriangleAlert aria-hidden className="mt-px size-[17px] shrink-0 text-warn" />
            <div>
              <p className="text-[13px] font-bold">
                {declared === null
                  ? t('studio:privacy.records.shorterNow', 'Shorter than the {period} kept now.', { period: periodWords(baseline) })
                  : t('studio:privacy.records.shorterDefault', 'Shorter than {app}’s default of {period}.', { app: appName, period: periodWords(baseline) })}
              </p>
              <p className="mt-[3px] text-[12px] leading-normal text-fg-muted">{target.kind === 'server'
                  ? t('studio:privacy.records.shorterWarn', 'Anything older than the new period goes in the next sweep, {when}, and can’t be brought back.', { when })
                  : t('studio:privacy.records.shorterWarnClass', 'Anything older than the new period is counted in the next sweep, {when}. You are told how many rows, and they go a week later. They can’t be brought back.', { when })}</p>
              {target.kind === 'class' && target.entry.lawKept === true ? (
                <p className="mt-[3px] text-[12px] leading-normal text-fg-muted">{t('studio:privacy.records.lawKept', 'The law asks that some of these records are kept, and {app} doesn’t say for how long. Check that before you keep them for less.', { app: appName })}</p>
              ) : null}
            </div>
          </div>
        ) : null}
        {isDefault ? (
          <p className="flex items-center gap-[7px] text-[12px] text-fg-muted">
            <CircleCheck aria-hidden className="size-3.5 text-pos" />
            <span>{t('studio:privacy.records.isDefault', 'This is {app}’s default.', { app: appName })}</span>
          </p>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-reason`} className="text-[12.5px] font-bold">
            {t('studio:privacy.records.reason', 'Reason')}
            {changed ? <span className="font-semibold text-fg-subtle"> · {t('studio:privacy.records.required', 'required')}</span> : null}
          </label>
          <Textarea
            id={`${id}-reason`}
            rows={3}
            value={reason}
            maxLength={500}
            error={missingReason}
            aria-describedby={`${id}-reason-help`}
            placeholder={t('studio:privacy.records.reasonPlaceholder', 'For example: our adviser confirmed this')}
            onChange={(event) => {
              setReason(event.target.value);
              setMissingReason(false);
            }}
          />
          <p id={`${id}-reason-help`} className={`text-[12px] ${missingReason ? 'font-semibold text-danger' : 'text-fg-subtle'}`}>
            {missingReason ? t('studio:privacy.records.reasonNeeded', 'Give a reason for the change.') : t('studio:privacy.records.reasonHelp', 'Shown in the activity log next to the change.')}
          </p>
        </div>
        {refused === null ? null : <Alert tone="danger" title={refused} />}
      </DrawerBody>
      <DrawerFooter className="flex flex-wrap items-center gap-2 bg-surface-2">
        {declared !== null && !isDefault ? (
          <button
            type="button"
            className="min-h-9 cursor-pointer rounded-lg border-none bg-transparent px-2 py-1.5 text-[12.5px] font-bold text-accent max-sm:min-h-11"
            onClick={() => {
              setText(String(declared.n));
              setUnit(declared.unit);
            }}
          >
            {t('studio:privacy.records.useDefault', 'Use the app’s default')}
          </button>
        ) : null}
        <div className="ms-auto flex gap-2">
          <Button variant="secondary" size="sm" className="max-sm:min-h-11" onClick={onClose}>
            {t('studio:privacy.records.cancel', 'Cancel')}
          </Button>
          <Button size="sm" className="max-sm:min-h-11" disabled={busy || n < 1 || belowFloor || belowLaw} onClick={() => void save()}>
            {t('studio:privacy.records.save', 'Save')}
          </Button>
        </div>
      </DrawerFooter>
    </Drawer>
  );
}
