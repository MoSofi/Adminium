// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A fill's card on the editor page of its language: not a modal, so the
 * words can be read as they arrive.
 *
 * - Running: "Filling <language> with AI · n of m words", who started it,
 *   the model and the cap; one bar with the words written and the batch in
 *   hand hatched; Written · Batch · Tokens spent · Reserved; Pause (after the
 *   batch in hand) and Cancel run. A paused run says "Paused" and why, and
 *   offers Resume; one that stopped at its cap may be given a higher one.
 * - Ended: "Filled n of m words · k need you", Approve the run, Undo the run,
 *   Written / Need you / Failed / Spent. Each word that needs a person shows
 *   the check it failed, with Suggest again (whose answer shows with Use and
 *   Write it) and Write it; the failed words, with "Try these n again".
 *
 * The run is asked again every two seconds while it goes, and no more once
 * it ends: the server announces its end once, in the bell.
 *
 * Undo names what it removes and what it skips (approved drafts and words a
 * person changed are theirs and stay), that the words become untranslated,
 * and that tokens are not given back; a run still going is stopped first.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, CircleAlert, CircleCheck, Pause, PenLine, Play, RefreshCw, Sparkles, Square, Undo2, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, Modal, ModalBody, ModalFooter, ModalHeader, cn } from '@adminium/ui';
import type { Namespace } from '@adminium/i18n';

