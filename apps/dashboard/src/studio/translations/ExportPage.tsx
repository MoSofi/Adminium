// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Export for Adminium: one package's words in one language that differ from
 * what it ships, saved as a file for the person to send back themselves.
 *
 * - "Nothing leaves this server", then the words: the counts (differ,
 *   ticked, flagged, imported), the pills (All, Unticked first, AI drafts)
 *   and a row per word with its tick, part and key, English, the word with
 *   each flagged fragment marked, the reason or the origin.
 * - Never offered: each kind of word a file never holds, counted.
 * - "I speak <language> fluently", and what the file holds and doesn't.
 * - Save the file: the server makes it from the ticked words, the browser
 *   saves it. Then the saved state: the file's name, "Nothing was sent", the
 *   way to send it today (`adminium words accept` and a signed-off pull
 *   request), a line that adminium.dev comes later, and the file's head.
 *
 * Unticked at first, as the server says: flagged words, imported ones and AI
 * drafts nobody approved. The tick texts and the fluent sentence wait for a
 * legal read; they are words like any other until then.
 */
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  Check,
  CircleCheck,
  Clock,
  Copy,
  Cpu,
  Download,
  FileDown,
  Flag,
  GitPullRequest,
  Globe,
  Lock,
  Mail,
  PackageCheck,
  Sparkles,
  SquareCheck,
  Store,
  TextCursorInput,
  UserPen,
  type LucideIcon,
} from 'lucide-react';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Button, Checkbox, Spinner, buttonVariants, cn } from '@adminium/ui';

import { exportForAdminium, previewExportForAdminium, type AdminiumWordsFile, type ExportCandidate, type ExportFlagKind, type ExportPreview, type ExportResult } from '../../api/i18n.js';
import { t } from '../../i18n/t.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { useAppToasts } from '../../pages/toasts.js';
import { CARD, Chip, EmptyState, HEAD_CELL, editorAddress, num, partTag, shortDate, type ChipTone } from './atoms.js';

const PAGE = 50;
type Pill = 'all' | 'unticked' | 'ai';
const id = (one: { part: string; key: string }): string => `${one.part}\u0000${one.key}`;

export const exportAddress = (scope: string, tag: string): string => `${editorAddress(scope, tag)}/export`;

/** Whether a package's words may go back: the core's, an app's, an add-on's. */
export const exportsWords = (scope: string): boolean => scope === 'workspace' || scope.startsWith('app:') || scope.startsWith('addon:');

function flagReason(kind: ExportFlagKind): string {
  switch (kind) {
    case 'business':
    case 'legal':
      return t('studio:translations.xp.flag.business', 'Your business’s name');
    case 'person':
      return t('studio:translations.xp.flag.person', 'A person’s name');
    case 'email':
      return t('studio:translations.xp.flag.email', 'An e-mail address');
    case 'phone':
      return t('studio:translations.xp.flag.phone', 'A phone number');
    case 'price':
      return t('studio:translations.xp.flag.price', 'A price');
    case 'url':
      return t('studio:translations.xp.flag.url', 'A web address');
  }
}

/** The row's chip: the reason it is unticked, else who wrote it. */
function whyOf(word: ExportCandidate): { tone: ChipTone; icon: LucideIcon; label: string; note: string | null } {
  const flag = word.flags[0];
  if (flag !== undefined) {
    const note = flag.kind === 'person' && flag.source !== null ? t('studio:translations.xp.flag.personNote', '{name} is a user on this server', { name: flag.source }) : null;
    return { tone: 'warn', icon: Flag, label: flagReason(flag.kind), note };
  }
  switch (word.origin) {
    case 'import':
      return { tone: 'muted', icon: FileDown, label: t('studio:translations.xp.origin.imported', 'Imported {date}', { date: shortDate(word.at) }), note: t('studio:translations.xp.origin.importedNote', 'Tick it only if you wrote it') };
    case 'ai':
      return word.approved
        ? { tone: 'pos', icon: Check, label: t('studio:translations.xp.origin.aiApproved', 'AI · approved'), note: null }
        : { tone: 'info', icon: Sparkles, label: t('studio:translations.xp.origin.aiDraft', 'AI draft'), note: t('studio:translations.xp.origin.aiDraftNote', 'Not approved yet') };
    case 'accepted':
      return { tone: 'line', icon: CircleCheck, label: t('studio:translations.xp.origin.accepted', 'Accepted'), note: null };
    case 'person':
      return {
        tone: 'line',
        icon: UserPen,
        label: word.by?.name ? t('studio:translations.xp.origin.person', 'Written by {name}', { name: word.by.name }) : t('studio:translations.xp.origin.someone', 'Written by a person'),
        note: null,
      };
  }
}

