// SPDX-License-Identifier: MIT
/**
 * Refund a payment taken online, in two steps.
 *
 * Step 1 reads what may still be refunded (the server's preview): Full fills
 * it in and keeps it, Part lets the person type less. Over the most that can
 * be refunded, the line under the amount turns red and Continue goes off.
 * Step 2 asks once more in so many words, with focus on Back; Refund is the
 * danger button. The key that makes the refund happen once is minted when the
 * person continues to step 2, so a double click or a lost answer refunds once,
 * and a changed amount after Back is a new refund.
 *
 * Its words load with it (the deferred `payments` namespace), so Studio can
 * open it too.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Alert, Badge, Button, ChoiceChips, FormDialog, FormDialogBody, FormDialogFooter, FormDialogHeader, FormField, InputGroup, SegmentedControl, Skeleton, Textarea } from '@adminium/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CornerDownLeft, RotateCcw } from 'lucide-react';

import { ApiError } from '../app/api.js';
import { t } from '../i18n/t.js';
import type { PanelRefund } from './paymentPanelApi.js';
import { DASHBOARD_REFUNDS, REFUND_REASONS, type RefundClient, type RefundPreview, type RefundReason } from './refundApi.js';
import { decimalsOf, formatMoney, holdsCardNumber, moreThan, newPaymentKey, typedAmount } from './paymentText.js';
import { readerLocale, usePaymentsMessages } from './paymentsMessages.js';
import { limitWords, refusalWords } from './refundWords.js';

const REASON_WORDS: Record<RefundReason, () => string> = {
  requested_by_customer: () => t('payments:refund.reasons.requested_by_customer', 'Requested by customer'),
  duplicate: () => t('payments:refund.reasons.duplicate', 'Duplicate'),
  fraudulent: () => t('payments:refund.reasons.fraudulent', 'Fraudulent'),
  other: () => t('payments:refund.reasons.other', 'Other'),
};

export interface RefundDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The online payment to refund. */
  attemptId: string;
  /** The payment's own number, when it has one ("REC-0012"); the record's label otherwise. */
  number?: string | null | undefined;
  /** Called once the server took the refund (asked, done, or refused by the service in its words). */
  onRequested: (refund: PanelRefund) => void;
  /** How it reaches the server; the dashboard's own session when left out (the kit passes its own). */
  client?: RefundClient | undefined;
  /** A line step 1 shows above where the money goes (a membership period: refunding it whole ends it). */
  notice?: ReactNode;
  /** Opened because this payment's refund is owed: it starts with the sum owed, and is refused once somebody gave it. */
  owed?: boolean;
}

/** Why the server refused the refund (`refusalWords`), or nothing it names. */
function reasonOf(error: ApiError): string {
  const { reason } = (error.details ?? {}) as { reason?: unknown };
  return typeof reason === 'string' ? reason : '';
}

/** What the amount must be, in the decimals the payment was taken in. */
function amountProblem(typed: string | null, preview: RefundPreview): 'invalid' | 'over' | null {
  if (typed === null || !moreThan(typed, '0') || decimalsOf(typed) > decimalsOf(preview.refundable)) return 'invalid';
  return moreThan(typed, preview.refundable) ? 'over' : null;
}

