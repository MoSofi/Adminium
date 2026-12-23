// SPDX-License-Identifier: MIT
/**
 * A package's page: its languages and its installs.
 *
 * - The head (in the top bar): the package, its kind and version, its installs,
 *   its words per part.
 * - Languages: per language its counts and the room left for edits ("x of y
 *   KB"), Open, and a ⋯ menu with Import (the core's words), Export and Export
 *   for Adminium. The
 *   core's languages also take Copy from….
 * - Installs: every install, then each business with its own edits, "Copy to
 *   every install" and Open.
 * - The line saying how many edits sit under English that changed since.
 * - An app's e-mails and texts, edited where every e-mail and text is.
 *
 * A package with no `translations/` folder, one whose folder does not
 * read, and one that is uninstalled say why instead.
 */
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { CircleAlert, CopyPlus, Download, ExternalLink, FileLock2, History, Layers, Mail, MessageSquareText, MoreHorizontal, PackageCheck, Sparkles, Store, Upload } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Spinner, buttonVariants, cn } from '@adminium/ui';

import { fetchPackage, type PackageLanguage, type PackagePage as PackagePageData, type PackageSummary } from '../../api/i18n.js';
import { t } from '../../i18n/t.js';
import { DOCS_BASE_URL } from '../../kb/docsLinks.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { useAppToasts } from '../../pages/toasts.js';
import { CARD, Chip, EmptyState, HEAD_CELL, PLACE, WrittenBar, editorAddress, kb, longDate, num, partName, SOURCE_TAG } from './atoms.js';
import { CopyToEveryInstallDialog } from './CopyToEveryInstall.js';
import { exportAddress, exportsWords } from './ExportPage.js';
import { CopyFromDialog, exportToFile, ImportDialog } from './TransferDialogs.js';
import { NoConnectionBanner, useFillGate } from './ai.js';
import { FillDialog } from './FillDialog.js';

export const packageKey = (scope: string) => ['i18n', 'packages', scope] as const;

export function packageQuery(scope: string) {
  return { queryKey: packageKey(scope), queryFn: () => fetchPackage(scope), staleTime: 15_000 };
}

const AUTHORS_DOC = `${DOCS_BASE_URL}/guides/package-words/`;

export function kindName(kind: PackageSummary['kind']): string {
  switch (kind) {
    case 'core':
      return t('studio:translations.kind.core', 'Core');
    case 'kit':
      return t('studio:translations.kind.kit', 'Legal kit');
    case 'app':
      return t('studio:translations.kind.app', 'App');
    case 'addon':
      return t('studio:translations.kind.addon', 'Add-on');
    case 'skin':
      return t('studio:translations.kind.skin', 'Skin');
    case 'site':
      return t('studio:translations.kind.site', 'Site');
  }
}

/** The package page's head in the top bar: its name, kind and version, installs, and words per part. */
function Head({ data }: { data: PackagePageData }): ReactNode {
  const summary = data.package;
  const parts = data.parts.map((one) => `${partName(one.part).toLocaleLowerCase()} ${num(one.words)}`);
  const words = summary.words === null ? null : t('studio:translations.words', '{n, plural, one {# word} other {# words}}', { n: summary.words });
  const sub = [words, ...parts, summary.status === 'ok' ? null : summary.publisher === null ? null : t('studio:translations.by', 'by {publisher}', { publisher: summary.publisher })]
    .filter((bit): bit is string => bit !== null)
    .join(' · ');
  return (
    <PageActions
      title={summary.name}
      subtitle={sub}
      backTo={PLACE}
      titleAdornment={
        <span className="inline-flex items-center gap-1.5">
          <Chip tone="muted">{summary.version === null ? kindName(summary.kind) : `${kindName(summary.kind)} · ${summary.version}`}</Chip>
          {summary.kind === 'app' && summary.installs.length > 0 ? (
            <Chip tone="accent">{t('studio:translations.installs', '{n, plural, one {# install} other {# installs}}', { n: summary.installs.length })}</Chip>
          ) : null}
        </span>
      }
    />
  );
}

function asLanguage(one: PackagePageData['languages'][number]): PackageLanguage {
  return { tag: one.tag, locale: one.locale, name: one.name, dir: one.dir, plurals: [] };
}