import {
  approveDrafts,
  cancelRun,
  fetchRuns,
  pauseRun,
  putKey,
  putPackageWord,
  resumeRun,
  retryRun,
  suggestAgain,
  undoRun,
  type FillNeed,
  type FillRun,
} from '../../api/i18n.js';
import { resyncOverrides } from '../../i18n/setup.js';
import { t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { failedWhy, modelName, problemLine, usd, type FillGate } from './ai.js';
import { CARD, Chip, LINK, fmt, num, partTag, shortDate } from './atoms.js';

const POLL_MS = 2_000;
const CORE = 'workspace';

const going = (run: FillRun | undefined): boolean => run !== undefined && (run.status === 'queued' || run.status === 'running');
const live = (run: FillRun): boolean => run.status === 'queued' || run.status === 'running' || run.status === 'paused';

export const runsKey = (scope: string, install: string, tag: string) => ['i18n', 'runs', scope, install, tag] as const;

export function runsQuery(scope: string, install: string, tag: string, enabled: boolean) {
  return {
    queryKey: runsKey(scope, install, tag),
    queryFn: () => fetchRuns({ scope, install, locale: tag }),
    enabled,
    retry: false,
    refetchInterval: (query: { state: { data?: { items: FillRun[] } | undefined } }) => (going(query.state.data?.items[0]) ? POLL_MS : false),
  };
}

/** Whether a run still has something for a person on its card. */
function hasWork(run: FillRun): boolean {
  if (live(run)) return true;
  if (run.status === 'undone') return false;
  return run.drafts > 0 || run.failed.length > 0 || run.needYou.some((need) => !need.resolved);
}

/** `run-kv`: k 11.5/700, v mono 15/600, r10. */
function Kv({ k, children, testId }: { k: string; children: ReactNode; testId?: string }): ReactNode {
  return (
    <div className="flex flex-col gap-[3px] rounded-[10px] border border-border bg-surface-2 px-3 py-2.5" data-testid={testId}>
      <span className="text-[11.5px] font-bold text-fg-muted">{k}</span>
      <span className="font-mono text-[15px] font-semibold text-fg">{children}</span>
    </div>
  );
}

function started(run: FillRun): string {
  const name = run.startedBy?.name ?? null;
  const at = fmt().time(run.createdAt);
  const bits = [
    name === null ? t('studio:translations.run.startedAt', 'Started at {time}', { time: at }) : t('studio:translations.run.startedBy', 'Started by {name} at {time}', { name, time: at }),
    modelName(run.model, run.price),
    t('studio:translations.run.stopsAt', 'stops at {n} tokens', { n: num(run.capTokens) }),
  ];
  return bits.join(' · ');
}

function ranFor(run: FillRun): string {
  const minutes = Math.max(1, Math.round(((run.finishedAt ?? run.updatedAt) - run.createdAt) / 60_000));
  return [
    t('studio:translations.run.of', 'Run of {date}', { date: shortDate(run.createdAt) }),
    run.startedBy?.name ?? null,
    modelName(run.model, run.price),
    t('studio:translations.run.took', '{batches, plural, one {# batch} other {# batches}} in {minutes, plural, one {# minute} other {# minutes}}', { batches: run.batches, minutes }),
  ]
    .filter((bit): bit is string => bit !== null)
    .join(' · ');
}

/** Why a paused run is paused, and what goes on from here. */
function pausedLine(run: FillRun, language: string): string {
  switch (run.stopped) {
    case 'cap':
      return t('studio:translations.run.stoppedCap', 'It stopped at its cap of {n} tokens. Resume with a higher cap to go on.', { n: num(run.capTokens) });
    case 'allowance':
      return t('studio:translations.run.stoppedAllowance', 'It stopped: the server’s AI allowance ran out. Resume once there is more.');
    case 'room':
      return t('studio:translations.run.stoppedRoom', 'It stopped: the room for {language} edits ran out. Approve or delete words to make room, then resume.', { language });
    default:
      return t('studio:translations.run.paused', 'Paused after the batch in hand. Resume goes on where it stopped.');
  }
}

interface CardProps {
  scope: string;
  install: string;
  tag: string;
  languageName: string;
  packageName: string;
  gate: FillGate;
  /** "Write it": the editor shows that word. */
  onWrite: (key: string) => void;
}

export function RunCard(props: CardProps): ReactNode {
  const { scope, install, tag, languageName, gate } = props;
  const queryClient = useQueryClient();
  const toasts = useAppToasts();
  const runs = useQuery(runsQuery(scope, install, tag, gate.may));
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [capText, setCapText] = useState('');
  const run = runs.data?.items[0];

  // Words arrive as each batch ends: the editor and the package page are read again.
  const seen = useRef<string | null>(null);
  const mark = run === undefined ? null : `${run.id}:${run.written}:${run.status}`;
  useEffect(() => {
    if (mark === null) return;
    if (seen.current !== null && seen.current !== mark) void queryClient.invalidateQueries({ queryKey: ['i18n', 'packages', scope] });
    seen.current = mark;
  }, [mark, scope, queryClient]);

  const fail = (err: unknown) => toasts.push({ variant: 'error', title: t('studio:translations.failed', 'That didn’t work. Try again.'), description: err instanceof Error ? err.message : String(err) });
  const replace = (next: FillRun) => {
    queryClient.setQueryData<{ items: FillRun[] }>(runsKey(scope, install, tag), (old) => ({ items: (old?.items ?? []).map((one) => (one.id === next.id ? next : one)) }));
    void queryClient.invalidateQueries({ queryKey: runsKey(scope, install, tag) });
  };
  const act = useMutation({
    mutationFn: async (input: { kind: 'pause' | 'resume' | 'cancel' | 'retry'; id: string; cap?: number }) => {
      switch (input.kind) {
        case 'pause':
          return pauseRun(input.id);
        case 'resume':
          return resumeRun(input.id, input.cap);
        case 'cancel':
          return cancelRun(input.id);
        case 'retry':
          return retryRun(input.id);
      }
    },
    onSuccess: replace,
    onError: fail,
  });
  const approve = useMutation({
    mutationFn: (one: FillRun) => approveDrafts({ scope, install, locale: one.locale, runId: one.id }),
    onSuccess: async (result) => {
      toasts.push({ variant: 'success', title: t('studio:translations.approved', '{n, plural, one {# draft} other {# drafts}} approved', { n: result.approved }) });
      await queryClient.invalidateQueries({ queryKey: ['i18n'] });
    },
    onError: fail,
  });
  const suggest = useMutation({
    mutationFn: (input: { id: string; need: FillNeed }) =>
      suggestAgain(input.id, { part: input.need.part, key: input.need.key, rejected: input.need.suggestion?.text ?? input.need.text, reason: (input.need.suggestion?.problems ?? input.need.problems).join(' ') }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: runsKey(scope, install, tag) }),
    onError: fail,
  });
  const use = useMutation({
    mutationFn: async (input: { need: FillNeed; value: string; locale: string }) => {
      if (scope === CORE) await putKey({ locale: input.locale, namespace: input.need.part as Namespace, key: input.need.key, value: input.value });
      else await putPackageWord(scope, { install, locale: input.locale, part: input.need.part, key: input.need.key, value: input.value });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['i18n'] });
      if (scope === CORE) void resyncOverrides();
    },
    onError: fail,
  });

  if (run === undefined || dismissed === run.id || !hasWork(run)) return null;
  const busy = act.isPending;
  const paused = run.status === 'paused';
  const ended = !live(run);
  const needs = run.needYou.filter((need) => !need.resolved);
  const spent = run.spentIn + run.spentOut;

  if (!ended) {
    const handled = run.written + run.skipped + run.needYou.length + run.failed.length;
    const perBatch = run.batches > 0 ? handled / run.batches : Math.min(run.left, 40);
    const writtenPct = run.total === 0 ? 0 : (run.written / run.total) * 100;
    const reservedPct = run.status === 'running' && run.reservedTokens > 0 && run.total > 0 ? (Math.min(run.left, Math.max(1, Math.round(perBatch))) / run.total) * 100 : 0;
    const batchesAbout = run.batches + Math.ceil(run.left / Math.max(1, perBatch));
    const capNext = capText === '' ? Math.ceil((run.capTokens * 1.5) / 1000) * 1000 : Number(capText.replace(/\D/g, ''));
    return (
      <section className={cn(CARD, 'flex flex-col gap-3.5 px-5 py-[18px]')} aria-labelledby="fill-run-head" aria-live="polite" data-testid="fill-run" data-status={run.status}>
        <div className="flex flex-wrap items-start gap-3">
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-info-soft-solid text-info">
            <Sparkles className="size-5" />
          </span>
          <div className="flex min-w-[240px] flex-1 flex-col gap-1">
            <h2 id="fill-run-head" className="flex flex-wrap items-center gap-2 text-[15.5px] font-bold text-fg">
              {t('studio:translations.run.filling', 'Filling {language} with AI · {written} of {total, plural, one {# word} other {# words}}', { language: languageName, written: num(run.written), total: run.total })}
              {paused ? (
                <Chip tone="warn" icon={Pause} testId="fill-run-paused">
                  {t('studio:translations.run.pausedChip', 'Paused')}
                </Chip>
              ) : null}
            </h2>
            <p className="text-[12.5px] leading-[1.5] text-fg-muted">{started(run)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {paused ? (
              <Button variant="secondary" size="md" className="gap-[7px]" loading={busy && act.variables?.kind === 'resume'} disabled={busy} onClick={() => act.mutate({ kind: 'resume', id: run.id, ...(run.stopped === 'cap' && gate.mayChoose ? { cap: capNext } : {}) })} data-testid="fill-resume">
                <Play aria-hidden="true" className="size-[15px] rtl:-scale-x-100" />
                {t('studio:translations.run.resume', 'Resume')}
              </Button>
            ) : (
              <Button variant="secondary" size="md" className="gap-[7px]" loading={busy && act.variables?.kind === 'pause'} disabled={busy} onClick={() => act.mutate({ kind: 'pause', id: run.id })} data-testid="fill-pause">
                <Pause aria-hidden="true" className="size-[15px]" />
                {t('studio:translations.run.pause', 'Pause')}
              </Button>
            )}
            <Button variant="destructiveSoft" size="md" className="gap-[7px]" loading={busy && act.variables?.kind === 'cancel'} disabled={busy} onClick={() => act.mutate({ kind: 'cancel', id: run.id })} data-testid="fill-cancel">
              <Square aria-hidden="true" className="size-[15px]" />
              {t('studio:translations.run.cancel', 'Cancel run')}
            </Button>
            <button type="button" className={LINK} onClick={() => setUndoing(true)} data-testid="fill-undo-open">
              <Undo2 aria-hidden="true" className="size-[13px]" />
              {t('studio:translations.run.undo', 'Undo the run')}
            </button>
          </div>
        </div>
        <div
          role="progressbar"
          aria-label={t('studio:translations.run.progress', 'Words written')}
          aria-valuemin={0}
          aria-valuemax={run.total}
          aria-valuenow={run.written}
          className="flex h-2.5 overflow-hidden rounded-full bg-surface-3"
        >
          <i className="block w-[var(--done)] bg-accent" style={{ '--done': `${writtenPct}%` }} />
          <b className="block w-[var(--held)] bg-[repeating-linear-gradient(135deg,var(--color-accent)_0_3px,transparent_3px_6px)] opacity-55" style={{ '--held': `${reservedPct}%` }} data-testid="fill-run-reserved" />
        </div>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          <Kv k={t('studio:translations.run.written', 'Written')} testId="fill-run-written">{`${num(run.written)} / ${num(run.total)}`}</Kv>
          <Kv k={t('studio:translations.run.batch', 'Batch')}>
            {t('studio:translations.run.batchOf', '{n} of about {m}', { n: num(Math.min(batchesAbout, run.batches + (run.status === 'running' ? 1 : 0))), m: num(batchesAbout) })}
          </Kv>
          <Kv k={t('studio:translations.run.spent', 'Tokens spent')}>{num(spent)}</Kv>
          <Kv k={t('studio:translations.run.reserved', 'Reserved for this batch')}>{num(run.reservedTokens)}</Kv>
        </div>
        {paused ? (
          <div className="flex flex-wrap items-center gap-3 text-[12.5px] leading-[1.5] text-fg" data-testid="fill-run-why">
            <span className="min-w-[240px] flex-1">{pausedLine(run, languageName)}</span>
            {run.stopped === 'cap' && gate.mayChoose ? (
              <label className="flex items-center gap-2 text-[12.5px] font-bold">
                {t('studio:translations.run.newCap', 'New cap')}
                <input
                  inputMode="numeric"
                  value={capText === '' ? String(capNext) : capText}
                  onChange={(event) => setCapText(event.target.value)}
                  className="min-h-[34px] w-[110px] rounded-[9px] border border-border-strong bg-surface px-2.5 font-mono text-[12.5px] font-medium outline-none focus:border-accent"
                  data-testid="fill-run-cap"
                />
              </label>
            ) : null}
          </div>
        ) : (
          <p className="text-[12px] leading-[1.5] text-fg-muted">
            {run.waitUntil !== null && run.waitUntil > Date.now()
              ? `${t('studio:translations.run.waiting', 'The provider asked to wait: the next batch starts at {time}.', { time: fmt().time(run.waitUntil) })} `
              : null}
            {t('studio:translations.run.help', 'Each batch shows up in the editor as it finishes, marked AI draft. You can leave this page; Pause stops after the batch in hand.')}
          </p>
        )}
        {undoing ? <UndoRunDialog run={run} languageName={languageName} packageName={props.packageName} onClose={() => setUndoing(false)} /> : null}
      </section>
    );
  }

  const title =
    run.status === 'cancelled'
      ? t('studio:translations.run.cancelled', 'Cancelled after {written} of {total, plural, one {# word} other {# words}}', { written: num(run.written), total: run.total })
      : run.status === 'failed'
        ? t('studio:translations.run.failedTitle', 'The run failed after {written} of {total, plural, one {# word} other {# words}}', { written: num(run.written), total: run.total })
        : needs.length > 0
          ? t('studio:translations.run.doneNeeds', 'Filled {written} of {total, plural, one {# word} other {# words}} · {needs, plural, one {# word needs} other {# words need}} you', { written: num(run.written), total: run.total, needs: needs.length })
          : t('studio:translations.run.done', 'Filled {written} of {total, plural, one {# word} other {# words}}', { written: num(run.written), total: run.total });
  const ok = run.status === 'done';
  return (
    <section className={cn(CARD, 'flex flex-col')} aria-labelledby="fill-run-head" data-testid="fill-run" data-status={run.status}>
      <div className="flex flex-col gap-3.5 px-5 py-[18px]">
        <div className="flex flex-wrap items-start gap-3">
          <span aria-hidden="true" className={cn('grid size-10 shrink-0 place-items-center rounded-[12px]', ok ? 'bg-pos-soft-solid text-pos' : 'bg-warn-soft-solid text-warn')}>
            {ok ? <CircleCheck className="size-5" /> : <CircleAlert className="size-5" />}
          </span>
          <div className="flex min-w-[240px] flex-1 flex-col gap-1">
            <h2 id="fill-run-head" className="text-[15.5px] font-bold text-fg" data-testid="fill-run-title">
              {title}
            </h2>
            <p className="text-[12.5px] leading-[1.5] text-fg-muted">{ranFor(run)}</p>
            {run.error === null ? null : (
              <p role="alert" className="text-[12.5px] font-semibold leading-[1.5] text-danger">
                {run.error}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="md" className="gap-[7px]" disabled={run.drafts === 0 || approve.isPending} loading={approve.isPending} onClick={() => approve.mutate(run)} data-testid="fill-approve-run">
              <CheckCheck aria-hidden="true" className="size-[15px]" />
              {t('studio:translations.run.approve', 'Approve the run · {n}', { n: num(run.drafts) })}
            </Button>
            <Button variant="secondary" size="md" className="gap-[7px]" onClick={() => setUndoing(true)} data-testid="fill-undo-open">
              <Undo2 aria-hidden="true" className="size-[15px]" />
              {t('studio:translations.run.undo', 'Undo the run')}
            </Button>
            <Button variant="ghost" size="md" className="w-[34px] px-0" aria-label={t('studio:translations.run.dismiss', 'Hide this card')} onClick={() => setDismissed(run.id)}>
              <X aria-hidden="true" className="size-4" />
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          <Kv k={t('studio:translations.run.writtenDraft', 'Written as AI draft')} testId="fill-run-written">
            {num(run.written)}
          </Kv>
          <Kv k={t('studio:translations.run.needYou', 'Need you')} testId="fill-run-needs">
            <span className={needs.length > 0 ? 'text-warn' : ''}>{num(needs.length)}</span>
          </Kv>
          <Kv k={t('studio:translations.run.failed', 'Failed')} testId="fill-run-failed">
            <span className={run.failed.length > 0 ? 'text-danger' : ''}>{num(run.failed.length)}</span>
          </Kv>
          <Kv k={t('studio:translations.run.spentShort', 'Spent')} testId="fill-run-spent">
            {num(spent)}
            {run.price === null ? null : <span className="ms-1.5 text-[12px] text-fg-muted">{`≈ ${usd(run.price.usd)}`}</span>}
          </Kv>
        </div>
      </div>

      {needs.length === 0 ? null : (
        <div className="border-t border-border" data-testid="fill-needs">
          <div className="flex flex-col gap-1 px-5 pb-1.5 pt-3.5">
            <h3 className="text-[14.5px] font-bold text-fg">{t('studio:translations.run.needsTitle', '{n, plural, one {# word needs} other {# words need}} you', { n: needs.length })}</h3>
            <p className="text-[12.5px] leading-[1.5] text-fg-muted">
              {t('studio:translations.run.needsHelp', 'The AI’s text failed a check after one repair, so it wasn’t written. Suggest again sends the rejected text with the reason.')}
            </p>
          </div>
          <ul>
            {needs.map((need) => {
              const shown = need.suggestion;
              const problems = (shown?.problems ?? need.problems).map(problemLine);
              const asking = suggest.isPending && suggest.variables?.need.key === need.key && suggest.variables.need.part === need.part;
              return (
                <li key={`${need.part}\u0000${need.key}`} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_200px] items-start gap-3.5 border-t border-border px-5 py-3" data-need={need.key}>
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="flex items-center gap-1.5">
                      <span className="text-[10.5px] font-bold uppercase tracking-[0.04em] text-fg-subtle">{partTag(need.part)}</span>
                      <code lang="en" dir="ltr" className="truncate font-mono text-[11px] font-medium text-fg-subtle">
                        {need.key}
                      </code>
                    </span>
                    <span lang="en" dir="ltr" className="text-[13.5px] font-semibold leading-[1.45] text-fg">
                      {need.english}
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-col gap-1.5">
                    {shown === null ? null : (
                      <span className="text-[10.5px] font-bold uppercase tracking-[0.04em] text-info">{t('studio:translations.run.suggested', 'Suggested again')}</span>
                    )}
                    <span lang={tag} dir="auto" className="text-[13.5px] font-bold leading-[1.45] text-fg" data-testid="fill-need-text">
                      {shown?.text ?? need.text}
                    </span>
                    {problems.map((one, index) => (
                      <p key={index} className="flex items-start gap-1.5 text-[12px] font-semibold leading-[1.45] text-warn">
                        <one.icon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
                        <span>{one.text}</span>
                      </p>
                    ))}
                  </div>
                  <div className="flex flex-col items-start gap-0.5">
                    {shown === null ? null : (
                      <button type="button" className={LINK} disabled={use.isPending} onClick={() => use.mutate({ need, value: shown.text, locale: run.locale })} data-testid="fill-need-use">
                        <CircleCheck aria-hidden="true" className="size-[13px]" />
                        {t('studio:translations.run.use', 'Use')}
                      </button>
                    )}
                    <button type="button" className={LINK} disabled={asking} onClick={() => suggest.mutate({ id: run.id, need })} data-testid="fill-need-suggest">
                      <RefreshCw aria-hidden="true" className={cn('size-[13px]', asking ? 'animate-spin motion-reduce:animate-none' : '')} />
                      {t('studio:translations.run.suggest', 'Suggest again')}
                    </button>
                    <button type="button" className={LINK} onClick={() => props.onWrite(need.key)} data-testid="fill-need-write">
                      <PenLine aria-hidden="true" className="size-[13px]" />
                      {t('studio:translations.run.write', 'Write it')}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {run.failed.length === 0 ? null : (
        <div className="border-t border-border" data-testid="fill-failed">
          <div className="flex flex-wrap items-start gap-3 px-5 pb-1.5 pt-3.5">
            <div className="flex min-w-[240px] flex-1 flex-col gap-1">
              <h3 className="text-[14.5px] font-bold text-fg">{t('studio:translations.run.failedTitleN', '{n, plural, one {# word} other {# words}} failed', { n: run.failed.length })}</h3>
              <p className="text-[12.5px] leading-[1.5] text-fg-muted">
                {t('studio:translations.run.failedHelp', 'Nothing was written for them, and nothing was charged twice.')}
              </p>
            </div>
            <Button variant="secondary" size="md" className="gap-[7px]" loading={busy && act.variables?.kind === 'retry'} disabled={busy} onClick={() => act.mutate({ kind: 'retry', id: run.id })} data-testid="fill-retry">
              <RefreshCw aria-hidden="true" className="size-[15px]" />
              {t('studio:translations.run.retry', 'Try {n, plural, one {this one} other {these #}} again', { n: run.failed.length })}
            </Button>
          </div>
          <ul className="flex flex-col gap-1.5 px-5 pb-4 pt-1">
            {run.failed.map((one) => (
              <li key={`${one.part}\u0000${one.key}`} className="flex flex-wrap items-baseline gap-x-2.5 text-[12.5px]">
                <code lang="en" dir="ltr" className="font-mono text-[11.5px] font-medium text-fg-subtle">
                  {one.key}
                </code>
                <span className="font-semibold text-fg">{failedWhy(one.why)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {undoing ? <UndoRunDialog run={run} languageName={languageName} packageName={props.packageName} onClose={() => setUndoing(false)} /> : null}
    </section>
  );
}

/** "Undo the run of <date>?": what it removes, what it skips, what follows. */
export function UndoRunDialog({ run, languageName, packageName, onClose }: { run: FillRun; languageName: string; packageName: string; onClose: () => void }): ReactNode {
  const queryClient = useQueryClient();
  const toasts = useAppToasts();
  const undo = useMutation({
    mutationFn: () => undoRun(run.id),
    onSuccess: async (result) => {
      const undone = result.undone;
      toasts.push({
        variant: 'success',
        title: t('studio:translations.undo.done', '{n, plural, one {# AI draft} other {# AI drafts}} removed', { n: undone?.removed ?? 0 }),
        description: t('studio:translations.undo.kept', 'Kept: {approved, plural, one {# approved draft} other {# approved drafts}} and {person, plural, one {# word} other {# words}} a person changed.', {
          approved: undone?.approvedKept ?? 0,
          person: undone?.personKept ?? 0,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['i18n'] });
      onClose();
    },
  });
  const removes = run.drafts;
  const skips = Math.max(0, run.written - run.drafts);
  const still = live(run);
  const term = 'text-[12.5px] font-bold text-fg-muted';
  return (
    <Modal open onOpenChange={(open) => (open || undo.isPending ? undefined : onClose())} size="md" className="leading-[normal]">
      <ModalHeader
        icon={<Undo2 />}
        tone="danger"
        title={t('studio:translations.undo.title', 'Undo the run of {date}?', { date: shortDate(run.createdAt) })}
        subtitle={[packageName, languageName, modelName(run.model, run.price), t('studio:translations.undo.written', '{n, plural, one {# word} other {# words}} written', { n: run.written })].join(' · ')}
        closeLabel={t('studio:translations.cancel', 'Cancel')}
      />
      <ModalBody className="flex flex-col gap-3.5 text-[13px] leading-[1.55] text-fg" data-testid="fill-undo-dialog">
        <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2.5">
          {still ? (
            <>
              <dt className={term}>{t('studio:translations.undo.first', 'First')}</dt>
              <dd className="font-semibold" data-testid="fill-undo-stops">
                {t('studio:translations.undo.stops', 'Stops the run first: the batch in hand is not written')}
              </dd>
            </>
          ) : null}
          <dt className={term}>{t('studio:translations.undo.removes', 'Removes')}</dt>
          <dd className="font-semibold" data-testid="fill-undo-removes">
            {t('studio:translations.undo.removesN', '{n, plural, one {# AI draft} other {# AI drafts}} this run wrote', { n: removes })}
          </dd>
          <dt className={term}>{t('studio:translations.undo.skips', 'Skips')}</dt>
          <dd className="font-semibold" data-testid="fill-undo-skips">
            {t('studio:translations.undo.skipsN', '{n, plural, one {# word} other {# words}}', { n: skips })}
            <span className="font-semibold text-fg-muted">{` · ${t('studio:translations.undo.skipsWhy', 'approved since, or changed by a person after the run: they are theirs now')}`}</span>
          </dd>
          <dt className={term}>{t('studio:translations.undo.then', 'Then')}</dt>
          <dd className="font-semibold">{t('studio:translations.undo.thenN', 'Those {n, plural, one {# word is} other {# words are}} untranslated again; customers see the English', { n: removes })}</dd>
        </dl>
        <p>{t('studio:translations.undo.tokens', 'The {n} tokens the run spent are not given back. To try again, start a new fill.', { n: num(run.spentIn + run.spentOut) })}</p>
        {undo.isError ? (
          <p role="alert" className="text-[12.5px] font-semibold text-danger">
            {undo.error instanceof Error ? undo.error.message : t('studio:translations.failed', 'That didn’t work. Try again.')}
          </p>
        ) : null}
      </ModalBody>
      <ModalFooter className="flex flex-wrap items-center justify-end gap-2.5">
        <Button variant="secondary" disabled={undo.isPending} onClick={onClose}>
          {t('studio:translations.undo.keep', 'Keep the drafts')}
        </Button>
        <Button variant="destructive" className="gap-[7px]" loading={undo.isPending} onClick={() => undo.mutate()} data-testid="fill-undo-run">
          <Undo2 aria-hidden="true" className="size-[15px]" />
          {t('studio:translations.undo.run', 'Undo the run · {n, plural, one {# word} other {# words}}', { n: removes })}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
