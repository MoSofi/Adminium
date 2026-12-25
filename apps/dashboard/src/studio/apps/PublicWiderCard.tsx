// SPDX-License-Identifier: MIT
/**
 * An update's "Lets visitors see or do more" card: the public endpoints the new
 * version would widen for the visitors who already use them — a column a
 * shop page now reads, a field they may now fill, a method, a filter or a
 * check loosened — a sentence for each table, and the operator's say on it.
 *
 * Unticked by default: the server refuses such an update unless it is
 * allowed (`publicWider: true`), so Update waits for the tick, and the hint
 * under it says why. Someone who may not manage API keys is told it is not
 * theirs to allow.
 */
import { Checkbox } from '@adminium/ui';
import { Dot, Eye } from 'lucide-react';

import { getI18nInstance, t } from '../../i18n/t.js';
import type { PublicWideningChange, PublicWideningRow } from './appsApi.js';

const CARD = 'rounded-[14px] border border-warn/30 bg-warn-soft p-[18px]';

/** `legal_version` → "legal version". */
const human = (name: string) => name.replace(/[_.]/g, ' ');

function listed(words: readonly string[], type: 'conjunction' | 'unit'): string {
  const language = getI18nInstance()?.language ?? 'en-US';
  // English as the design writes it, with no comma before the last word.
  const locale = language.toLowerCase().startsWith('en') ? 'en-GB' : language.replace(/_/g, '-');
  try {
    return new Intl.ListFormat(locale, { style: 'long', type }).format(words);
  } catch {
    return words.join(', ');
  }
}

/** What a newly taken method lets a visitor do. */
function doing(method: string): string {
  switch (method) {
    case 'GET':
      return t('studio:publicWider.doesRead', 'look entries up');
    case 'POST':
      return t('studio:publicWider.doesAdd', 'add entries');
    case 'DELETE':
      return t('studio:publicWider.doesRemove', 'delete entries');
    default:
      return t('studio:publicWider.doesChange', 'change entries');
  }
}

/** What one change lets a visitor do. The server says which kinds there are; one this dashboard does not know is said as new. */
function changed(kind: string, columns: string, values: string): string {
  switch (kind) {
    case 'see':
      return t('studio:publicWider.doesSee', 'see {columns}', { columns });
    case 'fill':
      return t('studio:publicWider.doesFill', 'fill in {columns}', { columns });
    case 'reach':
      return t('studio:publicWider.doesReach', 'reach more entries');
    case 'find':
      return t('studio:publicWider.doesFind', 'search, filter or sort by {columns}', { columns });
    case 'set':
      return t('studio:publicWider.doesSet', 'set {columns} to {values}', { columns, values });
    case 'any':
      return t('studio:publicWider.doesAny', 'set {columns} to any value', { columns });
    case 'when':
      return t('studio:publicWider.doesWhen', 'change entries in more cases');
    case 'empty':
      return t('studio:publicWider.doesEmpty', 'leave {columns} empty', { columns });
    case 'given':
      return t('studio:publicWider.doesGiven', 'get another starting value for {columns}: {values}', { columns, values });
    case 'unset':
      return t('studio:publicWider.doesUnset', 'get no starting value for {columns} any more', { columns });
    case 'limits':
      return t('studio:publicWider.doesLimits', 'do this more often, or with more at once');
    case 'signin':
      return t('studio:publicWider.doesSignin', 'do this with another or a weaker sign-in, or without one');
    case 'robots':
      return t('studio:publicWider.doesRobots', 'do this without the check against robots');
    case 'checks':
      return t('studio:publicWider.doesChecks', 'send entries that a check refused before');
    case 'along':
      return t('studio:publicWider.doesAlong', 'send {columns} along with an entry', { columns });
    case 'open':
      return t('studio:publicWider.doesOpen', 'open the files in {columns}', { columns });
    case 'upload':
      return t('studio:publicWider.doesUpload', 'upload files into {columns}', { columns });
    case 'left':
      return t('studio:publicWider.doesLeft', 'see more about what is still free');
    case 'count':
      return t('studio:publicWider.doesCount', 'see how many entries there are');
    case 'mail':
      return t('studio:publicWider.doesMail', 'have another email sent');
    case 'pay':
      return t('studio:publicWider.doesPay', 'be sent to pay for an entry');
    case 'link':
      return t('studio:publicWider.doesLink', 'open or change entries through a link of their own');
    case 'ended':
      return t('studio:publicWider.doesEnded', 'use a link after it has ended');
    case 'text':
      return t('studio:publicWider.doesText', 'write links, long numbers or longer text in {columns}', { columns });
    case 'book':
      return t('studio:publicWider.doesBook', 'book or sign up by themselves');
    case 'others':
      return t('studio:publicWider.doesOthers', 'see or do things for another person');
    case 'person':
      return t('studio:publicWider.doesPerson', 'be matched to a person by their email address');
    case 'names':
      return t('studio:publicWider.doesNames', 'name entries they cannot see');
    case 'download':
      return t('studio:publicWider.doesDownload', 'download what is kept about them');
    case 'forget':
      return t('studio:publicWider.doesForget', 'delete more of what is kept about them');
    case 'cascade':
      return t('studio:publicWider.doesCascade', 'delete entries together with what hangs on them');
    case 'try':
      return t('studio:publicWider.doesTry', 'try an entry out without sending it');
    case 'twice':
      return t('studio:publicWider.doesTwice', 'send the same entry twice');
    case 'closed':
      return t('studio:publicWider.doesClosed', 'do this at times when it was closed');
    case 'who':
      return t('studio:publicWider.doesWho', 'do this though it was not open to them before');
    case 'stay':
      return t('studio:publicWider.doesStay', 'stay signed in for longer');
    case 'enter':
      return t('studio:publicWider.doesEnter', 'sign in with {columns}', { columns });
    default:
      return t('studio:publicWider.doesOther', 'do something new that has no words yet ({columns})', { columns });
  }
}

