// SPDX-License-Identifier: MIT
/**
 * WHAT WAITS FOR AN ADD-ON'S ANSWER.
 *
 * Where an add-on allows it, a row is saved even when the add-on gives no
 * answer. Adminium asks again by itself; this says how many rows wait, why,
 * and when it asks next, and lets whoever keeps the add-ons ask now. A row
 * Adminium does not ask for any more is that person's to settle: worked out
 * after all, or closed as it is, because a count or their own typing has it
 * already. Nothing is shown while nothing waits, or to somebody who may not
 * ask.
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
  receipt: string;
  table: string;
  row?: string;
  phase: string;
  since: string | null;
  tries: number;
  next: string | null;
  left: boolean;
  closes: boolean;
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
    case 'switched-off-for-app':
      return t('studio:addOns.kept.switchedOff', 'The add-on is switched off for the app this row belongs to. Switch it on there and the row is worked out.');
    case 'not-connected':
      return t('studio:addOns.kept.notConnected', 'The add-on is not connected any more to the app this row belongs to. Connect it again and the row is worked out.');
    case 'rule-off':
      return t('studio:addOns.kept.ruleOff', 'The rule that hands this row over is switched off. Switch it on and the row is worked out.');
    case 'rule-invalid':
    case 'no-such-action':
      return t('studio:addOns.kept.ruleInvalid', 'The rule that hands this row over names something the add-on does not have. Update the app or the add-on, or change the rule.');
    case 'counted-since':
      return t('studio:addOns.kept.countedSince', 'A count was made after it, so Adminium does not work it out by itself.');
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
  /** One row, or all that are shown: worked out by name, or closed as they are. */
  const settle = useMutation({
    mutationFn: async ({ how, rows }: { how: 'work' | 'close'; rows: { ledger: string; receipt: string }[] }) => {
      const total = { how, done: 0, left: 0 };
      for (const { ledger } of mine) {
        const receipts = rows.filter((row) => row.ledger === ledger).map((row) => row.receipt);
        if (receipts.length === 0) continue;
        const at = `/api/v1/ledgers/${encodeURIComponent(addOn.key)}/${encodeURIComponent(ledger)}`;
        if (how === 'work') {
          let after: string | undefined;
          let answer: CaughtUp;
          do {
            answer = await api.post<CaughtUp>(`${at}/catch-up`, { connectionId, receipts, ...(after === undefined ? {} : { after }) });
            total.done += answer.planned;
            after = answer.next;
          } while (after !== undefined);
          total.left += answer.left;
        } else {
          const answer = await api.post<{ closed: number; left: number }>(`${at}/close`, { connectionId, receipts });
          total.done += answer.closed;
          total.left += answer.left;
        }
      }
      return total;
    },
    onMutate: () => ask.reset(),
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
  const told =
    settle.data !== undefined
      ? settle.data.how === 'close'
        ? t('studio:addOns.kept.closed', 'Closed: {closed}. Still waiting: {left}.', { closed: settle.data.done, left: settle.data.left })
        : t('studio:addOns.kept.done', 'Worked out: {planned}. Still waiting: {left}.', { planned: settle.data.done, left: settle.data.left })
      : ask.data === undefined
        ? null
        : t('studio:addOns.kept.done', 'Worked out: {planned}. Still waiting: {left}.', { planned: ask.data.planned, left: ask.data.left });
  const done = told === null ? null : (
    <p className="text-[12.5px] text-fg-muted" role="status">
      {told}
    </p>
  );
  if (mine.length === 0) return done;
  const rows = mine.flatMap((ledger) => ledger.rows.map((row) => ({ ...row, ledger: ledger.ledger })));
  const yours = rows.filter((row) => row.left);
  // One Adminium goes on asking for in vain may be settled now as well.
  const workable = rows.filter((row) => row.left || (row.closes && row.next !== null));
  const closable = rows.filter((row) => row.closes);
  const busy = ask.isPending || settle.isPending;
  const count = mine.reduce((sum, ledger) => sum + ledger.waiting, 0);
  const next = rows.map((row) => row.next).filter((at) => at !== null).sort()[0];
  const left = yours.length;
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
      {closable.length === 0 ? null : (
        <p>
          {t(
            'studio:addOns.kept.explain',
            'Look at each row left to you. If a count since then, or something you typed in, already has it in it, close it: nothing more is written for it. If not, have it worked out.',
          )}
        </p>
      )}
      <details open={closable.length > 0}>
        <summary className="cursor-pointer">{t('studio:addOns.kept.which', 'Which rows')}</summary>
        <ul className="mt-1 flex flex-col gap-1 ps-5 text-fg-muted">
          {rows.map((row) => {
            const name = row.row === undefined ? row.table : `${row.table} · ${row.row}`;
            return (
              <li key={`${row.ledger} ${row.receipt}`} className="flex flex-wrap items-center gap-2">
                <span>
                  <strong className="text-fg">{name}</strong>
                  {row.since === null ? '' : ` · ${formatStamp(Date.parse(row.since), localeTag) ?? ''}`} · {keptReason(row.reason)}
                </span>
                {workable.includes(row) && (
                  <Button size="sm" variant="secondary" disabled={busy} aria-label={`${t('studio:addOns.kept.work', 'Work it out')}: ${name}`} onClick={() => settle.mutate({ how: 'work', rows: [row] })}>
                    {t('studio:addOns.kept.work', 'Work it out')}
                  </Button>
                )}
                {row.closes && (
                  <Button size="sm" variant="secondary" disabled={busy} aria-label={`${t('studio:addOns.kept.close', 'Close it')}: ${name}`} onClick={() => settle.mutate({ how: 'close', rows: [row] })}>
                    {t('studio:addOns.kept.close', 'Close it')}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        {(workable.length > 1 || closable.length > 1) && (
          <div className="mt-2 flex flex-wrap gap-2">
            {workable.length > 1 && (
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => settle.mutate({ how: 'work', rows: workable })}>
                {t('studio:addOns.kept.workAll', 'Work out all shown')}
              </Button>
            )}
            {closable.length > 1 && (
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => settle.mutate({ how: 'close', rows: closable })}>
                {t('studio:addOns.kept.closeAll', 'Close all shown')}
              </Button>
            )}
          </div>
        )}
      </details>
      <div>
        <Button size="sm" variant="secondary" loading={ask.isPending} disabled={busy} onClick={() => (settle.reset(), ask.mutate())}>
          {t('studio:addOns.kept.ask', 'Ask again now')}
        </Button>
      </div>
      {done}
      {(ask.isError || settle.isError) && (
        <p role="alert" className="text-danger">
          {t('studio:addOns.kept.failed', 'Asking again did not work. Try once more in a moment.')}
        </p>
      )}
    </div>
  );
}
