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
import type { PublicWideningRow } from './appsApi.js';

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

/**
 * What is asked, a sentence per table: an app may serve one table through
 * several entries (a guest's, a member's, one per state), and a version that
 * lets each of them take one more field asks one thing, not eight.
 */
export function wideningSentences(rows: readonly PublicWideningRow[]): { key: string; sentence: string }[] {
  const byTable = new Map<string, PublicWideningRow[]>();
  for (const row of rows) {
    const key = `${row.owner}:${row.table ?? row.ref}`;
    byTable.set(key, [...(byTable.get(key) ?? []), row]);
  }
  return [...byTable].map(([key, group]) => {
    const all = (pick: (row: PublicWideningRow) => readonly string[]) => [...new Set(group.flatMap(pick))];
    const [shown, filled] = [all((row) => row.columns), all((row) => row.writes ?? [])];
    const names = (columns: readonly string[]) => listed(columns.map(human), 'unit');
    const does = [
      ...(shown.length === 0 ? [] : [t('studio:publicWider.doesSee', 'see {columns}', { columns: names(shown) })]),
      ...(filled.length === 0 ? [] : [t('studio:publicWider.doesFill', 'fill in {columns}', { columns: names(filled) })]),
      ...new Set(all((row) => row.methods).map(doing)),
      ...(group.some((row) => row.rows) ? [t('studio:publicWider.doesReach', 'reach more entries')] : []),
      ...(group.some((row) => row.freer === true) ? [t('studio:publicWider.doesFreer', 'do this with other or fewer checks than before')] : []),
    ];
    return {
      key,
      sentence: t('studio:publicWider.sentence', 'In “{place}”, visitors could also {does}.', {
        place: human(group[0]!.table ?? group[0]!.ref),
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
