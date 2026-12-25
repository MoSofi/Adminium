// SPDX-License-Identifier: MIT
/**
 * WHAT WAITS FOR AN ADD-ON'S ANSWER.
 *
 * Where an add-on allows it, a row is saved even when the add-on gives no
 * answer. Adminium asks again by itself; this says how many rows wait, why,
 * and when it asks next, and lets whoever keeps the add-ons ask now. Nothing
 * is shown while nothing waits, or to somebody who may not ask.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { tagForLocale, type LocaleId } from '@adminium/i18n';
import { TriangleAlert } from 'lucide-react';
import { Button } from '@adminium/ui';

import { api } from '../../app/api.js';
import { bootstrapQuery } from '../../app/bootstrap.js';
import { t } from '../../i18n/t.js';
import { formatStamp } from '../../team/teamApi.js';
import type { AddOnDto } from './addOnsApi.js';

interface KeptRow {
  table: string;
  row?: string;
  phase: string;
  since: string | null;
  tries: number;
  next: string | null;
  left: boolean;
  reason: string | null;
}
interface Waiting {
  ledgers: { addOn: string; ledger: string; waiting: number; rows: KeptRow[] }[];
}
interface CaughtUp {
  planned: number;
  left: number;
  next?: string;
}

/** Why a row waits, in plain words. */
export function keptReason(reason: string | null): string {
  switch (reason) {
    case null:
      return t('studio:addOns.kept.notYet', 'Adminium asks again in a moment.');
    case 'planner-failed':
    case 'error':
      return t('studio:addOns.kept.noAnswer', 'The add-on was asked and gave no answer that could be used.');
    case 'add-on-unavailable':
    case 'add-on-off':
      return t('studio:addOns.kept.away', 'The add-on cannot be asked right now.');
    case 'source-gone':
    case 'nothing-to-plan':
      return t('studio:addOns.kept.gone', 'The row or its rule is not there any more.');
    case 'too-old':
      return t('studio:addOns.kept.old', 'It has waited for more than a week.');
    default:
      return t('studio:addOns.kept.refused', 'The add-on said no.');
  }
}

export function KeptRowsLine({ addOn }: { addOn: AddOnDto }) {
  const client = useQueryClient();
  const localeTag = tagForLocale((useQuery(bootstrapQuery()).data?.prefs.locale ?? 'en_US') as LocaleId);
  const connectionId = addOn.connectionId ?? null;
  const key = ['add-ons', 'kept-rows', connectionId];
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => api.get<Waiting>(`/api/v1/ledgers/waiting?connectionId=${encodeURIComponent(connectionId!)}`),
    enabled: connectionId !== null,
    retry: false,
  });
  const mine = (data?.ledgers ?? []).filter((ledger) => ledger.addOn === addOn.key);
  const ask = useMutation({
    mutationFn: async () => {
      const total = { planned: 0, left: 0 };
      for (const { ledger } of mine) {
        let after: string | undefined;
        do {
          const answer: CaughtUp = await api.post(`/api/v1/ledgers/${encodeURIComponent(addOn.key)}/${encodeURIComponent(ledger)}/catch-up`, { connectionId, ...(after === undefined ? {} : { after }) });
          total.planned += answer.planned;
          after = answer.next;
          if (after === undefined) total.left += answer.left;
        } while (after !== undefined);
      }
      return total;
    },
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
  const done = ask.data === undefined ? null : (
    <p className="text-[12.5px] text-fg-muted" role="status">
      {t('studio:addOns.kept.done', 'Worked out: {planned}. Still waiting: {left}.', { planned: ask.data.planned, left: ask.data.left })}
    </p>
  );
  if (mine.length === 0) return done;
  const rows = mine.flatMap((ledger) => ledger.rows);
  const count = mine.reduce((sum, ledger) => sum + ledger.waiting, 0);
  const next = rows.map((row) => row.next).filter((at) => at !== null).sort()[0];
  const left = rows.filter((row) => row.left).length;
  return (
    <div role="note" data-testid={`add-on-${addOn.key}-kept`} className="flex flex-col gap-2 text-xs text-fg">
      <p className="flex items-start gap-2">
        <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden="true" />
        <span>
          {t('studio:addOns.kept.count', 'Rows saved without this add-on’s answer: {count}. What it writes for them is missing until it answers.', { count })}{' '}
          {next === undefined ? null : t('studio:addOns.kept.next', 'Adminium asks again by itself, next at {time}.', { time: formatStamp(Date.parse(next), localeTag) ?? '' })}{' '}
          {left === 0 ? null : t('studio:addOns.kept.left', 'Left to you, because Adminium stopped asking: {left}.', { left })}
        </span>
      </p>
      <details>
        <summary className="cursor-pointer">{t('studio:addOns.kept.which', 'Which rows')}</summary>
        <ul className="mt-1 flex flex-col gap-1 ps-5 text-fg-muted">
          {rows.map((row, at) => (
            <li key={`${row.table} ${row.row ?? ''} ${row.phase} ${String(at)}`}>
              <strong className="text-fg">{row.row === undefined ? row.table : `${row.table} · ${row.row}`}</strong>
              {row.since === null ? '' : ` · ${formatStamp(Date.parse(row.since), localeTag) ?? ''}`} · {keptReason(row.reason)}
            </li>
          ))}
        </ul>
      </details>
      <div>
        <Button size="sm" variant="secondary" loading={ask.isPending} onClick={() => ask.mutate()}>
          {t('studio:addOns.kept.ask', 'Ask again now')}
        </Button>
      </div>
      {done}
      {ask.isError && (
        <p role="alert" className="text-danger">
          {t('studio:addOns.kept.failed', 'Asking again did not work. Try once more in a moment.')}
        </p>
      )}
    </div>
  );
}
