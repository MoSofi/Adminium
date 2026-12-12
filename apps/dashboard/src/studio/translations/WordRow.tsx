// SPDX-License-Identifier: AGPL-3.0-only
/**
 * One word of the editor: its part and key, the English (struck old English
 * above it when the English changed under an edit), the word in the language
 * (one field per plural category for a plural), and its state: one origin
 * chip, then the actions that state offers.
 *
 * The chips: Shipped · Every install · This install · Edited by · AI
 * draft · AI approved · Untranslated · No longer used · Locked (· legal kit),
 * with English changed beside the edit it sits under.
 *
 * A field saves when it loses focus with a changed, non-empty value; a plural's
 * fields save together when the focus leaves the group, in the package's own
 * form. A cleared field goes back to what it was: Reset is how an edit goes.
 */
import { Archive, Check, CircleDashed, History, Layers, Lock, Package, PenLine, RotateCcw, Sparkles, Store, Trash2, UserPen, CopyPlus, type LucideIcon } from 'lucide-react';
import { Fragment, useId, useState, type FocusEvent, type ReactNode } from 'react';
import { Checkbox, cn } from '@adminium/ui';

import type { PackageWord, PackageWords } from '../../api/i18n.js';
import { t } from '../../i18n/t.js';
import { Chip, type ChipTone, longDate, partTag, shortDate } from './atoms.js';
import { pluralFields, sampleNumbers } from './plural.js';

/** What a row may do; each resolves when the server answered. */
export interface RowActions {
  save: (word: PackageWord, value: string) => Promise<unknown>;
  reset: (word: PackageWord) => void;
  stillRight: (word: PackageWord) => void;
  approve: (word: PackageWord) => void;
  writeLocked: (word: PackageWord) => void;
  copyToEvery: (word: PackageWord) => void;
}

export interface RowContext {
  words: PackageWords;
  /** The language's own name. */
  language: string;
  /** The install the editor shows: `''` for every install. */
  install: string;
  /** The words in this language are all locked and shipped: no inputs, no ticks. */
  lockedLanguage: boolean;
  q: string;
  /** Run id → when it started, for "AI draft · run of <date>". */
  runs: ReadonlyMap<string, number | null>;
}

/** The text a word shows in the language: the edit, else what ships. */
export function currentValue(word: PackageWord): string {
  return word.edit?.value ?? word.shipped ?? '';
}

const FIELD =
  'w-full rounded-[9px] border border-border-strong bg-surface px-[11px] text-[13.5px] text-fg outline-none placeholder:text-fg-subtle focus:border-accent focus:shadow-[0_0_0_1px_var(--color-accent)]';

/** The English with the search marked. */
function Marked({ text, q }: { text: string; q: string }): ReactNode {
  const needle = q.trim().toLowerCase();
  if (needle === '') return text;
  const out: ReactNode[] = [];
  const low = text.toLowerCase();
  let at = 0;
  for (let i = low.indexOf(needle); i >= 0; i = low.indexOf(needle, at)) {
    if (i > at) out.push(<Fragment key={`t${at}`}>{text.slice(at, i)}</Fragment>);
    out.push(
      <mark key={`m${i}`} className="rounded-[3px] bg-warn-soft-solid px-px text-inherit">
        {text.slice(i, i + needle.length)}
      </mark>,
    );
    at = i + needle.length;
  }
  if (at < text.length) out.push(<Fragment key={`t${at}`}>{text.slice(at)}</Fragment>);
  return out;
}

interface ChipSpec {
  tone: ChipTone;
  icon: LucideIcon;
  label: string;
}