/** The word, with each flagged fragment marked. */
function Marked({ word }: { word: ExportCandidate }): ReactNode {
  if (word.flags.length === 0) return word.text;
  const out: ReactNode[] = [];
  let at = 0;
  for (const [i, flag] of word.flags.entries()) {
    if (flag.start > at) out.push(<Fragment key={`t${String(i)}`}>{word.text.slice(at, flag.start)}</Fragment>);
    out.push(
      <mark key={`m${String(i)}`} className="rounded-[3px] bg-warn/24 px-px text-inherit" data-flag={flag.kind}>
        {word.text.slice(flag.start, flag.end)}
      </mark>,
    );
    at = flag.end;
  }
  if (at < word.text.length) out.push(<Fragment key="end">{word.text.slice(at)}</Fragment>);
  return out;
}

/** The file's head as the saved state shows it: the real JSON, the first words, then a count. */
export function fileHead(file: AdminiumWordsFile): string {
  const shown = file.entries.slice(0, 2).map((one) => `    ${JSON.stringify(one)}`);
  const more = file.entries.length - shown.length;
  const head = { format: file.format, package: file.package, language: file.language, fluent: file.fluent };
  const top = JSON.stringify(head, null, 2).slice(0, -2);
  const tail = more > 0 ? [...shown.map((line, i) => (i < shown.length - 1 ? `${line},` : line)), `    ${t('studio:translations.xp.saved.more', '… {n} more', { n: num(more) })}`] : shown.map((line, i) => (i < shown.length - 1 ? `${line},` : line));
  return `${top},\n  "entries": [\n${tail.join('\n')}\n  ]\n}`;
}

