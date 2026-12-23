// SPDX-License-Identifier: MIT
/**
 * "Holds" (comp lines 229–262, dialogs 371–421): who must not be deleted for
 * now, placed and lifted here. A hold's reason stays on this page: someone
 * else who meets it reads only "This record can't be deleted right now", never
 * the reason, which could tell a colleague that a dispute is under way.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, LockOpen, Search } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Alert, Badge, Button, Input, Modal, ModalBody, ModalFooter, ModalHeader, Skeleton, Textarea } from '@adminium/ui';

import { ApiError } from '../../../app/api.js';
import { t } from '../../../i18n/t.js';
import { useAppToasts } from '../../../pages/toasts.js';
import { dayWords } from './recordWords.js';
import { RECORD_HOLDS_KEY, holdCandidatesQuery, liftHold, placeHold, recordClassesQuery, recordHoldsQuery, type ForgetAsked, type HoldCandidate, type RecordHold } from './recordsApi.js';

const GRID = 'grid gap-x-3.5 gap-y-2.5 border-b border-border px-[var(--card-pad)] py-3.5 last:border-b-0 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.5fr)_120px] md:gap-3.5 md:py-3 max-md:grid-cols-2';
const CELL_LABEL = 'mb-[3px] block text-[10px] font-bold uppercase tracking-[var(--ls)] text-fg-subtle md:hidden';
const HEAD = 'min-w-0 text-[10.5px] font-bold uppercase tracking-[var(--ls)] text-fg-subtle';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return `${parts[0]?.[0] ?? ''}${parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : ''}`.toUpperCase();
}

const nameOf = (hold: RecordHold): string => hold.personName ?? t('studio:privacy.records.personUnnamed', 'Person {key}', { key: hold.person });

function LiftDialog({ hold, nextAt, onClose, onLifted }: { hold: RecordHold; nextAt: number | null; onClose: () => void; onLifted: () => void }): ReactNode {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toasts = useAppToasts();
  const name = nameOf(hold);
  async function lift(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await liftHold(hold.id);
      toasts.push({ variant: 'success', title: t('studio:privacy.records.holdLifted', 'Hold lifted on {name}', { name }) });
      onLifted();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : t('studio:privacy.records.liftFailed', 'The hold wasn’t lifted. Nothing has changed.'));
      setBusy(false);
    }
  }
  return (
    <Modal open size="md" className="max-w-[480px] rounded-xl leading-[normal]" onOpenChange={(open) => (open || busy ? undefined : onClose())}>
      <ModalHeader title={t('studio:privacy.records.liftTitle', 'Lift the hold on {name}?', { name })} closeLabel={t('studio:privacy.records.cancel', 'Cancel')} />
      <ModalBody className="flex flex-col gap-3">
        <p className="text-[13px] leading-[1.55] text-fg-muted [text-wrap:pretty]">
          {nextAt === null
            ? t('studio:privacy.records.liftBodySoon', 'From the next sweep on, anything about them that is past its period goes: at once, or after the week it is counted for. Lifting is recorded in the activity log.')
            : t('studio:privacy.records.liftBody', 'From the next sweep on, {when}, anything about them that is past its period goes: at once, or after the week it is counted for. Lifting is recorded in the activity log.', { when: dayWords(nextAt) })}
        </p>
        {error === null ? null : <Alert tone="danger" title={error} />}
      </ModalBody>
      <ModalFooter className="flex-wrap gap-2">
        <Button autoFocus variant="secondary" size="sm" className="max-sm:min-h-11" onClick={onClose}>
          {t('studio:privacy.records.cancel', 'Cancel')}
        </Button>
        <Button variant="destructive" size="sm" className="max-sm:min-h-11" disabled={busy} onClick={() => void lift()}>
          <LockOpen aria-hidden />
          {t('studio:privacy.records.liftHold', 'Lift hold')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

function PlaceDialog({ onClose, onPlaced }: { onClose: () => void; onPlaced: () => void }): ReactNode {
  const id = useId();
  const toasts = useAppToasts();
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<HoldCandidate | null>(null);
  const [reason, setReason] = useState('');
  const [pickError, setPickError] = useState(false);
  const [reasonError, setReasonError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const found = useQuery({ ...holdCandidatesQuery(q.trim()), enabled: pick === null });

  async function place(): Promise<void> {
    const noPick = pick === null;
    const noReason = reason.trim() === '';
    setPickError(noPick);
    setReasonError(noReason);
    if (noPick || noReason) {
      document.getElementById(noPick ? `${id}-q` : `${id}-reason`)?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await placeHold({ person: { connectionId: pick.connectionId, table: pick.table, key: pick.key }, reason: reason.trim() });
      toasts.push({ variant: 'success', title: t('studio:privacy.records.holdPlaced', 'Hold placed on {name}', { name: pick.name }) });
      onPlaced();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : t('studio:privacy.records.placeFailed', 'The hold wasn’t placed. Nothing has changed.'));
      setBusy(false);
    }
  }

  const results = found.data ?? [];
  return (
    <Modal open size="md" className="max-w-[480px] rounded-xl leading-[normal]" onOpenChange={(open) => (open || busy ? undefined : onClose())}>
      <ModalHeader title={t('studio:privacy.records.placeHold', 'Place a hold')} subtitle={t('studio:privacy.records.holdIntro', 'A hold stops anything about this person being deleted, whatever the periods say.')} closeLabel={t('studio:privacy.records.cancel', 'Cancel')} />
      <ModalBody className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-q`} className="text-[12.5px] font-bold">
            {t('studio:privacy.records.person', 'Person')}
          </label>
          {pick === null ? (
            <>
              <div className="relative">
                <Search aria-hidden className="pointer-events-none absolute inset-y-0 start-[11px] my-auto size-[15px] text-fg-subtle" />
                <Input
                  id={`${id}-q`}
                  autoFocus
                  role="combobox"
                  aria-expanded
                  aria-controls={`${id}-list`}
                  aria-autocomplete="list"
                  error={pickError}
                  aria-describedby={pickError ? `${id}-q-error` : undefined}
                  className="ps-[34px] max-sm:h-11"
                  placeholder={t('studio:privacy.records.findPerson', 'Find a person by name')}
                  value={q}
                  onChange={(event) => {
                    setQ(event.target.value);
                    setPickError(false);
                  }}
                />
              </div>
              <ul id={`${id}-list`} role="listbox" aria-label={t('studio:privacy.records.person', 'Person')} className="flex max-h-[200px] flex-col gap-0.5 overflow-auto rounded-[10px] border border-border p-1">
                {results.map((one) => (
                  <li key={`${one.connectionId}/${one.table}/${one.key}`} role="option" aria-selected={false} aria-disabled={one.onHold}>
                    <button
                      type="button"
                      disabled={one.onHold}
                      className="flex min-h-9 w-full items-center gap-2.5 rounded-lg border-none bg-transparent px-2 py-1.5 text-start text-fg enabled:cursor-pointer enabled:hover:bg-surface-2 disabled:opacity-60 max-sm:min-h-11"
                      onClick={() => {
                        setPick(one);
                        setPickError(false);
                      }}
                    >
                      <span className="flex size-[26px] shrink-0 items-center justify-center rounded-[7px] bg-surface-3 text-[10.5px] font-bold">{initials(one.name)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-bold">{one.name}</span>
                        <span className="block text-[11.5px] text-fg-subtle">{one.appName}</span>
                      </span>
                      {one.onHold ? <span className="text-[11px] font-bold text-fg-muted">{t('studio:privacy.records.onHold', 'On hold')}</span> : null}
                    </button>
                  </li>
                ))}
                {found.data !== undefined && results.length === 0 ? <li className="p-2.5 text-[12.5px] text-fg-muted">{t('studio:privacy.records.noMatch', 'No one by that name.')}</li> : null}
                {found.isError ? <li className="p-2.5 text-[12.5px] text-danger">{t('studio:privacy.records.findFailed', 'People couldn’t be searched just now.')}</li> : null}
              </ul>
              {pickError ? (
                <p id={`${id}-q-error`} role="alert" className="text-[12px] font-semibold text-danger">
                  {t('studio:privacy.records.pickPerson', 'Choose a person.')}
                </p>
              ) : null}
            </>
          ) : (
            <div className="flex items-center gap-2.5 rounded-[10px] border border-border-strong bg-surface-2 px-2.5 py-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-[11px] font-bold">{initials(pick.name)}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold">{pick.name}</span>
                <span className="block text-[11.5px] text-fg-subtle">{pick.appName}</span>
              </span>
              <button type="button" className="min-h-9 cursor-pointer rounded-lg border-none bg-transparent px-2.5 py-[5px] text-[12.5px] font-bold text-accent max-sm:min-h-11" onClick={() => setPick(null)}>
                {t('studio:privacy.records.change', 'Change')}
              </button>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-reason`} className="text-[12.5px] font-bold">
            {t('studio:privacy.records.reason', 'Reason')}
            <span className="font-semibold text-fg-subtle"> · {t('studio:privacy.records.required', 'required')}</span>
          </label>
          <Textarea
            id={`${id}-reason`}
            rows={3}
            required
            maxLength={2000}
            error={reasonError}
            aria-describedby={`${id}-reason-help`}
            placeholder={t('studio:privacy.records.holdReasonPlaceholder', 'For example: waiting for advice')}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setReasonError(false);
            }}
          />
          <p id={`${id}-reason-help`} className={`text-[12px] ${reasonError ? 'font-semibold text-danger' : 'text-fg-subtle'}`}>
            {reasonError ? t('studio:privacy.records.reasonGive', 'Give a reason.') : t('studio:privacy.records.holdReasonHelp', 'Shown to people who can open Record keeping.')}
          </p>
        </div>
        {error === null ? null : <Alert tone="danger" title={error} />}
      </ModalBody>
      <ModalFooter className="flex-wrap gap-2">
        <Button variant="secondary" size="sm" className="max-sm:min-h-11" onClick={onClose}>
          {t('studio:privacy.records.cancel', 'Cancel')}
        </Button>
        <Button size="sm" className="max-sm:min-h-11" disabled={busy} onClick={() => void place()}>
          <Lock aria-hidden />
          {t('studio:privacy.records.placeHold', 'Place a hold')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

/** Who asked to be deleted while a hold stood in the way: they wait for it, or are due. */
function AskedCard({ asked }: { asked: readonly ForgetAsked[] }): ReactNode {
  return (
    <section aria-labelledby="rk-a-h" data-testid="forget-asked" className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-[var(--shadow)]">
      <div className="p-[var(--card-pad)]">
        <h2 id="rk-a-h" className="text-[14.5px] font-bold tracking-[-0.01em]">
          {t('studio:privacy.records.askedTitle', 'Asked to be deleted')}
        </h2>
        <p className="mt-[3px] text-[12.5px] leading-normal text-fg-muted [text-wrap:pretty]">
          {t('studio:privacy.records.askedIntro', 'They asked an app to delete their details while a hold stood in the way. Nothing was deleted. They were told that their request has reached you, not that there is a hold. Once it is lifted, erase them under Privacy.')}
        </p>
      </div>
      <ul className="border-t border-border">
        {asked.map((one) => {
          const name = one.personName ?? t('studio:privacy.records.personUnnamed', 'Person {key}', { key: one.person });
          return (
            <li key={`${one.connectionId}/${one.table}/${one.person}`} className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-b border-border px-[var(--card-pad)] py-3 last:border-b-0">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-[11px] font-bold text-fg">{initials(name)}</div>
              <div className="min-w-0 flex-[1_1_200px]">
                <div className="text-[13px] font-bold">{name}</div>
                <div className="text-[11.5px] text-fg-subtle">{one.appName}</div>
              </div>
              <div className="min-w-0 flex-[1_1_200px] text-[12.5px]">
                <div>{t('studio:privacy.records.askedOn', 'Asked on {day}', { day: dayWords(one.askedAt) })}</div>
                {one.choice === null ? null : <div className="text-[11.5px] text-fg-subtle">{t('studio:privacy.records.askedChoice', 'What they made: they answered “{choice}”', { choice: one.choice })}</div>}
              </div>
              <Badge tone={one.due ? 'warn' : 'neutral'}>{one.due ? t('studio:privacy.records.askedDue', 'Due now') : t('studio:privacy.records.askedWaits', 'Waits for the hold')}</Badge>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function HoldsTab(): ReactNode {
  const holds = useQuery(recordHoldsQuery());
  const classes = useQuery(recordClassesQuery());
  const queryClient = useQueryClient();
  const [placing, setPlacing] = useState(false);
  const [lifting, setLifting] = useState<RecordHold | null>(null);
  const refresh = (): void => {
    void queryClient.invalidateQueries({ queryKey: RECORD_HOLDS_KEY });
  };

  if (holds.isError) {
    return (
      <Alert tone="danger" title={t('studio:privacy.records.holdsLoadFailed', 'Couldn’t load Holds')}>
        <p>{t('studio:privacy.records.loadWhy', 'The server didn’t answer. Nothing has changed.')}</p>
        <Button variant="secondary" size="sm" className="mt-2" onClick={refresh}>
          {t('studio:privacy.records.tryAgain', 'Try again')}
        </Button>
      </Alert>
    );
  }
  if (holds.data === undefined) return <Skeleton className="h-[220px] w-full" />;
  const { holds: rows, asked } = holds.data;

  return (
    <>
      <section aria-labelledby="rk-h-h" className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-[var(--shadow)]">
        <div className="flex flex-wrap items-start gap-3 p-[var(--card-pad)]">
          <div className="min-w-0 flex-[1_1_260px]">
            <h2 id="rk-h-h" className="text-[14.5px] font-bold tracking-[-0.01em]">
              {t('studio:privacy.records.tabHolds', 'Holds')}
            </h2>
            <p className="mt-[3px] text-[12.5px] leading-normal text-fg-muted [text-wrap:pretty]">{t('studio:privacy.records.holdIntro', 'A hold stops anything about this person being deleted, whatever the periods say.')}</p>
          </div>
          <Button size="sm" className="whitespace-nowrap max-sm:min-h-11" onClick={() => setPlacing(true)}>
            <Lock aria-hidden />
            {t('studio:privacy.records.placeHold', 'Place a hold')}
          </Button>
        </div>
        {rows.length > 0 ? (
          <div role="table" aria-label={t('studio:privacy.records.activeHolds', 'Active holds')} className="border-t border-border">
            <div role="row" className="hidden items-end gap-3.5 border-b border-border bg-surface-2 px-[var(--card-pad)] py-[9px] md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.5fr)_120px]">
              <div role="columnheader" className={HEAD}>{t('studio:privacy.records.person', 'Person')}</div>
              <div role="columnheader" className={HEAD}>{t('studio:privacy.records.placedBy', 'Placed by')}</div>
              <div role="columnheader" className={HEAD}>{t('studio:privacy.records.placedOn', 'Placed on')}</div>
              <div role="columnheader" className={HEAD}>{t('studio:privacy.records.reason', 'Reason')}</div>
              <div role="columnheader" className={HEAD}>
                <span className="sr-only">{t('studio:privacy.records.liftHold', 'Lift hold')}</span>
              </div>
            </div>
            {rows.map((hold) => {
              const name = nameOf(hold);
              return (
                <div key={hold.id} role="row" className={GRID}>
                  <div role="cell" className="min-w-0 max-md:col-span-2">
                    <div className="flex items-center gap-[9px]">
                      <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-[11px] font-bold text-fg">{initials(name)}</div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold">{name}</div>
                        {hold.appName === null ? null : <div className="text-[11.5px] text-fg-subtle">{hold.appName}</div>}
                      </div>
                    </div>
                  </div>
                  <div role="cell" className="min-w-0">
                    <span className={CELL_LABEL}>{t('studio:privacy.records.placedBy', 'Placed by')}</span>
                    <div className="text-[12.5px]">{hold.placedByName ?? '—'}</div>
                  </div>
                  <div role="cell" className="min-w-0">
                    <span className={CELL_LABEL}>{t('studio:privacy.records.placedOn', 'Placed on')}</span>
                    <div className="font-mono text-[12.5px] font-medium">{dayWords(hold.placedAt)}</div>
                  </div>
                  <div role="cell" className="min-w-0 max-md:col-span-2">
                    <span className={CELL_LABEL}>{t('studio:privacy.records.reason', 'Reason')}</span>
                    <div className="text-[12.5px] text-fg">“{hold.reason}”</div>
                  </div>
                  <div role="cell" className="flex min-w-0 md:justify-end max-md:col-span-2">
                    <Button variant="secondary" size="sm" className="whitespace-nowrap max-sm:min-h-11" aria-label={t('studio:privacy.records.liftAria', 'Lift the hold on {name}', { name })} onClick={() => setLifting(hold)}>
                      <LockOpen aria-hidden />
                      {t('studio:privacy.records.liftHold', 'Lift hold')}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 border-t border-border px-6 py-10 text-center">
            <div className="mb-1 flex size-11 items-center justify-center rounded-[13px] bg-surface-3 text-fg-muted">
              <LockOpen aria-hidden className="size-5" />
            </div>
            <h3 className="text-[15px] font-extrabold">{t('studio:privacy.records.noHolds', 'No holds')}</h3>
            <p className="max-w-[420px] text-[12.5px] leading-[1.55] text-fg-muted [text-wrap:pretty]">{t('studio:privacy.records.noHoldsBody', 'Nothing is being kept past its period. Place a hold when you’re told to keep everything about someone, for example during a dispute.')}</p>
          </div>
        )}
        {placing ? (
          <PlaceDialog
            onClose={() => setPlacing(false)}
            onPlaced={() => {
              setPlacing(false);
              refresh();
            }}
          />
        ) : null}
        {lifting === null ? null : (
          <LiftDialog
            hold={lifting}
            nextAt={classes.data?.nextSweepAt ?? null}
            onClose={() => setLifting(null)}
            onLifted={() => {
              setLifting(null);
              refresh();
            }}
          />
        )}
      </section>
      {asked.length === 0 ? null : <AskedCard asked={asked} />}
    </>
  );
}