function LanguagesCard({ data, scope }: { data: PackagePageData; scope: string }): ReactNode {
  const toasts = useAppToasts();
  const navigate = useNavigate();
  const gate = useFillGate();
  const [dialog, setDialog] = useState<{ kind: 'import'; locale: string } | { kind: 'copy' } | { kind: 'fill'; tag: string; name: string } | null>(null);
  const core = scope === 'workspace';
  // The legal kit's words are locked: never filled.
  const fills = gate.may && data.package.kind !== 'kit';
  const english = data.package.shippedLanguages[0] ?? SOURCE_TAG;
  const rows = data.languages.filter((one) => one.tag !== english && one.tag !== SOURCE_TAG);
  // A package's English is its author's: a business that serves in English changes a word here like any other.
  // It is read, never filled or exported. The core's own words, and the locked legal kit's, have no such row.
  const source = core || data.package.kind === 'kit' ? undefined : data.languages.find((one) => one.tag === english);
  const exportOne = (language: PackageLanguage) =>
    void exportToFile(language, scope).catch((err: unknown) =>
      toasts.push({ variant: 'error', title: t('studio:translations.failed', 'That didn’t work. Try again.'), description: err instanceof Error ? err.message : String(err) }),
    );
  const cols = 'grid grid-cols-[minmax(160px,1.3fr)_minmax(120px,1fr)_104px_112px_84px_72px_118px_150px] items-center';
  const cell = 'px-3 first:ps-5';
  return (
    <section className={CARD} aria-labelledby="translations-languages-head">
      <div className="flex flex-wrap items-start gap-3 px-5 pb-3 pt-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="translations-languages-head" className="text-[14.5px] font-bold text-fg">
            {t('studio:translations.languages', 'Languages')}
          </h2>
          <p className="text-[12.5px] leading-[1.5] text-fg-muted">
            {core
              ? t('studio:translations.pkg.roomCore', 'Room for edits is per language, the same for every language of the core.')
              : t('studio:translations.pkg.room', 'For every install. Room for edits is per language: one and a half times the package’s largest shipped language.')}
          </p>
        </div>
        {core ? (
          <Button variant="secondary" size="md" className="gap-[7px]" onClick={() => setDialog({ kind: 'copy' })} data-testid="translations-copy-from">
            {t('studio:translations.pkg.copyFrom', 'Copy from…')}
          </Button>
        ) : null}
      </div>
      <div className="overflow-x-auto">
        <div role="table" aria-labelledby="translations-languages-head" className="min-w-[1010px] text-[12.5px]">
          <div role="row" className={cn(cols, 'border-y border-border bg-surface-2 py-[9px]')}>
            {[
              t('studio:translations.col.language', 'Language'),
              t('studio:translations.col.written', 'Written'),
              t('studio:translations.filter.untranslated', 'Untranslated'),
              t('studio:translations.filter.changed', 'English changed'),
              t('studio:translations.filter.ai', 'AI draft'),
              t('studio:translations.filter.locked', 'Locked'),
              t('studio:translations.col.room', 'Room for edits'),
            ].map((label) => (
              <span key={label} role="columnheader" className={cn(HEAD_CELL, cell)}>
                {label}
              </span>
            ))}
            <span role="columnheader" className={cell}>
              <span className="sr-only">{t('studio:translations.open', 'Open')}</span>
            </span>
          </div>
          {[...(source === undefined ? [] : [source]), ...rows].map((one) => {
            const custom = !data.package.shippedLanguages.includes(one.tag);
            const extra = one === source ? t('studio:translations.pkg.ownEnglish', 'your wording wins') : one.dir === 'rtl' ? t('studio:translations.dir.rtlShort', 'right to left') : custom && data.package.kind === 'core' ? t('studio:translations.addedHere', 'added here') : null;
            const zero = (n: number) => (n === 0 ? 'text-fg-subtle' : 'text-fg');
            return (
              <div key={one.tag} role="row" className={cn(cols, 'border-b border-border py-2.5 last:border-b-0')} data-language={one.tag}>
                <span role="rowheader" className={cn(cell, 'flex flex-col gap-0.5')}>
                  <b lang={one.tag} dir={one.dir} className="self-start text-[13px] font-bold text-fg">
                    {one.name}
                  </b>
                  <small className="font-mono text-[11px] font-medium text-fg-subtle">
                    <span lang="en" dir="ltr">
                      {one.tag}
                    </span>
                    {extra === null ? null : ` · ${extra}`}
                  </small>
                </span>
                <span role="cell" className={cn(cell, 'flex items-center gap-2')}>
                  <span className="font-mono text-[12.5px] font-semibold text-fg">{`${num(one.percent)}%`}</span>
                  <WrittenBar percent={one.percent} aiPercent={one.aiPercent} wide />
                </span>
                <span role="cell" className={cn(cell, 'font-mono', zero(one.untranslated))}>{num(one.untranslated)}</span>
                <span role="cell" className={cn(cell, 'font-mono', zero(one.englishChanged))}>{num(one.englishChanged)}</span>
                <span role="cell" className={cn(cell, 'font-mono', zero(one.aiDraft))}>{num(one.aiDraft)}</span>
                <span role="cell" className={cn(cell, 'font-mono', zero(one.locked))}>{num(one.locked)}</span>
                <span role="cell" className={cn(cell, 'whitespace-nowrap font-mono text-fg-muted')} data-part="room">
                  {t('studio:translations.pkg.roomOf', '{used} of {budget} KB', { used: kb(one.room.used), budget: kb(one.room.budget) })}
                </span>
                <span role="cell" className={cn(cell, 'flex items-center justify-end gap-1.5')}>
                  <Link to={editorAddress(scope, one.tag) as never} className={buttonVariants({ variant: 'secondary', size: 'md' })}>
                    {t('studio:translations.open', 'Open')}
                  </Link>
                  {one === source ? null : (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="secondary" size="md" className="w-[34px] px-0" aria-label={t('studio:translations.pkg.more', 'More for {language}', { language: one.name })}>
                        <MoreHorizontal aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="leading-[normal]">
                      {fills ? (
                        <DropdownMenuItem icon={<Sparkles />} disabled={gate.off} onSelect={() => setDialog({ kind: 'fill', tag: one.tag, name: one.name })} data-testid="fill-menu">
                          {t('studio:translations.ai.fillMenu', 'Fill with AI…')}
                        </DropdownMenuItem>
                      ) : null}
                      {core ? (
                        <DropdownMenuItem icon={<Upload />} onSelect={() => setDialog({ kind: 'import', locale: one.locale })}>
                          {t('studio:translations.import', 'Import')}
                        </DropdownMenuItem>
                      ) : null}
                      <DropdownMenuItem icon={<Download />} onSelect={() => exportOne(asLanguage(one))}>
                        {t('studio:translations.export', 'Export')}
                      </DropdownMenuItem>
                      {exportsWords(scope) ? (
                        <DropdownMenuItem icon={<PackageCheck />} onSelect={() => void navigate({ to: exportAddress(scope, one.tag) as never })} data-testid="export-menu">
                          {t('studio:translations.xp.menu', 'Export for Adminium…')}
                        </DropdownMenuItem>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      {dialog?.kind === 'import' ? <ImportDialog languages={rows.map(asLanguage)} locale={dialog.locale} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === 'copy' ? <CopyFromDialog languages={rows.map(asLanguage)} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === 'fill' ? (
        <FillDialog
          targets={[{ scope, name: data.package.name, version: data.package.version }]}
          install=""
          installName={null}
          tag={dialog.tag}
          languageName={dialog.name}
          gate={gate}
          onClose={() => setDialog(null)}
          onStarted={() => {
            const tag = dialog.tag;
            setDialog(null);
            void navigate({ to: editorAddress(scope, tag) as never });
          }}
        />
      ) : null}
    </section>
  );
}

function InstallsCard({ data, scope }: { data: PackagePageData; scope: string }): ReactNode {
  const [copying, setCopying] = useState<{ install: string; name: string } | null>(null);
  const english = data.package.shippedLanguages[0] ?? SOURCE_TAG;
  const first = data.languages.find((one) => one.tag !== english && one.tag !== SOURCE_TAG) ?? data.languages.find((one) => one.tag === english);
  const open = (install: string) =>
    first === undefined ? null : (
      <Link to={editorAddress(scope, first.tag) as never} search={(install === '' ? {} : { install }) as never} className={buttonVariants({ variant: 'secondary', size: 'md' })}>
        {t('studio:translations.open', 'Open')}
      </Link>
    );
  const count = data.installs.filter((one) => one.install !== '').length;
  return (
    <section className={CARD} aria-labelledby="translations-installs-head">
      <div className="flex flex-col gap-1 px-5 pb-3 pt-4">
        <h2 id="translations-installs-head" className="text-[14.5px] font-bold text-fg">
          {t('studio:translations.pkg.installs', 'Installs')}
        </h2>
        <p className="text-[12.5px] leading-[1.5] text-fg-muted">
          {t(
            'studio:translations.pkg.installsHelp',
            '{name} runs for {n, plural, one {one business} other {# businesses}} here. Each keeps its own words: an install’s edit wins over an every-install edit, which wins over what the app ships.',
            { name: data.package.name, n: count },
          )}
        </p>
      </div>
      <ul className="border-t border-border">
        {data.installs.map((one) => {
          const every = one.install === '';
          const name = every ? t('studio:translations.everyInstall', 'Every install') : (one.name ?? one.install);
          return (
            <li key={one.install} className="grid grid-cols-[38px_minmax(0,1fr)_auto_auto] items-center gap-3.5 border-b border-border px-5 py-3.5 last:border-b-0" data-install={one.install}>
              <span aria-hidden="true" className="grid size-[38px] place-items-center rounded-[11px] bg-surface-3 text-fg-muted">
                {every ? <Layers className="size-[18px]" /> : <Store className="size-[18px]" />}
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-[13.5px] font-bold text-fg">{name}</span>
                <span className={cn('truncate text-[12px] text-fg-muted', every ? '' : 'font-mono')}>
                  {every ? t('studio:translations.pkg.everyHelp', 'The words every business shares unless one has its own.') : one.install}
                </span>
              </span>
              <span className="font-mono text-[12.5px] font-semibold text-fg-muted">
                {every
                  ? t('studio:translations.pkg.edits', '{n, plural, one {# edit} other {# edits}}', { n: one.edits })
                  : t('studio:translations.pkg.ownEdits', '{n, plural, one {# own edit} other {# own edits}}', { n: one.edits })}
              </span>
              <span className="flex items-center gap-2">
                {every ? null : (
                  <Button variant="secondary" className="gap-[7px]" disabled={one.edits === 0} onClick={() => setCopying({ install: one.install, name })} data-testid="copy-to-every-install">
                    <CopyPlus aria-hidden="true" className="size-[15px]" />
                    {t('studio:translations.copyEvery', 'Copy to every install')}
                  </Button>
                )}
                {open(one.install)}
              </span>
            </li>
          );
        })}
      </ul>
      {copying === null ? null : (
        <CopyToEveryInstallDialog
          scope={scope}
          packageName={data.package.name}
          install={copying.install}
          installName={copying.name}
          languageNames={new Map(data.languages.map((one) => [one.tag, one.name]))}
          onClose={() => setCopying(null)}
        />
      )}
    </section>
  );
}

/** An app's e-mails and texts, listed under it and edited where every e-mail and text is. */
function TemplatesCard({ templates, name }: { templates: NonNullable<PackagePageData['templates']>; name: string }): ReactNode {
  return (
    <section className={cn(CARD, 'flex flex-wrap items-center gap-3.5 px-5 py-4')} data-testid="translations-templates">
      <span aria-hidden="true" className="grid size-[38px] place-items-center rounded-[11px] bg-surface-3 text-fg-muted">
        <Mail className="size-[18px]" />
      </span>
      <div className="flex min-w-[240px] flex-1 flex-col gap-0.5">
        <h2 className="text-[14.5px] font-bold text-fg">{t('studio:translations.pkg.templates', 'E-mails and texts')}</h2>
        <p className="text-[12.5px] leading-[1.5] text-fg-muted">
          {t(
            'studio:translations.pkg.templatesHelp',
            '{name} came with {emails, plural, one {# e-mail} other {# e-mails}} and {texts, plural, one {# text} other {# texts}} in its languages; {edited, plural, =0 {none changed here} one {# changed here} other {# changed here}}. They are edited where every e-mail and text is.',
            { name, emails: templates.emails, texts: templates.texts, edited: templates.edited },
          )}
        </p>
      </div>
      <Link to="/email-templates" className={cn(buttonVariants({ variant: 'secondary' }), 'gap-[7px]')}>
        <Mail aria-hidden="true" className="size-[15px]" />
        {t('studio:translations.pkg.emails', 'E-mail templates')}
      </Link>
      <Link to="/studio/texts" className={cn(buttonVariants({ variant: 'secondary' }), 'gap-[7px]')}>
        <MessageSquareText aria-hidden="true" className="size-[15px]" />
        {t('studio:translations.pkg.texts', 'Texts')}
      </Link>
    </section>
  );
}

/** A package whose words can't be edited here, and why. */
function NoWords({ summary }: { summary: PackageSummary }): ReactNode {
  const navigate = useNavigate();
  if (summary.status === 'uninstalled') {
    return (
      <section className={CARD}>
        <EmptyState
          icon={CircleAlert}
          testId="translations-uninstalled"
          title={t('studio:translations.gone.title', '{name} is uninstalled', { name: summary.name })}
          body={
            <p>
              {t('studio:translations.gone.body', 'Its edits are kept until {date}, then deleted. Install it again before then and they are back where they were.', {
                date: summary.keptUntil === null ? '' : longDate(summary.keptUntil),
              })}
            </p>
          }
        />
      </section>
    );
  }
  const broken = summary.status === 'broken-folder';
  return (
    <section className={CARD}>
      <EmptyState
        icon={broken ? CircleAlert : FileLock2}
        testId="translations-no-folder"
        title={broken ? t('studio:translations.broken.title', 'This app’s words can’t be read') : t('studio:translations.noFolder.title', 'This app’s screens can’t be edited yet')}
        body={
          <>
            <p>
              {broken
                ? t('studio:translations.broken.body', 'Its translations/ folder doesn’t read: {problem} Its author can check it with “adminium words check”.', { problem: summary.problem ?? '' })
                : t(
                    'studio:translations.noFolder.body',
                    'Its author hasn’t moved its words into a translations/ folder. When an update brings one, its words show here, in every language this server has, and your edits from then on survive every update.',
                  )}
            </p>
            <p>{t('studio:translations.noFolder.rename', 'Its table, column and page names can still be renamed in Admin › Apps › {name}.', { name: summary.name })}</p>
          </>
        }
      >
        <Button variant="secondary" className="gap-[7px]" onClick={() => void navigate({ to: '/studio/apps' })}>
          <Store aria-hidden="true" className="size-[15px]" />
          {t('studio:translations.noFolder.openApps', 'Open in Apps')}
        </Button>
        <a href={AUTHORS_DOC} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: 'ghost' }), 'gap-[7px]')}>
          <ExternalLink aria-hidden="true" className="size-[15px] rtl:-scale-x-100" />
          {t('studio:translations.noFolder.authors', 'How authors add translations')}
        </a>
      </EmptyState>
    </section>
  );
}

/** With no AI connection, why the languages' Fill with AI is off. */
function FillOff(): ReactNode {
  return <NoConnectionBanner gate={useFillGate()} />;
}

export function PackagePage({ scope }: { scope: string }): ReactNode {
  const page = useQuery(packageQuery(scope));
  const data = page.data;
  if (data === undefined) {
    return page.isError ? (
      <>
        <PageActions title={t('studio:translations.title', 'Translations')} backTo={PLACE} />
        <p role="alert" className="text-[12.5px] font-semibold text-danger">
          {page.error instanceof Error ? page.error.message : t('studio:translations.loadFailed', 'The words could not be read. Try again.')}
        </p>
      </>
    ) : (
      <div className="flex justify-center p-10">
        <Spinner size="md" />
      </div>
    );
  }
  const summary = data.package;
  if (summary.status !== 'ok') {
    return (
      <div className="flex flex-col gap-4" data-testid="translations-package">
        <Head data={data} />
        <NoWords summary={summary} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4" data-testid="translations-package">
      <Head data={data} />
      {summary.kind === 'kit' ? null : <FillOff />}
      <LanguagesCard data={data} scope={scope} />
      {summary.kind === 'app' && data.installs.length > 1 ? <InstallsCard data={data} scope={scope} /> : null}
      {data.templates === null ? null : <TemplatesCard templates={data.templates} name={summary.name} />}
      {data.englishChanged.edits > 0 ? (
        <p className="flex items-start gap-2 text-[12px] leading-[1.5] text-fg-muted" data-testid="translations-english-changed">
          <History aria-hidden="true" className="mt-px size-3.5 shrink-0 text-warn" />
          {t(
            'studio:translations.pkg.changed',
            '{words, plural, one {# English word} other {# English words}} changed under your edits since they were made. Your edits were kept and flagged “English changed”.',
            { words: data.englishChanged.words },
          )}
        </p>
      ) : null}
    </div>
  );
}
