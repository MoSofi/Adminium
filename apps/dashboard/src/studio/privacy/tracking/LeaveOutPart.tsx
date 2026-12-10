// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Tracking › Leave out (frame 6): visits that are never counted, of which nothing is held, not even for a moment.
 *
 *  - Address ranges (up to 50): each checked as typed ("Not an address range. Write it like 198.51.100.0/24: an IPv4
 *    range ends in /0 to /32."), and "Add my current address" when the server can see a public one.
 *  - Signed-in staff.
 *  - Places where nothing at all is counted.
 *  - Query parameters (up to 20): a view whose address carries one is left out (`?preview`, `?internal=1`).
 *  - Honour Global Privacy Control and Do Not Track: turning it off asks less, so the server asks for a typed sentence.
 */
import { useQuery } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Button, Input, Switch, cn } from '@adminium/ui';

import { t } from '../../../i18n/t.js';
import { TRACKING_CAPS, trackingYouQuery, type DoorKey, type TrackingLeaveOut } from '../../../tracking/trackingApi.js';
import { locale, num, placeName } from '../../../tracking/trackingWords.js';
import { SM } from '../../../tracking/WhatIsCounted.js';
import type { PartProps } from './trackingModel.js';

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

function isV6(text: string): boolean {
  if (!/^[0-9a-fA-F:.]+$/.test(text) || text.split('::').length > 2) return false;
  const [head = '', tail] = text.split('::');
  const groups = (part: string): string[] | null => {
    if (part === '') return [];
    const pieces = part.split(':');
    const last = pieces[pieces.length - 1]!;
    // An embedded IPv4 address counts as two groups.
    const out = IPV4.test(last) ? [...pieces.slice(0, -1), '0', '0'] : pieces;
    return out.every((one) => /^[0-9a-fA-F]{1,4}$/.test(one)) ? out : null;
  };
  const a = groups(head);
  const b = tail === undefined ? [] : groups(tail);
  if (a === null || b === null) return false;
  return tail === undefined ? a.length === 8 : a.length + b.length < 8;
}

/** An IPv4 or IPv6 address, or a range of one, as the server reads it: the prefix at most 32 for IPv4, 128 for IPv6. */
export function isRangeText(text: string): boolean {
  const slash = text.indexOf('/');
  const address = slash === -1 ? text : text.slice(0, slash);
  const version = IPV4.test(address) ? 4 : isV6(address) ? 6 : 0;
  if (version === 0) return false;
  if (slash === -1) return true;
  const prefix = text.slice(slash + 1);
  return /^\d{1,3}$/.test(prefix) && Number(prefix) <= (version === 4 ? 32 : 128);
}

/** A query parameter's name as the server takes it. */
const PARAM = /^[A-Za-z0-9_.\-[\]]{1,64}$/;

