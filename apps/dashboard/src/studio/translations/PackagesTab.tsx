// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Packages tab: every package on this server by language.
 *
 * The groups are the server's (Core with Core words and Legal words, Apps,
 * Add-ons, Skins, Sites). A cell is the language's percent written, its AI
 * share hatched, then up to four counts as icon + number with zeros hidden;
 * its `aria-label` says the counts in words. A site's row, a package with no
 * `translations/` folder, one whose folder doesn't read and one that is
 * uninstalled span the languages with a line saying why, and open their own
 * page. A language added on the server is named once in a banner, until
 * dismissed.
 */
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowRight, ChevronRight, CircleAlert, Download, FileLock2, PenTool, Search, Sparkles, Upload, X } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Button, Select, Spinner, cn } from '@adminium/ui';

import { fetchManifest, fetchPackages, type LanguageCounts, type PackageGroupKind, type PackageLanguage, type PackagesMatrix, type PackageSummary } from '../../api/i18n.js';
import { t } from '../../i18n/t.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { CellCounts, COUNT_ICON, KIND_ICON, LINK, WrittenBar, cellLabel, editorAddress, longDate, num, packageAddress, siteScope, SOURCE_TAG } from './atoms.js';
import { ExportDialog, ImportDialog } from './TransferDialogs.js';
import { useFillGate } from './ai.js';
import { FillDialog, type FillTarget } from './FillDialog.js';

export const PACKAGES_KEY = ['i18n', 'packages'] as const;

export function packagesQuery() {
  return { queryKey: PACKAGES_KEY, queryFn: fetchPackages, staleTime: 15_000 };
}

/** The languages that are columns: every server language but the source. */
export function columnsOf(matrix: PackagesMatrix): PackageLanguage[] {
  return matrix.languages.filter((language) => language.tag !== SOURCE_TAG);
}

type Row = PackageSummary & { languages: LanguageCounts[] };

const SEEN_KEY = 'adminium.translations.languagesSeen';
/** Skins and sites take the server's languages up to this many. */
const SKIN_LANGUAGES = 16;

function seenLanguages(): string[] {
  try {
    const raw = window.localStorage.getItem(SEEN_KEY);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((one): one is string => typeof one === 'string') : [];
  } catch {
    return [];
  }
}

function markSeen(tag: string): void {
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...seenLanguages(), tag])]));
  } catch {
    // Storage off: the banner shows again next time, which is harmless.
  }
}

/** A language added on the server, named once. */
function NewLanguageBanner({ matrix }: { matrix: PackagesMatrix }): ReactNode {
  const manifest = useQuery({ queryKey: ['i18n', 'manifest'], queryFn: fetchManifest, staleTime: 30_000 });
  const [seen, setSeen] = useState(seenLanguages);
  const [filling, setFilling] = useState(false);
  const gate = useFillGate();
  const navigate = useNavigate();
  const added = (manifest.data?.locales ?? []).find((entry) => !entry.builtin && entry.enabled && !seen.includes(entry.tag));
  if (added === undefined) return null;
  const language = matrix.languages.find((one) => one.tag === added.tag)?.name ?? added.native;
  const count = matrix.languages.length;
  // The packages a fill can write, apps first: the legal kit is locked and a site's words live in the site.
  const order: PackageGroupKind[] = ['app', 'addon', 'skin', 'core'];
  const targets: FillTarget[] = order.flatMap((kind) =>
    (matrix.groups.find((group) => group.kind === kind)?.packages ?? [])
      .filter((row) => row.status === 'ok' && row.scope !== null && row.kind !== 'kit')
      .map((row) => ({ scope: row.scope ?? '', name: row.name, version: row.version })),
  );
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-[12px] border border-accent/25 bg-accent-soft-solid px-3.5 py-3 text-[12.5px] leading-[1.5] text-fg" data-testid="translations-new-language">
      <p className="min-w-[260px] flex-1">
        <strong>{t('studio:translations.added.title', '{language} was added, so every package now has a {language} column.', { language })}</strong>{' '}
        {gate.may
          ? t('studio:translations.added.bodyAi', 'It starts with nothing written. A person or Fill with AI writes it, one package and language at a time.')
          : t('studio:translations.added.body', 'It starts with nothing written. A person writes it, one package and language at a time.')}{' '}
        {count <= SKIN_LANGUAGES
          ? t('studio:translations.added.fit', 'Skins and sites take your languages up to their limit of 16; all {count} fit.', { count })
          : t('studio:translations.added.leftOut', 'Skins and sites take your languages up to their limit of 16; {count} are left out of them.', { count: count - SKIN_LANGUAGES })}
      </p>
      {gate.may && targets.length > 0 ? (
        <Button variant="secondary" size="md" className="gap-[7px]" disabled={gate.off} onClick={() => setFilling(true)} data-testid="fill-new-language">
          <Sparkles aria-hidden="true" className="size-[15px]" />
          {t('studio:translations.added.fill', 'Fill {language} with AI…', { language })}
        </Button>
      ) : null}
      {filling ? (
        <FillDialog
          targets={targets}
          install=""
          installName={null}
          tag={added.tag}
          languageName={language}
          gate={gate}
          onClose={() => setFilling(false)}
          onStarted={(run) => {
            setFilling(false);
            void navigate({ to: editorAddress(run.scope, added.tag) as never });
          }}
        />
      ) : null}
      <Button
        variant="ghost"
        size="sm"
        aria-label={t('studio:translations.added.dismiss', 'Dismiss')}
        onClick={() => {
          markSeen(added.tag);
          setSeen(seenLanguages());
        }}
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}

