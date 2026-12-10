// SPDX-License-Identifier: AGPL-3.0-only
/**
 * LANDING MODE.
 *
 * The canvas core, lent to the Pages add-on as `host.app.LandingCanvas` and
 * mounted inside its own page: the gate, the roles and the install stay the
 * add-on's, and every write is the add-on's own (`props.write`, its kit's
 * `useWrite`), sealed by the engine as any write of the pages table is.
 *
 * What it adds to the core: the top bar the shipped editor has (back, name,
 * state, language, save state, Undo/Redo, Draft with Milo, Preview,
 * Publish/Update; More at phone width), autosave with the row's
 * `updated_at` as its base, Milo as the agent (its daily allowance; its draft
 * marked "Milo · check" section by section until a person says "Looks
 * right"), the page's settings (title, address, language, description,
 * sharing picture), the form picker from the live forms, the seal's
 * refusals with "Show me", the reader role read-only, an older page
 * converted and said once, and the narrow layout with sheets.
 *
 * The shipped Pages editor's words are kept where they name the same thing.
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Check, CircleAlert, Copy, Ellipsis, ExternalLink, Eye, Globe, Info, Languages, Layers, LoaderCircle, MessagesSquare, Redo2, RotateCw, SlidersHorizontal, Sparkles, TriangleAlert, Undo2 } from 'lucide-react';
import type { AddOnLandingCanvasProps, AddOnLandingPageRow } from '@adminium/add-on-contracts/runtime';
import { aiMarked, findNode, wordText, type SiteDocument, type SiteNode } from '@adminium/site';
import { SiteView } from '@adminium/site/render';

import { api, ApiError, installOptions } from '../../../app/api.js';
import { t } from '../../../i18n/t.js';
import { nodeChip } from '../names.js';
import { useCanvasDoc } from '../model.js';
import { BTN, BTN_PRI, BTN_SEC } from '../PublishBar.js';
import { SiteCanvas } from '../SiteCanvas.js';
import { useCanvasView } from '../useCanvasView.js';
import { draftOps, openLanding, publishProblems, sealProblem, type PublishProblem } from './landingDoc.js';
import { LayersTree } from '../panels/LayersTree.js';
import { useLandingSave } from './useLandingSave.js';
import { PageActions } from '../../../shell/PageActionsProvider.js';
import type { PageFormatNotes } from '../../../studio/add-ons/PageFormatNote.js';
import '../../../x/pages/site-look.css';

/** A Landing page's look on the canvas and in its preview: `/x/`'s, where visitors see it (`site-look.css`). */
const LANDING_LOOK = 'xp-site';

type RightTab = 'milo' | 'style';
type Pop = null | 'ready' | 'live' | 'refused';

interface LiveForm {
  addOn: string;
  key: string;
  name: string;
}

function useNarrow(): boolean {
  const query = '(max-width: 767px)';
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(query);
    const on = () => setNarrow(list.matches);
    list.addEventListener('change', on);
    return () => list.removeEventListener('change', on);
  }, []);
  return narrow;
}

function stateName(state: AddOnLandingPageRow['state']): string {
  return state === 'live' ? t('designer:canvas.landing.state.live', 'Live') : state === 'off' ? t('designer:canvas.landing.state.off', 'Off') : t('designer:canvas.landing.state.draft', 'Draft');
}

function problemText(problem: PublishProblem): { text: string; where: string } {
  switch (problem) {
    case 'marked':
      return { text: t('designer:canvas.landing.problem.marked', 'Some sections still carry Milo’s mark. Look at each one, or press “Looks right”.'), where: t('designer:canvas.landing.problem.whereMilo', 'Milo’s draft') };
    case 'slug':
      return { text: t('designer:canvas.landing.problem.slug', 'The address may hold only lower-case letters, digits and dashes, and may not be a word the addresses use.'), where: t('designer:canvas.landing.problem.wherePage', 'Page settings') };
    case 'unreadable':
      return { text: t('designer:canvas.landing.refusal.unparsable', 'This page can’t be published: Adminium can’t draw it as it is. Check each section.'), where: t('designer:canvas.landing.problem.wherePage', 'Page settings') };
  }
}

const PILL: Record<AddOnLandingPageRow['state'], string> = { live: 'bg-pos-soft text-pos', draft: 'bg-info-soft text-info', off: 'bg-surface-3 text-fg-muted' };