/** Each change once: those of one kind together, a value to set by its own column. */
function doingMore(changes: readonly PublicWideningChange[], names: (columns: readonly string[]) => string): string[] {
  const kinds = new Map<string, { kind: string; columns: Set<string>; values: Set<string> }>();
  for (const change of changes) {
    const key = change.kind === 'set' || change.kind === 'given' ? `${change.kind}:${(change.columns ?? []).join()}` : change.kind;
    const one = kinds.get(key) ?? { kind: change.kind, columns: new Set(), values: new Set() };
    // A word nobody here knows is named by itself.
    for (const column of change.columns ?? [change.word]) one.columns.add(column);
    for (const value of change.values ?? []) one.values.add(value);
    kinds.set(key, one);
  }
  return [...kinds.values()].map((one) => changed(one.kind, names([...one.columns]), listed([...one.values], 'unit')));
}

/**
 * What is asked, a sentence per table: an app may serve one table through
 * several entries (a guest's, a member's, one per state), and a version that
 * lets each of them take one more field asks one thing, not eight.
 */
export function wideningSentences(rows: readonly PublicWideningRow[]): { key: string; sentence: string }[] {
  const names = (columns: readonly string[]) => listed([...new Set(columns)].map(human), 'unit');
  /** What each place would newly do: the table, or the rows sent with one of its entries. */
  const places = new Map<string, { place: string; rows: PublicWideningRow[]; changes: PublicWideningChange[] }>();
  const at = (row: PublicWideningRow, part?: string) => {
    const [table, key] = [human(row.table ?? row.ref), `${row.owner}:${row.table ?? row.ref}${part === undefined ? '' : `:${part}`}`];
    const there = places.get(key) ?? { place: part === undefined ? table : `${table} (${human(part)})`, rows: [], changes: [] };
    places.set(key, there);
    return there;
  };
  for (const row of rows) {
    const elsewhere = (row.changes ?? []).filter((change) => change.in !== undefined);
    if (elsewhere.length === 0 || (row.changes ?? []).length > elsewhere.length || row.columns.length + row.methods.length + (row.writes ?? []).length > 0) at(row).rows.push(row);
    at(row).changes.push(...(row.changes ?? []).filter((change) => change.in === undefined));
    for (const change of elsewhere) at(row, change.in).changes.push(change);
  }
  return [...places]
    .filter(([, one]) => one.rows.length + one.changes.length > 0)
    .map(([key, one]) => {
      const all = (pick: (row: PublicWideningRow) => readonly string[]) => [...new Set(one.rows.flatMap(pick))];
      // A column shown that was withheld is seen like any other.
      const of = (kind: string) => one.changes.filter((change) => change.kind === kind).flatMap((change) => change.columns ?? []);
      const [shown, filled] = [[...all((row) => row.columns), ...of('see')], [...all((row) => row.writes ?? []), ...of('fill')]];
      const does = [
        ...(shown.length === 0 ? [] : [t('studio:publicWider.doesSee', 'see {columns}', { columns: names(shown) })]),
        ...(filled.length === 0 ? [] : [t('studio:publicWider.doesFill', 'fill in {columns}', { columns: names(filled) })]),
        ...new Set(all((row) => row.methods).map(doing)),
        ...doingMore(one.changes.filter((change) => change.kind !== 'see' && change.kind !== 'fill'), names),
        // Said without what it is (a server that lists no changes).
        ...(one.rows.some((row) => row.rows && row.changes === undefined) ? [t('studio:publicWider.doesReach', 'reach more entries')] : []),
      ];
      return {
        key,
        sentence: t('studio:publicWider.sentence', 'In “{place}”, visitors could also {does}.', {
          place: one.place,
          does: does.length === 0 ? t('studio:publicWider.doesMore', 'do more') : listed(does, 'conjunction'),
        }),
      };
    });
}