function wordsLine(words: number | null): string | null {
  return words === null ? null : t('studio:translations.words', '{n, plural, one {# word} other {# words}}', { n: words });
}

function subLine(row: Row, appNames: Map<string, string>): string {
  const bits: (string | null)[] = [];
  if (row.kind === 'core') bits.push(wordsLine(row.words));
  else if (row.kind === 'kit') bits.push(t('studio:translations.fromKit', 'From the legal kit'), wordsLine(row.words));
  else if (row.kind === 'site') bits.push(t('studio:translations.pages', '{n, plural, one {# page} other {# pages}}', { n: row.site?.pages ?? 0 }));
  else {
    bits.push(row.version);
    if (row.kind === 'skin' && row.skinOf !== null) bits.push(t('studio:translations.skinFor', 'for {app}', { app: appNames.get(row.skinOf) ?? row.skinOf }));
    if (row.status === 'ok' || row.status === 'uninstalled') bits.push(wordsLine(row.words));
    else if (row.publisher !== null) bits.push(t('studio:translations.by', 'by {publisher}', { publisher: row.publisher }));
    if (row.kind === 'app' && row.status === 'ok') bits.push(t('studio:translations.installs', '{n, plural, one {# install} other {# installs}}', { n: row.installs.length }));
  }
  return bits.filter((bit): bit is string => bit !== null && bit !== '').join(' · ');
}

function groupName(kind: PackageGroupKind): string {
  switch (kind) {
    case 'core':
      return t('studio:translations.group.core', 'Core');
    case 'app':
      return t('studio:translations.group.app', 'Apps');
    case 'addon':
      return t('studio:translations.group.addon', 'Add-ons');
    case 'skin':
      return t('studio:translations.group.skin', 'Skins');
    case 'site':
      return t('studio:translations.group.site', 'Sites');
  }
}

function groupSub(kind: PackageGroupKind, rows: readonly Row[]): string {
  const n = rows.length;
  switch (kind) {
    case 'core':
      return t('studio:translations.group.coreSub', 'Adminium itself');
    case 'app':
      return t('studio:translations.group.appSub', '{n, plural, one {# app} other {# apps}} · {installs, plural, one {# install} other {# installs}}', {
        n,
        installs: rows.reduce((sum, row) => sum + row.installs.length, 0),
      });
    case 'addon':
      return t('studio:translations.group.addonSub', '{n, plural, one {# add-on} other {# add-ons}}', { n });
    case 'skin':
      return t('studio:translations.group.skinSub', '{n, plural, one {# skin} other {# skins}}', { n });
    case 'site':
      return t('studio:translations.group.siteSub', '{n, plural, one {# site} other {# sites}}', { n });
  }
}

