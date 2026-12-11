// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Tracking › Asking and regions (frame 5).
 *
 *  - For a business established in the EU, the server's warning first: the GDPR applies to its visitors anywhere,
 *    so a rule that asks less outside the EU changes only the cookie and script rules; rules that ask less are marked.
 *  - Region rules, checked in order (the first rule holding a visitor's country wins), each with its countries and its
 *    asking: as set in What is counted, or its own per measure. Moved up and down, edited in place: a name, the
 *    countries (whole groups at once: EU/EEA, UK, Switzerland, US; or one by one, named in the reader's language).
 *  - "Everyone else", always last: the asking set in What is counted.
 *  - An unknown country is treated as the strictest region.
 *  - "Check a visitor": what a visitor from one country would be asked at each place, under the draft. The server
 *    works it out (`POST …/tracking/check`), the floor for the strict countries included, so the screen keeps no copy of
 *    where each measure's asking starts. Also the reader's own visit, as the server sees it.
 */
import { visitBannerWords, type VisitGroup } from '@adminium/legal-kit';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, CircleCheck, Globe, History, Pencil, Plus, ShieldQuestion, Trash2, TriangleAlert, X } from 'lucide-react';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { Button, Input, Select, cn } from '@adminium/ui';
import { COUNTRY_CODES } from '@adminium/widgets/page-config';

import { api } from '../../../app/api.js';
import { t } from '../../../i18n/t.js';
import {
  ASKINGS,
  EU_EEA,
  MEASURE_IDS,
  STRICT_COUNTRIES,
  TRACKING_CAPS,
  type AnalyticsTracking,
  type Asking,
  type LoweringView,
  type MeasureId,
  type RegionRule,
  type TrackingState,
  loweringWarning,
  trackingYouQuery,
} from '../../../tracking/trackingApi.js';
import { ASKING_WORDS, locale, MEASURE_WORDS, placeName, shortDay } from '../../../tracking/trackingWords.js';
import { SM } from '../../../tracking/WhatIsCounted.js';
import type { PartProps } from './trackingModel.js';

/** The picker's groups: whole sets of countries added at once. */
export const COUNTRY_GROUPS = [
  { key: 'eu', countries: EU_EEA, label: () => t('tracking:asking.groupEu', 'EU/EEA') },
  { key: 'uk', countries: ['GB'], label: () => t('tracking:asking.groupUk', 'UK') },
  { key: 'ch', countries: ['CH'], label: () => t('tracking:asking.groupCh', 'Switzerland') },
  { key: 'us', countries: ['US'], label: () => t('tracking:asking.groupUs', 'US') },
] as const;

const STRICT: ReadonlySet<string> = new Set(STRICT_COUNTRIES);

/** The rules a server starts from when it has none: the EU and EEA, the UK, Switzerland; everyone else as set. */
export function usualRules(): RegionRule[] {
  return [
    { name: t('tracking:asking.euName', 'EU and EEA'), countries: [...EU_EEA], consent: {} },
    { name: t('tracking:asking.groupUk', 'UK'), countries: ['GB'], consent: {} },
    { name: t('tracking:asking.groupCh', 'Switzerland'), countries: ['CH'], consent: {} },
  ];
}

/** Countries by name, in the reader's language. */
export function countryNamer(lang: string): (code: string) => string {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([lang], { type: 'region' });
  } catch {
    names = null;
  }
  return (code) => names?.of(code) ?? code;
}

/** The first rule holding a strict country: where an unknown country is placed. Null when no rule holds one. */
export function strictestRule(regions: readonly RegionRule[]): RegionRule | null {
  return regions.find((rule) => rule.countries.some((code) => STRICT.has(code))) ?? null;
}

interface CheckPlace {
  door: string;
  leftOut: boolean;
  asked: MeasureId[];
  told: MeasureId[];
  counted: MeasureId[];
  groups: VisitGroup[];
}

interface CheckAnswer {
  country: string | null;
  places: CheckPlace[];
}

/** The check's query key: the draft, the country and the places it was asked for. */
export function checkQueryKey(draft: AnalyticsTracking, country: string | null, doors: readonly string[]) {
  return ['analytics', 'tracking', 'check', JSON.stringify(draft), country, doors.join(',')] as const;
}

