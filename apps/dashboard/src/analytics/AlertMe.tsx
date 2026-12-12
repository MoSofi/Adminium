// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Alert me" on a figure (its ⋯ menu), opened over the board: one sentence — tell me when <figure> is above / below /
 * changes by % <line> — how often it is checked, how the person is told (a notice in Adminium, an email to their own
 * address, or both), and the rule in words: once each time it crosses, then it waits until the figure is back, at
 * most 10 a day. It is saved as a figure rule in the person's own name, listed in the Analytics place's "Your alerts".
 */
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Bell, BellPlus, Repeat } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Button, Checkbox, FormDialog, FormDialogBody, FormDialogFooter, FormDialogHeader, Input, Select, Spinner } from '@adminium/ui';

import { bootstrapQuery } from '../app/bootstrap.js';
import { getI18nInstance, t } from '../i18n/t.js';
import type { AlertFigure } from './alertable.js';
import { ALERTS_QUERY_KEY, createFigureAlert } from './api.js';

export interface AlertMeProps {
  figure: AlertFigure;
  onClose: () => void;
}

const CONTROL = 'h-[34px] rounded-[8px] text-[13px]';

export default function AlertMe({ figure, onClose }: AlertMeProps): ReactNode {
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  const queryClient = useQueryClient();
  const ids = useId();
  const [crosses, setCrosses] = useState<'above' | 'below' | 'change'>('above');
  const [line, setLine] = useState('');
  const [every, setEvery] = useState<'15' | '60' | '1440'>('15');
  const [notice, setNotice] = useState(true);
  const [email, setEmail] = useState(true);
  const lineNumber = Number(line.replace(',', '.'));
  const lineOk = line.trim() !== '' && Number.isFinite(lineNumber) && (crosses !== 'change' || lineNumber > 0);
  const save = useMutation({
    mutationFn: () =>
      createFigureAlert({
        title: figure.title.slice(0, 100),
        connectionId: figure.connectionId,
        descriptor: figure.descriptor,
        crosses,
        line: lineNumber,
        everyMinutes: Number(every) as 15 | 60 | 1440,
        by: { notice, email },
        ...(figure.board === null ? {} : { pageId: figure.board.pageId }),
        widgetId: figure.widgetId,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ALERTS_QUERY_KEY });
      onClose();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (lineOk && (notice || email)) save.mutate();
  };
  const lang = getI18nInstance()?.language ?? 'en-US';
  const shown = lineOk ? new Intl.NumberFormat(lang).format(lineNumber) : '…';
  const rule =
    crosses === 'change'
      ? t('analytics.alert.ruleChange', 'It fires once each time the figure moves by {line} % or more against the period before, then waits until it is back within it. At most 10 alerts a day.', { line: shown })
      : crosses === 'above'
        ? t('analytics.alert.ruleAbove', 'It fires once each time it crosses the line, then waits until the figure is back below {line}. At most 10 alerts a day.', { line: shown })
        : t('analytics.alert.ruleBelow', 'It fires once each time it crosses the line, then waits until the figure is back above {line}. At most 10 alerts a day.', { line: shown });
  const subtitle =
    figure.board === null
      ? t('analytics.alert.onOverview', '{figure} · on the Overview', { figure: figure.title })
      : t('analytics.alert.onBoard', '{figure} · on {board}', { figure: figure.title, board: figure.board.title });
  return (
    <FormDialog open width={560} onOpenChange={(open) => (open || save.isPending ? undefined : onClose())}>
      <form onSubmit={submit} data-testid="alert-me" className="leading-[normal]">
        <FormDialogHeader icon={<BellPlus />} title={t('analytics.alert.title', 'Alert me')} subtitle={subtitle} closeLabel={t('common.close', 'Close')} />
        <FormDialogBody className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-fg">
            <span>{t('analytics.alert.when', 'Tell me when')}</span>
            <b className="font-bold">{figure.title}</b>
            <span>{t('analytics.alert.is', 'is')}</span>
            <label className="inline-flex">
              <span className="sr-only">{t('analytics.alert.direction', 'Direction')}</span>
              <Select className={CONTROL} value={crosses} onChange={(event) => setCrosses(event.target.value as typeof crosses)}>
                <option value="above">{t('analytics.alert.above', 'above')}</option>
                <option value="below">{t('analytics.alert.below', 'below')}</option>
                {figure.compares ? <option value="change">{t('analytics.alert.change', 'changes by %')}</option> : null}
              </Select>
            </label>
            <label className="inline-flex">
              <span className="sr-only">{t('analytics.alert.line', 'Line')}</span>
              <Input className={`${CONTROL} w-[96px]`} inputMode="decimal" value={line} onChange={(event) => setLine(event.target.value)} aria-invalid={line !== '' && !lineOk} autoFocus />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-fg">
            <span>{t('analytics.alert.checked', 'Checked every')}</span>
            <label className="inline-flex">
              <span className="sr-only">{t('analytics.alert.often', 'How often')}</span>
              <Select className={CONTROL} value={every} onChange={(event) => setEvery(event.target.value as typeof every)}>
                <option value="15">{t('analytics.alert.every15', '15 minutes')}</option>
                <option value="60">{t('analytics.alert.everyHour', 'hour')}</option>
                <option value="1440">{t('analytics.alert.everyDay', 'day')}</option>
              </Select>
            </label>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-[12.5px] font-bold text-fg-muted">{t('analytics.alert.by', 'Tell me by')}</legend>
            <label htmlFor={`${ids}-notice`} className="inline-flex items-center gap-2 text-[13.5px]">
              <Checkbox id={`${ids}-notice`} checked={notice} onCheckedChange={(value) => setNotice(value === true)} />
              {t('analytics.alert.notice', 'Notice in Adminium')}
            </label>
            <label htmlFor={`${ids}-email`} className="inline-flex items-center gap-2 text-[13.5px]">
              <Checkbox id={`${ids}-email`} checked={email} onCheckedChange={(value) => setEmail(value === true)} />
              {t('analytics.alert.email', 'Email to {email}', { email: bootstrap.user.email })}
            </label>
          </fieldset>
          <p className="flex items-start gap-2 rounded-[10px] bg-surface-2 px-3 py-2.5 text-[12.5px] text-fg-muted" data-part="alert-rule">
            <Repeat aria-hidden="true" className="mt-px size-4 shrink-0" />
            <span>{rule}</span>
          </p>
          {save.isError ? (
            <p role="alert" className="text-[12.5px] font-semibold text-danger">
              {t('analytics.alert.failed', 'The alert could not be saved. Try again.')}
            </p>
          ) : null}
        </FormDialogBody>
        <FormDialogFooter footnote={t('analytics.alert.savedIn', 'Saved in your name: Analytics › Your alerts')}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={save.isPending}>
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button type="submit" className="gap-[7px]" disabled={!lineOk || (!notice && !email) || save.isPending}>
            {save.isPending ? <Spinner size="sm" /> : <Bell aria-hidden="true" className="size-4" />}
            {t('analytics.alert.save', 'Save alert')}
          </Button>
        </FormDialogFooter>
      </form>
    </FormDialog>
  );
}
