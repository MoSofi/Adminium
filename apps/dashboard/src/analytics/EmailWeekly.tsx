// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A board's Share › "Email this weekly": the day and time (Monday 08:00 in the business's zone unless changed), the
 * period it covers (the 7 or 30 days before the send, or the month before: what each figure that follows the board's
 * period is read over; a figure with a window of its own keeps it), and staff recipients. Each person's row says what they will get under their own access — all the
 * figures, some (and why the rest are left out), none, or that they cannot open the board — worked out by the server
 * before anything is saved; one row at a time is previewed as their email. Saved, it is listed in Scheduled reports.
 */
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { CircleCheck, Eye, EyeOff, Hexagon, Lock, Mail, Send, UserX, X } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Button, FormDialog, FormDialogBody, FormDialogFooter, FormDialogHeader, Input, Select, Spinner, cn } from '@adminium/ui';

import { ApiError } from '../app/api.js';
import { bootstrapQuery } from '../app/bootstrap.js';
import { getI18nInstance, t } from '../i18n/t.js';
import { boardEmailPreviewQuery, peopleNamedQuery, startBoardEmail, type BoardEmailPeriod, type BoardEmailPreview } from './api.js';

export interface EmailWeeklyProps {
  board: { pageId: string; title: string };
  onClose: () => void;
  /** Who it starts with besides the person setting it up (a story shows a filled one). */
  also?: { id: string; name: string }[];
}

type Row = BoardEmailPreview['recipients'][number];

const CONTROL = 'h-[34px] rounded-[8px] text-[13px]';
/** A Sunday, so day n of the week is this plus n days. */
const A_SUNDAY = Date.UTC(2024, 0, 7, 12);

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter((part) => part !== '');
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase();
}

/** What one person will get, in a line. */
function stateLine(row: Row, name: string, total: number): { icon: ReactNode; text: string; tone: string } {
  const who = firstName(name);
  switch (row.state) {
    case 'all':
      return { icon: <CircleCheck aria-hidden="true" />, text: t('analytics.email.all', 'Sees all {count} figures', { count: total }), tone: 'text-pos' };
    case 'some':
      return {
        icon: <EyeOff aria-hidden="true" />,
        text: t('analytics.email.some', '{name} will see {shown} of {count} figures — {left} need tables {name} can’t read', { name: who, shown: row.shown.length, count: total, left: row.leftOut.length }),
        tone: 'text-warn',
      };
    case 'none':
      return { icon: <EyeOff aria-hidden="true" />, text: t('analytics.email.none', '{name} can’t read any of the {count} figures: not sent', { name: who, count: total }), tone: 'text-danger' };
    case 'no-board':
      return { icon: <Lock aria-hidden="true" />, text: t('analytics.email.noBoard', '{name} can’t open this board', { name: who }), tone: 'text-danger' };
    default:
      return { icon: <UserX aria-hidden="true" />, text: t('analytics.email.gone', '{name} has no active account: not sent', { name: who }), tone: 'text-fg-muted' };
  }
}

