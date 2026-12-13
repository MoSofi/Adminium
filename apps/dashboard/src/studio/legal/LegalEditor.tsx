// SPDX-License-Identifier: AGPL-3.0-only
/**
 * One scope's editor (comp A4–A7): the kind tabs, "Where this app's legal
 * notice comes from" (the legal notice and the privacy notice of an install),
 * the draft with the toolbar of the small Markdown's marks, its preview,
 * "Save draft" and "Publish as version N", and the versions.
 *
 * A version is the whole set a scope shows: "Publish as version N" names the
 * scope's next number, whichever kind changed, and publishes every kind's
 * draft together, which the editor says before the press. Switching to the
 * server's text publishes the install's next version at once (the server's
 * rule): the toast names the number it made.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { BadgeCheck, CopyPlus, Heading2, Link2, List, ListOrdered, Lock, Save } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Badge, Button, RadioCard, RadioGroup, SegmentedControl, Select, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger, type Tone } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { getI18nInstance, t } from '../../i18n/t.js';
import { useAppToasts } from '../../pages/toasts.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { PageSurface } from '../../shell/PageSurface.js';
import { LegalPreview } from './LegalPreview.js';
import { legalSearch, useWide } from './legalNav.js';
import {
  LEGAL_QUERY_KEY,
  SERVER_SCOPE,
  isServerKind,
  publish,
  saveDraft,
  scopeQuery,
  setFollows,
  versionQuery,
  versionsQuery,
  type InstallState,
  type KindState,
  type LegalKind,
  type LegalMatrix,
  type MatrixInstall,
  type ScopeRef,
  type ScopeState,
  type VersionSummary,
} from './legalApi.js';
import { dayOf, emptyWords, kindName, ownWords, publishRefusal, serverWords, timeOf } from './legalWords.js';
import { applyMark, type Mark } from './markdownMarks.js';
import type { PreviewLanguage } from './previewWords.js';

const locale = (): string => getI18nInstance()?.language ?? 'en-US';

/** The languages "Written in" offers: the eight the server speaks; a text's own other language is added to them. */
export const WRITTEN_LANGUAGES = ['en-US', 'de-DE', 'fr-FR', 'cs-CZ', 'da-DK', 'ar-EG', 'zh-CN', 'zh-TW'] as const;

/** A tag as a language is named, without its region: `de-DE` → `de`; Chinese by its script (`zh-TW` → `zh-Hant`). */
function spokenOf(tag: string): string {
  try {
    const parsed = new Intl.Locale(tag);
    if (parsed.language === 'zh') return parsed.script !== undefined ? `zh-${parsed.script}` : ['TW', 'HK', 'MO'].includes(parsed.region ?? '') ? 'zh-Hant' : 'zh-Hans';
    return parsed.script === undefined ? parsed.language : `${parsed.language}-${parsed.script}`;
  } catch {
    return tag;
  }
}

/** A language's name in the reader's language, with its own name beside it when that differs ("German · Deutsch"). */
export function languageName(tag: string, reader: string): string {
  const spoken = spokenOf(tag);
  const named = (as: string): string => {
    try {
      return new Intl.DisplayNames([as], { type: 'language' }).of(spoken) ?? tag;
    } catch {
      return tag;
    }
  };
  const theirs = named(reader);
  const own = named(spoken);
  return own === theirs ? theirs : `${theirs} · ${own}`;
}

/** "Written in": the language a text is in, which its page says and marks it up as. Empty: the server's own language. */
export function WrittenIn({ value, disabled, onChange }: { value: string | null; disabled: boolean; onChange: (next: string | null) => void }): ReactNode {
  const reader = locale();
  const tags: string[] = [...WRITTEN_LANGUAGES];
  if (value !== null && !tags.includes(value)) tags.push(value);
  return (
    <label className="flex flex-wrap items-center gap-2.5 text-[12.5px] font-bold text-fg">
      {t('studio:legal.editor.writtenIn', 'Written in')}
      <Select value={value ?? ''} disabled={disabled} wrapperClassName="min-w-[220px] max-w-full flex-1 sm:max-w-[320px]" data-testid="legal-language" onChange={(event) => onChange(event.target.value === '' ? null : event.target.value)}>
        <option value="">{t('studio:legal.editor.serverLanguage', 'This server’s language')}</option>
        {tags.map((tag) => (
          <option key={tag} value={tag}>
            {languageName(tag, reader)}
          </option>
        ))}
      </Select>
      <span className="basis-full text-[12px] font-normal leading-[1.5] text-fg-subtle">
        {t('studio:legal.editor.writtenInHint', 'Customers reading the page in another language are told which language this text is in.')}
      </span>
    </label>
  );
}