async function check(tracking: AnalyticsTracking, country: string | null, doors: string[]): Promise<CheckAnswer> {
  return (await api.post<{ data: CheckAnswer }>('/api/v1/analytics/tracking/check', { tracking, country, doors })).data;
}

export function AskingPart({ state, draft, setDraft, dirty, busy, save, cancel }: PartProps): ReactNode {
  const headingId = useId();
  const lang = locale();
  const name = useMemo(() => countryNamer(lang), [lang]);
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const warning = loweringWarning(state);
  const regions = draft.regions;
  const strictest = strictestRule(regions);

  function setRegions(next: RegionRule[]): void {
    setDraft({ ...draft, regions: next });
  }

  function move(index: number, by: -1 | 1): void {
    const next = [...regions];
    const [rule] = next.splice(index, 1);
    next.splice(index + by, 0, rule!);
    setRegions(next);
  }

  const loweredHere = (match: (one: LoweringView) => boolean): LoweringView[] => state.lowerings.filter(match);
  const serverLowered = loweredHere((one) => one.region === null && one.door === null && one.signal !== null);

  return (
    <div className="flex flex-col gap-[18px]" data-testid="tracking-asking">
      {warning === null ? null : (
        <div role="note" className="flex items-start gap-[11px] rounded-[12px] border border-warn/25 bg-warn-soft px-[15px] py-[13px] text-body-sm text-fg" data-testid="tracking-asking-eu">
          <TriangleAlert aria-hidden className="mt-px size-[18px] shrink-0 text-warn" />
          <p className="min-w-0 flex-1">{warning}</p>
        </div>
      )}
      <section aria-labelledby={headingId} className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-card">
        <div className="flex flex-wrap items-start gap-3 border-b border-border px-5 py-[18px]">
          <div className="min-w-0 flex-1">
            <h2 id={headingId} className="text-section text-fg">
              {t('tracking:asking.heading', 'Region rules')}
            </h2>
            <p className="mt-[3px] text-body-sm text-fg-muted">
              {t('tracking:asking.sub', 'Checked in this order: the first rule that matches a visitor’s country wins. Region is a guess from the address; a VPN can mislead it.')}
            </p>
          </div>
          {state.editable ? (
            <Button variant="secondary" className={SM} disabled={editing !== null || regions.length >= TRACKING_CAPS.regions} onClick={() => setEditing('new')} data-testid="tracking-rule-add">
              <Plus aria-hidden />
              {t('tracking:asking.add', 'Add a rule')}
            </Button>
          ) : null}
        </div>
        {regions.length === 0 && editing === null ? (
          <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-3.5" data-testid="tracking-rules-empty">
            <p className="min-w-0 flex-1 text-body-sm text-fg-muted">{t('tracking:asking.empty', 'No region rules yet: every visitor is asked as set in What is counted, and the EU, the EEA, the UK and Switzerland are never asked less than a measure starts with.')}</p>
            {state.editable ? (
              <Button variant="secondary" className={SM} onClick={() => setRegions(usualRules())} data-testid="tracking-rules-usual">
                {t('tracking:asking.usual', 'Add the usual rules: EU and EEA, UK, Switzerland')}
              </Button>
            ) : null}
          </div>
        ) : null}
        <ol>
          {regions.map((rule, index) =>
            editing === index ? (
              <RuleEditor
                key={`edit-${String(index)}`}
                index={index}
                rule={rule}
                draft={draft}
                taken={regions.filter((_, at) => at !== index).map((one) => one.name)}
                name={name}
                onDone={(next) => {
                  setRegions(regions.map((one, at) => (at === index ? next : one)));
                  setEditing(null);
                }}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <RuleRow
                key={`${rule.name}-${String(index)}`}
                index={index}
                rule={rule}
                count={regions.length}
                editable={state.editable && editing === null}
                name={name}
                lowerings={loweredHere((one) => one.region === rule.name)}
                lang={lang}
                onUp={() => move(index, -1)}
                onDown={() => move(index, 1)}
                onEdit={() => setEditing(index)}
                onRemove={() => setRegions(regions.filter((_, at) => at !== index))}
              />
            ),
          )}
          {editing === 'new' ? (
            <RuleEditor
              index={regions.length}
              rule={{ name: '', countries: [], consent: {} }}
              draft={draft}
              taken={regions.map((one) => one.name)}
              name={name}
              onDone={(next) => {
                setRegions([...regions, next]);
                setEditing(null);
              }}
              onCancel={() => setEditing(null)}
            />
          ) : null}
          <li className="flex flex-wrap items-start gap-3 border-b border-border px-5 py-3.5" data-testid="tracking-rule-else">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-3 text-fg-muted">
              <Globe aria-hidden className="size-[15px]" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-[14px] font-extrabold text-fg">{t('tracking:asking.else', 'Everyone else')}</h3>
              <p className="text-[12px] leading-normal text-fg-muted">{t('tracking:asking.elseSub', 'Every other country. Always last; it can’t be removed.')}</p>
              <p className="mt-1 text-body-sm text-fg">
                {serverLowered.length === 0
                  ? t('tracking:asking.asSet', 'Asking: as set in What is counted.')
                  : t('tracking:asking.asSetSo', 'Asking: as set in What is counted, so {list}.', {
                      list: serverLowered.map((one) => `${MEASURE_WORDS[one.signal!]().name} ${ASKING_WORDS[one.to ?? 'yes']().toLowerCase()}`).join('; '),
                    })}
              </p>
              <LoweredChips lowerings={serverLowered} lang={lang} />
            </div>
          </li>
        </ol>
        <p className="flex items-start gap-2 border-b border-border px-5 py-3 text-body-sm text-fg-muted">
          <ShieldQuestion aria-hidden className="mt-px size-4 shrink-0 text-info" />
          <span>
            <span className="font-bold text-fg">{t('tracking:asking.unknownLead', 'Unknown country is treated as your strictest region:')}</span>{' '}
            {t('tracking:asking.unknown', '{region}. That covers private addresses, addresses not in the country table, and a proxy this server does not trust.', {
              region: strictest?.name ?? t('tracking:asking.strictDefault', 'the EU, the EEA, the UK and Switzerland'),
            })}
          </span>
        </p>
        {state.editable ? (
          <div className="flex flex-wrap items-center justify-end gap-2.5 bg-surface-2 px-5 py-3">
            {dirty ? (
              <Button variant="secondary" className={SM} disabled={busy} onClick={cancel}>
                {t('tracking:common.cancel', 'Cancel')}
              </Button>
            ) : null}
            <Button className={SM} disabled={!dirty || editing !== null} loading={busy} onClick={() => save()} data-testid="tracking-asking-save">
              {t('tracking:common.save', 'Save')}
            </Button>
          </div>
        ) : null}
      </section>
      {state.editable ? <CheckVisitor state={state} draft={draft} name={name} strictest={strictest} /> : null}
    </div>
  );
}