export function LandingCanvas(props: AddOnLandingCanvasProps): ReactNode {
  const narrow = useNarrow();
  // The copy the canvas opened with; later reads go through `replace`.
  const [opened] = useState(() => openLanding(props.page));
  const [older, setOlder] = useState(opened.from === 'v1');
  // The apps whose shop still reads pages the old way (Studio's note), for someone who manages what is installed.
  const [formatLines, setFormatLines] = useState<string[]>([]);
  const [unreadable, setUnreadable] = useState(opened.unreadable);
  const view = useCanvasView({ frames: 'desktop', edited: 'desktop' });
  const readOnly = !props.canEdit;
  useEffect(() => {
    if (readOnly) return;
    let gone = false;
    api.get<{ data: PageFormatNotes }>('/api/v1/landing/page-format').then(
      (reply) =>
        !gone &&
        setFormatLines(
          (Array.isArray(reply.data?.apps) ? reply.data.apps : []).map((app) =>
            app.copy
              ? t('designer:canvas.landing.formatCopy', '{name} is your own copy: it shows no landing pages in its shop until it is rebuilt with the new page format. Ask the Designer: “Move this copy to the new page format”.', { name: app.name })
              : t('designer:canvas.landing.formatApp', '{name} shows no landing pages in its shop until it is updated.', { name: app.name }),
          ),
        ),
      () => undefined,
    );
    return () => {
      gone = true;
    };
  }, [readOnly]);
  const replaceRef = useRef<(row: AddOnLandingPageRow) => void>(() => undefined);
  const save = useLandingSave(props, (row) => replaceRef.current(row));
  const doc = useCanvasDoc(opened.document, { profile: 'landing', onChange: (next) => save.schedule(next) });
  replaceRef.current = (row) => {
    const fresh = openLanding(row);
    setUnreadable(fresh.unreadable);
    doc.replace(fresh.document);
  };

  const [rtab, setRtab] = useState<RightTab>(() => (props.openMilo === true && props.canEdit && props.canDraft ? 'milo' : 'style'));
  const [pop, setPop] = useState<Pop>(null);
  const [problems, setProblems] = useState<PublishProblem[]>([]);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const row = save.row;
  const page = doc.document.pages[0];
  const language = page?.language ?? row.language ?? doc.document.defaultLanguage;
  const live = row.state !== 'draft';
  const address = props.addressOf(row.slug);

  const openPublish = () => {
    if (pop !== null) {
      setPop(null);
      return;
    }
    const found = publishProblems(doc.document, row.slug, unreadable);
    setProblems(found);
    setPop(found.length > 0 ? 'refused' : live ? 'live' : 'ready');
  };
  const publish = async () => {
    setBusy(true);
    try {
      await save.flush();
      await save.write({ state: 'live', published: doc.document, draft: doc.document });
      setPop('live');
    } catch (caught) {
      const reason = caught instanceof ApiError && caught.details !== null && typeof caught.details === 'object' ? (caught.details as { reason?: unknown }).reason : undefined;
      const problem = sealProblem(reason);
      setProblems(problem === null ? [] : [problem]);
      setPop('refused');
      if (problem === null) view.toast('warn', t('designer:canvas.landing.refusal.other', 'This could not be saved. Try again.'));
    } finally {
      setBusy(false);
    }
  };
  const showProblem = (problem: PublishProblem) => {
    setPop(null);
    if (problem === 'marked') {
      const first = aiMarked(doc.document)[0];
      view.select(first ?? null);
      setRtab('style');
    } else {
      view.select(null);
      setRtab('style');
    }
  };

  const markFor = (node: SiteNode, selected: boolean): ReactNode => {
    if (node.ai !== true) return null;
    const chip = (
      <span className="inline-flex h-[22px] items-center gap-[3px] whitespace-nowrap rounded-full border border-info bg-surface px-[7px] text-[11px] font-extrabold text-info">
        <Sparkles aria-hidden="true" className="size-3" />
        {t('designer:canvas.landing.mark', 'Milo · check')}
      </span>
    );
    if (!selected || readOnly) return chip;
    return (
      <div className="flex w-[250px] flex-col gap-2 rounded-xl border border-border-strong bg-surface px-3 py-2.5 text-[12.5px] leading-normal text-fg shadow-[0_14px_34px_-12px_rgba(10,10,20,.4)]">
        {chip}
        <span>{t('designer:canvas.landing.markNote', 'Milo wrote this section. Read it through, change what is wrong, then say it looks right.')}</span>
        <button type="button" onClick={() => doc.apply([{ op: 'set', target: { node: node.id }, key: 'ai' }])} className={`${BTN_PRI} h-[30px] self-start px-2.5`}>
          <Check aria-hidden="true" className="size-3.5" />
          {t('designer:canvas.landing.looksRight', 'Looks right')}
        </button>
      </div>
    );
  };

  const topBar = (
    <TopBar
      {...props}
      row={row}
      narrow={narrow}
      readOnly={readOnly}
      save={save.state}
      canUndo={doc.canUndo}
      canRedo={doc.canRedo}
      onUndo={() => doc.undo()}
      onRedo={() => doc.redo()}
      onMilo={() => setRtab('milo')}
      preview={preview}
      onPreview={() => setPreview((on) => !on)}
      onRename={(name) => void save.write({ name }).catch(() => view.toast('warn', t('designer:canvas.landing.refusal.other', 'This could not be saved. Try again.')))}
      pop={pop}
      onPublish={openPublish}
      popover={
        pop === null ? null : (
          <PublishPop pop={pop} address={address} problems={problems} busy={busy} onPublish={() => void publish()} onShow={showProblem} onClose={() => setPop(null)} />
        )
      }
    />
  );

  const notices = (
    <>
      {readOnly ? <Band icon={<Info aria-hidden="true" className="size-[15px] text-info" />} text={t('designer:canvas.landing.reader', 'You can read this page. People with the editor role change it.')} /> : null}
      {older ? (
        <Band
          icon={<Info aria-hidden="true" className="size-[15px] text-info" />}
          text={t('designer:canvas.landing.older', 'This page was made in the older editor. It opens here as it was; visitors see no change until you publish.')}
          action={
            <button type="button" onClick={() => setOlder(false)} className={`${BTN_SEC} h-7 px-2.5`}>
              {t('designer:canvas.landing.gotIt', 'Got it')}
            </button>
          }
        />
      ) : null}
      {formatLines.length > 0 ? (
        <Band
          icon={<TriangleAlert aria-hidden="true" className="size-[15px] text-warn" />}
          text={formatLines.join(' ')}
          action={
            <button type="button" onClick={() => setFormatLines([])} className={`${BTN_SEC} h-7 px-2.5`}>
              {t('designer:canvas.landing.gotIt', 'Got it')}
            </button>
          }
        />
      ) : null}
      {save.conflict ? (
        <div role="alert" className="mb-2 flex items-center gap-2.5 rounded-xl border border-[color-mix(in_srgb,var(--warn)_45%,transparent)] bg-surface px-3 py-[9px] text-[13px] font-bold shadow-[0_10px_28px_-14px_rgba(20,20,35,.4)]">
          <TriangleAlert aria-hidden="true" className="size-4 text-warn" />
          <span className="flex-1">{t('designer:canvas.landing.conflict', 'Changed by someone else: reload')}</span>
          <button type="button" onClick={() => void save.reload()} className={`${BTN_PRI} h-8`}>
            <RotateCw aria-hidden="true" className="size-3.5" />
            {t('designer:canvas.landing.reload', 'Reload')}
          </button>
        </div>
      ) : null}
    </>
  );

  const selected = view.selected === null ? null : (findNode(doc.document, view.selected)?.node ?? null);
  const styleBody =
    selected === null ? (
      <PageSettings doc={doc.document} row={row} address={address} readOnly={readOnly} onWord={(key, value) => doc.apply([{ op: 'word', language, key, value }], `word:${key}`)} onSlug={(slug) => save.write({ slug })} language={language} />
    ) : (
      <SelectionStyle node={selected} addOn={props.addOn} install={props.install} readOnly={readOnly} onForm={(form) => doc.apply([{ op: 'set', target: { node: selected.id }, key: 'addOn', value: form.addOn }, { op: 'set', target: { node: selected.id }, key: 'form', value: form.key }])} />
    );
  const milo = (
    <MiloPanel
      addOn={props.addOn}
      install={props.install}
      pageKey={row.key}
      language={language}
      allowed={props.canDraft && !readOnly}
      onDraft={(draft) => {
        const ops = draftOps(doc.document, draft, language);
        if (ops === null) return false;
        const outcome = doc.apply(ops);
        if (outcome.ok) view.toast('info', t('designer:canvas.landing.drafted', 'Milo drafted the page. Check each section.'));
        return outcome.ok;
      }}
    />
  );
  const tabs = (
    <div role="tablist" aria-label={t('designer:canvas.landing.rightAria', 'Milo and style')} className="flex shrink-0 items-stretch gap-0.5 border-b border-border px-2">
      {(['milo', 'style'] as const).map((key) => (
        <button key={key} type="button" role="tab" aria-selected={rtab === key} onClick={() => setRtab(key)} className={`-mb-px inline-flex min-h-[42px] items-center border-b-2 px-2 text-[12.5px] ${rtab === key ? 'border-accent font-extrabold text-fg' : 'border-transparent font-bold text-fg-muted'}`}>
          {key === 'milo' ? t('designer:canvas.landing.milo', 'Milo') : t('designer:canvas.landing.style', 'Style')}
        </button>
      ))}
    </div>
  );
  const outline = (
    <LayersTree
      doc={doc}
      view={view}
      page={page?.id ?? ''}
      language={language}
      readOnly={readOnly}
      aiLabel={t('designer:canvas.landing.mark', 'Milo · check')}
      lockedChrome={{ header: t('designer:canvas.landing.header', 'Page header'), footer: t('designer:canvas.landing.footer', 'Page footer'), locked: t('designer:canvas.landing.locked', 'Locked') }}
    />
  );

  const previewArea =
    preview && page !== undefined
      ? {
          bar: (
            <div className="flex min-h-11 shrink-0 items-center gap-2.5 border-b border-border bg-surface px-3.5">
              <Eye aria-hidden="true" className="size-4 text-accent" />
              <span role="status" className="text-[13px] font-bold">
                {t('designer:canvas.landing.preview', 'Preview')}
              </span>
              <button type="button" onClick={() => setPreview(false)} className={`${BTN_SEC} ms-auto h-[30px] px-2.5`}>
                {t('designer:canvas.landing.previewClose', 'Close preview')}
              </button>
            </div>
          ),
          body: (
            <main aria-label={t('designer:canvas.landing.preview', 'Preview')} className="min-w-0 flex-1 overflow-auto bg-surface-3 px-6 py-3">
              <div className="mx-auto max-w-[1280px] overflow-hidden rounded-[10px] shadow-[0_0_0_1px_var(--border-strong)]">
                <SiteView document={doc.document} page={page.id} language={language} mode="visitor" idPrefix="preview-" landmark={false} className={LANDING_LOOK} />
              </div>
            </main>
          ),
        }
      : null;

  if (page === undefined) return null;
  return (
    <div className={`h-full min-h-[560px] ${props.className ?? ''}`}>
      <SiteCanvas
        doc={doc}
        view={view}
        page={page.id}
        language={language}
        scheme="light"
        topBar={topBar}
        status=""
        readOnly={readOnly}
        noHistory
        notices={notices}
        askLabel={t('designer:canvas.landing.askMilo', 'Ask Milo')}
        {...(props.canDraft && !readOnly ? { onAsk: () => setRtab('milo') } : {})}
        markFor={markFor}
        profile="landing"
        siteClassName={LANDING_LOOK}
        preview={previewArea}
        narrow={narrow}
        left={
          <aside aria-label={t('designer:canvas.landing.leftAria', 'Layers and assets')} className="relative z-10 flex w-[248px] shrink-0 flex-col border-e border-border bg-surface">
            <div role="tablist" aria-label={t('designer:canvas.landing.leftAria', 'Layers and assets')} className="flex shrink-0 items-stretch border-b border-border px-2">
              <button type="button" role="tab" aria-selected="true" className="-mb-px inline-flex min-h-[42px] items-center border-b-2 border-accent px-2 text-[12.5px] font-extrabold text-fg">
                {t('designer:canvas.landing.layers', 'Layers')}
              </button>
            </div>
            <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto">
              {outline}
            </div>
          </aside>
        }
        right={
          <aside aria-label={t('designer:canvas.landing.rightAria', 'Milo and style')} className="relative z-10 flex w-[320px] shrink-0 flex-col border-s border-border bg-surface">
            {tabs}
            <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto">
              {rtab === 'milo' ? milo : styleBody}
            </div>
          </aside>
        }
        sheets={[
          { key: 'layers', label: t('designer:canvas.landing.layers', 'Layers'), icon: <Layers aria-hidden="true" className="size-3.5" />, body: outline },
          { key: 'milo', label: t('designer:canvas.landing.milo', 'Milo'), icon: <MessagesSquare aria-hidden="true" className="size-3.5" />, body: milo, full: true },
          { key: 'style', label: t('designer:canvas.landing.style', 'Style'), icon: <SlidersHorizontal aria-hidden="true" className="size-3.5" />, body: styleBody },
        ]}
        narrowActions={
          readOnly ? null : (
            <button type="button" onClick={openPublish} className={`${BTN_PRI} h-[38px]`}>
              <Globe aria-hidden="true" className="size-[15px]" />
              {live ? t('designer:canvas.landing.update', 'Update') : t('designer:canvas.publish.publish', 'Publish')}
            </button>
          )
        }
      />
    </div>
  );
}

