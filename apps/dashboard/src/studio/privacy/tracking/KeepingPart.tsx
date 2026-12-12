// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Tracking › Keeping (frame 3a): the one place to set how long counting data stays. One row per measure that is on,
 * each a choice of months; then the two fixed lines (monthly totals kept forever, breakdown detail 90 days). The
 * measures that are off wait behind "Show them": their keeping applies when they are turned on. "How long we keep
 * things" points here.
 */
import { Infinity as Forever, Timer } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Button } from '@adminium/ui';

import { t } from '../../../i18n/t.js';
import { MEASURE_IDS, type MeasureId } from '../../../tracking/trackingApi.js';
import { MEASURE_WORDS } from '../../../tracking/trackingWords.js';
import { KeepingSelect, SM } from '../../../tracking/WhatIsCounted.js';
import type { PartProps } from './trackingModel.js';

const NOTES: Readonly<Partial<Record<MeasureId, () => string>>> = {
  source: () => t('tracking:keeping.noteDetail', 'Day by day for 90 days, then by month.'),
  campaign: () => t('tracking:keeping.noteDetail', 'Day by day for 90 days, then by month.'),
  country: () => t('tracking:keeping.noteDetail', 'Day by day for 90 days, then by month.'),
  perVisitor: () => t('tracking:keeping.notePerson', 'Also erased with the person, when they are erased.'),
  customer: () => t('tracking:keeping.noteCustomer', 'On the customer’s record; erased with them.'),
};

export function KeepingPart({ state, draft, setDraft, dirty, busy, save, cancel }: PartProps): ReactNode {
  const headingId = useId();
  const [showOff, setShowOff] = useState(false);
  const on = MEASURE_IDS.filter((id) => draft.signals[id].on);
  const off = MEASURE_IDS.filter((id) => !draft.signals[id].on);
  const rows = showOff ? MEASURE_IDS : on;
  const cell = 'border-b border-border px-5 py-3 text-start align-top';
  const head = 'border-b border-border px-5 py-[9px] text-start text-micro uppercase text-fg-subtle';
  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-card">
      <div className="border-b border-border px-5 py-[18px]">
        <h2 id={headingId} className="text-section text-fg">
          {t('tracking:part.keeping', 'Keeping')}
        </h2>
        <p className="mt-[3px] text-body-sm text-fg-muted">
          {t('tracking:keeping.sub', 'The one place to set how long counting data stays. After this, it is erased. “How long we keep things” points here.')}
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-body-sm" data-testid="tracking-keeping">
          <thead>
            <tr className="bg-surface-2">
              <th scope="col" className={head}>
                {t('tracking:keeping.what', 'What')}
              </th>
              <th scope="col" className={`${head} w-[170px]`}>
                {t('tracking:keeping.keptFor', 'Kept for')}
              </th>
              <th scope="col" className={head}>
                {t('tracking:keeping.note', 'Note')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((id) => {
              const name = MEASURE_WORDS[id]().name;
              return (
                <tr key={id} className={draft.signals[id].on ? undefined : 'text-fg-muted'}>
                  <th scope="row" className={`${cell} font-bold`}>
                    {name}
                  </th>
                  <td className={cell}>
                    {state.editable ? (
                      <KeepingSelect
                        id={id}
                        value={draft.signals[id].months}
                        label={t('tracking:what.keepingFor', 'Keeping for {measure}', { measure: name })}
                        onChange={(months) => setDraft({ ...draft, signals: { ...draft.signals, [id]: { ...draft.signals[id], months } } })}
                      />
                    ) : (
                      <span className="font-bold">{t('tracking:keeping.months', '{count, plural, one {# month} other {# months}}', { count: draft.signals[id].months })}</span>
                    )}
                  </td>
                  <td className={`${cell} text-[12px] leading-normal text-fg-muted`}>{NOTES[id]?.() ?? ''}</td>
                </tr>
              );
            })}
            <tr>
              <th scope="row" className={`${cell} font-bold`}>
                {t('tracking:keeping.totals', 'Monthly totals')}
              </th>
              <td className={cell}>
                <span className="inline-flex items-center gap-[7px] font-semibold">
                  <Forever aria-hidden className="size-[13px] shrink-0 text-fg-subtle" />
                  {t('tracking:keeping.forever', 'Kept forever')}
                </span>
              </td>
              <td className={`${cell} text-[12px] leading-normal text-fg-muted`}>
                {t('tracking:keeping.totalsNote', 'Views, visitor-days, sources and campaigns, per month. Names with fewer than 5 views a month are folded into “(other)”, so no person is in them.')}
              </td>
            </tr>
            <tr>
              <th scope="row" className={`${cell} font-bold`}>
                {t('tracking:keeping.detail', 'Breakdown detail')}
              </th>
              <td className={cell}>
                <span className="inline-flex items-center gap-[7px] font-semibold">
                  <Timer aria-hidden className="size-[13px] shrink-0 text-fg-subtle" />
                  {t('tracking:keeping.days', '{count, plural, one {# day} other {# days}}', { count: 90 })}
                </span>
              </td>
              <td className={`${cell} text-[12px] leading-normal text-fg-muted`}>
                {t('tracking:keeping.detailNote', 'Day by day, per page. Then rolled into months, which follow each measure’s keeping above.')}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 border-t border-border bg-surface-2 px-5 py-3">
        <span className="flex-1 text-[12px] text-fg-muted">
          {off.length > 0 && !showOff ? (
            <>
              {t('tracking:keeping.offCount', '{count, plural, one {# measure is off. Its keeping applies when you turn it on.} other {# measures are off. Their keeping applies when you turn them on.}}', {
                count: off.length,
              })}{' '}
              <button type="button" className="font-bold text-accent hover:underline" onClick={() => setShowOff(true)}>
                {t('tracking:keeping.showOff', 'Show them')}
              </button>
            </>
          ) : null}
        </span>
        {state.editable ? (
          <>
            {dirty ? (
              <Button variant="secondary" className={SM} disabled={busy} onClick={cancel}>
                {t('tracking:common.cancel', 'Cancel')}
              </Button>
            ) : null}
            <Button className={SM} disabled={!dirty} loading={busy} onClick={() => save()} data-testid="tracking-keeping-save">
              {t('tracking:common.save', 'Save')}
            </Button>
          </>
        ) : null}
      </div>
    </section>
  );
}