/** The sentences as a list: on an update's check, and where a person allows a folder app's access. */
export function PublicWiderList({ rows }: { rows: readonly PublicWideningRow[] }) {
  return (
    <ul className="mb-[13px] flex flex-col gap-[7px]">
      {wideningSentences(rows).map(({ key, sentence }) => (
        <li key={key} className="flex items-start gap-2 text-[12.5px] leading-[1.45] text-fg" data-widening={key}>
          <Dot aria-hidden className="mt-px size-3.5 shrink-0 text-warn" />
          <span>{sentence}</span>
        </li>
      ))}
    </ul>
  );
}

/** The words under Update while the card holds it; null when nothing does. */
export function publicWiderHold(rows: readonly PublicWideningRow[], allowed: boolean): string | null {
  if (rows.length === 0 || allowed) return null;
  return t('studio:publicWider.hold', 'Tick “Allow it” to let visitors see or do more, or keep the running version.');
}

export function PublicWiderCard({
  rows,
  checked,
  onChange,
  disabled = false,
}: {
  rows: readonly PublicWideningRow[];
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  if (rows.length === 0) return null;
  return (
    <section className={CARD} data-testid="update-public-wider">
      <h3 className="mb-[11px] flex items-center gap-[9px]">
        <Eye aria-hidden className="size-4 text-warn" />
        <span className="text-[13.5px] font-extrabold tracking-[-0.01em]">{t('studio:publicWider.title', 'Lets visitors see or do more')}</span>
      </h3>
      <p className="mb-2.5 text-[12.5px] leading-[1.5] text-fg-muted">
        {t('studio:publicWider.intro', 'With this version visitors could do more than with the one running now:')}
      </p>
      <PublicWiderList rows={rows} />
      <label className="flex cursor-pointer items-start gap-[9px]">
        <Checkbox checked={checked} disabled={disabled} onCheckedChange={(next) => onChange(next === true)} />
        <span className="text-[12.5px] font-bold">{t('studio:publicWider.allow', 'Allow it')}</span>
      </label>
      {disabled ? (
        <p className="mt-1.5 text-[11.5px] leading-[1.45] text-fg-subtle">
          {t('studio:publicWider.notYours', 'Only someone who may manage API keys can allow this.')}
        </p>
      ) : null}
    </section>
  );
}
