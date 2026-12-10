// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The typed sentence (frame 7): asking less than a measure starts with is confirmed by typing the server's sentence,
 * one lowering at a time. Confirm stays off until the typed words match (case, spaces and a last full stop aside);
 * the server compares again and records the change in the audit log with the name, the time, and before and after.
 *
 * The sentence is always the server's, word for word: it names the measure, the place or region, and who decides.
 * Beside it, the line that visitors in the EU, the EEA, the UK and Switzerland are still asked first; and, for a
 * business established in the EU, the server's warning that the GDPR still applies to every visitor.
 */
import { Check, Copy, Info, ShieldAlert, TriangleAlert } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Button, Input, Modal, ModalBody, ModalFooter, ModalHeader, cn } from '@adminium/ui';

import { t } from '../../../i18n/t.js';
import type { AnalyticsTracking, LoweringView, TrackingState } from '../../../tracking/trackingApi.js';
import { ASKING_WORDS, MEASURE_WORDS, placeName } from '../../../tracking/trackingWords.js';
import { SM } from '../../../tracking/WhatIsCounted.js';
import { askingBefore, sentenceMatches } from './trackingModel.js';

export interface SentenceDialogProps {
  /** What is saved: the asking each lowering replaces. */
  saved: AnalyticsTracking;
  lowerings: readonly LoweringView[];
  /** The server's warning for a business in the EU, the EEA, the UK or Switzerland, shown as sent; null: none. */
  warning: string | null;
  state: TrackingState;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (sentences: Record<string, string>) => void;
}

/** Where a lowering applies, in the screen's words. */
export function loweringWhere(lowering: LoweringView, state: TrackingState): string {
  if (lowering.region !== null) return t('tracking:sentence.region', 'for the region {name}', { name: lowering.region });
  if (lowering.door !== null) return placeName(lowering.door, state.places);
  return t('tracking:sentence.everywhere', 'everywhere outside the EU, the EEA, the UK and Switzerland');
}

