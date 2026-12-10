// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "What is counted" (comp `Tracking and Asking.dc.html`, frames 2, 7, 9 and 13a): every measure in six plain-word
 * groups, each row its switch, how a visitor is asked, how long it is kept, and since when it counts.
 *
 *  - A row says what is true of it: the small script it loads, the country table's credit and month, "Lowered by …
 *    on …" (from the audit log, through the server), "On at n places" while the server has it off, and the line that
 *    visitors in the EU, the EEA, the UK and Switzerland are still asked first wherever it is lowered. A signed-in
 *    customer's activity always asks first: its asking is locked.
 *  - READ-ONLY (`readOnly`, frame 9): the same list with no controls, under one line: "You can see what is
 *    counted. Ask the people who look after privacy to change this." Analytics › Visitors mounts it this way for a
 *    holder of "Analytics: view" alone ({@link WhatIsCountedReadOnly}).
 *
 * The component holds no state of its own: Tracking passes the draft and takes each change; Save and Cancel are the
 * caller's. A lowering is confirmed by a typed sentence the server asks for on Save.
 */
import { useQuery } from '@tanstack/react-query';
import {
  Code,
  Cookie,
  Earth,
  Eye,
  History,
  Lock,
  MapPin,
  MonitorSmartphone,
  ShieldCheck,
  Signpost,
  TriangleAlert,
  UserRoundCheck,
  type LucideIcon,
} from 'lucide-react';
import { Suspense, useId, type ReactNode } from 'react';
import { Alert, Button, Select, Skeleton, Switch, cn } from '@adminium/ui';

import { t } from '../i18n/t.js';
import {
  ASKINGS,
  MEASURE_GROUPS,
  monthsOffered,
  needsScript,
  onAnywhere,
  placesOnOwn,
  trackingQuery,
  type AnalyticsTracking,
  type Asking,
  type KeepingMonths,
  type MeasureGroupKey,
  type MeasureId,
  type TrackingState,
} from './trackingApi.js';
import { useTrackingMessages } from './trackingMessages.js';
import { ASKING_WORDS, GROUP_WORDS, MEASURE_WORDS, locale, monthName, shortDay } from './trackingWords.js';

const GROUP_ICONS: Readonly<Record<MeasureGroupKey, LucideIcon>> = {
  visits: Eye,
  from: Signpost,
  devices: MonitorSmartphone,
  script: Code,
  remember: Cookie,
  customer: UserRoundCheck,
};

/** The comp's small button: 34 high, 12.5 bold. */
export const SM = 'h-[34px] rounded-[9px] px-[11px] text-[12.5px] font-bold';

/** The comp's four columns: measure, asking, keeping, since. One column under 900 px. */
const GRID = 'grid grid-cols-[minmax(0,1fr)_250px_140px_104px] items-start gap-3.5 px-5 max-[900px]:grid-cols-1 max-[900px]:gap-2';

/** Whether a country table built in `month` is more than 12 months old at `now`. */
export function tableIsOld(month: string, now: number): boolean {
  const [year, number] = month.split('-').map(Number);
  if (year === undefined || number === undefined) return false;
  const at = new Date(now);
  return (at.getUTCFullYear() - year) * 12 + (at.getUTCMonth() + 1 - number) > 12;
}

export interface WhatIsCountedProps {
  /** The server's answer: lowerings with who confirmed them, the country table. */
  state: TrackingState;
  /** What the switches show: Tracking's draft, or the setting as stored when read-only. */
  tracking: AnalyticsTracking;
  /** No controls (frame 9). */
  readOnly?: boolean | undefined;
  onChange?: ((next: AnalyticsTracking) => void) | undefined;
  /** The footer's buttons; drawn while editable. */
  onSave?: (() => void) | undefined;
  onCancel?: (() => void) | undefined;
  dirty?: boolean | undefined;
  busy?: boolean | undefined;
  /** "On at n places": opens Places. */
  onOpenPlaces?: (() => void) | undefined;
  /** "Lowered by …": opens the audit log, for a reader of it. */
  onOpenAudit?: (() => void) | undefined;
  now?: number | undefined;
}