function LoweredChips({ lowerings, lang }: { lowerings: readonly LoweringView[]; lang: string }): ReactNode {
  if (lowerings.length === 0) return null;
  const chip = 'inline-flex items-center gap-[5px] whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold';
  const newest = lowerings.reduce<LoweringView['changed']>((most, one) => (one.changed !== null && (most === null || one.changed.at > most.at) ? one.changed : most), null);
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      <span className={cn(chip, 'bg-warn-soft text-warn')}>
        <TriangleAlert aria-hidden className="size-3" />
        {t('tracking:asking.less', 'Asks less than the EU')}
      </span>
      {newest === null ? null : (
        <span className={cn(chip, 'border border-border-strong text-fg-muted')}>
          <History aria-hidden className="size-3" />
          {t('tracking:what.loweredBy', 'Lowered by {name} on {date}', { name: newest.by, date: shortDay(newest.at, lang) })}
        </span>
      )}
    </div>
  );
}

interface RuleRowProps {
  index: number;
  rule: RegionRule;
  count: number;
  editable: boolean;
  name: (code: string) => string;
  lowerings: LoweringView[];
  lang: string;
  onUp: () => void;
  onDown: () => void;
  onEdit: () => void;
  onRemove: () => void;
}

function RuleRow({ index, rule, count, editable, name, lowerings, lang, onUp, onDown, onEdit, onRemove }: RuleRowProps): ReactNode {
  const shown = rule.countries.slice(0, 8).map(name);
  const more = rule.countries.length - shown.length;
  const own = (Object.entries(rule.consent) as [MeasureId, Asking][]).filter(([, mode]) => mode !== undefined);
  const icon = 'grid size-[34px] place-items-center rounded-[9px] border border-border-strong bg-surface text-fg-muted disabled:opacity-40';
  return (
    <li className="flex flex-wrap items-start gap-3 border-b border-border px-5 py-3.5" data-testid={`tracking-rule-${String(index)}`}>
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-[12.5px] font-extrabold text-accent">{index + 1}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[14px] font-extrabold text-fg">{rule.name}</h3>
          <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-bold text-fg-muted">
            {t('tracking:asking.countries', '{count, plural, one {# country} other {# countries}}', { count: rule.countries.length })}
          </span>
        </div>
        <p className="mt-0.5 text-[12px] leading-normal text-fg-muted">
          {shown.join(', ')}
          {more > 0 ? ` ${t('tracking:asking.more', 'and {count} more', { count: more })}` : ''}
        </p>
        <p className="mt-1 text-body-sm text-fg">
          {own.length === 0
            ? t('tracking:asking.asSet', 'Asking: as set in What is counted.')
            : t('tracking:asking.ownList', 'Asking, its own: {list}.', { list: own.map(([id, mode]) => `${MEASURE_WORDS[id]().name} ${ASKING_WORDS[mode]().toLowerCase()}`).join('; ') })}
          {rule.countries.some((code) => STRICT.has(code)) ? ` ${t('tracking:asking.strictNote', 'The small script and remembering always ask first here.')}` : ''}
        </p>
        <LoweredChips lowerings={lowerings} lang={lang} />
      </div>
      {editable ? (
        <div className="flex items-center gap-1.5">
          <button type="button" className={icon} disabled={index === 0} onClick={onUp} aria-label={t('tracking:asking.up', 'Move {name} up', { name: rule.name })}>
            <ArrowUp aria-hidden className="size-[15px]" />
          </button>
          <button type="button" className={icon} disabled={index === count - 1} onClick={onDown} aria-label={t('tracking:asking.down', 'Move {name} down', { name: rule.name })}>
            <ArrowDown aria-hidden className="size-[15px]" />
          </button>
          <Button variant="secondary" className={SM} onClick={onEdit} aria-label={t('tracking:asking.editRule', 'Edit {name}', { name: rule.name })}>
            <Pencil aria-hidden />
            {t('tracking:asking.edit', 'Edit')}
          </Button>
          <button type="button" className={icon} onClick={onRemove} aria-label={t('tracking:asking.remove', 'Remove {name}', { name: rule.name })}>
            <Trash2 aria-hidden className="size-[15px]" />
          </button>
        </div>
      ) : null}
    </li>
  );
}

