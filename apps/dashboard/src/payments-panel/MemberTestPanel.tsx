// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The test panel: docked beside a test membership's panel for someone who
 * may rehearse it. One row per step the server offers (`rehearse`), each with
 * its one-line effect; after a step its row is outlined and a status line says
 * what changed. A step that does not apply is not listed ("End the trial now"
 * only in a trial).
 *
 * The clock never moves: the demo payment service does what time would, and
 * the member panel reads the result.
 */
import { useState, type ReactNode } from 'react';
import { Alert, Button } from '@adminium/ui';
import { useMutation } from '@tanstack/react-query';
import { Ban, CircleCheck, CircleX, Flag, FlaskConical, Hourglass, RefreshCw, UserX, Wallet, type LucideIcon } from 'lucide-react';

import { t } from '../i18n/t.js';
import { actionErrorText } from './memberWords.js';
import { rehearseStep, type MemberPanelView, type RehearseStep } from './memberPanelApi.js';

interface StepWords {
  icon: LucideIcon;
  label: string;
  line: string;
}

/** A step's name and its one line; the next renewal of a trial or a pay-link member says what it does there. */
function stepWords(step: RehearseStep, way: MemberPanelView['membership']['way']): StepWords {
  switch (step) {
    case 'next-renewal':
      if (way === 'trial') return { icon: Hourglass, label: t('payments:member.rehearse.endTrial', 'End the trial now'), line: t('payments:member.rehearse.endTrialLine', 'The trial ends now, as its last day would end it.') };
      if (way === 'link') return { icon: RefreshCw, label: t('payments:member.rehearse.next', 'Move to the next renewal'), line: t('payments:member.rehearse.nextLinkLine', 'The next pay-link period is written due now.') };
      return { icon: RefreshCw, label: t('payments:member.rehearse.next', 'Move to the next renewal'), line: t('payments:member.rehearse.nextLine', 'The renewal is paid; a new period starts.') };
    case 'renewal-fails':
      return { icon: CircleX, label: t('payments:member.rehearse.fails', 'Make the next renewal fail'), line: t('payments:member.rehearse.failsLine', 'The test card declines; the failure rule runs.') };
    case 'service-gives-up':
      return { icon: Ban, label: t('payments:member.rehearse.givesUp', 'Make the payment service give up'), line: t('payments:member.rehearse.givesUpLine', 'The service stops retrying the failed renewal; the membership lapses.') };
    case 'pay-outstanding':
      return { icon: Wallet, label: t('payments:member.rehearse.pay', 'Pay what failed'), line: t('payments:member.rehearse.payLine', 'The member pays the failed renewal with a working test card.') };
    case 'member-cancels':
      return { icon: UserX, label: t('payments:member.rehearse.cancels', 'Cancel at the payment service'), line: t('payments:member.rehearse.cancelsLine', 'As if the member cancelled there: the membership ends at the end of its period.') };
    case 'dispute':
      return { icon: Flag, label: t('payments:member.rehearse.dispute', 'Open a dispute on the last payment'), line: t('payments:member.rehearse.disputeLine', 'A test dispute opens on the latest paid period.') };
  }
}

export interface MemberTestPanelProps {
  view: MemberPanelView;
  /** After a step: the member panel reads the membership again. */
  onDone: () => Promise<void> | void;
}

export default function MemberTestPanel({ view, onDone }: MemberTestPanelProps): ReactNode {
  const [done, setDone] = useState<RehearseStep | null>(null);
  const run = useMutation({
    mutationFn: (step: RehearseStep) => rehearseStep(view.membership.id, step),
    onSuccess: async (_answer, step) => {
      setDone(step);
      await onDone();
    },
  });
  return (
    <aside aria-label={t('payments:member.rehearse.label', 'Test panel')} className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-md" data-testid="member-test-panel">
      <div role="note" className="flex items-center gap-2 bg-warn-soft px-3.5 py-2 text-[12.5px] font-bold text-fg">
        <FlaskConical className="size-3.5 text-warn" aria-hidden="true" />
        {t('payments:member.rehearse.band', 'Test membership — only you see this')}
      </div>
      <div className="flex flex-col gap-2.5 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <span className="font-extrabold">{t('payments:member.rehearse.title', 'Rehearse')}</span>
          <span className="ms-auto text-[12.5px] text-fg-muted">{t('payments:member.rehearse.sample', 'Sample member')}</span>
        </div>
        {view.rehearse.map((step) => {
          const words = stepWords(step, view.membership.way);
          const marked = done === step;
          return (
            <div key={step} className={`flex flex-col items-start gap-1.5 rounded-[10px] border p-2.5 ${marked ? 'border-accent bg-accent-soft' : 'border-border'}`} data-testid={`rehearse-${step}`}>
              <Button size="sm" variant="secondary" iconLeft={<words.icon aria-hidden="true" />} loading={run.isPending && run.variables === step} disabled={run.isPending && run.variables !== step} onClick={() => run.mutate(step)} data-testid={`rehearse-${step}-run`}>
                {words.label}
              </Button>
              <span className="text-[12.5px] text-fg-muted">{words.line}</span>
            </div>
          );
        })}
        {run.isError ? <Alert tone="danger" role="alert" title={actionErrorText(run.error, 'rehearse')} /> : null}
        {done === null || run.isError ? null : (
          <p role="status" className="flex items-start gap-1.5 text-[12.5px] font-semibold text-fg" data-testid="rehearse-done">
            <CircleCheck className="mt-0.5 size-3.5 shrink-0 text-pos" aria-hidden="true" />
            {t('payments:member.rehearse.done', 'Done: {step}. The member panel shows the new state.', { step: stepWords(done, view.membership.way).label })}
          </p>
        )}
      </div>
    </aside>
  );
}