/** The line a spanning row says, its icon, and its link. */
function spanOf(row: Row, names: Map<string, string>): { icon: typeof PenTool; text: string; link: string; to: string } | null {
  if (row.status === 'site') {
    const languages = (row.site?.languages ?? []).map((tag) => names.get(tag) ?? tag);
    return {
      icon: PenTool,
      text: t('studio:translations.span.site', 'Its words live in the site: {languages}.', { languages: languages.join(', ') }),
      link: t('studio:translations.span.designer', 'Edit in the Designer'),
      to: '/design',
    };
  }
  const page = row.scope === null ? '' : packageAddress(row.scope);
  if (row.status === 'no-folder') {
    return { icon: FileLock2, text: t('studio:translations.span.noFolder', 'This app’s screens can’t be edited yet: it has no translations/ folder.'), link: t('studio:translations.span.why', 'Why'), to: page };
  }
  if (row.status === 'broken-folder') {
    return { icon: CircleAlert, text: t('studio:translations.span.broken', 'Its translations/ folder can’t be read.'), link: t('studio:translations.span.why', 'Why'), to: page };
  }
  if (row.status === 'uninstalled') {
    return {
      icon: CircleAlert,
      text: t('studio:translations.span.uninstalled', 'Uninstalled. Its edits are kept until {date}, then deleted.', { date: row.keptUntil === null ? '' : longDate(row.keptUntil) }),
      link: t('studio:translations.open', 'Open'),
      to: page,
    };
  }
  return null;
}

function PackageRow({ row, columns, appNames, names }: { row: Row; columns: readonly PackageLanguage[]; appNames: Map<string, string>; names: Map<string, string> }): ReactNode {
  const to = row.status === 'site' ? packageAddress(siteScope(row.key)) : packageAddress(row.scope ?? '');
  const span = spanOf(row, names);
  const counts = new Map(row.languages.map((one) => [one.tag, one]));
  const shipped = row.shippedLanguages.length;
  return (
    <div role="row" className="contents" data-package={row.scope ?? siteScope(row.key)}>
      <div role="rowheader" className="flex min-w-0 flex-col justify-center gap-1 border-b border-border py-2.5 pe-1.5 ps-5">
        <span className="flex flex-wrap items-center gap-[7px] text-[13px] font-bold text-fg">
          <Link to={to as never} className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            {row.name}
          </Link>
          {row.kind === 'kit' ? <MutedChip>{t('studio:translations.chip.kitLocked', 'Locked in its {n} languages', { n: shipped })}</MutedChip> : null}
          {row.kind === 'skin' && row.status === 'ok' ? <MutedChip>{t('studio:translations.chip.ships', 'Ships {n, plural, one {# language} other {# languages}}', { n: shipped })}</MutedChip> : null}
          {row.status === 'uninstalled' && row.keptUntil !== null ? (
            <MutedChip testId="uninstalled-chip">{t('studio:translations.chip.uninstalled', 'Uninstalled · kept until {date}', { date: longDate(row.keptUntil) })}</MutedChip>
          ) : null}
        </span>
        <span className="text-[11.5px] font-semibold text-fg-muted">{subLine(row, appNames)}</span>
      </div>
      {span === null ? (
        columns.map((language) => {
          const cell = counts.get(language.tag);
          if (cell === undefined) {
            return <div key={language.tag} role="cell" className="border-b border-border px-1.5 py-2.5" />;
          }
          return (
            <div key={language.tag} role="cell" aria-label={cellLabel(language.name, cell)} className="flex min-w-0 flex-col justify-center gap-1 border-b border-border px-1.5 py-2.5" data-cell={language.tag}>
              <span aria-hidden="true" className={cn('font-mono text-[12.5px] font-semibold', cell.percent < 50 ? 'text-fg-muted' : 'text-fg')}>
                {`${num(cell.percent)}%`}
              </span>
              <WrittenBar percent={cell.percent} aiPercent={cell.aiPercent} />
              <CellCounts counts={cell} />
            </div>
          );
        })
      ) : (
        <div role="cell" className="col-span-[var(--n)] flex items-center gap-2.5 border-b border-border py-2.5 pe-4 ps-1.5 text-[12.5px] font-semibold text-fg-muted" data-span={row.status}>
          <span.icon aria-hidden="true" className="size-[15px] shrink-0" />
          <span>{span.text}</span>
          <Link to={span.to as never} className={LINK}>
            {span.link}
            <ArrowRight aria-hidden="true" className="size-[13px] rtl:-scale-x-100" />
          </Link>
        </div>
      )}
      <div role="cell" className="flex items-center justify-center border-b border-border text-fg-subtle">
        <Link to={to as never} tabIndex={-1} aria-hidden="true" className="grid size-7 place-items-center rounded-[9px] hover:bg-surface-2">
          <ChevronRight className="size-[15px] rtl:-scale-x-100" />
        </Link>
      </div>
    </div>
  );
}