interface RuleEditorProps {
  index: number;
  rule: RegionRule;
  draft: AnalyticsTracking;
  taken: string[];
  name: (code: string) => string;
  onDone: (rule: RegionRule) => void;
  onCancel: () => void;
}

function RuleEditor({ index, rule, draft, taken, name, onDone, onCancel }: RuleEditorProps): ReactNode {
  const nameId = useId();
  const askingId = useId();
  const [ruleName, setRuleName] = useState(rule.name);
  const [countries, setCountries] = useState<string[]>(rule.countries);
  const [own, setOwn] = useState(Object.keys(rule.consent).length > 0);
  const [consent, setConsent] = useState<Partial<Record<MeasureId, Asking>>>(rule.consent);
  const sorted = useMemo(() => [...COUNTRY_CODES].filter((code) => !countries.includes(code)).sort((a, b) => name(a).localeCompare(name(b))), [countries, name]);
  const trimmed = ruleName.trim();
  const clash = taken.some((one) => one.toLowerCase() === trimmed.toLowerCase());
  const full = countries.length > TRACKING_CAPS.countries;
  const ok = trimmed !== '' && !clash && countries.length > 0 && !full;
  const measures = MEASURE_IDS.filter((id) => id !== 'customer' && draft.signals[id].on);

  function add(codes: readonly string[]): void {
    setCountries([...countries, ...codes.filter((code) => !countries.includes(code))]);
  }

  return (
    <li className="border-b border-border bg-surface-2 px-5 py-4" data-testid="tracking-rule-editor">
      <div className="mb-3 flex items-center gap-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-[12.5px] font-extrabold text-accent">{index + 1}</span>
        <span className="rounded-full bg-accent-soft-solid px-2 py-0.5 text-[11px] font-bold text-accent">{t('tracking:asking.editing', 'Editing')}</span>
      </div>
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-1">
          <label htmlFor={nameId} className="text-body-sm font-bold text-fg">
            {t('tracking:asking.name', 'Name')}
          </label>
          <Input id={nameId} value={ruleName} maxLength={TRACKING_CAPS.regionName} error={clash} onChange={(event) => setRuleName(event.target.value)} className="max-w-[360px]" />
          {clash ? <p className="text-[12px] font-semibold text-danger">{t('tracking:asking.nameTaken', 'Another rule has this name.')}</p> : null}
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-body-sm font-bold text-fg">{t('tracking:asking.countriesLabel', 'Countries')}</legend>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] text-fg-muted">{t('tracking:asking.addGroup', 'Add a group:')}</span>
            {COUNTRY_GROUPS.map((group) => (
              <Button key={group.key} variant="secondary" className={SM} onClick={() => add(group.countries)}>
                {group.label()}
                {group.countries.length > 1 ? <span className="text-fg-muted">{group.countries.length}</span> : null}
              </Button>
            ))}
          </div>
          <ul className="flex flex-wrap gap-1.5" aria-label={t('tracking:asking.countriesLabel', 'Countries')}>
            {countries.map((code) => (
              <li key={code} className="inline-flex items-center gap-1 rounded-full border border-border-strong bg-surface py-0.5 pe-1 ps-2.5 text-[12px] font-bold text-fg">
                {name(code)}
                <button type="button" className="grid size-6 place-items-center rounded-full text-fg-muted hover:bg-surface-3" aria-label={t('tracking:asking.removeCountry', 'Remove {country}', { country: name(code) })} onClick={() => setCountries(countries.filter((one) => one !== code))}>
                  <X aria-hidden className="size-3" />
                </button>
              </li>
            ))}
          </ul>
          <Select
            wrapperClassName="w-auto max-w-[320px]"
            className="min-h-[34px] text-body-sm"
            value=""
            aria-label={t('tracking:asking.addCountry', 'Add a country')}
            onChange={(event) => {
              if (event.target.value !== '') add([event.target.value]);
            }}
          >
            <option value="">{t('tracking:asking.addCountry', 'Add a country')}</option>
            {sorted.map((code) => (
              <option key={code} value={code}>
                {name(code)}
              </option>
            ))}
          </Select>
          <p className="text-[12px] text-fg-muted">
            {full
              ? t('tracking:asking.tooMany', 'A rule holds up to {max} countries.', { max: TRACKING_CAPS.countries })
              : t('tracking:asking.countriesHelp', 'A country in two rules: the first rule wins. Countries are named in the language you use Adminium in.')}
          </p>
        </fieldset>
        <fieldset className="flex flex-col gap-2" aria-describedby={askingId}>
          <legend className="text-body-sm font-bold text-fg">{t('tracking:asking.inRegion', 'Asking in this region')}</legend>
          <div className="flex flex-wrap gap-4 text-body-sm">
            <label className="inline-flex min-h-6 items-center gap-2">
              <input type="radio" checked={!own} onChange={() => setOwn(false)} className="accent-[var(--color-accent)]" />
              {t('tracking:asking.asSetShort', 'As set in What is counted')}
            </label>
            <label className="inline-flex min-h-6 items-center gap-2">
              <input type="radio" checked={own} onChange={() => setOwn(true)} className="accent-[var(--color-accent)]" />
              {t('tracking:asking.ownShort', 'Its own, per measure')}
            </label>
          </div>
          <p id={askingId} className="text-[12px] text-fg-muted">
            {t('tracking:asking.floorHelp', 'In the EU, the EEA, the UK and Switzerland, and for an unknown country, a measure is never asked less than it starts with.')}
          </p>
          {own ? (
            <ul className="flex flex-col gap-1.5">
              {measures.map((id) => (
                <li key={id} className="grid grid-cols-[minmax(0,1fr)_260px] items-center gap-3 max-sm:grid-cols-1">
                  <span className="text-body-sm font-bold text-fg">{MEASURE_WORDS[id]().name}</span>
                  <Select
                    className="min-h-9 text-body-sm"
                    value={consent[id] ?? ''}
                    aria-label={t('tracking:asking.askingFor', 'Asking for {measure} in this region', { measure: MEASURE_WORDS[id]().name })}
                    onChange={(event) => {
                      const next = { ...consent };
                      if (event.target.value === '') delete next[id];
                      else next[id] = event.target.value as Asking;
                      setConsent(next);
                    }}
                  >
                    <option value="">{t('tracking:asking.asSetOption', 'As set in What is counted')}</option>
                    {ASKINGS.map((mode) => (
                      <option key={mode} value={mode}>
                        {ASKING_WORDS[mode]()}
                      </option>
                    ))}
                  </Select>
                </li>
              ))}
            </ul>
          ) : null}
        </fieldset>
        <div className="flex flex-wrap gap-2.5">
          <Button className={SM} disabled={!ok} onClick={() => onDone({ name: trimmed, countries, consent: own ? consent : {} })} data-testid="tracking-rule-done">
            {t('tracking:asking.done', 'Done')}
          </Button>
          <Button variant="ghost" className={SM} onClick={onCancel}>
            {t('tracking:common.cancel', 'Cancel')}
          </Button>
        </div>
      </div>
    </li>
  );
}