/** The card the comp draws every part in. */
const CARD = 'flex min-w-0 flex-col gap-2.5 rounded-[14px] border border-border bg-surface p-5 shadow-card max-sm:p-4';

/** The scope picker: this server, or one of the installs this person may write. */
export function ScopePicker({ matrix, current, view }: { matrix: LegalMatrix; current: string; view: 'kind' | 'identity' }): ReactNode {
  const navigate = useNavigate();
  const installs = matrix.installs;
  return (
    <label className="flex flex-wrap items-center gap-2.5 text-[12.5px] font-bold text-fg">
      {t('studio:legal.picker.label', 'Shown by')}
      <Select
        value={current}
        wrapperClassName="min-w-[220px] max-w-full flex-1 sm:max-w-[420px]"
        data-testid="legal-scope-picker"
        onChange={(event) => {
          const next = event.target.value;
          void navigate({ to: '/studio/legal', search: legalSearch(next, view === 'identity' ? { view: 'identity' } : {}) as never });
        }}
      >
        {matrix.server === undefined || view === 'identity' ? null : <option value={SERVER_SCOPE}>{t('studio:legal.row.server', 'This server')}</option>}
        {installs.map((install) => (
          <option key={install.scope} value={install.address}>
            {t('studio:legal.picker.install', '{name} · {address}', { name: install.name, address: install.address })}
          </option>
        ))}
      </Select>
    </label>
  );
}

/** A kind's chip in the tabs: whose text it is, in the scope's version. */
function kindChip(state: KindState, number: number | null, server: boolean): { label: string; tone: Tone } {
  if (state.changed) return { label: t('studio:legal.status.draftShort', 'Draft'), tone: 'warn' };
  if (state.published === null || number === null) return { label: emptyWords(), tone: 'warn' };
  if (server) return { label: t('studio:legal.cell.version', 'Version {number}', { number }), tone: 'pos' };
  return state.source === 'server' ? { label: serverWords(number), tone: 'info' } : { label: ownWords(number), tone: 'accent' };
}

/** The editor's toolbar: the small Markdown's four marks, and nothing it would not read. */
export function MarkToolbar({ disabled, onMark }: { disabled: boolean; onMark: (mark: Mark) => void }): ReactNode {
  const buttons: { mark: Mark; label: string; icon: ReactNode }[] = [
    { mark: 'heading', label: t('studio:legal.tool.heading', 'Heading'), icon: <Heading2 /> },
    { mark: 'bullet', label: t('studio:legal.tool.bullet', 'Bulleted list'), icon: <List /> },
    { mark: 'numbered', label: t('studio:legal.tool.numbered', 'Numbered list'), icon: <ListOrdered /> },
    { mark: 'link', label: t('studio:legal.tool.link', 'Link'), icon: <Link2 /> },
  ];
  return (
    <div role="toolbar" aria-label={t('studio:legal.tool.label', 'Formatting')} className="flex flex-wrap gap-1 rounded-t-[10px] border border-b-0 border-border-strong bg-surface-2 p-1.5" data-testid="legal-toolbar">
      {buttons.map((button) => (
        <button
          key={button.mark}
          type="button"
          aria-label={button.label}
          title={button.label}
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onMark(button.mark)}
          className="grid size-[34px] place-items-center rounded-[8px] text-fg-muted hover:bg-surface-3 hover:text-fg disabled:opacity-40 [&_svg]:size-4"
        >
          {button.icon}
        </button>
      ))}
    </div>
  );
}

