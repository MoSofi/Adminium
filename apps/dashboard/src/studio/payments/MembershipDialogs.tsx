// SPDX-License-Identifier: MIT
/**
 * The Memberships tab's sheets: switching memberships on (the rule first, no
 * preset; then ready), switching them off while members still pay (refused
 * by the server; the sheet offers ending every membership first), and the two
 * bulk endings in two steps each: every membership at the end of its period,
 * and the trials without a card on a date at least three days away. Each done
 * toast carries Undo.
 *
 * With no payment service connected, memberships may still be switched on, as
 * the server allows: nobody can join for real until one is, and the person
 * can try them as a customer in test mode, paid through the demo service.
 */
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Info, Mail } from 'lucide-react';
import { Alert, Button, DateInput, FormDialog, FormDialogBody, FormDialogFooter, FormDialogHeader, FormField, Input } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { dayInput, dayOf, endOfDay, NOTICE_DAYS } from '../../payments-panel/memberText.js';
import { MEMBERSHIPS_QUERY_KEY, endEvery, endTrialsEarly, undoEndEvery, membersQuery, membershipsQuery, saveMembershipSettings, undoTrialsEarly, type EndEveryState, type FailedRule, type MemberTable } from './membershipsApi.js';
import { FixedLines, GRACE_MAX, RuleRadios, ruleWord, waysWord } from './MembershipSettings.js';
import { locale } from './paymentsWords.js';

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : t('studio:payments.error.unknown', 'That did not work. Try again.');
}

/** A refused end-every or its Undo, in the reader's words by the server's reason. */
export function endEveryErrorText(error: unknown): string {
  const reason = error instanceof ApiError ? (error.details as { reason?: unknown } | null | undefined)?.reason : undefined;
  if (reason === 'too-soon') return t('studio:payments.memberships.tooSoon', 'Choose a day at least 3 days from today.');
  if (reason === 'too-late') return t('studio:payments.memberships.endEvery.tooLate', 'The day to take this back has passed.');
  if (reason === 'nothing-to-undo') return t('studio:payments.memberships.endEvery.nothingToUndo', 'There is nothing to take back.');
  if (reason === 'nothing-to-try') return t('studio:payments.memberships.endEvery.nothingToTry', 'There is nothing to try again.');
  return errorText(error);
}

const stepWord = (text: string): ReactNode => <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-[.05em] text-fg-subtle">{text}</span>;

/** The pauses between reads while a job is still at work: about twenty seconds in all. */
export const SETTLE_WAITS: readonly number[] = [1_000, 2_000, 3_000, 5_000, 8_000];

/**
 * Ending every membership, and taking it back, run as a job: the table reads
 * as before until the job is done. Read the tables again until this one shows
 * the change, or the waits run out, or nobody shows the tables any more;
 * then the member lists once. The table as last read; null where it was not.
 */
export async function refreshUntil(client: QueryClient, settingsId: string, done: (table: MemberTable) => boolean, waits: readonly number[] = SETTLE_WAITS): Promise<MemberTable | null> {
  const watched = (): boolean => (client.getQueryCache().find({ queryKey: MEMBERSHIPS_QUERY_KEY, exact: true })?.getObserversCount() ?? 0) > 0;
  let last: MemberTable | null = null;
  for (const wait of [0, ...waits]) {
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    if (wait > 0 && !watched()) break;
    const view = await client.fetchQuery({ ...membershipsQuery(), staleTime: 0 }).catch(() => null);
    const table = view?.tables.find((one) => one.settings.id === settingsId);
    last = table ?? last;
    if (table !== undefined && done(table)) break;
  }
  await client.invalidateQueries({ queryKey: [...MEMBERSHIPS_QUERY_KEY, 'members'] });
  return last;
}

/** How many memberships an undo left to end. */
export const leftToEnd = (state: EndEveryState | null | undefined): number => (state?.left == null ? 0 : state.left.own + state.left.atOnce + state.left.over);