function saveFile(name: string, file: AdminiumWordsFile): void {
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(file, null, 2)}\n`], { type: 'application/json' }));
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function CopyCommand({ text }: { text: string }): ReactNode {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-[10px] border border-border bg-surface-3 p-1 ps-3">
      <code dir="ltr" className="min-w-0 flex-1 break-all font-mono text-[12px] font-medium text-fg" data-testid="export-command">
        {text}
      </code>
      <Button
        variant="ghost"
        size="sm"
        className="w-8 px-0"
        aria-label={copied ? t('studio:translations.xp.saved.copied', 'Copied') : t('studio:translations.xp.saved.copy', 'Copy the command')}
        onClick={() => void navigator.clipboard?.writeText(text).then(() => setCopied(true))}
      >
        {copied ? <Check aria-hidden="true" className="size-3.5" /> : <Copy aria-hidden="true" className="size-3.5" />}
      </Button>
    </div>
  );
}

/** F9: the file is saved; how it goes on from here. */
function Saved({ saved, data, back }: { saved: ExportResult; data: ExportPreview; back: string }): ReactNode {
  const command = `adminium words accept ${saved.fileName} --repo .`;
  return (
    <div className="flex flex-col gap-4" data-testid="export-saved">
      <div role="status" className="flex items-start gap-2.5 rounded-[12px] border border-pos/30 bg-pos-soft-solid px-3.5 py-3 text-[12.5px] leading-[1.5] text-fg">
        <CircleCheck aria-hidden="true" className="mt-px size-[18px] shrink-0 text-pos" />
        <p className="min-w-0 flex-1">
          <strong>
            {t('studio:translations.xp.saved.title', 'Saved {file} · {n, plural, one {# word} other {# words}}.', { file: saved.fileName, n: saved.words })}
          </strong>{' '}
          {t('studio:translations.xp.saved.body', 'Nothing was sent. The file is in your downloads.')}
        </p>
      </div>
      <section className={CARD} aria-labelledby="export-send-head">
        <div className="border-b border-border px-5 pb-3 pt-4">
          <h2 id="export-send-head" className="text-[14.5px] font-bold text-fg">
            {t('studio:translations.xp.saved.sendTitle', 'Send it to Adminium')}
          </h2>
          <p className="mt-1 text-[12.5px] leading-[1.5] text-fg-muted">
            {t('studio:translations.xp.saved.sendSub', 'Adminium reviews it for a later {name} release. Accepted words are marked “contributed”.', { name: data.package.name })}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-5 px-5 py-[18px] md:grid-cols-2">
          <div className="flex flex-col gap-2.5">
            <span className="self-start">
              <Chip tone="pos" icon={GitPullRequest}>
                {t('studio:translations.xp.saved.today', 'Today')}
              </Chip>
            </span>
            <p className="text-[13px] leading-[1.5] text-fg">
              {t('studio:translations.xp.saved.todayBody', 'In a checkout of {name}’s repository, write the words in, then open a pull request signed off, as its TRANSLATING.md says:', { name: data.package.name })}
            </p>
            <CopyCommand text={command} />
            <p className="text-[11.5px] leading-[1.5] text-fg-subtle">
              {t('studio:translations.xp.saved.todayNote', 'It writes only words the repository still has, and never overwrites a reviewed word without showing all three versions.')}
            </p>
          </div>
          <div className="flex flex-col gap-2.5" data-testid="export-later">
            <span className="self-start">
              <Chip tone="muted" icon={Clock}>
                {t('studio:translations.xp.saved.later', 'When adminium.dev takes translations')}
              </Chip>
            </span>
            <p className="text-[13px] leading-[1.5] text-fg-muted">
              {t('studio:translations.xp.saved.laterBody', 'Later, this server will be able to send the same file to Adminium for you. That comes once adminium.dev takes translations; until then, the way above is the way.')}
            </p>
          </div>
        </div>
        <div className="px-5 pb-[18px]">
          <p className="mb-1.5 text-[12.5px] font-bold text-fg">{t('studio:translations.xp.saved.inFile', 'In the file')}</p>
          <pre dir="ltr" className="overflow-x-auto whitespace-pre rounded-[10px] border border-border bg-surface-3 px-3.5 py-3 text-start font-mono text-[12px] font-medium leading-[1.6] text-fg" data-testid="export-file-head">
            {fileHead(saved.file)}
          </pre>
        </div>
      </section>
      <div className="flex justify-end">
        <Link to={back as never} className={buttonVariants({ variant: 'secondary', size: 'md' })}>
          {t('studio:translations.xp.saved.back', 'Back to the words')}
        </Link>
      </div>
    </div>
  );
}

function NeverOffered({ data }: { data: ExportPreview }): ReactNode {
  const { never } = data;
  const onlyOne = never.ownInstall.installs.length === 1 ? never.ownInstall.installs[0]! : null;
  const items: { icon: LucideIcon; lead: string; rest: string; kind: string }[] = [
    { kind: 'locked', icon: Lock, lead: t('studio:translations.xp.never.locked', '{n, plural, one {# locked word.} other {# locked words.}}', { n: never.locked }), rest: t('studio:translations.xp.never.lockedWhy', 'Legal wording is never sent, in any language.') },
    { kind: 'renames', icon: TextCursorInput, lead: t('studio:translations.xp.never.renames', '{n, plural, one {# rename.} other {# renames.}}', { n: never.renames }), rest: t('studio:translations.xp.never.renamesWhy', 'Your own names for tables, columns and pages.') },
    { kind: 'templates', icon: Mail, lead: t('studio:translations.xp.never.templates', '{n, plural, one {# e-mail and text-message word.} other {# e-mail and text-message words.}}', { n: never.templates }), rest: t('studio:translations.xp.never.templatesWhy', 'They belong to your templates.') },
    {
      kind: 'install',
      icon: Store,
      lead:
        onlyOne !== null && onlyOne.name !== null
          ? t('studio:translations.xp.never.installNamed', '{n, plural, one {# word only {name} uses.} other {# words only {name} uses.}}', { n: never.ownInstall.words, name: onlyOne.name })
          : t('studio:translations.xp.never.install', '{n, plural, one {# word kept for one install.} other {# words kept for one install each.}}', { n: never.ownInstall.words }),
      rest: t('studio:translations.xp.never.installWhy', 'An install’s own words stay with it.'),
    },
    { kind: 'instance', icon: Cpu, lead: t('studio:translations.xp.never.instance', '{n, plural, one {# word {name} wrote for this server} other {# words {name} wrote for this server}}', { n: never.instance, name: data.package.name }), rest: t('studio:translations.xp.never.instanceWhy', 'while it was set up.') },
    { kind: 'sites', icon: Globe, lead: t('studio:translations.xp.never.sites', 'Sites.'), rest: t('studio:translations.xp.never.sitesWhy', 'Their words are your business’s own.') },
  ];
  return (
    <section className={CARD} aria-labelledby="export-never-head" data-testid="export-never">
      <div className="border-b border-border px-5 pb-3 pt-4">
        <h2 id="export-never-head" className="text-[14.5px] font-bold text-fg">
          {t('studio:translations.xp.never.title', 'Never offered')}
        </h2>
        <p className="mt-1 text-[12.5px] leading-[1.5] text-fg-muted">{t('studio:translations.xp.never.sub', 'These stay on this server whatever you tick.')}</p>
      </div>
      <ul className="grid grid-cols-1 gap-x-[18px] gap-y-2 px-5 py-3.5 md:grid-cols-2">
        {items.map((one) => (
          <li key={one.kind} className="flex items-start gap-[9px] text-[12.5px] font-semibold leading-[1.45] text-fg-muted" data-never={one.kind}>
            <one.icon aria-hidden="true" className="mt-px size-[15px] shrink-0 text-fg-subtle" />
            <span>
              <b className="font-bold text-fg">{one.lead}</b> {one.rest}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ExportPage({ scope, tag }: { scope: string; tag: string }): ReactNode {
  const toasts = useAppToasts();
  const back = editorAddress(scope, tag);
  const query = useQuery({ queryKey: ['i18n', 'export-for-adminium', scope, tag], queryFn: () => previewExportForAdminium(scope, tag), staleTime: 0, retry: false });
  const data = query.data;
  // The person's ticks over the server's first ones.
  const [changed, setChanged] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [pill, setPill] = useState<Pill>('unticked');
  const [showAll, setShowAll] = useState(false);
  const [fluent, setFluent] = useState(false);
  const [saved, setSaved] = useState<ExportResult | null>(null);

  const ticked = (word: ExportCandidate): boolean => changed.get(id(word)) ?? word.ticked;
  const items = useMemo(() => data?.items ?? [], [data]);
  const tickedWords = items.filter(ticked);
  const unticked = items.length - tickedWords.length;
  const flaggedOff = items.filter((one) => one.flags.length > 0 && !ticked(one)).length;
  const importedOff = items.filter((one) => one.origin === 'import' && !ticked(one)).length;
  const drafts = items.filter((one) => one.origin === 'ai' && !one.approved);

  const rows = useMemo(() => {
    if (pill === 'ai') return items.filter((one) => one.origin === 'ai' && !one.approved);
    if (pill === 'all') return items;
    // Unticked first, each group in the server's order; the ticks read when the pill was chosen, so a row does not jump away as it is ticked.
    return [...items].sort((a, b) => Number(a.ticked) - Number(b.ticked));
  }, [items, pill]);
  const shown = showAll ? rows : rows.slice(0, PAGE);

  const save = useMutation({
    mutationFn: () => exportForAdminium({ scope, locale: tag, fluent, keys: tickedWords.map((one) => ({ part: one.part, key: one.key })) }),
    onSuccess: (result) => {
      saveFile(result.fileName, result.file);
      setSaved(result);
    },
    onError: (err: unknown) =>
      toasts.push({ variant: 'error', title: t('studio:translations.failed', 'That didn’t work. Try again.'), description: err instanceof Error ? err.message : String(err) }),
  });

  const title = t('studio:translations.xp.title', 'Export for Adminium');
  if (data === undefined) {
    return (
      <div className="flex flex-col gap-4" data-testid="translations-export">
        <PageActions title={title} backTo={back} />
        {query.isError ? (
          <section className={CARD}>
            <EmptyState icon={PackageCheck} title={t('studio:translations.xp.failedTitle', 'These words can’t be exported')} body={<p>{query.error instanceof Error ? query.error.message : String(query.error)}</p>} />
          </section>
        ) : (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        )}
      </div>
    );
  }

  const packageName = data.package.kind === 'core' ? data.package.name : `${data.package.name} ${data.package.version}`;
  const language = data.language.name;
  const sub = t('studio:translations.xp.sub', '{name} · {language} · the words that differ from what it ships', { name: packageName, language });

  if (saved !== null) {
    return (
      <div className="flex flex-col gap-4" data-testid="translations-export">
        <PageActions title={title} subtitle={sub} backTo={back} />
        <Saved saved={saved} data={data} back={back} />
      </div>
    );
  }

  const pills: { id: Pill; label: string; n: number; icon?: LucideIcon }[] = [
    { id: 'all', label: t('studio:translations.xp.pill.all', 'All'), n: items.length },
    { id: 'unticked', label: t('studio:translations.xp.pill.unticked', 'Unticked first'), n: unticked },
    { id: 'ai', label: t('studio:translations.xp.pill.ai', 'AI drafts'), n: drafts.length, icon: Sparkles },
  ];
  const cols = 'grid grid-cols-[30px_110px_minmax(0,1fr)_minmax(0,1fr)_210px] items-start gap-3 px-5';

  return (
    <div className="flex flex-col gap-4" data-testid="translations-export">
      <PageActions title={title} subtitle={sub} backTo={back} />
      <div role="note" className="flex items-start gap-2.5 rounded-[12px] border border-accent/30 bg-accent-soft-solid px-3.5 py-3 text-[12.5px] leading-[1.5] text-fg">
        <PackageCheck aria-hidden="true" className="mt-px size-[18px] shrink-0 text-accent" />
        <p className="min-w-0 flex-1">
          <strong>{t('studio:translations.xp.nothingLeaves', 'Nothing leaves this server.')}</strong>{' '}
          {t('studio:translations.xp.nothingLeavesBody', 'You save a file of the ticked words and send it to Adminium yourself, for review and a later {name} release. Only words that differ from what {name} ships are offered.', { name: data.package.name })}
        </p>
      </div>

      <section className={CARD} aria-labelledby="export-words-head">
        <div className="flex flex-wrap items-start gap-3 border-b border-border px-5 pb-3 pt-4">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h2 id="export-words-head" className="text-[14.5px] font-bold text-fg">
              {t('studio:translations.xp.words', 'Words to send')}
            </h2>
            <p className="flex flex-wrap items-center gap-x-[18px] gap-y-2 text-[12.5px] font-bold text-fg" data-testid="export-counts">
              <span>{t('studio:translations.xp.count.differ', '{n, plural, one {# differs from what ships} other {# differ from what ships}}', { n: items.length })}</span>
              <span className="inline-flex items-center gap-1.5 text-accent">
                <SquareCheck aria-hidden="true" className="size-3.5" />
                {t('studio:translations.xp.count.ticked', '{n} ticked', { n: num(tickedWords.length) })}
              </span>
              <span className="inline-flex items-center gap-1.5 text-warn">
                <Flag aria-hidden="true" className="size-3.5" />
                {t('studio:translations.xp.count.flagged', '{n} flagged, unticked', { n: num(flaggedOff) })}
              </span>
              <span className="inline-flex items-center gap-1.5 text-fg-muted">
                <FileDown aria-hidden="true" className="size-3.5" />
                {t('studio:translations.xp.count.imported', '{n} imported, unticked', { n: num(importedOff) })}
              </span>
            </p>
            {drafts.length > 0 ? (
              <p className="text-[12px] font-semibold leading-[1.45] text-fg-muted" data-testid="export-ai-note">
                {t('studio:translations.xp.aiNote', 'AI drafts come unticked. Approve them first, or tick them yourself: a ticked draft goes in the file marked as AI.')}
              </p>
            ) : null}
          </div>
          <div role="group" aria-label={t('studio:translations.ed.show', 'Show')} className="flex flex-wrap gap-1.5">
            {pills.map((one) => (
              <button
                key={one.id}
                type="button"
                aria-pressed={pill === one.id}
                onClick={() => {
                  setPill(one.id);
                  setShowAll(false);
                }}
                className="inline-flex min-h-[34px] items-center gap-[7px] rounded-full border border-border-strong bg-surface px-3 py-[5px] text-[12.5px] font-bold text-fg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:border-fg aria-pressed:bg-fg aria-pressed:text-surface"
                data-pill={one.id}
              >
                {one.icon === undefined ? null : <one.icon aria-hidden="true" className="size-[13px]" />}
                {one.label}
                <span className="font-mono text-[11.5px] font-semibold opacity-85">{num(one.n)}</span>
              </button>
            ))}
          </div>
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={PackageCheck}
            title={t('studio:translations.xp.emptyTitle', 'Nothing to send yet')}
            body={<p>{t('studio:translations.xp.emptyBody', 'Only words that differ from what {name} ships are offered, and none does in {language}.', { name: data.package.name, language })}</p>}
            testId="export-empty"
          />
        ) : (
          <div role="table" aria-labelledby="export-words-head" className="text-[12.5px]">
            <div role="row" className={cn(cols, 'border-b border-border bg-surface-2 py-2')}>
              <span role="columnheader">
                <span className="sr-only">{t('studio:translations.xp.col.send', 'Send')}</span>
              </span>
              <span role="columnheader" className={HEAD_CELL}>
                {t('studio:translations.xp.col.part', 'Part')}
              </span>
              <span role="columnheader" className={HEAD_CELL}>
                {t('studio:translations.xp.col.english', 'English')}
              </span>
              <span role="columnheader" className={HEAD_CELL}>
                {language}
              </span>
              <span role="columnheader" className={HEAD_CELL}>
                {t('studio:translations.xp.col.why', 'Why')}
              </span>
            </div>
            {shown.map((word) => {
              const on = ticked(word);
              const why = whyOf(word);
              return (
                <div key={id(word)} role="row" className={cn(cols, 'border-b border-border py-2.5 last:border-b-0', !on && 'bg-surface-2')} data-key={word.key} data-ticked={on}>
                  <span role="cell" className="pt-0.5">
                    <Checkbox
                      checked={on}
                      onCheckedChange={(value) => setChanged((before) => new Map(before).set(id(word), value === true))}
                      aria-label={t('studio:translations.xp.tick', 'Send {key}', { key: word.key })}
                    />
                  </span>
                  <span role="cell" className="flex min-w-0 flex-col gap-[3px]">
                    <span className="text-[11px] font-bold text-fg-muted">{partTag(word.part)}</span>
                    <code dir="ltr" className="break-all font-mono text-[10.5px] font-medium text-fg-subtle">
                      {word.key}
                    </code>
                  </span>
                  <span role="cell" dir="ltr" lang="en" className="break-words font-semibold leading-[1.45] text-fg-muted">
                    {word.english}
                  </span>
                  <span role="cell" lang={data.language.tag} dir={data.language.dir} className="break-words font-bold leading-[1.45] text-fg" data-part="text">
                    <Marked word={word} />
                  </span>
                  <span role="cell" className="flex flex-col items-start gap-1">
                    <Chip tone={why.tone} icon={why.icon}>
                      {why.label}
                    </Chip>
                    {why.note === null ? null : <span className="text-[11.5px] font-semibold leading-[1.4] text-fg-subtle">{why.note}</span>}
                  </span>
                </div>
              );
            })}
            {rows.length > shown.length || rows.length > PAGE ? (
              <div className="flex items-center gap-3 border-t border-border bg-surface-2 px-5 py-2.5 text-[12px] font-semibold text-fg-muted">
                <span className="flex-1">
                  {pill === 'unticked'
                    ? t('studio:translations.xp.showingUnticked', 'Showing {shown} of {total} · the unticked first', { shown: num(shown.length), total: num(rows.length) })
                    : t('studio:translations.xp.showing', 'Showing {shown} of {total}', { shown: num(shown.length), total: num(rows.length) })}
                </span>
                {showAll ? null : (
                  <Button variant="secondary" size="sm" onClick={() => setShowAll(true)}>
                    {t('studio:translations.xp.showAll', 'Show all')}
                  </Button>
                )}
              </div>
            ) : null}
          </div>
        )}
      </section>

      <NeverOffered data={data} />

      <label className="flex items-start gap-3 rounded-[12px] border-[1.5px] border-accent bg-accent-soft px-4 py-3.5" data-testid="export-fluent">
        <Checkbox checked={fluent} onCheckedChange={(value) => setFluent(value === true)} aria-describedby="export-fluent-help" className="mt-px" />
        <span>
          <span className="block text-[13.5px] font-bold text-fg">{t('studio:translations.xp.fluent', 'I speak {language} fluently', { language })}</span>
          <span id="export-fluent-help" className="mt-[3px] block text-[12px] leading-[1.5] text-fg-muted">
            {t('studio:translations.xp.fluentHelp', 'Adminium marks accepted words “contributed”. They become “reviewed” only when a second speaker or the pull-request review signs them off.')}
          </span>
        </span>
      </label>

      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <p className="min-w-[260px] flex-1 text-[12px] leading-[1.5] text-fg-muted">
          {t('studio:translations.xp.holds', 'The file holds the package, its version, the language and each ticked word with its English. No server name, install, business or person.')}
        </p>
        <Link to={back as never} className={buttonVariants({ variant: 'secondary', size: 'md' })}>
          {t('studio:translations.cancel', 'Cancel')}
        </Link>
        <Button className="gap-[7px]" disabled={tickedWords.length === 0 || save.isPending} onClick={() => save.mutate()} data-testid="export-save">
          <Download aria-hidden="true" className="size-[15px]" />
          {t('studio:translations.xp.save', 'Save the file · {n, plural, one {# word} other {# words}}', { n: tickedWords.length })}
        </Button>
      </div>
    </div>
  );
}