export function LegalEditor({ matrix, install, scopeRef, kind }: { matrix: LegalMatrix; install: MatrixInstall | null; scopeRef: ScopeRef; kind: LegalKind }): ReactNode {
  const scope = useQuery(scopeQuery(scopeRef));
  const isServer = scopeRef.kind === 'server';
  const title = kindName(kind);
  const subtitle = install === null ? t('studio:legal.row.server', 'This server') : t('studio:legal.picker.install', '{name} · {address}', { name: install.name, address: install.address });
  const state = scope.data;
  const kindState = state?.kinds.find((one) => one.kind === kind) ?? null;

  return (
    <>
      <PageActions title={title} subtitle={subtitle} backTo="/studio/legal" titleAdornment={state === undefined || kindState === null ? undefined : <StatusChip state={state} kind={kindState} server={isServer} />} />
      <PageSurface width="full" className="mx-auto flex w-full max-w-[1240px] flex-col gap-[18px] leading-[normal]" testId="legal-editor">
        <div className="flex flex-col gap-2">
          <Link to="/studio/legal" className="inline-flex items-center gap-1 self-start text-[12.5px] font-bold text-accent underline-offset-2 hover:underline">
            {t('studio:legal.title', 'Legal texts')}
          </Link>
          <ScopePicker matrix={matrix} current={install?.address ?? SERVER_SCOPE} view="kind" />
          {state === undefined ? null : (
            <nav aria-label={t('studio:legal.tabs.label', 'Kinds of text')} className="flex gap-1 overflow-x-auto border-b border-border">
              {state.kinds.map((one) => {
                const chip = kindChip(one, state.number, isServer);
                return (
                  <Link
                    key={one.kind}
                    to="/studio/legal"
                    search={legalSearch(install?.address ?? SERVER_SCOPE, { kind: one.kind }) as never}
                    aria-current={one.kind === kind ? 'page' : undefined}
                    className="-mb-px inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-[13px] font-bold text-fg-muted hover:text-fg aria-[current=page]:border-accent aria-[current=page]:text-accent"
                  >
                    {kindName(one.kind)}
                    <Badge tone={chip.tone} className="text-[10.5px]">
                      {chip.label}
                    </Badge>
                  </Link>
                );
              })}
            </nav>
          )}
        </div>
        {scope.isError ? (
          <Alert tone="danger" role="alert" title={t('studio:legal.loadFailed', 'The legal texts could not be loaded. Try again.')} />
        ) : state === undefined ? (
          <Skeleton className="h-[420px] w-full" />
        ) : kindState === null ? (
          <Alert tone="info" title={t('studio:legal.editor.notKept', 'This app does not show this text.')} />
        ) : (
          <EditorBody key={`${state.scope}:${kind}`} matrix={matrix} install={install} scopeRef={scopeRef} state={state} kindState={kindState} />
        )}
      </PageSurface>
    </>
  );
}

function StatusChip({ state, kind, server }: { state: ScopeState; kind: KindState; server: boolean }): ReactNode {
  let label: string;
  let tone: Tone;
  if (kind.followsServer) {
    label = kind.server === null ? t('studio:legal.status.followsNone', 'Uses this server’s text: none yet') : t('studio:legal.status.follows', 'Uses this server’s version {number}', { number: kind.server.number });
    tone = 'info';
  } else if (kind.changed) {
    label = t('studio:legal.status.draft', 'Version {number} · draft, not published', { number: state.next });
    tone = 'warn';
  } else if (kind.published !== null && state.number !== null) {
    label = t('studio:legal.status.inForce', 'Version {number} · published, in force', { number: state.number });
    tone = 'pos';
  } else {
    label = server ? t('studio:legal.status.serverEmpty', 'Empty: nothing written yet') : t('studio:legal.status.empty', 'Empty: nothing shown yet');
    tone = 'warn';
  }
  return (
    <Badge tone={tone} dot data-testid="legal-status">
      {label}
    </Badge>
  );
}