/** What an end-every that was taken back says, once it is: who renews, and who still ends and why. */
export function endEveryUndoneText(state: EndEveryState | null): string {
  return leftToEnd(state) === 0
    ? t('studio:payments.memberships.endEvery.undone', 'Taken back: the memberships it ended renew as before.')
    : t('studio:payments.memberships.endEvery.undoneLeft', 'Taken back. Renew as before: {back}. Left to end: cancelled by the member: {own}; ended at the payment service: {atOnce}; paid days run out: {over}.', { back: state?.back ?? 0, ...state!.left! });
}

/** Ending every membership has run: the table shows it asked, finished and not taken back. */
export const endEveryRan = (table: MemberTable): boolean => table.endEvery !== null && !table.endEvery.undone && table.endEvery.running !== true;
/** Taking it back has run. */
export const endEveryUndone = (table: MemberTable): boolean => table.endEvery === null || table.endEvery.undone;

/** An undo was asked for: says so, and what it came to only once it is done. Until then the card says that it is at work. */
export async function followUndo(client: QueryClient, push: ReturnType<typeof useAppToasts>['push'], settingsId: string): Promise<void> {
  push({ variant: 'info', title: t('studio:payments.memberships.endEvery.undoing', 'Taking it back. This page says when it is done.') });
  const table = await refreshUntil(client, settingsId, endEveryUndone);
  if (table !== null && endEveryUndone(table)) push({ variant: 'info', title: endEveryUndoneText(table.endEvery) });
}

/** What had stopped was asked for again: says so, and reads the card until it is done, or has stopped again. */
export async function followAgain(client: QueryClient, push: ReturnType<typeof useAppToasts>['push'], settingsId: string): Promise<void> {
  push({ variant: 'info', title: t('studio:payments.memberships.endEvery.trying', 'Trying again. This page says when it is done.') });
  await refreshUntil(client, settingsId, (table) => endEveryUndone(table) || (table.endEvery?.running !== true && table.endEvery?.undoing !== true));
}

/** How many memberships are running now: what "end every membership" would end. */
export function runningCount(table: MemberTable): number {
  return table.counts.current + table.counts.trial + table.counts.pastDue + table.counts.paused;
}

// ─── Switch on ──────────────────────────────────────────────────────────────