export function LeaveOutPart({ state, draft, setDraft, dirty, busy, save, cancel }: PartProps): ReactNode {
  const headingId = useId();
  const lang = locale();
  const leave = draft.leaveOut;
  const editable = state.editable;
  const you = useQuery({ ...trackingYouQuery(), enabled: editable });

  function set(next: Partial<TrackingLeaveOut>): void {
    setDraft({ ...draft, leaveOut: { ...leave, ...next } });
  }

  const card = 'overflow-hidden rounded-[14px] border border-border bg-surface shadow-card';
  return (
    <div className="flex flex-col gap-[18px]" data-testid="tracking-leave">
      <section aria-labelledby={headingId} className={card}>
        <div className="border-b border-border px-5 py-[18px]">
          <h2 id={headingId} className="text-section text-fg">
            {t('tracking:part.leave', 'Leave out')}
          </h2>
          <p className="mt-[3px] text-body-sm text-fg-muted">{t('tracking:leave.sub', 'Visits from these are never counted, and nothing about them is held, not even for a moment.')}</p>
        </div>
        <TagList
          title={t('tracking:leave.ranges', 'Address ranges')}
          help={t('tracking:leave.rangesHelp', 'Your shop’s Wi-Fi or office. Up to {max}.', { max: TRACKING_CAPS.ranges })}
          items={leave.ranges}
          max={TRACKING_CAPS.ranges}
          editable={editable}
          inputLabel={t('tracking:leave.addRange', 'Add an address range')}
          placeholder="203.0.113.0/24"
          mono
          errorOf={(text) => (isRangeText(text) ? null : t('tracking:leave.rangeError', 'Not an address range. Write it like 198.51.100.0/24: an IPv4 range ends in /0 to /32.'))}
          onChange={(ranges) => set({ ranges })}
          count={(n) => t('tracking:leave.count', '{n} of {max}', { n: num(n, lang), max: num(TRACKING_CAPS.ranges, lang) })}
          extra={
            editable && you.data?.address != null && !leave.ranges.includes(you.data.address) ? (
              <Button variant="ghost" className={SM} disabled={leave.ranges.length >= TRACKING_CAPS.ranges} onClick={() => set({ ranges: [...leave.ranges, you.data!.address!] })}>
                <Plus aria-hidden />
                {t('tracking:leave.addMine', 'Add my current address')} <span className="font-mono font-semibold text-fg-muted">{you.data.address}</span>
              </Button>
            ) : null
          }
          testId="tracking-leave-ranges"
        />
        <div className="flex items-start gap-3 border-b border-border px-5 py-4">
          <Switch checked={leave.staff} disabled={!editable} aria-labelledby={`${headingId}-staff`} onCheckedChange={(staff) => set({ staff })} data-testid="tracking-leave-staff" />
          <div className="min-w-0 flex-1">
            <h3 id={`${headingId}-staff`} className="text-[14px] font-extrabold text-fg">
              {t('tracking:leave.staff', 'Signed-in staff')}
            </h3>
            <p className="text-[12px] leading-normal text-fg-muted">
              {t('tracking:leave.staffHelp', 'Leaves out anyone signed in to Adminium in this browser. It works only where the public pages share this server’s address; a site on its own address can’t see the sign-in, so add your Wi-Fi above too.')}
            </p>
          </div>
        </div>
        <fieldset className="border-b border-border px-5 py-4">
          <legend className="sr-only">{t('tracking:leave.places', 'Places')}</legend>
          <h3 aria-hidden className="text-[14px] font-extrabold text-fg">
            {t('tracking:leave.places', 'Places')}
          </h3>
          <p className="text-[12px] leading-normal text-fg-muted">{t('tracking:leave.placesHelp', 'Count nothing at all here.')}</p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {state.places.map((place) => (
              <li key={place.door}>
                <label className="inline-flex min-h-6 items-center gap-2 text-body-sm font-semibold text-fg">
                  <input
                    type="checkbox"
                    className="size-4 accent-[var(--color-accent)]"
                    disabled={!editable}
                    checked={leave.doors.includes(place.door)}
                    onChange={(event) => set({ doors: event.target.checked ? [...leave.doors, place.door] : leave.doors.filter((one: DoorKey) => one !== place.door) })}
                  />
                  {placeName(place.door, state.places)}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <TagList
          title={t('tracking:leave.params', 'Query parameters')}
          help={t('tracking:leave.paramsHelp', 'A view whose address carries one of these is not counted, such as ?preview or ?internal=1. Up to {max}.', { max: TRACKING_CAPS.queryParams })}
          items={leave.queryParams}
          max={TRACKING_CAPS.queryParams}
          editable={editable}
          inputLabel={t('tracking:leave.addParam', 'Add a query parameter')}
          placeholder="preview"
          mono
          errorOf={(text) => (PARAM.test(text) ? null : t('tracking:leave.paramError', 'A query parameter’s name: letters, digits and _ . - [ ], up to 64.'))}
          onChange={(queryParams) => set({ queryParams })}
          count={(n) => t('tracking:leave.count', '{n} of {max}', { n: num(n, lang), max: num(TRACKING_CAPS.queryParams, lang) })}
          testId="tracking-leave-params"
        />
        <div className="flex items-start gap-3 px-5 py-4">
          <Switch checked={leave.honourGpc} disabled={!editable} aria-labelledby={`${headingId}-gpc`} onCheckedChange={(honourGpc) => set({ honourGpc })} data-testid="tracking-leave-gpc" />
          <div className="min-w-0 flex-1">
            <h3 id={`${headingId}-gpc`} className="text-[14px] font-extrabold text-fg">
              {t('tracking:leave.gpc', 'Honour Global Privacy Control and Do Not Track')}
            </h3>
            <p className="text-[12px] leading-normal text-fg-muted">
              {t('tracking:leave.gpcHelp', 'A browser that sends either gets a “no” for everything beyond plain page views, unless the visitor says yes on your banner. Turning this off asks less of you, so it asks you to type a sentence first.')}
            </p>
          </div>
        </div>
        {editable ? (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border bg-surface-2 px-5 py-3">
            {dirty ? (
              <Button variant="secondary" className={SM} disabled={busy} onClick={cancel}>
                {t('tracking:common.cancel', 'Cancel')}
              </Button>
            ) : null}
            <Button className={SM} disabled={!dirty} loading={busy} onClick={() => save()} data-testid="tracking-leave-save">
              {t('tracking:common.save', 'Save')}
            </Button>
          </div>
        ) : null}
      </section>
    </div>
  );
}

interface TagListProps {
  title: string;
  help: string;
  items: string[];
  max: number;
  editable: boolean;
  inputLabel: string;
  placeholder: string;
  mono?: boolean;
  errorOf: (text: string) => string | null;
  onChange: (items: string[]) => void;
  count: (n: number) => string;
  extra?: ReactNode;
  testId: string;
}

function TagList({ title, help, items, max, editable, inputLabel, placeholder, mono = false, errorOf, onChange, count, extra, testId }: TagListProps): ReactNode {
  const inputId = useId();
  const errorId = useId();
  const [text, setText] = useState('');
  const typed = text.trim();
  const error = typed === '' ? null : items.includes(typed) ? t('tracking:leave.already', 'Already on the list.') : errorOf(typed);
  const full = items.length >= max;

  function add(): void {
    if (typed === '' || error !== null || full) return;
    onChange([...items, typed]);
    setText('');
  }

  return (
    <div className="border-b border-border px-5 py-4" data-testid={testId}>
      <h3 className="text-[14px] font-extrabold text-fg">{title}</h3>
      <p className="text-[12px] leading-normal text-fg-muted">{help}</p>
      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={title}>
        {items.map((item) => (
          <li key={item} className={cn('inline-flex items-center gap-1 rounded-full border border-border-strong bg-surface py-0.5 ps-2.5 text-[12px] font-semibold text-fg', editable ? 'pe-1' : 'pe-2.5', mono && 'font-mono')}>
            {item}
            {editable ? (
              <button type="button" className="grid size-6 place-items-center rounded-full text-fg-muted hover:bg-surface-3" aria-label={t('tracking:leave.removeItem', 'Remove {item}', { item })} onClick={() => onChange(items.filter((one) => one !== item))}>
                <X aria-hidden className="size-3" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {editable ? (
        <div className="mt-2.5 flex flex-col gap-1">
          <label htmlFor={inputId} className="sr-only">
            {inputLabel}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id={inputId}
              value={text}
              mono={mono}
              placeholder={placeholder}
              error={error !== null}
              aria-invalid={error !== null}
              aria-describedby={error === null ? undefined : errorId}
              disabled={full}
              className="max-w-[300px]"
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  add();
                }
              }}
            />
            <Button variant="secondary" className={SM} disabled={typed === '' || error !== null || full} onClick={add}>
              {t('tracking:leave.add', 'Add')}
            </Button>
            {extra}
          </div>
          {error === null ? null : (
            <p id={errorId} className="text-[12px] font-semibold text-danger">
              {error}
            </p>
          )}
        </div>
      ) : null}
      <p className="mt-1.5 text-[12px] text-fg-subtle">{count(items.length)}</p>
    </div>
  );
}