export function SentenceDialog({ saved, lowerings, warning, state, busy, onCancel, onConfirm }: SentenceDialogProps): ReactNode {
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const inputId = useId();
  const statusId = useId();
  const lowering = lowerings[step];
  if (lowering === undefined) return null;
  const value = typed[lowering.key] ?? '';
  const matches = sentenceMatches(value, lowering.sentence);
  const last = step === lowerings.length - 1;
  const gpc = lowering.signal === null;
  const measure = lowering.signal === null ? t('tracking:sentence.gpc', 'Global Privacy Control and Do Not Track') : MEASURE_WORDS[lowering.signal]().name;
  const before = askingBefore(saved, lowering);
  const title =
    gpc
      ? t('tracking:sentence.titleGpc', 'Stop reading Global Privacy Control and Do Not Track as a no?')
      : lowering.to === 'none'
        ? t('tracking:sentence.titleNone', 'Count {measure} without asking first?', { measure })
        : t('tracking:sentence.titleNotice', 'Count {measure} after telling visitors, who can say no?', { measure });

  function next(): void {
    if (!matches) return;
    if (last) onConfirm(Object.fromEntries(lowerings.map((one) => [one.key, typed[one.key] ?? ''])));
    else {
      setStep(step + 1);
      setCopied(false);
    }
  }

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(lowering!.sentence);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const term = 'text-micro uppercase text-fg-subtle';
  const desc = 'text-body-sm font-bold text-fg';
  return (
    <Modal open onOpenChange={(open) => (open || busy ? undefined : onCancel())} size="md">
      <ModalHeader
        icon={<ShieldAlert />}
        tone="warn"
        title={title}
        subtitle={gpc ? t('tracking:sentence.subGpc', 'Leave out › Global Privacy Control and Do Not Track') : `${measure}, ${loweringWhere(lowering, state)}`}
        closeLabel={t('tracking:common.cancel', 'Cancel')}
        actions={
          lowerings.length > 1 ? (
            <span className="whitespace-nowrap rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-bold text-fg-muted">
              {t('tracking:sentence.step', '{at} of {all}', { at: step + 1, all: lowerings.length })}
            </span>
          ) : undefined
        }
      />
      <ModalBody className="flex flex-col gap-3.5" data-testid="tracking-sentence">
        {gpc ? null : (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-[12px] border border-border bg-surface-2 px-4 py-3 max-sm:grid-cols-1">
            <div>
              <dt className={term}>{t('tracking:sentence.measure', 'Measure')}</dt>
              <dd className={desc}>{measure}</dd>
            </div>
            <div>
              <dt className={term}>{lowering.region !== null ? t('tracking:sentence.regionLabel', 'Region') : t('tracking:sentence.placeLabel', 'Place')}</dt>
              <dd className={desc}>{lowering.region ?? (lowering.door === null ? t('tracking:sentence.server', 'The whole server') : placeName(lowering.door, state.places))}</dd>
            </div>
            <div>
              <dt className={term}>{t('tracking:sentence.now', 'Now')}</dt>
              <dd className={desc}>{before === null ? '' : ASKING_WORDS[before]()}</dd>
            </div>
            <div>
              <dt className={term}>{t('tracking:sentence.after', 'After')}</dt>
              <dd className={desc}>{lowering.to === null ? '' : ASKING_WORDS[lowering.to]()}</dd>
            </div>
          </dl>
        )}
        <div role="note" className="flex items-start gap-2.5 rounded-[12px] border border-info/25 bg-info-soft px-3.5 py-3 text-body-sm text-fg">
          <Info aria-hidden className="mt-px size-4 shrink-0 text-info" />
          <p>{t('tracking:sentence.floor', 'Visitors in the EU, EEA, UK and Switzerland are still asked first, and so is any visitor whose country is unknown.')}</p>
        </div>
        {warning === null ? null : (
          <div role="note" className="flex items-start gap-2.5 rounded-[12px] border border-warn/25 bg-warn-soft px-3.5 py-3 text-body-sm text-fg" data-testid="tracking-sentence-eu">
            <TriangleAlert aria-hidden className="mt-px size-4 shrink-0 text-warn" />
            <p>{warning}</p>
          </div>
        )}
        <div className="flex flex-col gap-2">
          <label htmlFor={inputId} className="text-body-sm font-bold text-fg">
            {t('tracking:sentence.type', 'Type this sentence to confirm')}
          </label>
          <div className="flex items-start gap-2 rounded-[10px] border border-dashed border-border-strong bg-surface-2 px-3 py-2.5">
            <p className="min-w-0 flex-1 select-all text-body-sm font-semibold leading-normal text-fg" data-testid="tracking-sentence-text">
              {lowering.sentence}
            </p>
            <button
              type="button"
              onClick={() => void copy()}
              aria-label={t('tracking:sentence.copy', 'Copy the sentence')}
              className="grid size-[34px] shrink-0 place-items-center rounded-[9px] border border-border-strong bg-surface text-fg-muted"
            >
              {copied ? <Check aria-hidden className="size-[15px] text-pos" /> : <Copy aria-hidden className="size-[15px]" />}
            </button>
          </div>
          <Input
            id={inputId}
            value={value}
            autoComplete="off"
            spellCheck={false}
            aria-describedby={statusId}
            onChange={(event) => setTyped({ ...typed, [lowering.key]: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === 'Enter') next();
            }}
            data-testid="tracking-sentence-input"
          />
          <p id={statusId} aria-live="polite" className={cn('flex items-center gap-1.5 text-[12px] font-semibold', matches ? 'text-pos' : 'text-fg-muted')}>
            {matches ? <Check aria-hidden className="size-3.5" /> : null}
            {matches ? t('tracking:sentence.matches', 'Matches. Confirm is on.') : t('tracking:sentence.notYet', 'Not matching yet. Confirm stays off until it does.')}
          </p>
        </div>
      </ModalBody>
      <ModalFooter className="flex flex-wrap items-center gap-2.5">
        <span className="flex-1 text-[12px] text-fg-muted">{t('tracking:sentence.audit', 'Saved in the audit log with your name, the time, and before and after.')}</span>
        <Button variant="secondary" className={SM} disabled={busy} onClick={onCancel}>
          {t('tracking:common.cancel', 'Cancel')}
        </Button>
        <Button className={SM} disabled={!matches} loading={busy && last} onClick={next} data-testid="tracking-sentence-confirm">
          {last ? t('tracking:sentence.confirm', 'Confirm') : t('tracking:sentence.next', 'Next')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