export function SwitchOnSheet({ table, appName, connected, onClose }: { table: MemberTable; appName: string; connected: boolean; onClose: () => void }): ReactNode {
  const client = useQueryClient();
  const toasts = useAppToasts();
  const settings = table.settings;
  const [step, setStep] = useState<1 | 2>(1);
  const [rule, setRule] = useState<FailedRule | null>(settings.failedRule);
  const [grace, setGrace] = useState(settings.graceDays === null ? '' : String(settings.graceDays));
  const [linkGrace, setLinkGrace] = useState(settings.linkGraceDays === null ? '' : String(settings.linkGraceDays));
  const days = (text: string): number | null => (/^\d{1,2}$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= GRACE_MAX ? Number(text) : null);
  const link = settings.ways.includes('link');
  const ready = rule !== null && (rule !== 'grace' || days(grace) !== null) && (rule !== 'provider' || !link || days(linkGrace) !== null);
  const switchOn = useMutation({
    mutationFn: () =>
      saveMembershipSettings({
        id: settings.id,
        version: settings.version,
        change: { enabled: true, failedRule: rule!, ...(rule === 'grace' ? { graceDays: days(grace) } : {}), ...(rule === 'provider' && link ? { linkGraceDays: days(linkGrace) } : {}) },
      }),
    onSuccess: async () => {
      toasts.push({ variant: 'success', title: t('studio:payments.memberships.switchOn.done', 'Memberships are on for {app}.', { app: appName }) });
      await client.invalidateQueries({ queryKey: MEMBERSHIPS_QUERY_KEY });
      onClose();
    },
  });
  const title = t('studio:payments.memberships.switchOn.title', 'Switch on memberships for {app}', { app: appName });
  const daysUnit = t('studio:payments.memberships.days', 'days (1–30)');
  return (
    <FormDialog open onOpenChange={(open) => (open ? undefined : onClose())} width={560}>
      <form
        className="flex min-h-0 flex-col"
        data-testid="memberships-switch-on"
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready) return;
          if (step === 1) setStep(2);
          else switchOn.mutate();
        }}
      >
        <FormDialogHeader
          title={
            <>
              {stepWord(step === 1 ? t('studio:payments.memberships.step1', 'Step 1 of 2') : t('studio:payments.memberships.step2', 'Step 2 of 2'))}
              {title}
            </>
          }
          closeLabel={t('studio:payments.close', 'Close')}
        />
        <FormDialogBody className="flex flex-col gap-3.5">
          {connected ? null : <Alert tone="info" data-testid="memberships-switch-on-test-only" title={t('studio:payments.memberships.testOnly', 'No payment service is connected yet. You can switch memberships on and try them as a customer in test mode. Members can join for real once Stripe or PayPal is connected.')} />}
          {step === 1 ? (
            <>
              <p className="text-[13px] text-fg">{t('studio:payments.memberships.switchOn.rule', "First choose what happens when a member's renewal fails. There is no preset.")}</p>
              <RuleRadios
                value={rule}
                onChange={setRule}
                extra={{
                  grace:
                    rule === 'grace' ? (
                      <span className="mt-1.5 inline-flex items-center gap-2">
                        <label htmlFor="memberships-on-grace" className="sr-only">
                          {t('studio:payments.memberships.graceDays', 'Grace days')}
                        </label>
                        <Input id="memberships-on-grace" value={grace} onChange={(event) => setGrace(event.target.value)} inputMode="numeric" className="w-16 text-center font-mono" data-testid="memberships-on-grace" />
                        <span className="text-[12.5px] text-fg-muted">{daysUnit}</span>
                      </span>
                    ) : null,
                  provider:
                    rule === 'provider' && link ? (
                      <span className="mt-2 flex flex-col gap-1.5 rounded-[10px] bg-warn-soft px-3 py-2.5">
                        <label htmlFor="memberships-on-link-grace" className="text-[12.5px] font-bold">
                          {t('studio:payments.memberships.linkGrace', 'Grace for members who renew by pay link')} <span className="text-danger">*</span>
                        </label>
                        <span className="inline-flex items-center gap-2">
                          <Input id="memberships-on-link-grace" value={linkGrace} onChange={(event) => setLinkGrace(event.target.value)} inputMode="numeric" aria-required="true" className="w-16 text-center font-mono" data-testid="memberships-on-link-grace" />
                          <span className="text-[12.5px] text-fg-muted">{daysUnit}</span>
                        </span>
                      </span>
                    ) : null,
                }}
              />
              <FixedLines />
            </>
          ) : (
            <div className="flex flex-col gap-2.5 rounded-[12px] border border-border bg-surface-2 p-3.5" data-testid="memberships-switch-on-ready">
              <p className="text-[14px] font-bold">{t('studio:payments.memberships.switchOn.ready', 'Ready')}</p>
              <p className="text-[13px] text-fg">{t('studio:payments.memberships.switchOn.readyBody', "{app} will offer its plans. You can switch this off at any time; members already paying keep being charged until their membership ends.", { app: appName })}</p>
              <p className="text-[12.5px] text-fg-muted">
                {t('studio:payments.memberships.switchOn.summary', 'When a renewal fails: {rule}. Ways to renew: {ways}.', {
                  rule: rule === 'grace' && days(grace) !== null ? t('studio:payments.memberships.ruleDays', '{rule} · {days} days', { rule: ruleWord(rule), days: String(days(grace)) }) : rule === null ? '' : ruleWord(rule),
                  ways: waysWord(settings.ways),
                })}
              </p>
            </div>
          )}
          {switchOn.isError ? <Alert tone="danger" role="alert" title={errorText(switchOn.error)} /> : null}
        </FormDialogBody>
        <FormDialogFooter>
          {step === 2 ? (
            <Button type="button" variant="secondary" onClick={() => setStep(1)}>
              {t('studio:payments.memberships.back', 'Back')}
            </Button>
          ) : (
            <Button type="button" variant="secondary" onClick={onClose}>
              {t('studio:payments.apps.cancel', 'Cancel')}
            </Button>
          )}
          <Button type="submit" aria-disabled={!ready} loading={switchOn.isPending} data-testid="memberships-switch-on-next">
            {step === 1 ? t('studio:payments.memberships.continue', 'Continue') : t('studio:payments.memberships.switchOn.submit', 'Switch on')}
          </Button>
        </FormDialogFooter>
      </form>
    </FormDialog>
  );
}

