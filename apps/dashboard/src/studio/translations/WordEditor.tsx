// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The word editor: one package's words in one language.
 *
 * - Install / Part / Search. The search waits for typing to pause, and covers
 *   the keys, the English and the words in the language; the server caps it.
 * - Filter pills with their counts, zeros kept (All, Untranslated, English
 *   changed, AI draft, Locked, No longer used).
 * - With a selection, the bulk bar: Approve n, Approve the run of <date>,
 *   Approve all AI drafts.
 * - The rows (`WordRow`), then "Show more".
 * - A filter with nothing in it says so, with the way back.
 * - A language the legal kit ships is locked whole: its banner, no
 *   inputs, no ticks.
 *
 * The English column, keys and tags stay left to right; a translated field
 * takes the language's direction.
 *
 * The core's words are read here as every package's are, and written through
 * the core's own routes (`PUT`/`DELETE /i18n/keys`), which keep its checks
 * and its budget; "Still right" and approving work on it as on any package.
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Archive, CircleCheck, CircleDashed, History, List, Lock, PackageCheck, Scale, Search, SearchX, Sparkles, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button, Select, Spinner, buttonVariants, cn } from '@adminium/ui';
import type { Namespace } from '@adminium/i18n';

import {
  approveDrafts,
  confirmPackageWord,
  fetchLockedWords,
  fetchPackageWords,
  putKey,
  putPackageWord,
  resetKey,
  resetPackageWord,
  type ApproveWhich,
  type LockedWord,
  type LockedWords,
  type PackageWord,
  type PackageWords,
  type WordFilter,
} from '../../api/i18n.js';
import { resyncOverrides } from '../../i18n/setup.js';
import { t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { LockedWordDialog } from '../../settings/LockedWordDialog.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { FillButton, NoConnectionBanner, useFillGate } from './ai.js';
import { CARD, Chip, EmptyState, HEAD_CELL, num, packageAddress, partName, shortDate, SOURCE_TAG } from './atoms.js';
import { CopyToEveryInstallDialog } from './CopyToEveryInstall.js';
import { exportAddress, exportsWords } from './ExportPage.js';
import { FillDialog } from './FillDialog.js';
import { packageQuery } from './PackagePage.js';
import { pluralCategories } from './plural.js';
import { RunCard } from './RunCard.js';
import { WordRow, type RowActions, type RowContext } from './WordRow.js';

const PAGE = 50;
const DEBOUNCE_MS = 250;
const CORE = 'workspace';
const KIT = 'kit:legal';

const FILTERS: readonly { id: Exclude<WordFilter, 'edited' | 'shipped'>; icon: LucideIcon }[] = [
  { id: 'all', icon: List },
  { id: 'untranslated', icon: CircleDashed },
  { id: 'changed', icon: History },
  { id: 'ai', icon: Sparkles },
  { id: 'locked', icon: Lock },
  { id: 'unused', icon: Archive },
];

function filterName(id: WordFilter): string {
  switch (id) {
    case 'all':
      return t('studio:translations.filter.all', 'All');
    case 'untranslated':
      return t('studio:translations.filter.untranslated', 'Untranslated');
    case 'changed':
      return t('studio:translations.filter.changed', 'English changed');
    case 'ai':
      return t('studio:translations.filter.ai', 'AI draft');
    case 'locked':
      return t('studio:translations.filter.locked', 'Locked');
    case 'unused':
      return t('studio:translations.filter.unused', 'No longer used');
    case 'edited':
      return t('studio:translations.filter.edited', 'Edited');
    case 'shipped':
      return t('studio:translations.filter.shipped', 'Shipped');
  }
}

const STATES: readonly WordFilter[] = ['all', 'untranslated', 'changed', 'ai', 'locked', 'unused', 'edited', 'shipped'];

interface EditorSearch {
  install: string;
  part: string;
  q: string;
  state: WordFilter;
}

function readSearch(raw: Record<string, unknown>): EditorSearch {
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  const state = text(raw['state']);
  return { install: text(raw['install']), part: text(raw['part']), q: text(raw['q']), state: (STATES as readonly string[]).includes(state) ? (state as WordFilter) : 'all' };
}

/** A filter with nothing in it, and the way back. */
function Empty({ filter, q, language, packageName, total, onAll, onClear }: { filter: WordFilter; q: string; language: string; packageName: string; total: number; onAll: () => void; onClear: () => void }): ReactNode {
  if (q.trim() !== '') {
    return (
      <EmptyState
        icon={SearchX}
        testId="translations-empty"
        title={t('studio:translations.empty.search', 'No words match “{q}”', { q: q.trim() })}
        body={<p>{t('studio:translations.empty.searchBody', 'The search looks at the keys, the English and the {language} words.', { language })}</p>}
      >
        <Button variant="secondary" onClick={onClear}>
          {t('studio:translations.empty.clear', 'Clear the search')}
        </Button>
      </EmptyState>
    );
  }
  const spec: Record<WordFilter, { icon: LucideIcon; title: string; body: string }> = {
    all: { icon: CircleCheck, title: t('studio:translations.empty.all', 'No words in this part'), body: t('studio:translations.empty.allBody', 'Pick another part to see its words.') },
    untranslated: {
      icon: CircleCheck,
      title: t('studio:translations.empty.untranslated', 'No untranslated words in {language}', { language }),
      body: t('studio:translations.empty.untranslatedBody', 'Every word here is written: shipped, edited or drafted.'),
    },
    changed: {
      icon: History,
      title: t('studio:translations.empty.changed', 'No English changes in {language}', { language }),
      body: t('studio:translations.empty.changedBody', 'No English word changed under an edit here since it was made.'),
    },
    ai: {
      icon: Sparkles,
      title: t('studio:translations.empty.ai', 'No AI drafts in {language}', { language }),
      body: t('studio:translations.empty.aiBody', 'Fill with AI writes drafts here for you to read and approve. Every {language} word in {name} was written by a person or shipped with it.', {
        language,
        name: packageName,
      }),
    },
    locked: {
      icon: Lock,
      title: t('studio:translations.empty.locked', 'No locked words in {language}', { language }),
      body: t('studio:translations.empty.lockedBody', '{name} locks no word in this language.', { name: packageName }),
    },
    unused: {
      icon: Archive,
      title: t('studio:translations.empty.unused', 'No words out of use in {language}', { language }),
      body: t('studio:translations.empty.unusedBody', 'A word an update drops waits here for 90 days before it goes.'),
    },
    edited: { icon: CircleCheck, title: t('studio:translations.empty.edited', 'No edits in {language}', { language }), body: '' },
    shipped: { icon: CircleCheck, title: t('studio:translations.empty.shipped', 'No shipped words in {language}', { language }), body: '' },
  };
  const one = spec[filter];
  return (
    <EmptyState icon={one.icon} testId="translations-empty" title={one.title} body={one.body === '' ? null : <p>{one.body}</p>}>
      {filter === 'all' ? null : (
        <Button variant="secondary" onClick={onAll}>
          {t('studio:translations.empty.showAll', 'Show all {n, plural, one {# word} other {# words}}', { n: total })}
        </Button>
      )}
    </EmptyState>
  );
}

export function WordEditor({ scope, tag }: { scope: string; tag: string }): ReactNode {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toasts = useAppToasts();
  const raw = useSearch({ strict: false }) as Record<string, unknown>;
  const search = useMemo(() => readSearch(raw), [raw]);
  const [typed, setTyped] = useState(search.q);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [locking, setLocking] = useState<{ word: LockedWord; data: LockedWords } | null>(null);
  const [copying, setCopying] = useState<{ install: string; word: { part: string; key: string } } | null>(null);
  const [filling, setFilling] = useState(false);
  const pkg = useQuery(packageQuery(scope));
  const gate = useFillGate();

  const go = (next: Partial<EditorSearch>) => {
    const merged = { ...search, ...next };
    const out: Record<string, string> = {};
    if (merged.install !== '') out['install'] = merged.install;
    if (merged.part !== '') out['part'] = merged.part;
    if (merged.q !== '') out['q'] = merged.q;
    if (merged.state !== 'all') out['state'] = merged.state;
    setSelected(new Set());
    void navigate({ to: '.', search: out as never, replace: true });
  };

  // The search waits for typing to pause before it asks the server.
  useEffect(() => {
    if (typed === search.q) return;
    const timer = window.setTimeout(() => go({ q: typed }), DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
    // `go` reads the address it is called with; the timer is keyed on what was typed.
  }, [typed]);

  const query = { locale: tag, install: search.install, part: search.part, q: search.q, state: search.state };
  const words = useInfiniteQuery({
    queryKey: ['i18n', 'packages', scope, 'words', query],
    queryFn: ({ pageParam }) => fetchPackageWords(scope, { ...query, offset: pageParam, limit: PAGE }),
    initialPageParam: 0,
    getNextPageParam: (last: PackageWords, pages: PackageWords[]) => {
      const loaded = pages.reduce((sum, page) => sum + page.items.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
  });

  const first = words.data?.pages[0];
  const items = useMemo(() => (words.data?.pages ?? []).flatMap((page) => page.items), [words.data]);
  const data = pkg.data;
  const language = data?.languages.find((one) => one.tag === tag) ?? null;
  const languageName = language?.name ?? tag;
  const packageName = data?.package.name ?? scope;
  const core = scope === CORE;
  const lockedLanguage = scope === KIT && (data?.package.shippedLanguages.includes(tag) ?? false);

  const afterWrite = async () => {
    await queryClient.invalidateQueries({ queryKey: ['i18n', 'packages'] });
    if (core) void resyncOverrides();
  };
  const fail = (err: unknown) => toasts.push({ variant: 'error', title: t('studio:translations.failed', 'That didn’t work. Try again.'), description: err instanceof Error ? err.message : String(err) });
  const locale = first?.locale ?? tag;

  const reset = useMutation({
    mutationFn: async (word: PackageWord): Promise<void> => {
      if (core) await resetKey({ locale, namespace: word.part as Namespace, key: word.key });
      else await resetPackageWord(scope, { install: word.edit?.install ?? search.install, locale, part: word.part, key: word.key });
    },
    onSuccess: afterWrite,
    onError: fail,
  });
  const still = useMutation({
    mutationFn: (word: PackageWord) => confirmPackageWord(scope, { install: word.edit?.install ?? '', locale, part: word.part, key: word.key }),
    onSuccess: afterWrite,
    onError: fail,
  });
  const approve = useMutation({
    mutationFn: async (input: { install: string; which: ApproveWhich }[]) => {
      let approved = 0;
      for (const one of input) approved += (await approveDrafts({ scope, install: one.install, locale, ...one.which })).approved;
      return approved;
    },
    onSuccess: async (approved) => {
      setSelected(new Set());
      toasts.push({ variant: 'success', title: t('studio:translations.approved', '{n, plural, one {# draft} other {# drafts}} approved', { n: approved }) });
      await afterWrite();
    },
    onError: fail,
  });

  const actions: RowActions = {
    save: async (word, value) => {
      if (core) await putKey({ locale, namespace: word.part as Namespace, key: word.key, value });
      else await putPackageWord(scope, { install: search.install, locale, part: word.part, key: word.key, value });
      await afterWrite();
    },
    reset: (word) => reset.mutate(word),
    stillRight: (word) => still.mutate(word),
    approve: (word) => approve.mutate([{ install: word.edit?.install ?? search.install, which: { keys: [{ part: word.part, key: word.key }] } }]),
    writeLocked: (word) => {
      void fetchLockedWords(scope, locale).then((locked) => {
        const found = locked.words.find((one) => one.key === word.key) ?? locked.words.find((one) => one.english === word.english);
        if (found !== undefined) setLocking({ word: found, data: locked });
      }, fail);
    },
    copyToEvery: (word) => setCopying(word.edit === null ? null : { install: word.edit.install, word: { part: word.part, key: word.key } }),
  };

  const runs = useMemo(() => new Map((first?.runs ?? []).map((run) => [run.runId, run.startedAt])), [first]);
  const ctx: RowContext | null = first === undefined ? null : { words: first, language: languageName, install: search.install, lockedLanguage, q: search.q, runs };
  const pickedDrafts = items.filter((word) => selected.has(`${word.part}\u0000${word.key}`) && word.state === 'ai' && word.edit !== null);
  const latestRun = first?.runs[0];

  const installs = data?.installs ?? [];
  const showsInstall = scope === KIT || installs.length > 1;
  const pluralLine = t('studio:translations.ed.plurals', 'plural forms {forms}', { forms: pluralCategories(tag).join(', ') });
  const shippedHere = data?.package.shippedLanguages.includes(tag) ?? false;
  const sub = [
    data === undefined ? null : data.package.version === null ? packageName : `${packageName} ${data.package.version}`,
    tag,
    first === undefined ? null : first.dir === 'rtl' ? t('studio:translations.dir.rtlShort', 'right to left') : t('studio:translations.dir.ltrShort', 'left to right'),
    pluralLine,
  ]
    .filter((bit): bit is string => bit !== null)
    .join(' · ');

  // The legal kit's words are never filled; the source language has nothing to fill.
  const fills = scope !== KIT && !lockedLanguage && tag !== SOURCE_TAG && gate.may;
  const shown = items.length;
  const total = first?.total ?? 0;
  const counts = first?.counts;

  return (
    <div className="flex flex-col gap-4" data-testid="translations-editor">
      <PageActions
        title={languageName}
        subtitle={sub}
        backTo={packageAddress(scope)}
        titleAdornment={
          data === undefined ? null : shippedHere ? (
            <Chip tone="muted" icon={Lock}>
              {scope === KIT ? t('studio:translations.chip.locked', 'Locked') : t('studio:translations.chip.shippedLanguage', 'Shipped language')}
            </Chip>
          ) : (
            <Chip tone="accent">{t('studio:translations.chip.addedHere', 'Added here')}</Chip>
          )
        }
      >
        {exportsWords(scope) && tag !== SOURCE_TAG ? (
          <Link to={exportAddress(scope, tag) as never} className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'gap-[7px]')} data-testid="export-open">
            <PackageCheck aria-hidden="true" className="size-[15px]" />
            {t('studio:translations.xp.title', 'Export for Adminium')}
          </Link>
        ) : null}
        {fills ? <FillButton gate={gate} onOpen={() => setFilling(true)} /> : null}
      </PageActions>
      {fills ? <NoConnectionBanner gate={gate} /> : null}
      {fills ? (
        <RunCard
          scope={scope}
          install={search.install}
          tag={tag}
          languageName={languageName}
          packageName={packageName}
          gate={gate}
          onWrite={(key) => {
            setTyped(key);
            go({ q: key, part: '', state: 'all' });
          }}
        />
      ) : null}
      {lockedLanguage ? (
        <div role="note" className="flex items-start gap-2.5 rounded-[12px] border border-info/25 bg-info-soft-solid px-3.5 py-3 text-[12.5px] leading-[1.5] text-fg" data-testid="translations-locked-language">
          <Scale aria-hidden="true" className="mt-px size-4 shrink-0 text-info" />
          <p>
            <strong>{t('settings.translations.legal.lockedIn', 'Locked in {language}.', { language: languageName })}</strong>{' '}
            {t('settings.translations.legal.lockedWhy', 'These are the legal kit’s words, checked for each of its 8 languages. They can’t be changed here; a legal-kit release changes them, and the apps read them from the kit.')}
          </p>
        </div>
      ) : null}
      <div className="flex flex-wrap items-end gap-2.5">
        {showsInstall ? (
          <label className="flex flex-col gap-1 text-[12.5px] font-bold text-fg">
            {t('studio:translations.ed.install', 'Install')}
            <Select value={search.install} disabled={scope === KIT} onChange={(event) => go({ install: event.target.value })} wrapperClassName="min-w-[190px]" data-testid="editor-install">
              {scope === KIT ? (
                <option value="">{t('studio:translations.ed.everyApp', 'Every app that uses them')}</option>
              ) : (
                installs.map((one) => (
                  <option key={one.install} value={one.install}>
                    {one.install === '' ? t('studio:translations.everyInstall', 'Every install') : (one.name ?? one.install)}
                  </option>
                ))
              )}
            </Select>
          </label>
        ) : null}
        <label className="flex flex-col gap-1 text-[12.5px] font-bold text-fg">
          {t('studio:translations.ed.part', 'Part')}
          <Select value={search.part} onChange={(event) => go({ part: event.target.value })} wrapperClassName="min-w-[190px]" data-testid="editor-part">
            <option value="">{t('studio:translations.ed.allParts', 'All parts')}</option>
            {(first?.parts ?? []).map((part) => (
              <option key={part} value={part}>
                {partName(part)}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex min-w-[240px] flex-1 flex-col gap-1 text-[12.5px] font-bold text-fg">
          {t('studio:translations.ed.search', 'Search')}
          <span className="flex min-h-[38px] items-center gap-2 rounded-[10px] border border-border-strong bg-surface px-[11px] font-normal text-fg-subtle focus-within:border-accent focus-within:shadow-[0_0_0_1px_var(--color-accent)]">
            <Search aria-hidden="true" className="size-[15px] shrink-0" />
            <input
              type="search"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder={t('studio:translations.ed.searchIn', 'Search English and {language}', { language: languageName })}
              className="w-full border-0 bg-transparent px-0.5 py-px text-[13px] text-fg outline-none"
              data-testid="editor-search"
            />
          </span>
        </label>
      </div>
      <div role="group" aria-label={t('studio:translations.ed.show', 'Show')} className="flex flex-wrap gap-1.5">
        {FILTERS.map((one) => (
          <button
            key={one.id}
            type="button"
            aria-pressed={search.state === one.id}
            onClick={() => go({ state: one.id })}
            className="inline-flex min-h-[34px] items-center gap-[7px] rounded-full border border-border-strong bg-surface px-3 py-[5px] text-[12.5px] font-bold text-fg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-surface"
            data-filter={one.id}
          >
            <one.icon aria-hidden="true" className="size-[13px]" />
            {filterName(one.id)}
            <span className="font-mono text-[11.5px] font-semibold opacity-85">{counts === undefined ? '' : num(counts[one.id])}</span>
          </button>
        ))}
      </div>
      {selected.size > 0 ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[12px] border border-accent/25 bg-accent-soft-solid px-3.5 py-[9px] text-[12.5px] font-bold text-fg" data-testid="editor-bulk">
          <span>{t('studio:translations.bulk.selected', '{n} selected', { n: selected.size })}</span>
          <Button
            size="md"
            disabled={pickedDrafts.length === 0}
            loading={approve.isPending}
            onClick={() => {
              const byInstall = new Map<string, { part: string; key: string }[]>();
              for (const word of pickedDrafts) {
                const install = word.edit?.install ?? search.install;
                byInstall.set(install, [...(byInstall.get(install) ?? []), { part: word.part, key: word.key }]);
              }
              approve.mutate([...byInstall].map(([install, keys]) => ({ install, which: { keys } })));
            }}
            data-testid="bulk-approve"
          >
            {t('studio:translations.bulk.approve', 'Approve {n}', { n: pickedDrafts.length })}
          </Button>
          {latestRun === undefined ? null : (
            <Button variant="secondary" size="md" disabled={approve.isPending} onClick={() => approve.mutate([{ install: search.install, which: { runId: latestRun.runId } }])} data-testid="bulk-approve-run">
              {latestRun.startedAt === null
                ? t('studio:translations.bulk.runLatest', 'Approve the latest run · {n}', { n: latestRun.drafts })
                : t('studio:translations.bulk.run', 'Approve the run of {date} · {n}', { date: shortDate(latestRun.startedAt), n: latestRun.drafts })}
            </Button>
          )}
          {(counts?.ai ?? 0) > 0 ? (
            <Button variant="secondary" size="md" disabled={approve.isPending} onClick={() => approve.mutate([{ install: search.install, which: { all: true } }])} data-testid="bulk-approve-all">
              {t('studio:translations.bulk.all', 'Approve all AI drafts · {n}', { n: counts?.ai ?? 0 })}
            </Button>
          ) : null}
          <Button variant="ghost" size="md" className="ms-auto" onClick={() => setSelected(new Set())}>
            {t('studio:translations.bulk.clear', 'Clear')}
          </Button>
        </div>
      ) : null}
      <section className={CARD} aria-label={t('studio:translations.ed.list', '{name} words in {language}', { name: packageName, language: languageName })}>
        {first === undefined || ctx === null ? (
          words.isError ? (
            <p role="alert" className="px-5 py-6 text-[12.5px] font-semibold text-danger">
              {words.error instanceof Error ? words.error.message : t('studio:translations.loadFailed', 'The words could not be read. Try again.')}
            </p>
          ) : (
            <div className="flex justify-center p-10">
              <Spinner size="md" />
            </div>
          )
        ) : (
          <>
            <p className="border-b border-border px-5 py-3 text-[12.5px] font-semibold text-fg-muted" data-testid="editor-count">
              {total === 0
                ? t('studio:translations.ed.none', 'No words to show')
                : search.q === ''
                  ? t('studio:translations.ed.showing', 'Showing {shown} of {total, plural, one {# word} other {# words}}', { shown: num(shown), total })
                  : t('studio:translations.ed.matches', '{total, plural, one {# word matches} other {# words match}} “{q}” in English or {language}', { total, q: search.q, language: languageName })}
              {search.install !== '' && total > 0
                ? ` · ${t('studio:translations.ed.order', '{install}’s words, then every install’s, then shipped', { install: installs.find((one) => one.install === search.install)?.name ?? search.install })}`
                : null}
              {first.capped ? ` · ${t('studio:translations.ed.capped', 'the search stopped at 500 words: narrow it to see the rest')}` : null}
            </p>
            {total === 0 ? (
              <Empty
                filter={search.state}
                q={search.q}
                language={languageName}
                packageName={packageName}
                total={first.counts.all}
                onAll={() => go({ state: 'all' })}
                onClear={() => {
                  setTyped('');
                  go({ q: '' });
                }}
              />
            ) : (
              <>
                <div className="grid grid-cols-[34px_minmax(0,.95fr)_minmax(0,1.15fr)_214px] gap-3.5 border-b border-border bg-surface-2 px-5 py-[9px]" aria-hidden="true">
                  <span />
                  <span className={HEAD_CELL}>{t('studio:translations.ed.english', 'English')}</span>
                  <span className={HEAD_CELL}>{languageName}</span>
                  <span className={HEAD_CELL}>{t('studio:translations.ed.state', 'State')}</span>
                </div>
                <ul aria-label={t('studio:translations.ed.list', '{name} words in {language}', { name: packageName, language: languageName })} data-testid="editor-rows">
                  {items.map((word) => {
                    const id = `${word.part}\u0000${word.key}`;
                    return (
                      <WordRow
                        key={`${id}\u0000${word.edit?.value ?? word.shipped ?? ''}`}
                        word={word}
                        ctx={ctx}
                        actions={actions}
                        selected={selected.has(id)}
                        onSelect={(on) => {
                          const next = new Set(selected);
                          if (on) next.add(id);
                          else next.delete(id);
                          setSelected(next);
                        }}
                      />
                    );
                  })}
                </ul>
                <div className={cn('flex flex-wrap items-center gap-3 px-5 py-3 text-[12.5px] font-semibold text-fg-muted')}>
                  <span className="flex-1">
                    {total > shown
                      ? t('studio:translations.ed.more', '{n, plural, one {# more word} other {# more words}}', { n: total - shown })
                      : t('studio:translations.ed.allShown', 'All {n} shown', { n: num(total) })}
                  </span>
                  {words.hasNextPage ? (
                    <Button variant="secondary" loading={words.isFetchingNextPage} onClick={() => void words.fetchNextPage()} data-testid="editor-more">
                      {t('studio:translations.ed.showMore', 'Show more')}
                    </Button>
                  ) : null}
                </div>
              </>
            )}
          </>
        )}
      </section>
      {locking === null || first === undefined ? null : (
        <LockedWordDialog
          word={locking.word}
          data={locking.data}
          scope={scope}
          entry={{ locale: first.locale, intlTag: first.tag, dir: first.dir }}
          onClose={() => setLocking(null)}
          onSaved={() => {
            setLocking(null);
            void afterWrite();
            void queryClient.invalidateQueries({ queryKey: ['i18n', 'locked'] });
          }}
        />
      )}
      {filling ? (
        <FillDialog
          targets={[{ scope, name: packageName, version: data?.package.version ?? null }]}
          install={search.install}
          installName={search.install === '' ? null : (installs.find((one) => one.install === search.install)?.name ?? search.install)}
          tag={tag}
          languageName={languageName}
          gate={gate}
          onClose={() => setFilling(false)}
          onStarted={() => setFilling(false)}
        />
      ) : null}
      {copying === null || first === undefined ? null : (
        <CopyToEveryInstallDialog
          scope={scope}
          packageName={packageName}
          install={copying.install}
          installName={installs.find((one) => one.install === copying.install)?.name ?? copying.install}
          locale={first.locale}
          word={copying.word}
          languageNames={new Map([[first.tag, languageName]])}
          onClose={() => setCopying(null)}
        />
      )}
    </div>
  );
}
