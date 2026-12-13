// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE WORDS A DESK'S MAIL IS DATED AND TIMED IN: the hours it answers in, a
 * day, a span of days. Each in the mail's language, in Latin digits (a figure
 * reads the same in every language a desk writes), and in the desk's zone.
 */
import { deskCore } from '@adminium/manifest';

type T = (key: string, options: Record<string, unknown>) => string;

/** A locale as the mail is in (`en_US`), as `Intl` takes it. */
export function intlTag(locale: string): string {
  return `${locale.replace('_', '-')}-u-nu-latn`;
}

/** 2024-01-01 was a Monday: the weekdays' names are read off that week. */
const MONDAY = Date.UTC(2024, 0, 1, 12);

function weekdayName(tag: string, index: number): string {
  return new Intl.DateTimeFormat(tag, { weekday: 'long', timeZone: 'UTC' }).format(new Date(MONDAY + index * 86_400_000));
}

function clockOf(tag: string, time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  // A span to the end of the day ends at midnight, as a clock shows it.
  return new Intl.DateTimeFormat(tag, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1, (hours ?? 0) % 24, minutes ?? 0)));
}

function zoneName(tag: string, zone: string): string {
  try {
    const part = new Intl.DateTimeFormat(tag, { timeZone: zone, timeZoneName: 'longGeneric' }).formatToParts(new Date(MONDAY)).find((one) => one.type === 'timeZoneName');
    return part?.value ?? zone;
  } catch {
    return zone;
  }
}

/**
 * The hours a desk answers in, as one sentence ("We answer Monday to Friday
 * 8:30–17:30 and Saturday 9:00–13:00, United Kingdom Time."): days with the
 * same spans in a row go together. Nothing when the desk has no hours.
 */
export function deskHoursLine(t: T, locale: string, input: deskCore.WorkingCalendarInput): string {
  const tag = intlTag(locale);
  const days = deskCore.DESK_WEEKDAYS.map((day) => (input.week[day] ?? []).map(([from, to]) => `${from}-${to}`).join(','));
  const runs: { from: number; to: number; spans: string }[] = [];
  days.forEach((spans, index) => {
    const last = runs[runs.length - 1];
    if (spans === '') return;
    if (last !== undefined && last.spans === spans && last.to === index - 1) last.to = index;
    else runs.push({ from: index, to: index, spans });
  });
  if (runs.length === 0) return '';
  const list = new Intl.ListFormat(tag, { style: 'long', type: 'conjunction' });
  const items = runs.map((run) => {
    const named =
      run.from === run.to
        ? weekdayName(tag, run.from)
        : run.to === run.from + 1
          ? list.format([weekdayName(tag, run.from), weekdayName(tag, run.to)])
          : t('email:deskMails.hours.span', { from: weekdayName(tag, run.from), to: weekdayName(tag, run.to), defaultValue: '{from} to {to}' });
    const ranges = run.spans.split(',').map((span) => {
      const [start, end] = span.split('-');
      if (start === '00:00' && end === '24:00') return t('email:deskMails.hours.allDay', { defaultValue: 'all day' });
      return t('email:deskMails.hours.range', { start: clockOf(tag, start ?? ''), end: clockOf(tag, end ?? ''), defaultValue: '{start}–{end}' });
    });
    return t('email:deskMails.hours.days', { days: named, times: list.format(ranges), defaultValue: '{days} {times}' });
  });
  return t('email:deskMails.hours.line', { when: list.format(items), zone: zoneName(tag, input.zone), defaultValue: 'We answer {when}, {zone}.' });
}

/** A day as a mail names it ("Mon 9 Nov"), in the desk's zone. */
export function deskDay(locale: string, at: number, zone: string): string {
  return new Intl.DateTimeFormat(intlTag(locale), { weekday: 'short', day: 'numeric', month: 'short', timeZone: zone }).format(new Date(at));
}

/** A day named in full ("Monday 9 November 2026"), in the desk's zone. */
export function deskLongDay(locale: string, at: number, zone: string): string {
  return new Intl.DateTimeFormat(intlTag(locale), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: zone }).format(new Date(at));
}

/** A moment as a mail names it ("Mon 9 Nov, 14:05"), in the desk's zone. */
export function deskWhen(locale: string, at: number, zone: string): string {
  return new Intl.DateTimeFormat(intlTag(locale), { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: zone }).format(new Date(at));
}