function editChip(word: PackageWord, ctx: RowContext): ChipSpec | null {
  const edit = word.edit;
  if (edit === null) return null;
  const when = shortDate(edit.at);
  if (edit.origin === 'ai') {
    if (edit.approvedBy !== null || edit.approvedAt !== null) {
      return {
        tone: 'pos',
        icon: Check,
        label: t('studio:translations.chip.aiApproved', 'AI · approved by {name}, {date}', { name: edit.approvedBy?.name ?? '—', date: shortDate(edit.approvedAt ?? edit.at) }),
      };
    }
    const started = edit.runId === null ? null : (ctx.runs.get(edit.runId) ?? null);
    return { tone: 'info', icon: Sparkles, label: t('studio:translations.chip.aiDraft', 'AI draft · run of {date}', { date: shortDate(started ?? edit.at) }) };
  }
  const name = edit.by?.name ?? null;
  if (ctx.install !== '') {
    if (edit.own) {
      return { tone: 'line', icon: Store, label: name === null ? t('studio:translations.chip.thisInstallAt', 'This install · {date}', { date: when }) : t('studio:translations.chip.thisInstall', 'This install · {name}, {date}', { name, date: when }) };
    }
    return { tone: 'line', icon: Layers, label: name === null ? t('studio:translations.chip.everyInstallAt', 'Every install · {date}', { date: when }) : t('studio:translations.chip.everyInstall', 'Every install · {name}, {date}', { name, date: when }) };
  }
  if (edit.origin === 'import') return { tone: 'line', icon: UserPen, label: t('studio:translations.chip.imported', 'Imported · {date}', { date: when }) };
  return { tone: 'line', icon: UserPen, label: name === null ? t('studio:translations.chip.editedAt', 'Edited · {date}', { date: when }) : t('studio:translations.chip.edited', 'Edited by {name}, {date}', { name, date: when }) };
}

function chipsOf(word: PackageWord, ctx: RowContext): ChipSpec[] {
  if (word.state === 'unused') {
    return [{ tone: 'muted', icon: Archive, label: t('studio:translations.chip.unused', 'No longer used since {date}', { date: shortDate(word.unusedSince ?? Date.now()) }) }];
  }
  if (word.state === 'locked' || ctx.lockedLanguage) {
    const legal = word.lock?.kind === 'legal';
    const open = word.lock !== null && !word.lock.shipped && word.edit === null;
    return [
      {
        tone: open ? 'warn' : 'muted',
        icon: Lock,
        label: legal && ctx.words.scope !== 'kit:legal' ? t('studio:translations.chip.lockedKit', 'Locked · legal kit') : t('studio:translations.chip.locked', 'Locked'),
      },
    ];
  }
  const chips: ChipSpec[] = [];
  if (word.states.includes('changed')) chips.push({ tone: 'warn', icon: History, label: t('studio:translations.filter.changed', 'English changed') });
  const edit = editChip(word, ctx);
  if (edit !== null) chips.push(edit);
  else if (word.state === 'untranslated') chips.push({ tone: 'muted', icon: CircleDashed, label: t('studio:translations.filter.untranslated', 'Untranslated') });
  else chips.push({ tone: 'muted', icon: Package, label: t('studio:translations.filter.shipped', 'Shipped') });
  return chips;
}

function Action({ icon: Icon, children, onClick, testId }: { icon: LucideIcon; children: ReactNode; onClick: () => void; testId?: string }): ReactNode {
  return (
    <button type="button" onClick={onClick} data-testid={testId} className="inline-flex items-center gap-1 rounded-[4px] text-[12.5px] font-bold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
      <Icon aria-hidden="true" className="size-[13px]" />
      {children}
    </button>
  );
}

type SaveState = 'idle' | 'saving' | 'saved' | { error: string };