function EditorBody({ matrix, install, scopeRef, state, kindState }: { matrix: LegalMatrix; install: MatrixInstall | null; scopeRef: ScopeRef; state: ScopeState | InstallState; kindState: KindState }): ReactNode {
  const queryClient = useQueryClient();
  const toasts = useAppToasts();
  const navigate = useNavigate();
  const wide = useWide();
  const kind = kindState.kind;
  const isServer = scopeRef.kind === 'server';
  const following = kindState.followsServer;
  const versions = useQuery(versionsQuery(scopeRef));
  const [viewing, setViewing] = useState<number | null>(null);
  const old = useQuery({ ...versionQuery(scopeRef, viewing ?? 1), enabled: viewing !== null });
  const [text, setText] = useState(kindState.draft ?? kindState.published ?? '');
  const [written, setWritten] = useState<string | null>(kindState.language);
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [busy, setBusy] = useState<'save' | 'publish' | 'follow' | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [language, setLanguage] = useState<PreviewLanguage>('en');
  const [pane, setPane] = useState<'write' | 'preview'>('write');
  const area = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<{ start: number; end: number } | null>(null);

  // The scope was read again (a publish, a switch, someone else's save): an untouched draft follows it.
  useEffect(() => {
    if (!dirty) {
      setText(kindState.draft ?? kindState.published ?? '');
      setWritten(kindState.language);
    }
  }, [kindState.draft, kindState.published, kindState.language, dirty]);

  // After a mark, the selection goes where the mark said.
  useEffect(() => {
    if (caret.current === null || area.current === null) return;
    area.current.focus();
    area.current.setSelectionRange(caret.current.start, caret.current.end);
    caret.current = null;
  }, [text]);

  const oldBody = viewing === null ? null : (old.data?.texts.find((one) => one.kind === kind)?.body ?? (old.data === undefined ? null : ''));
  const readOnly = following || viewing !== null;
  const shown = viewing !== null ? (oldBody ?? '') : following ? (kindState.server?.body ?? '') : text;
  const others = state.kinds.filter((one) => one.kind !== kind && one.changed);
  const latest = versions.data?.[0]?.number ?? state.number;
  const writeTitle =
    viewing !== null
      ? t('studio:legal.editor.asPublished', 'Version {number}, as published', { number: viewing })
      : following
        ? kindState.server === null
          ? t('studio:legal.editor.serverNone', 'This server’s text: none yet')
          : t('studio:legal.editor.serverText', 'This server’s text, its version {number}', { number: kindState.server.number })
        : t('studio:legal.editor.draftOf', 'Draft of version {number}', { number: state.next });
  const saved = readOnly
    ? ''
    : dirty
      ? t('studio:legal.editor.notSaved', 'Not saved')
      : savedAt !== null
        ? t('studio:legal.editor.savedAt', 'Draft saved {time}', { time: timeOf(savedAt, locale()) })
        : kindState.changed
          ? t('studio:legal.editor.savedDraft', 'Draft saved, not published')
          : '';

  const refresh = () => queryClient.invalidateQueries({ queryKey: LEGAL_QUERY_KEY });

  function mark(which: Mark): void {
    const node = area.current;
    const start = node?.selectionStart ?? text.length;
    const end = node?.selectionEnd ?? text.length;
    const edit = applyMark(text, start, end, which, t('studio:legal.tool.linkWords', 'Link text'));
    caret.current = { start: edit.start, end: edit.end };
    setText(edit.text);
    setDirty(true);
  }

  async function save(): Promise<boolean> {
    setBusy('save');
    setRefusal(null);
    try {
      const made = await saveDraft(scopeRef, kind, text, written);
      setDirty(false);
      setSavedAt(made.updatedAt);
      await refresh();
      return true;
    } catch (error) {
      toasts.push({ variant: 'error', title: t('studio:legal.editor.saveFailed', 'The draft was not saved. Try again.'), ...(error instanceof ApiError ? { description: error.message } : {}) });
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function publishNow(): Promise<void> {
    if (dirty && !(await save())) return;
    setBusy('publish');
    setRefusal(null);
    try {
      const made = await publish(scopeRef, state.next);
      const copies = made.copies?.length ?? 0;
      toasts.push({
        variant: 'success',
        title: t('studio:legal.publish.done', 'Published as version {number}', { number: made.number }),
        ...(isServer && copies > 0 ? { description: t('studio:legal.publish.copies', '{count, plural, one {# app took the new text} other {# apps took the new text}}, each as its own next version.', { count: copies }) } : {}),
      });
      setSavedAt(null);
      await refresh();
    } catch (error) {
      const words = publishRefusal(error, state.number);
      if (words === null) toasts.push({ variant: 'error', title: t('studio:legal.publish.failed', 'Nothing was published. Try again.') });
      else setRefusal(words);
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  async function follow(next: boolean): Promise<void> {
    if (scopeRef.kind !== 'install' || next === following) return;
    setBusy('follow');
    try {
      const made = await setFollows(scopeRef, kind, next);
      toasts.push({
        variant: 'success',
        title: next
          ? made.number === null
            ? t('studio:legal.source.onWaiting', 'This app now uses this server’s text. It shows it from the server’s first version.')
            : t('studio:legal.source.onPublished', 'This app now uses this server’s text, as its version {number}.', { number: made.number })
          : t('studio:legal.source.off', 'This app’s own text: edit the draft, then publish it.'),
      });
      setDirty(false);
      await refresh();
    } catch (error) {
      toasts.push({ variant: 'error', title: t('studio:legal.source.failed', 'That was not changed. Try again.'), ...(error instanceof ApiError ? { description: error.message } : {}) });
    } finally {
      setBusy(null);
    }
  }

  const ownIdentity = !isServer && kind === 'legal_notice' && following && (state as InstallState).identity?.source === 'studio';
  const siteName = install?.name ?? t('studio:legal.row.server', 'This server');
  const previewVersion = viewing ?? (following ? (state.number ?? null) : kindState.changed || dirty || state.number === null ? state.next : state.number);
  const previewDraft = viewing === null && !following && (kindState.changed || dirty || state.number === null);

  const writer = (
    <section aria-labelledby="legal-write-h" className={CARD} data-testid="legal-write">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="legal-write-h" className="text-[14px] font-bold">
            {writeTitle}
          </h2>
          <p className="mt-0.5 text-[12px] leading-[1.5] text-fg-subtle">{t('studio:legal.editor.subset', 'Headings, paragraphs, lists and links.')}</p>
        </div>
        <span aria-live="polite" className="text-[12px] text-fg-subtle" data-testid="legal-saved">
          {saved}
        </span>
      </div>
      <div>
        <MarkToolbar disabled={readOnly} onMark={mark} />
        <label htmlFor="legal-md" className="sr-only">
          {t('studio:legal.editor.fieldLabel', '{title}, Markdown', { title: writeTitle })}
        </label>
        <textarea
          id="legal-md"
          ref={area}
          value={shown}
          readOnly={readOnly}
          dir="auto"
          spellCheck={false}
          onChange={(event) => {
            setText(event.target.value);
            setDirty(true);
          }}
          className="block min-h-[380px] w-full resize-y rounded-b-[10px] border border-border-strong bg-surface px-3 py-[9px] font-mono text-[12.5px] leading-[1.6] text-fg outline-none focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-soft)] read-only:bg-surface-2 read-only:text-fg-muted max-sm:min-h-[300px]"
          data-testid="legal-textarea"
        />
      </div>
      <WrittenIn
        value={viewing !== null ? (old.data?.texts.find((one) => one.kind === kind)?.language ?? null) : following ? kindState.language : written}
        disabled={readOnly}
        onChange={(next) => {
          setWritten(next);
          setDirty(true);
        }}
      />
      {readOnly ? null : (
        <>
          {refusal === null ? null : <Alert tone="warn" role="alert" title={refusal} data-testid="legal-refusal" />}
          {others.length === 0 ? null : (
            <p className="text-[12px] leading-[1.5] text-fg-muted" data-testid="legal-others">
              {t('studio:legal.publish.others', 'Publishing also publishes the drafts of: {kinds}.', { kinds: others.map((one) => kindName(one.kind)).join(', ') })}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2.5">
            <Button variant="secondary" size="lg" disabled={busy !== null} loading={busy === 'save'} onClick={() => void save()} data-testid="legal-save">
              <Save aria-hidden />
              {t('studio:legal.editor.save', 'Save draft')}
            </Button>
            <Button size="lg" disabled={busy !== null} loading={busy === 'publish'} onClick={() => void publishNow()} data-testid="legal-publish">
              <BadgeCheck aria-hidden />
              {t('studio:legal.editor.publish', 'Publish as version {number}', { number: state.next })}
            </Button>
          </div>
        </>
      )}
    </section>
  );

  const preview = (
    <section aria-labelledby="legal-preview-h" className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="legal-preview-h" className="text-[14px] font-bold">
          {t('studio:legal.preview.title', 'Preview')}
        </h2>
        <SegmentedControl
          aria-label={t('studio:legal.preview.as', 'Preview as')}
          value={language}
          onValueChange={(next) => setLanguage(next === 'ar' ? 'ar' : 'en')}
          options={[
            { value: 'en', label: t('studio:legal.preview.english', 'English page') },
            { value: 'ar', label: t('studio:legal.preview.arabic', 'Arabic page · RTL') },
          ]}
        />
      </div>
      <LegalPreview
        body={shown}
        kind={kind}
        language={language}
        siteName={siteName}
        version={previewVersion}
        draft={previewDraft}
        textLanguage={viewing !== null ? (old.data?.texts.find((one) => one.kind === kind)?.language ?? null) : following ? kindState.language : written}
        ariaLabel={language === 'ar' ? t('studio:legal.preview.ariaArabic', 'Preview of an Arabic page, right to left') : t('studio:legal.preview.ariaEnglish', 'Preview of the page in English')}
      />
      <p className="text-[12px] leading-[1.5] text-fg-subtle">{t('studio:legal.preview.foot', 'Customers see a draft only after you publish it.')}</p>
    </section>
  );

  const imported = isServer ? null : ((state as InstallState).import ?? null);
  const importLine =
    imported === null
      ? null
      : imported.state === 'failed'
        ? t('studio:legal.import.failed', 'Copying your earlier texts failed: {error}. It is tried again on the next update.', { error: imported.error ?? '' })
        : imported.outcome === 'published'
          ? t('studio:legal.import.done', 'Your earlier texts were copied in as version {number}.', { number: imported.versions })
          : imported.outcome === 'drafts'
            ? t('studio:legal.import.drafts', 'This app already had published texts, so your earlier texts were added as drafts.')
            : null;

  return (
    <>
      {importLine === null ? null : (
        <p role={imported?.state === 'failed' ? 'alert' : undefined} className={`text-[12.5px] leading-[1.5] ${imported?.state === 'failed' ? 'text-neg' : 'text-fg-muted'}`} data-testid="legal-import-line">
          {importLine}
        </p>
      )}

      {!isServer && isServerKind(kind) ? (
        <SourceCard kind={kind} kindState={kindState} next={state.next} busy={busy === 'follow'} onPick={(next) => void follow(next)} />
      ) : null}

      {ownIdentity ? (
        <Alert
          tone="warn"
          role="alert"
          title={t('studio:legal.source.wrongTrader', 'This app names its own business, but shows this server’s legal notice')}
          body={t('studio:legal.source.wrongTraderBody', 'Its customers would read another trader’s details. Write this app’s own legal notice, or clear its business identity.')}
          data-testid="legal-wrong-trader"
        />
      ) : null}

      {following ? (
        <div className="flex flex-wrap items-start gap-[11px] rounded-[12px] border border-info/25 bg-info-soft px-[15px] py-[13px] text-[12.5px] leading-[1.5] text-fg" data-testid="legal-lock">
          <Lock aria-hidden className="mt-px size-[18px] shrink-0 text-info" />
          <p className="min-w-0 flex-1">
            <span className="font-bold">{t('studio:legal.lock.followsTitle', 'This app shows this server’s text.')}</span>{' '}
            {t('studio:legal.lock.followsBody', 'To change it for every app on this server, edit the server’s text; to change it for this app alone, write its own.')}
          </p>
          {matrix.server === undefined ? null : (
            <Button variant="secondary" onClick={() => void navigate({ to: '/studio/legal', search: legalSearch(SERVER_SCOPE, { kind }) as never })}>
              {t('studio:legal.lock.openServer', 'Open the server’s text')}
            </Button>
          )}
        </div>
      ) : null}

      {viewing !== null ? (
        <div className="flex flex-wrap items-start gap-[11px] rounded-[12px] border border-info/25 bg-info-soft px-[15px] py-[13px] text-[12.5px] leading-[1.5] text-fg" data-testid="legal-lock">
          <Lock aria-hidden className="mt-px size-[18px] shrink-0 text-info" />
          <p className="min-w-0 flex-1">
            <span className="font-bold">
              {old.data === undefined
                ? t('studio:legal.lock.versionTitlePlain', 'Version {number} is published and can’t be edited.', { number: viewing })
                : t('studio:legal.lock.versionTitle', 'Version {number} was published on {date} and can’t be edited.', { number: viewing, date: dayOf(old.data.publishedAt, locale()) })}
            </span>{' '}
            {t('studio:legal.lock.versionBody', 'To change it, start a new draft from it; it replaces version {number} when you publish it.', { number: latest ?? viewing })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setViewing(null)}>
              {t('studio:legal.lock.back', 'Back to the draft')}
            </Button>
            {following || oldBody === null ? null : (
              <Button
                variant="secondary"
                onClick={() => {
                  setText(oldBody);
                  setDirty(true);
                  setViewing(null);
                }}
              >
                <CopyPlus aria-hidden />
                {t('studio:legal.lock.redraft', 'New draft from version {number}', { number: viewing })}
              </Button>
            )}
          </div>
        </div>
      ) : null}

      {wide ? (
        <div className="grid grid-cols-2 gap-4">
          {writer}
          {preview}
        </div>
      ) : (
        <Tabs value={pane} onValueChange={(next) => setPane(next === 'preview' ? 'preview' : 'write')} variant="pill">
          <TabsList aria-label={t('studio:legal.pane.label', 'Write or preview')} className="self-start">
            <TabsTrigger value="write">{t('studio:legal.pane.write', 'Write')}</TabsTrigger>
            <TabsTrigger value="preview">{t('studio:legal.pane.preview', 'Preview')}</TabsTrigger>
          </TabsList>
          <TabsContent value="write" className="pt-3">
            {writer}
          </TabsContent>
          <TabsContent value="preview" className="pt-3">
            {preview}
          </TabsContent>
        </Tabs>
      )}

      <VersionsCard
        versions={versions.data}
        failed={versions.isError}
        kind={kind}
        draftNext={kindState.changed || dirty ? state.next : null}
        viewing={viewing}
        onView={(number) => setViewing(number)}
        onOpenDraft={() => {
          setViewing(null);
          area.current?.focus();
        }}
      />
    </>
  );
}

/** "Where this app's legal notice comes from" (comp A5): the server's text, or the app's own. */
function SourceCard({ kind, kindState, next, busy, onPick }: { kind: LegalKind; kindState: KindState; next: number; busy: boolean; onPick: (follows: boolean) => void }): ReactNode {
  const heading = kind === 'legal_notice' ? t('studio:legal.source.headingNotice', 'Where this app’s legal notice comes from') : t('studio:legal.source.headingPrivacy', 'Where this app’s privacy notice comes from');
  const serverHelp =
    kindState.server === null
      ? kind === 'legal_notice'
        ? t('studio:legal.source.serverNoneNotice', 'This server has no legal notice yet. Once it publishes one, this app shows it.')
        : t('studio:legal.source.serverNonePrivacy', 'This server has no privacy notice yet. Once it publishes one, this app shows it.')
      : kind === 'legal_notice'
        ? t('studio:legal.source.serverHelpNotice', 'Version {number} of this server’s legal notice. When it gets a new version, this app shows that one too.', { number: kindState.server.number })
        : t('studio:legal.source.serverHelpPrivacy', 'Version {number} of this server’s privacy notice. When it gets a new version, this app shows that one too.', { number: kindState.server.number });
  const ownHelp = kindState.followsServer
    ? t('studio:legal.source.ownHelpSwitch', 'Starts as a draft of the text shown now. The server’s text stays in force here until you publish version {number}.', { number: next })
    : t('studio:legal.source.ownHelp', 'This app’s own text, written below.');
  return (
    <section aria-labelledby="legal-source-h" className={`${CARD} gap-3`} data-testid="legal-source">
      <div>
        <h2 id="legal-source-h" className="text-[14px] font-bold">
          {heading}
        </h2>
        <p className="mt-[3px] text-[12.5px] leading-[1.5] text-fg-muted">{t('studio:legal.source.sub', 'Only the legal notice and privacy can use this server’s texts. Terms and withdrawal information are always the app’s own.')}</p>
      </div>
      <RadioGroup aria-labelledby="legal-source-h" value={kindState.followsServer ? 'server' : 'own'} onValueChange={(value) => onPick(value === 'server')} disabled={busy} className="grid gap-3.5 sm:grid-cols-2">
        <RadioCard value="server" title={t('studio:legal.source.server', 'Use this server’s texts')} description={serverHelp} />
        <RadioCard value="own" title={t('studio:legal.source.own', 'Write this app’s own')} description={ownHelp} />
      </RadioGroup>
    </section>
  );
}

function VersionsCard({
  versions,
  failed,
  kind,
  draftNext,
  viewing,
  onView,
  onOpenDraft,
}: {
  versions: VersionSummary[] | undefined;
  failed: boolean;
  kind: LegalKind;
  draftNext: number | null;
  viewing: number | null;
  onView: (number: number) => void;
  onOpenDraft: () => void;
}): ReactNode {
  const rows = useMemo(() => versions ?? [], [versions]);
  return (
    <section aria-labelledby="legal-versions-h" className={CARD} data-testid="legal-versions">
      <div className="mb-1.5">
        <h2 id="legal-versions-h" className="text-[14px] font-bold">
          {t('studio:legal.versions.title', 'Versions')}
        </h2>
        <p className="mt-[3px] text-[12.5px] leading-[1.5] text-fg-muted">{t('studio:legal.versions.sub', 'A published version can’t be edited, only replaced.')}</p>
      </div>
      {failed ? <Alert tone="danger" title={t('studio:legal.versions.failed', 'The versions could not be loaded.')} /> : null}
      <ol className="flex list-none flex-col p-0">
        {draftNext === null ? null : (
          <VersionRow number={draftNext} current={viewing === null} title={t('studio:legal.versions.version', 'Version {number}', { number: draftNext })} chip={{ label: t('studio:legal.status.draftShort', 'Draft'), tone: 'warn' }} line={t('studio:legal.versions.notPublished', 'Not published')} action={t('studio:legal.versions.open', 'Open')} onAction={onOpenDraft} />
        )}
        {rows.map((version, index) => {
          const entry = version.kinds.find((one) => one.kind === kind);
          const when = dayOf(version.publishedAt, locale());
          const by = version.publishedByName === null ? t('studio:legal.versions.published', 'Published {date}', { date: when }) : t('studio:legal.versions.publishedBy', 'Published {date} by {name}', { date: when, name: version.publishedByName });
          const from = entry?.fromServerNumber == null ? null : t('studio:legal.versions.fromServer', 'This server’s text, its version {number}', { number: entry.fromServerNumber });
          const holds = entry === undefined ? t('studio:legal.versions.without', 'Holds no text of this kind') : null;
          return (
            <VersionRow
              key={version.number}
              number={version.number}
              current={viewing === version.number || (viewing === null && draftNext === null && index === 0)}
              title={t('studio:legal.versions.version', 'Version {number}', { number: version.number })}
              chip={index === 0 ? { label: t('studio:legal.versions.inForce', 'In force'), tone: 'pos' } : { label: t('studio:legal.versions.replaced', 'Replaced'), tone: 'neutral' }}
              extra={version.cause === 'import' ? { label: t('studio:legal.versions.moved', 'Moved from the app'), tone: 'info' } : null}
              line={[by, from, holds].filter((part) => part !== null).join(' · ')}
              action={t('studio:legal.versions.view', 'View')}
              onAction={() => onView(version.number)}
            />
          );
        })}
      </ol>
      {versions !== undefined && versions.length === 0 && draftNext === null ? <p className="text-[12px] text-fg-subtle">{t('studio:legal.versions.none', 'Nothing published yet.')}</p> : null}
    </section>
  );
}

function VersionRow({
  number,
  current,
  title,
  chip,
  extra = null,
  line,
  action,
  onAction,
}: {
  number: number;
  current: boolean;
  title: string;
  chip: { label: string; tone: Tone };
  extra?: { label: string; tone: Tone } | null;
  line: string;
  action: string;
  onAction: () => void;
}): ReactNode {
  return (
    <li className="flex items-center gap-3 border-t border-border py-[11px] first:border-t-0" data-current={current} data-testid="legal-version">
      <span aria-hidden className={`grid size-[34px] shrink-0 place-items-center rounded-[9px] font-mono text-[12.5px] font-semibold ${current ? 'bg-accent text-accent-fg' : 'bg-surface-3 text-fg'}`}>
        {number}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-extrabold">{title}</span>
          <Badge tone={chip.tone}>{chip.label}</Badge>
          {extra === null ? null : <Badge tone={extra.tone}>{extra.label}</Badge>}
        </div>
        <div className="mt-0.5 text-[12px] leading-[1.5] text-fg-subtle">{line}</div>
      </div>
      <Button variant="secondary" aria-label={t('studio:legal.versions.actionAria', '{action} {title}', { action, title })} onClick={onAction}>
        {action}
      </Button>
    </li>
  );
}