// ─── Switch off while members pay ───────────────────────────────────────────

export function SwitchOffRefused({ appName, count, onEndEvery, onClose }: { appName: string; count: number; onEndEvery: () => void; onClose: () => void }): ReactNode {
  return (
    <FormDialog open onOpenChange={(open) => (open ? undefined : onClose())} width={540}>
      <div className="flex min-h-0 flex-col" data-testid="memberships-switch-off">
        <FormDialogHeader title={t('studio:payments.memberships.switchOff.title', 'Switch off memberships for {app}?', { app: appName })} closeLabel={t('studio:payments.close', 'Close')} />
        <FormDialogBody>
          <p className="text-[13px] leading-normal text-fg">
            {t('studio:payments.memberships.switchOff.body', '{count, plural, one {# member is} other {# members are}} still paying through Stripe or PayPal. End every membership at the end of its period first: nobody loses a paid day, and you can switch memberships off once none is paying.', { count })}
          </p>
        </FormDialogBody>
        <FormDialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('studio:payments.apps.cancel', 'Cancel')}
          </Button>
          <Button type="button" onClick={onEndEvery} data-testid="memberships-switch-off-end-every">
            {t('studio:payments.memberships.endEvery.open', 'End every membership at the end of its period…')}
          </Button>
        </FormDialogFooter>
      </div>
    </FormDialog>
  );
}

// ─── End every membership ───────────────────────────────────────────────