export function WordRow(props: { word: PackageWord; ctx: RowContext; actions: RowActions; selected: boolean; onSelect: (on: boolean) => void }): ReactNode {
  const { word, ctx, actions } = props;
  const { words } = ctx;
  const current = currentValue(word);
  const plural = pluralFields(words.plural, word.plural, word.english, current);
  const [draft, setDraft] = useState(current);
  const [forms, setForms] = useState<Record<string, string>>(plural?.initial ?? {});
  const [state, setState] = useState<SaveState>('idle');
  const statusId = useId();
  const fieldId = useId();
  const locked = word.state === 'locked' || ctx.lockedLanguage;
  const unused = word.state === 'unused';
  const editable = !locked && !unused;

  const commit = (value: string): void => {
    if (value.trim() === '' || value === current) {
      if (value.trim() === '') {
        setDraft(current);
        setForms(plural?.initial ?? {});
      }
      return;
    }
    setState('saving');
    actions.save(word, value).then(
      () => setState('saved'),
      (err: unknown) => setState({ error: err instanceof Error ? err.message : String(err) }),
    );
  };
  const commitForms = (event: FocusEvent<HTMLDivElement>): void => {
    if (plural === null || event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    if (plural.categories.every((category) => (forms[category] ?? '').trim() === '')) {
      setForms(plural.initial);
      return;
    }
    commit(plural.join(forms));
  };

  const changed = word.states.includes('changed');
  const edit = word.edit;
  const acts: ReactNode[] = [];
  let help: string | null = null;
  if (unused) {
    if (word.deleteAt !== null) help = t('studio:translations.row.deleteAt', 'Deleted on {date}, 90 days after the update dropped it.', { date: longDate(word.deleteAt) });
    acts.push(
      <Action key="delete" icon={Trash2} onClick={() => actions.reset(word)} testId="word-delete-now">
        {t('studio:translations.row.deleteNow', 'Delete now')}
      </Action>,
    );
  } else if (locked) {
    if (word.lock !== null && !word.lock.shipped && !ctx.lockedLanguage) {
      if (edit === null) help = t('studio:translations.row.lockedUnwritten', 'Customers see the English until it is written.');
      acts.push(
        <Action key="write" icon={PenLine} onClick={() => actions.writeLocked(word)} testId="word-write-locked">
          {edit === null ? t('studio:translations.row.write', 'Write it…') : t('studio:translations.row.change', 'Change it…')}
        </Action>,
      );
    }
  } else {
    if (word.state === 'ai' && edit !== null) {
      acts.push(
        <Action key="approve" icon={Check} onClick={() => actions.approve(word)} testId="word-approve">
          {t('studio:translations.row.approve', 'Approve')}
        </Action>,
      );
    }
    if (changed && edit !== null) {
      acts.push(
        <Action key="still" icon={Check} onClick={() => actions.stillRight(word)} testId="word-still-right">
          {t('studio:translations.row.stillRight', 'Still right')}
        </Action>,
      );
      help =
        word.shipped === null
          ? t('studio:translations.row.keptNoShipped', 'Your edit was kept.')
          : t('studio:translations.row.kept', 'Your edit was kept. Shipped {language} now reads “{shipped}”.', { language: ctx.language, shipped: word.shipped });
    }
    if (edit !== null && word.state !== 'ai') {
      acts.push(
        <Action key="reset" icon={RotateCcw} onClick={() => actions.reset(word)} testId="word-reset">
          {ctx.install === '' && !changed ? t('studio:translations.row.reset', 'Reset') : t('studio:translations.row.resetShipped', 'Reset to shipped')}
        </Action>,
      );
      if (!changed && ctx.install !== '' && !edit.own && word.shipped !== null) help = t('studio:translations.row.shipped', 'Shipped: “{shipped}”.', { shipped: word.shipped });
    }
    if (edit !== null && edit.own && edit.install !== '') {
      acts.push(
        <Action key="copy" icon={CopyPlus} onClick={() => actions.copyToEvery(word)} testId="word-copy-every">
          {t('studio:translations.copyEvery', 'Copy to every install')}
        </Action>,
      );
    }
  }

  const tags: string[] = [];
  if (word.plural !== null) tags.push(t('studio:translations.tag.plural', 'Plural'));
  if (word.keyedByEnglish) tags.push(t('studio:translations.tag.keyed', 'Keyed by its English'));
  if (word.accessibleName) tags.push(t('studio:translations.tag.screenReader', 'Screen-reader name'));

  const placeholder =
    word.part === 'customer'
      ? t('studio:translations.row.untranslatedCustomers', 'Untranslated: customers see the English')
      : t('studio:translations.row.untranslatedPeople', 'Untranslated: people see the English');
  const label = t('studio:translations.row.field', '{key} in {language}', { key: word.key, language: ctx.language });
  const status =
    state === 'saving' ? t('studio:translations.row.saving', 'Saving…') : state === 'saved' ? t('studio:translations.row.saved', 'Saved') : typeof state === 'object' ? state.error : '';

  let field: ReactNode;
  if (locked) {
    const open = word.lock !== null && !word.lock.shipped && edit === null && !ctx.lockedLanguage;
    field = (
      <div
        className={cn(
          'flex min-h-[38px] items-center gap-2 rounded-[9px] border-[1.5px] border-dashed border-border-strong bg-surface-3 px-[11px] py-[7px] text-[13.5px]',
          open ? 'font-semibold text-fg-muted' : 'font-bold text-fg',
        )}
        data-part="locked-field"
      >
        <Lock aria-hidden="true" className="size-3.5 shrink-0" />
        {open ? (
          <span>{t('studio:translations.row.notWritten', 'Not written: needs your typed confirmation')}</span>
        ) : (
          <span lang={words.tag} dir={words.dir}>
            {current}
          </span>
        )}
      </div>
    );
  } else if (plural !== null) {
    field = (
      <div className="grid grid-cols-[74px_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5" onBlur={commitForms} role="group" aria-label={label} data-part="plural-fields">
        {plural.categories.map((category) => {
          const id = `${fieldId}-${category}`;
          return (
            <Fragment key={category}>
              <label htmlFor={id} className="flex flex-col text-[11.5px] font-bold text-fg" lang="en" dir="ltr">
                {category}
                <small className="font-mono text-[10.5px] font-medium text-fg-subtle">{sampleNumbers(words.tag, category)}</small>
              </label>
              <input
                id={id}
                lang={words.tag}
                dir={words.dir}
                value={forms[category] ?? ''}
                disabled={unused}
                onChange={(event) => setForms({ ...forms, [category]: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                }}
                aria-describedby={statusId}
                className={cn(FIELD, 'min-h-[34px] px-2.5 py-1.5 text-[13px]', changed && 'border-warn shadow-[0_0_0_1px_var(--color-warn)]')}
                data-category={category}
              />
            </Fragment>
          );
        })}
      </div>
    );
  } else {
    field = (
      // Grows with its words: a long sentence is read whole, not cut at the field's edge.
      <textarea
        id={fieldId}
        rows={1}
        aria-label={label}
        aria-describedby={statusId}
        lang={words.tag}
        dir={words.dir}
        value={draft}
        placeholder={word.state === 'untranslated' ? placeholder : undefined}
        readOnly={unused}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => commit(draft)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            event.currentTarget.blur();
          }
          if (event.key === 'Escape') setDraft(current);
        }}
        className={cn(FIELD, 'min-h-[38px] resize-none py-2 [field-sizing:content]', changed && 'border-warn shadow-[0_0_0_1px_var(--color-warn)]', unused && 'opacity-70')}
        data-part="word-field"
      />
    );
  }

  const chips = chipsOf(word, ctx);
  return (
    <li
      className={cn(
        'grid grid-cols-[34px_minmax(0,.95fr)_minmax(0,1.15fr)_214px] items-start gap-3.5 border-b border-border px-5 py-3',
        unused && 'bg-surface-2',
        props.selected && 'bg-accent-soft-solid',
      )}
      data-word={`${word.part}:${word.key}`}
      data-state={word.state}
    >
      <span className="pt-2.5">
        {editable ? <Checkbox checked={props.selected} onCheckedChange={(on) => props.onSelect(on === true)} aria-label={t('studio:translations.row.select', 'Select {key}', { key: word.key })} /> : null}
      </span>
      <div className={cn('min-w-0', unused && 'opacity-70')}>
        <div className="mb-[5px] flex flex-wrap items-center gap-1.5">
          <span className="text-[10.5px] font-bold uppercase tracking-[0.04em] text-fg-subtle">{partTag(word.part)}</span>
          <code lang="en" dir="ltr" className="font-mono text-[11px] font-medium text-fg-subtle [overflow-wrap:anywhere]">
            {word.key}
          </code>
          {tags.map((tag) => (
            <Chip key={tag} tone="line">
              {tag}
            </Chip>
          ))}
        </div>
        {changed && edit?.sourceText !== null && edit?.sourceText !== undefined ? (
          <del lang="en" dir="ltr" className="mb-[3px] block text-[12.5px] font-semibold text-fg-subtle" data-part="old-english">
            {edit.sourceText}
          </del>
        ) : null}
        <p lang="en" dir="ltr" className="text-[13.5px] font-semibold leading-[1.45] text-fg [overflow-wrap:anywhere]">
          <Marked text={word.english} q={ctx.q} />
        </p>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        {field}
        {help === null ? null : <p className="text-[11.5px] font-semibold leading-[1.45] text-fg-muted">{help}</p>}
        <p id={statusId} aria-live="polite" className={cn('text-[11.5px] font-semibold', typeof state === 'object' ? 'text-danger' : 'text-fg-muted', status === '' && 'sr-only')}>
          {status}
        </p>
      </div>
      <div className="flex flex-col items-start gap-[7px]">
        {chips.map((chip) => (
          <Chip key={chip.label} tone={chip.tone} icon={chip.icon}>
            {chip.label}
          </Chip>
        ))}
        {acts.length === 0 ? null : <div className="flex flex-wrap gap-x-3 gap-y-1">{acts}</div>}
      </div>
    </li>
  );
}