export default function EmailWeekly({ board, onClose, also = [] }: EmailWeeklyProps): ReactNode {
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  const queryClient = useQueryClient();
  const lang = getI18nInstance()?.language ?? 'en-US';
  const me = { id: bootstrap.user.id, name: bootstrap.user.name ?? bootstrap.user.email };
  const [day, setDay] = useState(1);
  const [time, setTime] = useState('08:00');
  const [period, setPeriod] = useState<BoardEmailPeriod>('7-days-before');
  const [people, setPeople] = useState<{ id: string; name: string }[]>(() => [me, ...also]);
  const [q, setQ] = useState('');
  const [previewed, setPreviewed] = useState<string | null>(null);
  const recipients = people.map((person) => person.id);
  // The rows stay while another period or person is read, rather than blinking out.
  const preview = useQuery({ ...boardEmailPreviewQuery(board.pageId, recipients, period), placeholderData: (before) => before });
  const found = useQuery({ ...peopleNamedQuery(q.trim()), enabled: q.trim() !== '' });
  const save = useMutation({
    mutationFn: () => startBoardEmail({ pageId: board.pageId, name: t('analytics.email.reportName', 'Board · {board}', { board: board.title }).slice(0, 120), recipients, dayOfWeek: day, time, period }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['scheduled-reports'] });
      onClose();
    },
  });
  const timeOk = /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  const reachable = (preview.data?.recipients ?? []).some((row) => row.state === 'all' || row.state === 'some');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (timeOk && reachable) save.mutate();
  };
  const weekday = new Intl.DateTimeFormat(lang, { weekday: 'long', timeZone: 'UTC' });
  const total = preview.data?.figures.length ?? 0;
  const nameOf = (id: string) => people.find((person) => person.id === id)?.name ?? id;
  const rows = preview.data?.recipients ?? [];
  const shownRow = rows.find((row) => row.userId === previewed) ?? rows.find((row) => row.state === 'some') ?? rows.find((row) => row.state === 'all') ?? null;
  const refused = preview.error instanceof ApiError && preview.error.status === 403;

  return (
    <FormDialog open width={980} onOpenChange={(open) => (open || save.isPending ? undefined : onClose())}>
      <form onSubmit={submit} data-testid="email-weekly" className="leading-[normal]">
        <FormDialogHeader
          icon={<Mail />}
          title={t('analytics.email.title', 'Email this weekly')}
          subtitle={t('analytics.email.from', '{board} · from Share', { board: board.title })}
          closeLabel={t('common.close', 'Close')}
        />
        <FormDialogBody className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-3.5">
            <div className="flex flex-wrap gap-3">
              <label className="flex flex-col gap-1 text-[12.5px] font-bold text-fg-muted">
                <span>{t('analytics.email.every', 'Every')}</span>
                <Select className={CONTROL} value={String(day)} onChange={(event) => setDay(Number(event.target.value))}>
                  {[1, 2, 3, 4, 5, 6, 0].map((n) => (
                    <option key={n} value={n}>
                      {weekday.format(new Date(A_SUNDAY + n * 86_400_000))}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="flex flex-col gap-1 text-[12.5px] font-bold text-fg-muted">
                <span>{t('analytics.email.at', 'At')}</span>
                <Input className={`${CONTROL} w-[96px] font-mono`} value={time} onChange={(event) => setTime(event.target.value)} aria-invalid={!timeOk} inputMode="numeric" />
              </label>
            </div>
            <label className="flex flex-col gap-1 text-[12.5px] font-bold text-fg-muted">
              <span>{t('analytics.email.period', 'Period in the email')}</span>
              <Select className={CONTROL} value={period} onChange={(event) => setPeriod(event.target.value as BoardEmailPeriod)}>
                <option value="7-days-before">{t('analytics.email.sevenDays', 'The 7 days before')}</option>
                <option value="30-days-before">{t('analytics.email.thirtyDays', 'The 30 days before')}</option>
                <option value="month-before">{t('analytics.email.monthBefore', 'The month before')}</option>
              </Select>
            </label>
            <div className="flex flex-col gap-1.5">
              <span id="email-weekly-people" className="text-[12.5px] font-bold text-fg-muted">
                {t('analytics.email.recipients', 'Recipients · staff with an account only')}
              </span>
              <div className="flex flex-wrap items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2 py-1.5" aria-labelledby="email-weekly-people" role="group">
                {people.map((person) => (
                  <span key={person.id} className="inline-flex items-center gap-1 rounded-full bg-surface-2 py-0.5 ps-2.5 pe-1 text-[12.5px] font-semibold text-fg">
                    {person.name}
                    <button
                      type="button"
                      aria-label={t('analytics.email.remove', 'Remove {name}', { name: person.name })}
                      onClick={() => setPeople(people.filter((one) => one.id !== person.id))}
                      className="grid size-5 place-items-center rounded-full text-fg-muted hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <X aria-hidden="true" className="size-3" />
                    </button>
                  </span>
                ))}
                <input
                  aria-label={t('analytics.email.add', 'Add a person')}
                  placeholder={t('analytics.email.addPlaceholder', 'Add a person…')}
                  value={q}
                  onChange={(event) => setQ(event.target.value)}
                  className="min-w-[120px] flex-1 bg-transparent px-1 py-1 text-[13px] text-fg outline-none placeholder:text-fg-subtle"
                />
              </div>
              {q.trim() !== '' ? (
                <ul aria-label={t('analytics.email.matches', 'People found')} className="flex flex-col rounded-[8px] border border-border bg-surface p-1">
                  {(found.data ?? [])
                    .filter((person) => !person.sample && !recipients.includes(person.id))
                    .map((person) => (
                      <li key={person.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setPeople([...people, { id: person.id, name: person.name }]);
                            setQ('');
                          }}
                          className="w-full rounded-[6px] px-2 py-1.5 text-start text-[13px] text-fg hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent"
                        >
                          {person.name}
                        </button>
                      </li>
                    ))}
                </ul>
              ) : null}
            </div>
            {refused ? (
              <p role="alert" className="rounded-[10px] bg-surface-2 px-3 py-2.5 text-[12.5px] text-fg-muted">
                {t('analytics.email.mayNot', 'Only someone who manages Scheduled reports can start a board email.')}
              </p>
            ) : (
              <ul className="flex flex-col gap-1" aria-live="polite" data-part="email-people">
                {preview.isFetching && rows.length === 0 ? (
                  <li className="flex justify-center p-3">
                    <Spinner size="sm" />
                  </li>
                ) : null}
                {rows.map((row) => {
                  const name = row.name ?? nameOf(row.userId);
                  const line = stateLine(row, name, total);
                  return (
                    <li key={row.userId} className="flex items-center gap-2.5 rounded-[10px] px-2 py-2" data-recipient={row.userId}>
                      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-[11px] font-bold text-fg-muted">
                        {initials(name)}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <b className="truncate text-[13px] text-fg">{name}</b>
                        <span className={cn('flex items-center gap-1 text-[12px] [&_svg]:size-3.5 [&_svg]:shrink-0', line.tone)}>
                          {line.icon}
                          <span className="min-w-0">{line.text}</span>
                        </span>
                      </span>
                      {row.state === 'no-board' ? (
                        <Button asChild size="sm" variant="secondary">
                          <Link to={'/settings/roles' as never}>{t('analytics.email.shareWith', 'Share the board with {name}', { name: firstName(name) })}</Link>
                        </Button>
                      ) : row.state === 'some' || row.state === 'all' ? (
                        <Button type="button" size="sm" variant="secondary" aria-pressed={shownRow?.userId === row.userId} onClick={() => setPreviewed(row.userId)}>
                          {t('analytics.email.preview', 'Preview')}
                        </Button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="text-[12px] text-fg-muted">
              {t('analytics.email.note', 'Each person gets the figures their own access allows, worked out again at every send. Someone who loses access is skipped, and you are told in the run log.')}
            </p>
          </div>
          {shownRow === null || preview.data === undefined ? null : (
            <EmailPreview board={board.title} preview={preview.data} row={shownRow} name={nameOf(shownRow.userId)} />
          )}
          {save.isError ? (
            <p role="alert" className="text-[12.5px] font-semibold text-danger md:col-span-2">
              {t('analytics.email.failed', 'The email could not be started. Try again.')}
            </p>
          ) : null}
        </FormDialogBody>
        <FormDialogFooter footnote={t('analytics.email.listed', 'Shows in Scheduled reports as “Board · {board}”.', { board: board.title })}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={save.isPending}>
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button type="submit" className="gap-[7px]" disabled={!timeOk || !reachable || save.isPending}>
            {save.isPending ? <Spinner size="sm" /> : <Send aria-hidden="true" className="size-4 rtl:-scale-x-100" />}
            {t('analytics.email.start', 'Start sending')}
          </Button>
        </FormDialogFooter>
      </form>
    </FormDialog>
  );
}

/** One person's email as it will read: their cards, the period, and what is left out for them. */
function EmailPreview({ board, preview, row, name }: { board: string; preview: BoardEmailPreview; row: Row; name: string }): ReactNode {
  const lang = getI18nInstance()?.language ?? 'en-US';
  const titleOf = (id: string) => preview.figures.find((figure) => figure.id === id)?.title ?? id;
  // The days the server would read, were it sent now.
  const range = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', timeZone: 'UTC' }).formatRange(
    new Date(`${preview.days.from}T00:00:00Z`),
    new Date(`${preview.days.to}T00:00:00Z`),
  );
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const pct = new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 0, signDisplay: 'exceptZero' });
  const who = row.name ?? name;
  return (
    <section aria-label={t('analytics.email.previewAs', 'Preview as {name}', { name: who })} className="flex min-w-0 flex-col gap-2 rounded-[12px] bg-surface-2 p-3" data-part="email-preview">
      <div className="flex items-center gap-1.5 text-[12px] font-bold text-fg-muted">
        <Eye aria-hidden="true" className="size-3.5" />
        {t('analytics.email.previewAs', 'Preview as {name}', { name: who })}
      </div>
      <div className="flex flex-col gap-3 rounded-[10px] border border-border bg-surface p-4">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="grid size-7 place-items-center rounded-[8px] bg-accent-soft text-accent">
            <Hexagon className="size-4" />
          </span>
          <b className="text-[14px] text-fg">{board}</b>
          <span className="ms-auto text-[12px] text-fg-muted">{range}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {row.shown.map((id) => {
            const value = row.values?.[id];
            return (
              <div key={id} className="flex flex-col gap-0.5 rounded-[8px] border border-border p-2.5">
                <small className="truncate text-[11.5px] text-fg-muted">{titleOf(id)}</small>
                <b className="font-mono text-[17px] text-fg">{value?.value === null || value === undefined ? '—' : number.format(value.value)}</b>
                {value?.deltaPct === null || value?.deltaPct === undefined ? null : (
                  <span className={cn('text-[11.5px] font-semibold', value.deltaPct < 0 ? 'text-danger' : 'text-pos')}>{pct.format(value.deltaPct)}</span>
                )}
              </div>
            );
          })}
        </div>
        {row.values === undefined ? (
          <p className="text-[11.5px] text-fg-muted">{t('analytics.email.theirFigures', 'Their figures are read under their own access when it is sent.')}</p>
        ) : null}
        {row.leftOut.length === 0 ? null : (
          <p className="flex items-start gap-1.5 text-[12px] text-fg-muted">
            <EyeOff aria-hidden="true" className="mt-px size-3.5 shrink-0" />
            <span>{t('analytics.email.leftOut', 'Left out for you: {list}. They need tables you can’t read.', { list: row.leftOut.map(titleOf).join(', ') })}</span>
          </p>
        )}
        <span className="self-start rounded-[8px] bg-accent px-3 py-1.5 text-[12.5px] font-bold text-accent-fg">{t('analytics.email.openBoard', 'Open board')}</span>
      </div>
    </section>
  );
}