export function EndEveryDialog({ table, onClose }: { table: MemberTable; onClose: () => void }): ReactNode {
  const client = useQueryClient();
  const toasts = useAppToasts();
  const [step, setStep] = useState<1 | 2>(1);
  const count = runningCount(table);
  // Undo stays open until the day chosen here: at least three days, so members are told and may answer.
  const earliest = dayInput(NOTICE_DAYS);
  const [day, setDay] = useState(earliest);
  const until = endOfDay(day);
  const tooSoon = until === null || day < earliest;
  const untilWord = until === null ? '' : dayOf(until, locale());
  // Undo outlives the dialog (it is in the toast): a plain call, not this sheet's mutation.
  const undo = (): void => {
    undoEndEvery(table.settings.id)
      .then(async () => followUndo(client, toasts.push, table.settings.id))
      .catch((error: unknown) => toasts.push({ variant: 'error', title: endEveryErrorText(error) }));
  };
  const end = useMutation({
    mutationFn: () => endEvery(table.settings.id, until!),
    onSuccess: async () => {
      toasts.push({
        variant: 'success',
        title: t('studio:payments.memberships.endEvery.done', 'Every membership ends at the end of its period. Members are being e-mailed.'),
        action: { label: t('studio:payments.memberships.undo', 'Undo'), onAction: undo },
      });
      onClose();
      // The job ends them a page at a time: the card and its counts follow once it is done.
      await refreshUntil(client, table.settings.id, endEveryRan);
    },
  });
  const title = t('studio:payments.memberships.endEvery.title', 'End every membership');
  return (
    <FormDialog open onOpenChange={(open) => (open ? undefined : onClose())} width={560}>
      <div className="flex min-h-0 flex-col" data-testid="memberships-end-every">
        <FormDialogHeader
          title={
            <>
              {stepWord(step === 1 ? t('studio:payments.memberships.step1', 'Step 1 of 2') : t('studio:payments.memberships.step2', 'Step 2 of 2'))}
              {step === 1 ? title : t('studio:payments.memberships.endEvery.question', '{count, plural, one {End the one membership at the end of its paid period, and e-mail the member today?} other {End all # memberships at the end of their paid periods, and e-mail each member today?}}', { count })}
            </>
          }
          closeLabel={t('studio:payments.close', 'Close')}
        />
        <FormDialogBody className="flex flex-col gap-3.5">
          {step === 1 ? (
            <>
              <p className="text-[13px] text-fg">{t('studio:payments.memberships.endEvery.count', '{count, plural, one {# membership is} other {# memberships are}} running.', { count })}</p>
              <p className="flex items-start gap-2 rounded-[10px] bg-info-soft px-3 py-2.5 text-[12.5px] text-fg">
                <Info className="mt-0.5 size-[15px] shrink-0 text-info" aria-hidden="true" />
                <span>{t('studio:payments.memberships.endEvery.how', 'Their access ends at the end of the period each one has paid for. Each member gets an e-mail.')}</span>
              </p>
              <Alert tone="warn" title={t('studio:payments.memberships.endEvery.pausedAtOnce', 'A membership paid through PayPal ends at once at PayPal, and a paused one paid by card at its payment service. The paid days still run, but this cannot be taken back for them.')} />
              <FormField label={t('studio:payments.memberships.endEvery.until', 'Can be taken back until')} helper={t('studio:payments.memberships.atLeast', 'At least 3 days from today, so members can decide.')} error={tooSoon ? t('studio:payments.memberships.tooSoon', 'Choose a day at least 3 days from today.') : undefined}>
                <DateInput value={day} min={earliest} onChange={(event) => setDay(event.target.value)} className="max-w-[220px]" data-testid="memberships-end-every-day" />
              </FormField>
            </>
          ) : (
            <p className="text-[13px] text-fg">{t('studio:payments.memberships.endEvery.toldUntil', 'Every payment manager and the Super Admin are told. You can undo this until {date}.', { date: untilWord })}</p>
          )}
          {end.isError ? <Alert tone="danger" role="alert" title={endEveryErrorText(end.error)} /> : null}
        </FormDialogBody>
        <FormDialogFooter>
          {step === 1 ? (
            <>
              <Button type="button" variant="secondary" onClick={onClose}>
                {t('studio:payments.apps.cancel', 'Cancel')}
              </Button>
              <Button type="button" aria-disabled={tooSoon} onClick={() => (tooSoon ? undefined : setStep(2))} data-testid="memberships-end-every-next">
                {t('studio:payments.memberships.continue', 'Continue')}
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="secondary" disabled={end.isPending} onClick={() => setStep(1)}>
                {t('studio:payments.memberships.back', 'Back')}
              </Button>
              <Button type="button" variant="destructive" loading={end.isPending} onClick={() => end.mutate()} data-testid="memberships-end-every-submit">
                {title}
              </Button>
            </>
          )}
        </FormDialogFooter>
      </div>
    </FormDialog>
  );
}

// ─── End trials without a card early ─────────────────────────────────────