export function WhatIsCounted(props: WhatIsCountedProps): ReactNode {
  const { state, tracking } = props;
  const readOnly = props.readOnly === true || !state.editable;
  const headingId = useId();
  const lang = locale();
  const now = props.now ?? Date.now();
  // What the server holds lowered, by measure: who confirmed it last.
  const lowered = new Map<MeasureId, { by: string; at: number } | null>();
  for (const one of state.lowerings) {
    if (one.signal === null) continue;
    const held = lowered.get(one.signal);
    if (held === undefined || (one.changed !== null && (held === null || one.changed.at > held.at))) lowered.set(one.signal, one.changed);
  }

  function change(id: MeasureId, patch: Partial<AnalyticsTracking['signals'][MeasureId]>): void {
    const held = tracking.signals[id];
    const turnedOn = patch.on === true && !held.on;
    props.onChange?.({ ...tracking, signals: { ...tracking.signals, [id]: { ...held, ...patch, ...(turnedOn ? { since: now } : {}) } } });
  }

  return (
    <div className="flex flex-col gap-[18px]" data-testid="what-is-counted">
      {readOnly ? (
        <div role="note" className="flex items-start gap-[11px] rounded-[12px] border border-info/25 bg-info-soft px-[15px] py-[13px] text-body-sm text-fg">
          <Eye aria-hidden className="size-[18px] shrink-0 text-info" />
          <p className="min-w-0 flex-1">
            <span className="font-bold">{t('tracking:what.readOnlyLead', 'You can see what is counted.')}</span>{' '}
            {t('tracking:what.readOnlyAsk', 'Ask the people who look after privacy to change this.')}
          </p>
        </div>
      ) : null}
      <section aria-labelledby={headingId} className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-card">
        <div className="flex flex-wrap items-start gap-3 border-b border-border px-5 py-[18px]">
          <div className="min-w-0 flex-1">
            <h2 id={headingId} className="text-section text-fg">
              {t('tracking:what.heading', 'What is counted')}
            </h2>
            <p className="mt-[3px] text-body-sm text-fg-muted">{t('tracking:what.sub', 'Grouped by what it means for a visitor. Each measure has its own switch, asking and keeping.')}</p>
          </div>
        </div>
        <div aria-hidden className={cn(GRID, 'border-b border-border bg-surface-2 py-[9px] max-[900px]:hidden')}>
          <span className="text-micro uppercase text-fg-subtle">{t('tracking:what.colMeasure', 'Measure')}</span>
          <span className="text-micro uppercase text-fg-subtle">{t('tracking:what.colAsking', 'Asking')}</span>
          <span className="text-micro uppercase text-fg-subtle">{t('tracking:what.colKeeping', 'Keeping')}</span>
          <span className="text-micro uppercase text-fg-subtle">{t('tracking:what.colSince', 'Since')}</span>
        </div>
        {MEASURE_GROUPS.map((group) => {
          const words = GROUP_WORDS[group.key]();
          const Icon = GROUP_ICONS[group.key];
          const on = group.measures.filter((id) => tracking.signals[id].on).length;
          return (
            <div key={group.key} role="group" aria-label={words.name}>
              <div className="flex flex-wrap items-center gap-2.5 border-b border-border bg-[color-mix(in_srgb,var(--color-surface-2)_60%,var(--color-surface))] px-5 pb-2 pt-3.5">
                <span className="grid size-7 shrink-0 place-items-center rounded-[8px] bg-surface-3 text-fg-muted">
                  <Icon aria-hidden className="size-[15px]" />
                </span>
                <h3 className="text-[13.5px] font-extrabold tracking-[-0.01em] text-fg">{words.name}</h3>
                <span className="min-w-[200px] flex-1 text-[12px] leading-normal text-fg-muted">{words.what}</span>
                <span className="inline-flex items-center rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-bold text-fg-muted">
                  {t('tracking:what.groupCount', '{on} of {all} on', { on, all: group.measures.length })}
                </span>
              </div>
              {group.measures.map((id) => (
                <MeasureRow
                  key={id}
                  id={id}
                  tracking={tracking}
                  state={state}
                  readOnly={readOnly}
                  lowered={lowered.has(id)}
                  loweredBy={lowered.get(id) ?? null}
                  lang={lang}
                  now={now}
                  onChange={(patch) => change(id, patch)}
                  onOpenPlaces={props.onOpenPlaces}
                  onOpenAudit={props.onOpenAudit}
                />
              ))}
            </div>
          );
        })}
        {readOnly ? null : (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border bg-surface-2 px-5 py-3">
            <span className="flex-1 text-[12px] text-fg-muted">{t('tracking:what.saveNote', 'Lowering the asking asks you to type a sentence first.')}</span>
            <Button variant="secondary" className={SM} disabled={props.dirty !== true || props.busy === true} onClick={props.onCancel}>
              {t('tracking:common.cancel', 'Cancel')}
            </Button>
            <Button className={SM} disabled={props.dirty !== true} loading={props.busy === true} onClick={props.onSave} data-testid="what-is-counted-save">
              {t('tracking:common.save', 'Save')}
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}

interface MeasureRowProps {
  id: MeasureId;
  tracking: AnalyticsTracking;
  state: TrackingState;
  readOnly: boolean;
  lowered: boolean;
  loweredBy: { by: string; at: number } | null;
  lang: string;
  now: number;
  onChange: (patch: Partial<AnalyticsTracking['signals'][MeasureId]>) => void;
  onOpenPlaces?: (() => void) | undefined;
  onOpenAudit?: (() => void) | undefined;
}

function MeasureRow({ id, tracking, state, readOnly, lowered, loweredBy, lang, now, onChange, onOpenPlaces, onOpenAudit }: MeasureRowProps): ReactNode {
  const nameId = useId();
  const words = MEASURE_WORDS[id]();
  const setting = tracking.signals[id];
  const customer = id === 'customer';
  const places = setting.on ? [] : placesOnOwn(tracking, id);
  const table = state.countryTable;
  const since = !setting.on ? t('tracking:what.off', 'Off') : setting.since === null ? t('tracking:what.sinceNow', 'now') : t('tracking:what.since', 'since {date}', { date: shortDay(setting.since, lang) });
  const chip = 'inline-flex items-center gap-[5px] whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold';
  const note = 'mt-[5px] flex items-start gap-1.5 text-[12px] font-semibold leading-[1.45] text-fg-muted';
  return (
    <div className={cn(GRID, 'border-b border-border py-3')} data-testid={`measure-${id}`}>
      <div className="flex min-w-0 items-start gap-3">
        {readOnly ? (
          <span className={cn(chip, 'mt-0.5 min-w-10 justify-center', setting.on ? 'bg-pos-soft text-pos' : 'bg-surface-3 text-fg-muted')}>
            {setting.on ? t('tracking:what.on', 'On') : t('tracking:what.off', 'Off')}
          </span>
        ) : (
          <Switch className="mt-px" checked={setting.on} aria-labelledby={nameId} onCheckedChange={(on) => onChange({ on })} data-testid={`measure-${id}-switch`} />
        )}
        <div className="min-w-0 flex-1">
          <div id={nameId} className="text-[13.5px] font-bold text-fg">
            {words.name}
          </div>
          <div className="text-[12px] leading-normal text-fg-muted">{words.what}</div>
          {needsScript(id) && !readOnly ? (
            <div className={note}>
              <Code aria-hidden className="mt-px size-[13px] shrink-0" />
              <span>{t('tracking:what.scriptHint', 'Loads a small script (about 3 KB) for this')}</span>
            </div>
          ) : null}
          {id === 'country' ? <CountryCredit table={table} lang={lang} now={now} note={note} /> : null}
          {lowered || places.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {lowered ? (
                <LoweredChip by={loweredBy} lang={lang} className={chip} onOpenAudit={onOpenAudit} />
              ) : null}
              {places.length > 0 ? (
                onOpenPlaces === undefined ? (
                  <span className={cn(chip, 'bg-accent-soft-solid text-accent')}>
                    <MapPin aria-hidden className="size-3" />
                    {t('tracking:what.onAtPlaces', '{count, plural, one {On at # place} other {On at # places}}', { count: places.length })}
                  </span>
                ) : (
                  <button type="button" className={cn(chip, 'bg-accent-soft-solid text-accent hover:underline')} onClick={onOpenPlaces}>
                    <MapPin aria-hidden className="size-3" />
                    {t('tracking:what.onAtPlaces', '{count, plural, one {On at # place} other {On at # places}}', { count: places.length })}
                  </button>
                )
              ) : null}
            </div>
          ) : null}
          {customer ? (
            <div className={note}>
              <ShieldCheck aria-hidden className="mt-px size-[13px] shrink-0 text-info" />
              <span>{t('tracking:what.floorCustomer', 'A known customer is always asked first, everywhere')}</span>
            </div>
          ) : lowered && onAnywhere(tracking, id) ? (
            <div className={note}>
              <ShieldCheck aria-hidden className="mt-px size-[13px] shrink-0 text-info" />
              <span>{t('tracking:what.floorStrict', 'Visitors in the EU, EEA, UK and Switzerland are still asked first')}</span>
            </div>
          ) : null}
        </div>
      </div>
      <div>
        {customer ? (
          <div
            className="flex min-h-9 items-center gap-2 rounded-[9px] border-[1.5px] border-dashed border-[var(--color-border-strong)] bg-surface-3 px-2.5 py-1.5 text-body-sm font-bold text-fg"
            aria-label={t('tracking:what.askingFor', 'Asking for {measure}', { measure: words.name })}
          >
            <Lock aria-hidden className="size-3.5 shrink-0" />
            {t('tracking:what.alwaysAsks', 'Always asks first')}
          </div>
        ) : readOnly ? (
          <div className="pt-2 text-body-sm font-bold text-fg">{ASKING_WORDS[setting.consent]()}</div>
        ) : (
          <Select
            wrapperClassName="w-full"
            className="min-h-9 text-body-sm"
            value={setting.consent}
            aria-label={t('tracking:what.askingFor', 'Asking for {measure}', { measure: words.name })}
            onChange={(event) => onChange({ consent: event.target.value as Asking })}
            data-testid={`measure-${id}-asking`}
          >
            {ASKINGS.map((mode) => (
              <option key={mode} value={mode}>
                {ASKING_WORDS[mode]()}
              </option>
            ))}
          </Select>
        )}
      </div>
      <div>
        {readOnly ? (
          <div className="pt-2 text-body-sm font-bold text-fg">{t('tracking:keeping.months', '{count, plural, one {# month} other {# months}}', { count: setting.months })}</div>
        ) : (
          <KeepingSelect id={id} value={setting.months} label={t('tracking:what.keepingFor', 'Keeping for {measure}', { measure: words.name })} onChange={(months) => onChange({ months })} />
        )}
        {DETAIL_90.has(id) ? <div className="mt-1 text-[12px] text-fg-subtle">{t('tracking:what.detail90', 'detail 90 days')}</div> : null}
      </div>
      <div className="pt-2 text-body-sm font-semibold text-fg-muted">{since}</div>
    </div>
  );
}

/** The measures whose day-by-day detail is kept 90 days, then rolled into months. */
const DETAIL_90: ReadonlySet<MeasureId> = new Set(['source', 'campaign', 'country']);

export function KeepingSelect({ id, value, label, onChange, className }: { id: MeasureId; value: KeepingMonths; label: string; onChange: (months: KeepingMonths) => void; className?: string }): ReactNode {
  const offered = monthsOffered(id);
  // A keeping stored before the cap is shown as the server keeps it: the longest offered.
  const shown = offered.includes(value) ? value : offered[offered.length - 1]!;
  return (
    <Select wrapperClassName={cn('w-full', className)} className="min-h-9 text-body-sm" value={String(shown)} aria-label={label} onChange={(event) => onChange(Number(event.target.value) as KeepingMonths)}>
      {offered.map((months) => (
        <option key={months} value={String(months)}>
          {t('tracking:keeping.months', '{count, plural, one {# month} other {# months}}', { count: months })}
        </option>
      ))}
    </Select>
  );
}

function LoweredChip({ by, lang, className, onOpenAudit }: { by: { by: string; at: number } | null; lang: string; className: string; onOpenAudit?: (() => void) | undefined }): ReactNode {
  const words = by === null ? t('tracking:what.lowered', 'Asks less than it starts with') : t('tracking:what.loweredBy', 'Lowered by {name} on {date}', { name: by.by, date: shortDay(by.at, lang) });
  const inner = (
    <>
      <History aria-hidden className="size-3" />
      {words}
    </>
  );
  return onOpenAudit === undefined ? (
    <span className={cn(className, 'border border-border-strong text-fg-muted')}>{inner}</span>
  ) : (
    <button type="button" className={cn(className, 'border border-border-strong text-fg-muted hover:underline')} onClick={onOpenAudit}>
      {inner}
    </button>
  );
}

function CountryCredit({ table, lang, now, note }: { table: TrackingState['countryTable']; lang: string; now: number; note: string }): ReactNode {
  if (table.state !== 'ready' || table.month === null) {
    return (
      <div className={cn(note, 'text-warn')}>
        <TriangleAlert aria-hidden className="mt-px size-[13px] shrink-0" />
        <span>{t('tracking:what.noTable', 'No country table is read: every country is unknown, so every visitor counts as your strictest region.')}</span>
      </div>
    );
  }
  return (
    <>
      <div className={note}>
        <Earth aria-hidden className="mt-px size-[13px] shrink-0" />
        <span>
          {t('tracking:what.credit', 'Country table: DB-IP Lite, CC BY 4.0,')}{' '}
          <a className="font-bold text-accent hover:underline" href="https://db-ip.com" target="_blank" rel="noreferrer">
            db-ip.com
          </a>{' '}
          · {t('tracking:what.tableMonth', 'Country table from {month}', { month: monthName(table.month, lang) })}
        </span>
      </div>
      {tableIsOld(table.month, now) ? (
        <div className={cn(note, 'text-warn')}>
          <TriangleAlert aria-hidden className="mt-px size-[13px] shrink-0" />
          <span>{t('tracking:what.tableOld', 'The country table is more than a year old. Update Adminium for a newer one.')}</span>
        </div>
      ) : null}
    </>
  );
}

/**
 * What is counted, read-only, for a holder of "Analytics: view" (frame 9): fetches the setting itself and waits for
 * its words. Analytics › Visitors › What is counted mounts this.
 */
export function WhatIsCountedReadOnly(): ReactNode {
  return (
    <Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
      <ReadOnlyBody />
    </Suspense>
  );
}

function ReadOnlyBody(): ReactNode {
  useTrackingMessages();
  const read = useQuery(trackingQuery());
  if (read.isError) return <Alert tone="danger" title={t('tracking:loadFailed', 'What is counted could not be loaded. Try again.')} />;
  if (read.data === undefined) return <Skeleton className="h-[420px] w-full" />;
  return <WhatIsCounted state={read.data} tracking={read.data.tracking} readOnly />;
}