function Band(props: { icon: ReactNode; text: string; action?: ReactNode }): ReactNode {
  return (
    <div role="note" className="mb-2 flex items-center gap-2.5 rounded-xl border border-border bg-info-soft px-4 py-2 text-[12.5px] font-semibold leading-[1.45] text-fg">
      {props.icon}
      <span className="min-w-0 flex-1">{props.text}</span>
      {props.action ?? null}
    </div>
  );
}

interface TopBarProps extends AddOnLandingCanvasProps {
  row: AddOnLandingPageRow;
  narrow: boolean;
  readOnly: boolean;
  save: 'saved' | 'saving' | 'failed';
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onMilo: () => void;
  preview: boolean;
  onPreview: () => void;
  onRename: (name: string) => void;
  pop: Pop;
  onPublish: () => void;
  popover: ReactNode;
}

const IB = 'flex h-[30px] w-8 items-center justify-center rounded-md text-fg-muted hover:bg-surface disabled:cursor-not-allowed disabled:opacity-45';

function TopBar(props: TopBarProps): ReactNode {
  const { row } = props;
  const [more, setMore] = useState(false);
  const live = row.state !== 'draft';
  const saveChip = (
    <span role="status" className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface-2 px-[11px] text-[11.5px] font-bold ${props.save === 'failed' ? 'text-danger' : 'text-fg-muted'}`}>
      {props.save === 'saving' ? <LoaderCircle aria-hidden="true" className="size-[13px] animate-spin" /> : props.save === 'failed' ? <CircleAlert aria-hidden="true" className="size-[13px]" /> : <Check aria-hidden="true" className="size-[13px] text-pos" />}
      <span className={props.narrow ? undefined : '@max-[1040px]:sr-only'}>{props.save === 'saving' ? t('designer:canvas.landing.saving', 'Saving') : props.save === 'failed' ? t('designer:canvas.landing.saveFailed', 'Not saved') : t('designer:canvas.landing.saved', 'All changes saved')}</span>
    </span>
  );
  const nameField = (
    <input
      aria-label={t('designer:canvas.landing.nameAria', 'Page name')}
      defaultValue={row.name}
      readOnly={props.readOnly}
      onBlur={(event) => {
        const next = event.target.value.trim();
        if (next !== '' && next !== row.name) props.onRename(next);
      }}
      className="w-[146px] min-w-[72px] shrink rounded-md border border-transparent bg-transparent px-1.5 py-1 text-base font-extrabold tracking-[-0.02em] text-fg hover:border-border-strong"
    />
  );
  return (
    <>
      {/* The shell's top bar names the page, not "Home" or the add-on's list; whatever the add-on publishes shows again once the canvas goes. */}
      {row.name.trim() === '' ? null : <PageActions title={row.name} documentTitle={row.name} />}
      {/* Sized by its own width (`@container`), not the window's: beside the dashboard's menu it gets less. As it narrows, the
          language goes, then the save chip's words, then the labels of Back, Draft with Milo and Preview; Publish never shrinks. */}
      <header className="@container relative z-30 flex shrink-0 items-center gap-1.5 border-b border-border bg-surface px-3.5 py-3">
        <button type="button" onClick={props.onBack} aria-label={props.narrow ? t('designer:canvas.landing.back', 'Back to the landing pages') : undefined} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] border border-border-strong bg-surface px-3 text-[12.5px] font-bold text-fg-muted">
          <ArrowLeft aria-hidden="true" className="size-[15px] rtl:-scale-x-100" />
          {props.narrow ? null : <span className="@max-[960px]:sr-only">{t('designer:canvas.landing.back', 'Back to the landing pages')}</span>}
        </button>
        {nameField}
        <span className={`inline-flex h-[22px] shrink-0 items-center gap-[5px] whitespace-nowrap rounded-full px-2 text-[11.5px] font-bold ${PILL[row.state]}`}>
          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
          {stateName(row.state)}
        </span>
        {props.narrow ? null : (
          <span title={t('designer:canvas.landing.langTitle', 'One language per page')} className="inline-flex h-[34px] shrink-0 @max-[1180px]:hidden items-center gap-[7px] whitespace-nowrap rounded-[10px] border border-border-strong bg-surface px-2.5 text-[12.5px] font-bold text-fg">
            <Languages aria-hidden="true" className="size-[15px] text-fg-muted" />
            <bdi>{languageName(row.language)}</bdi>
          </span>
        )}
        {props.narrow ? null : saveChip}
        <div className="relative ms-auto flex shrink-0 items-center gap-1.5">
          {props.readOnly || props.narrow ? null : (
            <div className="flex gap-0.5 rounded-[10px] border border-border bg-surface-2 p-[3px]">
              <button type="button" aria-label={t('designer:canvas.undo', 'Undo')} title={t('designer:canvas.undo', 'Undo')} disabled={!props.canUndo} onClick={props.onUndo} className={IB}>
                <Undo2 aria-hidden="true" className="size-[15px] rtl:-scale-x-100" />
              </button>
              <button type="button" aria-label={t('designer:canvas.redo', 'Redo')} title={t('designer:canvas.redo', 'Redo')} disabled={!props.canRedo} onClick={props.onRedo} className={IB}>
                <Redo2 aria-hidden="true" className="size-[15px] rtl:-scale-x-100" />
              </button>
            </div>
          )}
          {props.readOnly || props.narrow || !props.canDraft ? null : (
            <button type="button" onClick={props.onMilo} title={t('designer:canvas.landing.draftMilo', 'Draft with Milo')} className={`${BTN} h-9 bg-accent-soft text-accent`}>
              <Sparkles aria-hidden="true" className="size-[15px]" />
              <span className="@max-[960px]:sr-only">{t('designer:canvas.landing.draftMilo', 'Draft with Milo')}</span>
            </button>
          )}
          {props.narrow ? null : (
            <button type="button" aria-pressed={props.preview} onClick={props.onPreview} title={t('designer:canvas.landing.preview', 'Preview')} className={`${BTN_SEC} h-9`}>
              <Eye aria-hidden="true" className="size-[15px]" />
              <span className="@max-[960px]:sr-only">{t('designer:canvas.landing.preview', 'Preview')}</span>
            </button>
          )}
          {props.readOnly || props.narrow ? null : (
            <button type="button" aria-haspopup="dialog" aria-expanded={props.pop !== null} onClick={props.onPublish} className={`${BTN_PRI} h-9 shrink-0 whitespace-nowrap px-[15px]`}>
              <Globe aria-hidden="true" className="size-[15px]" />
              {live ? t('designer:canvas.landing.update', 'Update') : t('designer:canvas.publish.publish', 'Publish')}
            </button>
          )}
          {props.narrow ? (
            <>
              <button type="button" aria-haspopup="menu" aria-expanded={more} aria-label={t('designer:canvas.landing.more', 'More')} onClick={() => setMore((open) => !open)} className="flex size-9 items-center justify-center rounded-[10px] border border-border-strong bg-surface text-fg">
                <Ellipsis aria-hidden="true" className="size-[17px]" />
              </button>
              {more ? (
                <div
                  role="menu"
                  aria-label={t('designer:canvas.landing.more', 'More')}
                  onKeyDown={(event) => event.key === 'Escape' && setMore(false)}
                  className="absolute end-0 top-[calc(100%+6px)] z-50 w-[230px] rounded-xl border border-border bg-surface p-[5px] shadow-[0_16px_40px_rgba(10,10,20,.18)]"
                >
                  <div className="px-2.5 py-1.5">{saveChip}</div>
                  {props.readOnly ? null : (
                    <>
                      <MenuItem icon={<Undo2 aria-hidden="true" className="size-[15px] rtl:-scale-x-100" />} label={t('designer:canvas.undo', 'Undo')} disabled={!props.canUndo} onClick={props.onUndo} />
                      <MenuItem icon={<Redo2 aria-hidden="true" className="size-[15px] rtl:-scale-x-100" />} label={t('designer:canvas.redo', 'Redo')} disabled={!props.canRedo} onClick={props.onRedo} />
                      {props.canDraft ? <MenuItem icon={<Sparkles aria-hidden="true" className="size-[15px]" />} label={t('designer:canvas.landing.draftMilo', 'Draft with Milo')} onClick={props.onMilo} /> : null}
                    </>
                  )}
                  <MenuItem icon={<Eye aria-hidden="true" className="size-[15px]" />} label={t('designer:canvas.landing.preview', 'Preview')} onClick={props.onPreview} />
                </div>
              ) : null}
            </>
          ) : null}
          {props.popover}
        </div>
      </header>
    </>
  );
}

function MenuItem(props: { icon: ReactNode; label: string; disabled?: boolean; onClick: () => void }): ReactNode {
  return (
    <button type="button" role="menuitem" disabled={props.disabled} onClick={props.onClick} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[13px] font-semibold text-fg hover:bg-surface-2 disabled:opacity-45">
      <span className="flex text-fg-muted">{props.icon}</span>
      {props.label}
    </button>
  );
}

function languageName(tag: string): string {
  try {
    return new Intl.DisplayNames([tag], { type: 'language' }).of(tag) ?? tag;
  } catch {
    return tag;
  }
}

function PublishPop(props: { pop: Exclude<Pop, null>; address: string; problems: PublishProblem[]; busy: boolean; onPublish: () => void; onShow: (problem: PublishProblem) => void; onClose: () => void }): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('button, a')?.focus();
  }, [props.pop]);
  const addressLine = (
    <p dir="ltr" className="m-0 truncate rounded-[9px] border border-border bg-surface-2 px-2.5 py-1.5 font-mono text-xs font-semibold text-fg">
      {props.address}
    </p>
  );
  return (
    <div
      ref={box}
      role={props.pop === 'refused' ? 'alertdialog' : 'dialog'}
      aria-label={props.pop === 'refused' ? t('designer:canvas.landing.notReady', 'Not ready to publish') : props.pop === 'live' ? t('designer:canvas.landing.state.live', 'Live') : t('designer:canvas.landing.ready', 'Publish this page?')}
      onKeyDown={(event) => event.key === 'Escape' && props.onClose()}
      className="absolute end-0 top-[calc(100%+8px)] z-50 flex w-[360px] flex-col gap-2.5 rounded-[14px] border border-border bg-surface p-3.5 text-fg shadow-[0_18px_44px_rgba(10,10,20,.22)]"
    >
      {props.pop === 'refused' ? (
        <>
          <h2 className="m-0 flex items-center gap-2 text-sm font-extrabold">
            <CircleAlert aria-hidden="true" className="size-4 text-danger" />
            {t('designer:canvas.landing.notReady', 'Not ready to publish')}
          </h2>
          <p className="m-0 text-[12.5px] text-fg-muted">{t('designer:canvas.landing.fixFirst', 'Fix these first. Nothing was published.')}</p>
          <h3 className="m-0 text-[10.5px] font-bold uppercase tracking-[.05em] text-fg-muted">{t('designer:canvas.landing.toFix', 'What to fix')}</h3>
          <ul className="m-0 flex list-none flex-col overflow-hidden rounded-xl border border-border p-0">
            {props.problems.map((problem, i) => {
              const text = problemText(problem);
              return (
                <li key={problem} className={`flex items-start gap-2.5 px-3 py-2 text-[12.5px] leading-normal ${i > 0 ? 'border-t border-border' : ''}`}>
                  <span className="flex flex-1 flex-col gap-0.5">
                    <span>{text.text}</span>
                    <span className="text-[11.5px] font-semibold text-fg-muted">{text.where}</span>
                  </span>
                  <button type="button" onClick={() => props.onShow(problem)} className={`${BTN_SEC} h-[30px] px-2.5`}>
                    {t('designer:canvas.publish.showMe', 'Show me')}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : props.pop === 'ready' ? (
        <>
          <h2 className="m-0 text-sm font-extrabold">{t('designer:canvas.landing.ready', 'Publish this page?')}</h2>
          <p className="m-0 text-[12.5px] text-fg-muted">{t('designer:canvas.landing.readyLine', 'It goes live at this address.')}</p>
          {addressLine}
          <button type="button" disabled={props.busy} onClick={props.onPublish} className={`${BTN_PRI} self-end`}>
            <Globe aria-hidden="true" className="size-[15px]" />
            {t('designer:canvas.landing.now', 'Publish now')}
          </button>
        </>
      ) : (
        <>
          <h2 className="m-0 flex items-center gap-2 text-sm font-extrabold">
            <span aria-hidden="true" className="size-2 rounded-full bg-pos" />
            {t('designer:canvas.landing.state.live', 'Live')}
          </h2>
          <p className="m-0 text-[12.5px] text-fg-muted">{t('designer:canvas.landing.liveLine', 'Anyone with the address can open it.')}</p>
          <span className="text-[10.5px] font-bold uppercase tracking-[.05em] text-fg-muted">{t('designer:canvas.landing.liveAt', 'Live at')}</span>
          {addressLine}
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => void navigator.clipboard?.writeText(props.address)} className={`${BTN_SEC} h-[30px] px-2.5`}>
              <Copy aria-hidden="true" className="size-3.5" />
              {t('designer:canvas.landing.copy', 'Copy')}
            </button>
            <a href={props.address} target="_blank" rel="noreferrer" className={`${BTN_SEC} h-[30px] px-2.5`}>
              <ExternalLink aria-hidden="true" className="size-3.5" />
              {t('designer:canvas.landing.open', 'Open')}
            </a>
            <button type="button" disabled={props.busy} onClick={props.onPublish} className={`${BTN_PRI} ms-auto`}>
              {t('designer:canvas.landing.changes', 'Publish the changes')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

const FIELD = 'h-10 w-full rounded-[10px] border border-border-strong bg-surface px-2.5 text-[13px] text-fg read-only:bg-surface-2';
const CAP = 'text-[10.5px] font-bold uppercase tracking-[.05em] text-fg-muted';

function PageSettings(props: { doc: SiteDocument; row: AddOnLandingPageRow; address: string; readOnly: boolean; language: string; onWord: (key: string, value: string) => void; onSlug: (slug: string) => Promise<unknown> }): ReactNode {
  const page = props.doc.pages[0];
  const [slugError, setSlugError] = useState(false);
  const id = useId();
  if (page === undefined) return null;
  return (
    <div className="flex flex-col gap-4 p-4">
      <div>
        <h2 className="m-0 text-sm font-extrabold">{t('designer:canvas.landing.pageSettings', 'Page settings')}</h2>
        <p className="m-0 text-xs text-fg-muted">{t('designer:canvas.landing.nothingSelected', 'Nothing selected')}</p>
      </div>
      <div className="flex flex-col gap-[7px]">
        <label htmlFor={`${id}-title`} className={CAP}>{t('designer:canvas.landing.title', 'Title')}</label>
        <input id={`${id}-title`} aria-describedby={`${id}-title-hint`} className={FIELD} readOnly={props.readOnly} defaultValue={wordText(props.doc, page.title, props.language)} onChange={(event) => props.onWord(page.title, event.target.value)} />
        <span id={`${id}-title-hint`} className="text-[11.5px] text-fg-muted">{t('designer:canvas.landing.titleHint', 'The browser tab and a shared link show it.')}</span>
      </div>
      <div className="flex flex-col gap-[7px]">
        <label htmlFor={`${id}-slug`} className={CAP}>{t('designer:canvas.landing.address', 'Address')}</label>
        <input
          id={`${id}-slug`}
          aria-describedby={`${id}-slug-hint`}
          dir="ltr"
          className={`${FIELD} font-mono font-semibold`}
          readOnly={props.readOnly}
          defaultValue={props.row.slug}
          aria-invalid={slugError || undefined}
          onBlur={(event) => {
            const next = event.target.value.trim();
            if (next === props.row.slug) return;
            props.onSlug(next).then(
              () => setSlugError(false),
              () => setSlugError(true),
            );
          }}
        />
        <span id={`${id}-slug-hint`} className={`text-[11.5px] ${slugError ? 'text-danger' : 'text-fg-muted'}`}>{t('designer:canvas.landing.slugRule', 'Use lower-case letters, digits and dashes; not a word the addresses use (api, login, account…).')}</span>
        <span className="text-[11.5px] text-fg-muted">{props.row.state === 'live' ? <bdi dir="ltr">{props.address}</bdi> : t('designer:canvas.landing.liveOnce', 'Live once you publish.')}</span>
      </div>
      <div className="flex flex-col gap-[7px]">
        <span className={CAP}>{t('designer:canvas.landing.language', 'Language')}</span>
        <span className="text-[13px] font-semibold">
          <bdi>{languageName(props.row.language)}</bdi>
        </span>
        <span className="text-[11.5px] text-fg-muted">{t('designer:canvas.landing.languageNote', 'One language per page. For another language, make a copy of the page and write it in that language.')}</span>
      </div>
      <div className="flex flex-col gap-[7px]">
        <label htmlFor={`${id}-description`} className={CAP}>{t('designer:canvas.landing.description', 'Description')}</label>
        <textarea id={`${id}-description`} aria-describedby={`${id}-description-hint`} rows={3} className={`${FIELD} h-auto py-2`} readOnly={props.readOnly} defaultValue={wordText(props.doc, page.description, props.language)} onChange={(event) => props.onWord(page.description, event.target.value)} />
        <span id={`${id}-description-hint`} className="text-[11.5px] text-fg-muted">{t('designer:canvas.landing.descriptionHint', 'A line or two under the title in a shared link and in search results.')}</span>
      </div>
      <div className="flex flex-col gap-[7px]">
        <span className={CAP}>{t('designer:canvas.landing.share', 'Sharing picture')}</span>
        <span className="text-[12.5px] text-fg-muted">{page.picture === undefined ? t('designer:canvas.landing.noShare', 'No sharing picture. Links to this page show the title and description only.') : t('designer:canvas.landing.shareHint', 'Best at 1200 × 630.')}</span>
      </div>
    </div>
  );
}

function SelectionStyle(props: { node: SiteNode; addOn: string; install?: string | undefined; readOnly: boolean; onForm: (form: LiveForm) => void }): ReactNode {
  const isForm = props.node.kind === 'form' && 'addOn' in props.node;
  const id = useId();
  const [forms, setForms] = useState<LiveForm[] | null>(null);
  useEffect(() => {
    if (!isForm) return;
    let gone = false;
    api.get<{ data: { forms: LiveForm[] } }>(`/api/v1/landing/${encodeURIComponent(props.addOn)}/forms`, installOptions(props.install)).then(
      (reply) => !gone && setForms(reply.data.forms),
      () => !gone && setForms([]),
    );
    return () => {
      gone = true;
    };
  }, [isForm, props.addOn, props.install]);
  const current = isForm && 'form' in props.node ? `${String(props.node.addOn)}/${String(props.node.form)}` : '';
  return (
    <div className="flex flex-col gap-4 p-4">
      <h2 className="m-0 text-sm font-extrabold">{nodeChip(props.node)}</h2>
      {isForm ? (
        <div className="flex flex-col gap-[7px]">
          <label htmlFor={`${id}-form`} className={CAP}>{t('designer:canvas.landing.form', 'Form')}</label>
          {forms !== null && forms.length === 0 ? (
            <span className="text-[12.5px] text-fg-muted">{t('designer:canvas.landing.noForms', 'No forms yet. Make one in Forms.')}</span>
          ) : (
            <select
              id={`${id}-form`}
              className={FIELD}
              disabled={props.readOnly || forms === null}
              value={current}
              onChange={(event) => {
                const form = forms?.find((one) => `${one.addOn}/${one.key}` === event.target.value);
                if (form !== undefined) props.onForm(form);
              }}
            >
              {forms?.some((one) => `${one.addOn}/${one.key}` === current) === true ? null : <option value={current}>{current}</option>}
              {forms?.map((one) => (
                <option key={`${one.addOn}/${one.key}`} value={`${one.addOn}/${one.key}`}>
                  {one.name}
                </option>
              ))}
            </select>
          )}
        </div>
      ) : null}
    </div>
  );
}

type MiloState = { kind: 'idle' } | { kind: 'drafting' } | { kind: 'done'; left: number } | { kind: 'error'; text: string };

function MiloPanel(props: { addOn: string; install?: string | undefined; pageKey: string; language: string; allowed: boolean; onDraft: (page: unknown) => boolean }): ReactNode {
  const [text, setText] = useState('');
  const [state, setState] = useState<MiloState>({ kind: 'idle' });
  const draft = useCallback(async () => {
    setState({ kind: 'drafting' });
    try {
      const reply = await api.post<{ data: { page: unknown; left: unknown[] } }>(
        `/api/v1/landing/${encodeURIComponent(props.addOn)}/draft`,
        { description: text.trim(), language: props.language, pageKey: props.pageKey },
        installOptions(props.install),
      );
      if (!props.onDraft(reply.data.page)) {
        setState({ kind: 'error', text: t('designer:canvas.landing.miloFailed', 'Milo could not write a page from that. Try again, or describe the page in other words.') });
        return;
      }
      setState({ kind: 'done', left: reply.data.left.length });
    } catch (caught) {
      const status = caught instanceof ApiError ? caught.status : 0;
      const words =
        status === 429
          ? t('designer:canvas.landing.allowance', 'Your Milo allowance for today is used. Try again tomorrow.')
          : status === 403
            ? t('designer:canvas.landing.notAllowed', 'You may not use Milo here. Ask whoever runs Adminium.')
            : status === 503
              ? t('designer:canvas.landing.noService', 'No AI service can be used here yet.')
              : t('designer:canvas.landing.miloFailedAgain', 'Milo could not write a draft. Try again.');
      setState({ kind: 'error', text: words });
    }
  }, [props, text]);
  return (
    <div className="flex flex-col gap-3 p-4">
      <div>
        <h2 className="m-0 text-sm font-extrabold">{t('designer:canvas.landing.miloTitle', 'Describe the page')}</h2>
        <p className="m-0 text-xs text-fg-muted">{t('designer:canvas.landing.miloSubtitle', 'Milo drafts the sections. You check each one before you publish.')}</p>
      </div>
      <label className="flex flex-col gap-[7px]">
        <span className={CAP}>{t('designer:canvas.landing.miloLabel', 'What is the page for?')}</span>
        <textarea rows={4} value={text} disabled={!props.allowed || state.kind === 'drafting'} onChange={(event) => setText(event.target.value)} className={`${FIELD} h-auto py-2`} />
      </label>
      <p className="m-0 text-[11.5px] text-fg-muted">{t('designer:canvas.landing.miloHint', 'Milo uses your business’s address and your live forms. It leaves out quotes from customers.')}</p>
      <button type="button" disabled={!props.allowed || text.trim() === '' || state.kind === 'drafting'} onClick={() => void draft()} className={`${BTN_PRI} self-start`}>
        {state.kind === 'drafting' ? <LoaderCircle aria-hidden="true" className="size-[15px] animate-spin" /> : <Sparkles aria-hidden="true" className="size-[15px]" />}
        {state.kind === 'drafting' ? t('designer:canvas.landing.drafting', 'Drafting…') : t('designer:canvas.landing.draftIt', 'Draft it')}
      </button>
      {state.kind === 'error' ? (
        <p role="alert" className="m-0 text-[12.5px] text-danger">
          {state.text}
        </p>
      ) : null}
      {state.kind === 'done' && state.left > 0 ? (
        <p role="status" className="m-0 rounded-[10px] border border-border bg-surface-2 px-2.5 py-2 text-[12.5px] text-fg-muted">
          {t('designer:canvas.landing.miloLeft', 'Milo left out quotes, links to other sites and anything it could not name for sure. Add them by hand if you want them.')}
        </p>
      ) : null}
    </div>
  );
}