export default function RefundDialog({ open, onOpenChange, attemptId, number, onRequested, client = DASHBOARD_REFUNDS, notice, owed = false }: RefundDialogProps): ReactNode {
  usePaymentsMessages();
  const locale = readerLocale();
  const [step, setStep] = useState<1 | 2>(1);
  const [mode, setMode] = useState<'full' | 'part'>('full');
  const [partAmount, setPartAmount] = useState('');
  const [reason, setReason] = useState<RefundReason>('requested_by_customer');
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const key = useRef<string | null>(null);
  /** The amount the key was minted for: Back and Continue with the same amount keep it (the same refund). */
  const keyFor = useRef<string | null>(null);
  /** What was left when the person went on to the question: read anew behind it, it is not what they decided on. */
  const seen = useRef<string | undefined>(undefined);
  const backRef = useRef<HTMLButtonElement | null>(null);

  const preview = useQuery({ queryKey: ['payment-refund', attemptId, owed], queryFn: () => client.preview(attemptId, owed), enabled: open, staleTime: 0 });
  const view = preview.data;

  // A fresh dialog each time it opens: what is left now, Full, and no key yet.
  useEffect(() => {
    if (!open) return;
    setStep(1);
    setMode('full');
    setPartAmount('');
    setReason('requested_by_customer');
    setNote('');
    setProblem(null);
    key.current = null;
    keyFor.current = null;
  }, [open]);

  // Less is owed than is left: that much, unless the person says otherwise.
  const owedPart = owed && view?.owed != null && moreThan(view.refundable, view.owed) ? view.owed : null;
  useEffect(() => {
    if (!open || owedPart === null) return;
    setMode('part');
    setPartAmount(owedPart);
  }, [open, owedPart]);

  // Step 2 asks a question: focus waits on Back, the safe answer.
  useEffect(() => {
    if (step !== 2) return;
    const timer = window.setTimeout(() => backRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [step]);

  const amount = view === undefined ? null : mode === 'full' ? view.refundable : typedAmount(partAmount);
  const wrong = view === undefined ? 'invalid' : amountProblem(amount, view);
  const noteHoldsCard = holdsCardNumber(note);
  const cannot = view === undefined || view.refusal !== null || wrong !== null || noteHoldsCard;
  const money = (value: string): string => formatMoney(value, view?.currency ?? '', locale, decimalsOf(view?.refundable ?? value));
  const subtitle = useMemo(() => {
    if (view === undefined) return null;
    return [number ?? view.label, formatMoney(view.taken, view.currency, locale), view.paidWith].filter((part): part is string => part !== null && part !== '').join(' · ');
  }, [view, number, locale]);

  const send = useMutation({
    mutationFn: () => client.request({ attemptId, amount: amount!, reason, note: note.trim() === '' ? null : note.trim(), key: key.current!, ...(seen.current === undefined ? {} : { seen: seen.current, ...(owed ? { owed: true } : {}) }) }),
    onSuccess: ({ refund }) => {
      onRequested(refund);
      onOpenChange(false);
    },
    onError: (error: unknown) => {
      // Refused by the server before anything moved (what is left changed, the key was for another amount,
      // the payment out of reach): back to step 1, and a new key for a new confirmation. A timeout or "too
      // many" is not a refusal: the refund may be on its way.
      if (error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429) {
        key.current = null;
        keyFor.current = null;
        setStep(1);
        setProblem(t('payments:refund.failed', 'The refund was not asked: {message}', { message: limitWords(error.details, money) ?? refusalWords(reasonOf(error), view?.provider ?? null, error.message) }));
        void preview.refetch();
        return;
      }
      // Anything else (the answer was lost, the server stumbled): the refund may have been asked. The key is
      // kept and the dialog stays here, so pressing Refund again is the same refund, never a second one.
      setProblem(t('payments:refund.lost', 'No answer came back. Press Refund again: it asks for the same refund, never a second one.'));
    },
  });

  function toConfirm(event: FormEvent): void {
    event.preventDefault();
    if (cannot) return;
    setProblem(null);
    // A key once minted for this amount stays: an answer may have been lost, and the same amount again is the same refund.
    if (key.current === null || keyFor.current !== amount) {
      key.current = newPaymentKey();
      keyFor.current = amount;
    }
    seen.current = view?.seen;
    setStep(2);
  }

  const stepWord = (text: string): ReactNode => <span className="mb-1 block text-[10.5px] font-bold uppercase tracking-[.05em] text-fg-subtle">{text}</span>;
  const testBadge = view?.test === true ? (
    <Badge tone="warn" className="ms-2 align-middle">
      {t('payments:panel.test', 'Test')}
    </Badge>
  ) : null;

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} width={460}>
      {step === 1 ? (
        <form onSubmit={toConfirm} noValidate className="flex min-h-0 flex-col">
          <FormDialogHeader
            title={
              <>
                {stepWord(t('payments:refund.step1', 'Step 1 of 2'))}
                {t('payments:refund.title', 'Refund a payment')}
                {testBadge}
              </>
            }
            subtitle={
              subtitle === null ? undefined : (
                <bdi dir="ltr" className="font-mono">
                  {subtitle}
                </bdi>
              )
            }
            closeLabel={t('payments:refund.close', 'Close')}
          />
          <FormDialogBody className="flex flex-col gap-4">
            {problem === null ? null : <Alert tone="danger" title={problem} />}
            {view === undefined ? (
              preview.isError ? (
                <Alert tone="danger" title={t('payments:refund.failed', 'The refund was not asked: {message}', { message: preview.error instanceof ApiError ? preview.error.message : String(preview.error) })} />
              ) : (
                <div className="flex flex-col gap-3" aria-busy="true">
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-2/3" />
                </div>
              )
            ) : view.refusal !== null ? (
              <Alert tone="info" title={refusalWords(view.refusal.code, view.provider, view.refusal.message)} />
            ) : (
              <>
                <FormField
                  label={t('payments:refund.amount', 'Amount')}
                  helper={
                    <span className={wrong === 'over' ? 'font-semibold text-danger' : undefined}>
                      {t('payments:refund.upTo', 'Up to {amount} can be refunded', { amount: money(view.refundable) })}
                    </span>
                  }
                  error={mode === 'part' && partAmount.trim() !== '' && wrong === 'invalid' ? t('payments:record.amountErr', 'Enter an amount above zero.') : undefined}
                  tag={
                    <SegmentedControl
                      aria-label={t('payments:refund.amount', 'Amount')}
                      value={mode}
                      onValueChange={(value) => setMode(value === 'part' ? 'part' : 'full')}
                      options={[
                        { value: 'full', label: t('payments:refund.full', 'Full') },
                        { value: 'part', label: t('payments:refund.part', 'Part') },
                      ]}
                    />
                  }
                >
                  <InputGroup
                    dir="ltr"
                    mono
                    inputMode="decimal"
                    autoComplete="off"
                    prefix={view.currency}
                    readOnly={mode === 'full'}
                    aria-invalid={wrong === 'over' ? true : undefined}
                    value={mode === 'full' ? view.refundable : partAmount}
                    onChange={(event) => setPartAmount(event.target.value)}
                  />
                </FormField>
                <div className="flex flex-col gap-2">
                  <span id={`refund-reason-${attemptId}`} className="text-[12.5px] font-bold text-fg">
                    {t('payments:refund.reason', 'Reason')}
                  </span>
                  <ChoiceChips
                    aria-labelledby={`refund-reason-${attemptId}`}
                    value={reason}
                    onValueChange={(value) => setReason((REFUND_REASONS as readonly string[]).includes(value ?? '') ? (value as RefundReason) : 'requested_by_customer')}
                    options={REFUND_REASONS.map((one) => ({ value: one, label: REASON_WORDS[one]() }))}
                  />
                  <Textarea
                    rows={2}
                    maxLength={500}
                    aria-label={t('payments:refund.note', 'Note')}
                    placeholder={t('payments:refund.notePh', 'Optional')}
                    aria-invalid={noteHoldsCard ? true : undefined}
                    aria-describedby={noteHoldsCard ? `refund-note-error-${attemptId}` : undefined}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                  />
                  {noteHoldsCard ? (
                    <p id={`refund-note-error-${attemptId}`} className="text-[11.5px] font-medium leading-4 text-danger">
                      {t('payments:record.cardNumber', 'This looks like a full card number. Never write card numbers here.')}
                    </p>
                  ) : null}
                </div>
                {view.given == null ? null : (
                  <Alert
                    tone="info"
                    title={t('payments:refund.given', 'Already refunded: {amount} on {day}', {
                      amount: formatMoney(view.given.amount, view.given.currency, locale),
                      day: new Date(view.given.createdAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }),
                    })}
                  />
                )}
                {notice}
                <div className="flex items-start gap-2.5 rounded-[10px] border border-border bg-surface-2 px-3 py-2.5">
                  <CornerDownLeft className="mt-0.5 size-[15px] shrink-0 text-fg-subtle" aria-hidden="true" />
                  <span className="text-[12.5px] leading-normal text-fg-muted">
                    {view.paidWith === null
                      ? t('payments:refund.goesBackPlain', 'Goes back the way it was paid. Usually 5–10 days.')
                      : t('payments:refund.goesBack', 'Goes back to {paidWith}. Usually 5–10 days.', { paidWith: view.paidWith })}
                  </span>
                </div>
              </>
            )}
          </FormDialogBody>
          <FormDialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              {t('payments:refund.cancel', 'Cancel')}
            </Button>
            {view !== undefined && view.refusal !== null ? null : (
              <Button type="submit" aria-disabled={cannot}>
                {t('payments:refund.continue', 'Continue')}
              </Button>
            )}
          </FormDialogFooter>
        </form>
      ) : (
        <div className="flex min-h-0 flex-col">
          <FormDialogHeader
            icon={<RotateCcw aria-hidden="true" />}
            tone="danger"
            hideClose
            className="border-b-0"
            title={
              <>
                {stepWord(t('payments:refund.step2', 'Step 2 of 2'))}
                {view?.paidWith == null
                  ? t('payments:refund.questionPlain', 'Refund {amount}?', { amount: money(amount ?? '0') })
                  : t('payments:refund.question', 'Refund {amount} to {paidWith}?', { amount: money(amount ?? '0'), paidWith: view.paidWith })}
                {testBadge}
              </>
            }
            subtitle={t('payments:refund.cantUndo', "This can't be undone.")}
            closeLabel={t('payments:refund.close', 'Close')}
          />
          {problem === null ? null : (
            <div className="px-5 pb-3">
              <Alert tone="danger" title={problem} />
            </div>
          )}
          <FormDialogFooter>
            <Button ref={backRef} type="button" variant="secondary" disabled={send.isPending} onClick={() => setStep(1)}>
              {t('payments:refund.back', 'Back')}
            </Button>
            <Button type="button" variant="destructive" iconLeft={<RotateCcw aria-hidden="true" />} loading={send.isPending} onClick={() => send.mutate()}>
              {t('payments:refund.submit', 'Refund')}
            </Button>
          </FormDialogFooter>
        </div>
      )}
    </FormDialog>
  );
}
