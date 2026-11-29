// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE WORDS OF THE WEEKLY TEAM NOTE, in the manager's language: the decisions
 * waiting for them, each "Time off" with its dates and days, and the address
 * of their queue; who of their direct reports is away next week, each by name
 * with their days; and why the note came. An empty half says so in one line.
 * Never a type, a state or a reason: a sickness and a holiday read the same. Days that follow one another, each taken whole, are one run;
 * anything else is its own (a half day says which half). Read from the
 * compiled catalogue alone, as the expiry notice's words are.
 */
import { createServerI18n } from '@adminium/i18n/server';
import { intlTagForLocale } from '@adminium/i18n';
import { leaveCore as core } from '@adminium/manifest';

/** One person away next week: their name, and each day with the halves of it they are away. */
export interface WeeklyLine {
  name: string;
  days: { day: string; parts: readonly ('am' | 'pm')[] }[];
}

/** One request waiting for the manager's decision: its days and how many, in thousandths of a day. Never its type or who. */
export interface WeeklyDecision {
  first: string | null;
  last: string | null;
  units: number;
}

/** What waits for the manager: how many (as their badge says it), each request, and the desk's address of the queue (null: none known). */
export interface WeeklyQueue {
  count: string;
  lines: readonly WeeklyDecision[];
  address: string | null;
}

export interface WeeklyWords {
  /** The language the words are in (`en-US`). */
  language: string;
  note(input: { from: string; to: string; lines: readonly WeeklyLine[]; queue: WeeklyQueue }): string;
}

const KEYS = {
  heading: 'email:leaveWeekly.heading',
  line: 'email:leaveWeekly.line',
  range: 'email:leaveWeekly.range',
  morning: 'email:leaveWeekly.morning',
  afternoon: 'email:leaveWeekly.afternoon',
  why: 'email:leaveWeekly.why',
  decisions: 'email:leaveWeekly.decisions',
  decision: 'email:leaveWeekly.decision',
  openQueue: 'email:leaveWeekly.openQueue',
  queueClear: 'email:leaveWeekly.queueClear',
  fullHouse: 'email:leaveWeekly.fullHouse',
} as const;

type Run = { first: string; last: string; part: 'am' | 'pm' | null };

/** The days as runs: whole days in a row join; a half day, or a gap of a day, starts another. */
export function runsOf(days: WeeklyLine['days']): Run[] {
  const out: Run[] = [];
  for (const one of [...days].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))) {
    const part = one.parts.includes('am') && one.parts.includes('pm') ? null : (one.parts[0] ?? null);
    const last = out.at(-1);
    if (last !== undefined && part === null && last.part === null && core.addDays(last.last, 1) === one.day) last.last = one.day;
    else out.push({ first: one.day, last: one.day, part });
  }
  return out;
}

/** The words in a locale (`en_US`, `de_DE`…); US English for one with none. */
export async function weeklyWordsFor(locale: string): Promise<WeeklyWords> {
  const i18n = await createServerI18n({ locale });
  const tag = intlTagForLocale(locale);
  const format = (civil: string, withYear: boolean): string =>
    new Intl.DateTimeFormat(tag, { weekday: 'short', day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(`${civil}T12:00:00Z`));
  const t = (key: keyof typeof KEYS, values: Record<string, unknown> = {}): string => i18n.t(KEYS[key], values);
  const list = new Intl.ListFormat(tag, { style: 'long', type: 'conjunction' });
  const run = (one: Run): string => {
    if (one.part === 'am') return t('morning', { day: format(one.first, false) });
    if (one.part === 'pm') return t('afternoon', { day: format(one.first, false) });
    return one.first === one.last ? format(one.first, false) : t('range', { first: format(one.first, false), last: format(one.last, false) });
  };
  // A request's days with the year on the last, and on the first too when it is another year's.
  const dates = (first: string | null, last: string | null): string => {
    const [a, b] = [first ?? last, last ?? first];
    if (a === null || b === null) return '';
    return a === b ? format(a, true) : t('range', { first: format(a, a.slice(0, 4) !== b.slice(0, 4)), last: format(b, true) });
  };
  const waiting = (queue: WeeklyQueue): string => {
    if (queue.lines.length === 0) return t('queueClear');
    const list = [t('decisions', { count: queue.count }), ...queue.lines.map((one) => t('decision', { dates: dates(one.first, one.last), days: one.units / 1000 }))].join('\n');
    return queue.address === null ? list : `${list}\n\n${t('openQueue', { address: queue.address })}`;
  };
  return {
    language: tag,
    note({ from, to, lines, queue }) {
      const heading = t('heading', { range: t('range', { first: format(from, false), last: format(to, true) }) });
      const names = lines.map((line) => t('line', { name: line.name, days: list.format(runsOf(line.days).map(run)) }));
      const away = lines.length === 0 ? t('fullHouse') : [heading, names.join('\n')].join('\n\n');
      return [waiting(queue), away, t('why')].join('\n\n');
    },
  };
}