function MutedChip({ children, testId }: { children: ReactNode; testId?: string }): ReactNode {
  return (
    <span data-testid={testId} className="inline-flex whitespace-nowrap rounded-[20px] bg-surface-3 px-2 py-px text-[11px] font-bold leading-[1.5] text-fg-muted">
      {children}
    </span>
  );
}

type KindFilter = 'all' | PackageGroupKind;

export function PackagesTab(): ReactNode {
  const matrix = useQuery(packagesQuery());
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<KindFilter>('all');
  const [dialog, setDialog] = useState<'import' | 'export' | null>(null);
  const data = matrix.data;
  const columns = useMemo(() => (data === undefined ? [] : columnsOf(data)), [data]);
  const names = useMemo(() => new Map((data?.languages ?? []).map((one) => [one.tag, one.name])), [data]);
  const appNames = useMemo(() => new Map((data?.groups.find((group) => group.kind === 'app')?.packages ?? []).map((row) => [row.key, row.name])), [data]);

  const header = (
    <PageActions
      title={t('studio:translations.title', 'Translations')}
      subtitle={
        data === undefined
          ? undefined
          : t('studio:translations.subtitle', 'Every package on this server, in {n, plural, one {# language} other {# languages}}. English is the source.', { n: data.languages.length })
      }
    >
      <Button variant="secondary" className="gap-[7px]" onClick={() => setDialog('import')} data-testid="translations-import">
        <Upload aria-hidden="true" className="size-4" />
        {t('studio:translations.import', 'Import')}
      </Button>
      <Button variant="secondary" className="gap-[7px]" onClick={() => setDialog('export')} data-testid="translations-export">
        <Download aria-hidden="true" className="size-4" />
        {t('studio:translations.export', 'Export')}
      </Button>
    </PageActions>
  );

  if (data === undefined) {
    return (
      <>
        {header}
        {matrix.isError ? (
          <p role="alert" className="text-[12.5px] font-semibold text-danger">
            {t('studio:translations.loadFailed', 'The words could not be read. Try again.')}
          </p>
        ) : (
          <div className="flex justify-center p-10">
            <Spinner size="md" />
          </div>
        )}
      </>
    );
  }

  const needle = q.trim().toLowerCase();
  const groups = data.groups
    .filter((group) => kind === 'all' || group.kind === kind)
    .map((group) => ({ ...group, packages: group.packages.filter((row) => needle === '' || row.name.toLowerCase().includes(needle) || row.key.toLowerCase().includes(needle)) }))
    .filter((group) => group.packages.length > 0);
  const kinds: { id: KindFilter; label: string }[] = [
    { id: 'all', label: t('studio:translations.kind.all', 'Every kind') },
    ...data.groups.map((group) => ({ id: group.kind, label: groupName(group.kind) })),
  ];
  const legend = [
    { key: 'untranslated', label: t('studio:translations.filter.untranslated', 'Untranslated'), tone: 'text-fg-muted' },
    { key: 'englishChanged', label: t('studio:translations.filter.changed', 'English changed'), tone: 'text-warn' },
    { key: 'aiDraft', label: t('studio:translations.filter.ai', 'AI draft'), tone: 'text-info' },
    { key: 'locked', label: t('studio:translations.filter.locked', 'Locked'), tone: 'text-fg-subtle' },
  ] as const;

  return (
    <>
      {header}
      <NewLanguageBanner matrix={data} />
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="flex min-h-[38px] max-w-[360px] flex-[1_1_260px] items-center gap-2 rounded-[10px] border border-border-strong bg-surface px-[11px] text-fg-subtle focus-within:border-accent focus-within:shadow-[0_0_0_1px_var(--color-accent)]">
          <Search aria-hidden="true" className="size-[15px] shrink-0" />
          <input
            type="search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder={t('studio:translations.search', 'Search packages')}
            aria-label={t('studio:translations.search', 'Search packages')}
            className="w-full border-0 bg-transparent px-0.5 py-px text-[13px] text-fg outline-none"
          />
        </label>
        <Select aria-label={t('studio:translations.kind.label', 'Kind')} value={kind} onChange={(event) => setKind(event.target.value as KindFilter)} wrapperClassName="w-auto min-w-[180px] flex-none">
          {kinds.map((one) => (
            <option key={one.id} value={one.id}>
              {one.label}
            </option>
          ))}
        </Select>
        <ul aria-label={t('studio:translations.legend.label', 'What the counts mean')} className="ms-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] font-semibold text-fg-muted">
          {legend.map((one) => {
            const Icon = COUNT_ICON[one.key];
            return (
              <li key={one.key} className="inline-flex items-center gap-[5px]">
                <Icon aria-hidden="true" className={cn('size-[13px]', one.tone)} />
                {one.label}
              </li>
            );
          })}
        </ul>
      </div>
      <section className={cn('overflow-x-auto', 'rounded-[14px] border border-border bg-surface')} aria-label={t('studio:translations.matrix', 'Packages and their languages')}>
        <div
          role="table"
          aria-label={t('studio:translations.matrix', 'Packages and their languages')}
          className="grid min-w-[880px] grid-cols-[minmax(200px,1.5fr)_repeat(var(--n),minmax(0,1fr))_30px] text-[12px]"
          style={{ '--n': String(Math.max(columns.length, 1)) }}
          data-testid="translations-matrix"
        >
          <div role="row" className="contents">
            <div role="columnheader" className="border-b border-border bg-surface-2 py-[9px] pe-1.5 ps-5 text-[11.5px] font-bold text-fg">
              {t('studio:translations.package', 'Package')}
            </div>
            {columns.map((language) => (
              <div key={language.tag} role="columnheader" className="self-start border-b border-border bg-surface-2 px-1.5 py-[9px] text-[11.5px] font-bold text-fg">
                <span lang={language.tag} dir={language.dir}>
                  {language.name}
                </span>
                <small lang="en" dir="ltr" className="mt-0.5 block font-mono text-[10.5px] font-medium text-fg-subtle">
                  {language.tag}
                </small>
              </div>
            ))}
            <div role="columnheader" className="border-b border-border bg-surface-2">
              <span className="sr-only">{t('studio:translations.open', 'Open')}</span>
            </div>
          </div>
          {groups.map((group) => {
            const Icon = group.kind === 'core' ? KIND_ICON.core : KIND_ICON[group.kind];
            return (
              <div key={group.kind} role="rowgroup" className="contents" data-group={group.kind}>
                <div role="row" className="col-span-full flex items-center gap-2.5 border-b border-border bg-surface-2 px-5 pb-2 pt-3">
                  <span aria-hidden="true" className="grid size-[26px] shrink-0 place-items-center rounded-[8px] bg-surface-3 text-fg-muted">
                    <Icon className="size-[15px]" />
                  </span>
                  <h3 role="rowheader" className="text-[13.5px] font-extrabold tracking-[-0.01em] text-fg">
                    {groupName(group.kind)}
                  </h3>
                  <span className="text-[12px] leading-[1.5] text-fg-muted">{groupSub(group.kind, group.packages)}</span>
                </div>
                {group.packages.map((row) => (
                  <PackageRow key={row.scope ?? siteScope(row.key)} row={row} columns={columns} appNames={appNames} names={names} />
                ))}
              </div>
            );
          })}
        </div>
        {groups.length === 0 ? (
          <p className="px-5 py-8 text-center text-[13px] text-fg-muted">{t('studio:translations.noPackages', 'No package matches that search.')}</p>
        ) : null}
      </section>
      <p className="text-[12px] leading-[1.5] text-fg-muted">
        {t(
          'studio:translations.footnote',
          'Percent written counts AI drafts, drawn hatched. Skins and the legal kit ship fewer languages; their missing languages read as untranslated until written. An uninstalled package keeps its edits for 30 days.',
        )}
      </p>
      {dialog === 'import' ? <ImportDialog languages={columns} onClose={() => setDialog(null)} /> : null}
      {dialog === 'export' ? <ExportDialog matrix={data} onClose={() => setDialog(null)} /> : null}
    </>
  );
}