interface CheckVisitorProps {
  state: TrackingState;
  draft: AnalyticsTracking;
  name: (code: string) => string;
  strictest: RegionRule | null;
}

function CheckVisitor({ state, draft, name, strictest }: CheckVisitorProps): ReactNode {
  const headingId = useId();
  const subId = useId();
  const selectId = useId();
  const [country, setCountry] = useState<string>('DE');
  const lang = locale();
  const groups = visitBannerWords(lang).groups;
  const doors = state.places.map((place) => place.door);
  const asked = country === '' ? null : country;
  const read = useQuery({
    queryKey: checkQueryKey(draft, asked, doors),
    queryFn: () => check(draft, asked, doors),
    staleTime: 60_000,
  });
  const you = useQuery(trackingYouQuery());
  const options = useMemo(() => [...COUNTRY_CODES].sort((a, b) => name(a).localeCompare(name(b))), [name]);
  const ruleAt = asked === null ? -1 : draft.regions.findIndex((rule) => rule.countries.includes(asked));
  const where =
    asked === null
      ? t('tracking:check.unknownRule', 'Treated as {region}.', { region: strictest?.name ?? t('tracking:asking.strictDefault', 'the EU, the EEA, the UK and Switzerland') })
      : ruleAt >= 0
        ? t('tracking:check.rule', 'Rule {at}, {name}.', { at: ruleAt + 1, name: draft.regions[ruleAt]!.name })
        : t('tracking:check.else', 'Everyone else.');
  const first = read.data?.places.find((place) => !place.leftOut);
  const firstGroups = first?.groups ?? [];
  const who = asked === null ? t('tracking:check.unknownWho', 'A visitor whose country is unknown') : t('tracking:check.who', 'A visitor from {country}', { country: name(asked) });
  const list = (ids: readonly MeasureId[]) => ids.map((id) => MEASURE_WORDS[id]().name).join(', ');
  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-[14px] border border-border bg-surface shadow-card" data-testid="tracking-check">
      <div className="border-b border-border px-5 py-[18px]">
        <h2 id={headingId} className="text-section text-fg">
          {t('tracking:check.heading', 'Check a visitor')}
        </h2>
        <p id={subId} className="mt-[3px] text-body-sm text-fg-muted">
          {t('tracking:check.sub', 'What a visitor from one country would be asked, at each place.')}
        </p>
      </div>
      <div className="flex flex-col gap-3 px-5 py-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor={selectId} className="text-body-sm font-bold text-fg">
            {t('tracking:check.from', 'A visitor from')}
          </label>
          <Select id={selectId} wrapperClassName="w-auto min-w-[220px]" className="min-h-[34px] text-body-sm" value={country} onChange={(event) => setCountry(event.target.value)} data-testid="tracking-check-country">
            <option value="">{t('tracking:check.unknownOption', 'Unknown country')}</option>
            {options.map((code) => (
              <option key={code} value={code}>
                {name(code)}
              </option>
            ))}
          </Select>
        </div>
        <p role="status" className="flex items-start gap-2 text-body-sm text-fg-muted" data-testid="tracking-check-line">
          <CircleCheck aria-hidden className="mt-px size-4 shrink-0 text-pos" />
          <span>
            <span className="font-bold text-fg">
              {read.data === undefined
                ? t('tracking:check.working', 'Working it out…')
                : firstGroups.length === 0
                  ? t('tracking:check.askedNothing', '{who} would be asked nothing.', { who })
                  : t('tracking:check.asked', '{who} would be asked: {groups}.', { who, groups: firstGroups.map((group) => groups[group].name).join(', ') })}
            </span>{' '}
            {first === undefined ? '' : `${t('tracking:check.at', 'At {place}.', { place: placeName(first.door, state.places) })} `}
            {where}
          </span>
        </p>
        {read.isError ? <p className="text-body-sm font-semibold text-danger">{t('tracking:check.failed', 'This could not be worked out. Try again.')}</p> : null}
        {/* Scrolls sideways at a phone's width: reachable from the keyboard, and named by what the table answers. */}
        <div className="overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent" tabIndex={0} role="region" aria-labelledby={subId}>
          <table className="w-full min-w-[560px] border-collapse text-body-sm">
            <thead>
              <tr className="bg-surface-2">
                <th scope="col" className="w-[220px] border-b border-border px-3 py-[9px] text-start text-micro uppercase text-fg-subtle">
                  {t('tracking:check.place', 'Place')}
                </th>
                <th scope="col" className="border-b border-border px-3 py-[9px] text-start text-micro uppercase text-fg-subtle">
                  {t('tracking:check.askedFirst', 'Asked first')}
                </th>
                <th scope="col" className="border-b border-border px-3 py-[9px] text-start text-micro uppercase text-fg-subtle">
                  {t('tracking:check.counted', 'Counted without asking')}
                </th>
              </tr>
            </thead>
            <tbody>
              {(read.data?.places ?? []).map((place) => (
                <tr key={place.door}>
                  <th scope="row" className="border-b border-border px-3 py-2.5 text-start align-top font-bold text-fg">
                    {placeName(place.door, state.places)}
                  </th>
                  <td className="border-b border-border px-3 py-2.5 align-top font-bold text-fg">
                    {place.leftOut ? t('tracking:check.leftOut', 'Nothing: left out') : place.groups.length === 0 ? '—' : place.groups.map((group) => groups[group].name).join(', ')}
                  </td>
                  <td className="border-b border-border px-3 py-2.5 align-top text-fg-muted">
                    {place.leftOut
                      ? t('tracking:check.leftOut', 'Nothing: left out')
                      : [list(place.counted), place.told.length === 0 ? '' : t('tracking:check.told', 'after telling them: {list}', { list: list(place.told) })].filter((part) => part !== '').join('; ') || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {you.data === undefined ? null : (
          <p className="text-[12px] text-fg-muted" data-testid="tracking-check-you">
            {you.data.country === null
              ? t('tracking:check.youUnknown', 'Your own visit right now: country unknown, so it is treated as {region}.', {
                  region: strictest?.name ?? t('tracking:asking.strictDefault', 'the EU, the EEA, the UK and Switzerland'),
                })
              : t('tracking:check.you', 'Your own visit right now: {country}.', { country: name(you.data.country) })}
          </p>
        )}
      </div>
    </section>
  );
}