export function TrialsEarlyDialog({ table, onClose }: { table: MemberTable; onClose: () => void }): ReactNode {
  const client = useQueryClient();
  const toasts = useAppToasts();
  const [step, setStep] = useState<1 | 2>(1);
  const earliest = dayInput(NOTICE_DAYS);
  const [day, setDay] = useState(earliest);
  const endsAt = endOfDay(day);
  const tooSoon = endsAt === null || day < earliest;
  // The trials without a card, from the table's trials (the counts do not tell them apart from card trials).
  const trials = useQuery(membersQuery(table.settings.id, { status: 'trialing' }));
  const noCard = (trials.data?.memberships ?? []).filter((one) => one.way === 'trial').length;
  const more = trials.data?.more === true;
  // Undo outlives the dialog (it is in the toast): a plain call, not this sheet's mutation.
  const undo = (): void => {
    undoTrialsEarly(table.settings.id)
      .then(async (moved) => {
        toasts.push({ variant: 'info', title: t('studio:payments.memberships.trials.undone', '{count, plural, one {# trial has} other {# trials have}} their own end again.', { count: moved }) });
        await client.invalidateQueries({ queryKey: MEMBERSHIPS_QUERY_KEY });
      })
      .catch((error: unknown) => toasts.push({ variant: 'error', title: errorText(error) }));
  };
  const end = useMutation({
    mutationFn: () => endTrialsEarly(table.settings.id, endsAt!),
    onSuccess: async (moved) => {
      toasts.push({
        variant: 'success',
        title: t('studio:payments.memberships.trials.done', '{count, plural, one {# trial ends} other {# trials end}} {date}. Members are being e-mailed.', { count: moved, date: dayOf(endsAt!, locale()) }),
        action: { label: t('studio:payments.memberships.undo', 'Undo'), onAction: undo },
      });
      await client.invalidateQueries({ queryKey: MEMBERSHIPS_QUERY_KEY });
      onClose();
    },
  });
  const title = t('studio:payments.memberships.trials.title', 'End trials without a card early');
  const date = endsAt === null ? '' : dayOf(endsAt, locale());
  return (
    <FormDialog open onOpenChange={(open) => (open ? undefined : onClose())} width={560}>
      <form
        className="flex min-h-0 flex-col"
        data-testid="memberships-trials-early"
        onSubmit={(event) => {
          event.preventDefault();
          if (tooSoon) return;
          if (step === 1) setStep(2);
          else end.mutate();
        }}
      >
        <FormDialogHeader
          title={
            <>
              {stepWord(step === 1 ? t('studio:payments.memberships.step1', 'Step 1 of 2') : t('studio:payments.memberships.step2', 'Step 2 of 2'))}
              {step === 1 ? title : t('studio:payments.memberships.trials.question', 'End the trials without a card on {date}, and e-mail each member today?', { date })}
            </>
          }
          closeLabel={t('studio:payments.close', 'Close')}
        />
        <FormDialogBody className="flex flex-col gap-3.5">
          {step === 1 ? (
            <>
              {trials.isSuccess ? (
                <p className="text-[13px] text-fg" data-testid="memberships-trials-count">
                  {more
                    ? t('studio:payments.memberships.trials.countMore', '{count} or more members are in a trial without a card.', { count: noCard })
                    : t('studio:payments.memberships.trials.count', '{count, plural, =0 {No member is in a trial without a card now.} one {# member is in a trial without a card.} other {# members are in a trial without a card.}}', { count: noCard })}
                </p>
              ) : null}
              <FormField label={t('studio:payments.memberships.trials.on', 'End the trials on')} helper={t('studio:payments.memberships.atLeast', 'At least 3 days from today, so members can decide.')} error={tooSoon ? t('studio:payments.memberships.tooSoon', 'Choose a day at least 3 days from today.') : undefined}>
                <DateInput value={day} min={earliest} onChange={(event) => setDay(event.target.value)} className="max-w-[220px]" data-testid="memberships-trials-day" />
              </FormField>
              <p className="flex items-start gap-2 rounded-[10px] bg-info-soft px-3 py-2.5 text-[12.5px] text-fg">
                <Mail className="mt-0.5 size-[15px] shrink-0 text-info" aria-hidden="true" />
                <span>{t('studio:payments.memberships.trials.mail', 'Each member gets an e-mail with a link to keep their membership.')}</span>
              </p>
            </>
          ) : (
            <p className="text-[13px] text-fg">{t('studio:payments.memberships.trials.told', 'Every payment manager and the Super Admin are told. You can undo this until {date}.', { date })}</p>
          )}
          {end.isError ? <Alert tone="danger" role="alert" title={errorText(end.error)} /> : null}
        </FormDialogBody>
        <FormDialogFooter>
          {step === 1 ? (
            <Button type="button" variant="secondary" onClick={onClose}>
              {t('studio:payments.apps.cancel', 'Cancel')}
            </Button>
          ) : (
            <Button type="button" variant="secondary" disabled={end.isPending} onClick={() => setStep(1)}>
              {t('studio:payments.memberships.back', 'Back')}
            </Button>
          )}
          <Button type="submit" variant={step === 2 ? 'destructive' : 'primary'} aria-disabled={tooSoon} loading={end.isPending} data-testid="memberships-trials-next">
            {step === 1 ? t('studio:payments.memberships.continue', 'Continue') : t('studio:payments.memberships.trials.submit', 'End the trials')}
          </Button>
        </FormDialogFooter>
      </form>
    </FormDialog>
  );
}
