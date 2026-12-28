// SPDX-License-Identifier: MIT
/**
 * THE SITE CANVAS IN SITE MODE: the frames with the left panel (Site, Pages,
 * Layers, Assets) and the right one (Agent · Style), the AI's marks
 * ("AI · check", and "Looks right" on the selected one), the "+" that
 * inserts a section, data elements drawn through the host's staff reads, and
 * Preview as visitor (the published copy, drawn by the same renderer).
 *
 * The host gives the document and is told of each change (its saving is the
 * host's: the site session's operations); it draws Bar 1 and the publish
 * toolbar, which opens the preview.
 *
 * The Agent tab holds the host's chat under "Talking about: {element} on
 * {page}" (the selection, told to the host for its next message; Clear
 * takes the selection off) and "Undo the Designer's change" while the
 * Designer's changes are on its own Undo. The Designer's changes come as
 * `aiOps`, each drawn once.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, Crosshair, Eye, Sparkles, Undo2, X } from 'lucide-react';
import { SiteView, type SiteSlots } from '@adminium/site/render';
import { findNode, nodesOf, wordText, type SiteDocument, type SiteNode, type SiteOp, type SitePicture, type SitePrimitive } from '@adminium/site';

import { t } from '../../../i18n/t.js';
import { nodeChip } from '../names.js';
import { useCanvasDoc, type ChangeKind, type SiteFrame } from '../model.js';
import type { AssetPicture } from '../panels/AssetsTab.js';
import { LeftPanel, type ChooseFor } from '../panels/LeftPanel.js';
import type { LinkSettings } from '../panels/LinkPicker.js';
import { RightPanel } from '../panels/RightPanel.js';
import { BTN_PRI, BTN_SEC } from '../PublishBar.js';
import { SiteCanvas } from '../SiteCanvas.js';
import { useCanvasView } from '../useCanvasView.js';
import { useCanvasRows, type ReadRows } from './canvasRows.js';
import { siteIcon, siteMoney } from '../../../x/sites/icons.js';
import { InsertSection } from './InsertSection.js';
import { measureFrame, type RenderedDraw } from './renderReport.js';
import { builtInSections, insertSectionOps, sectionEntry, type LibrarySection } from './sectionLibrary.js';

/** An AI mark the Publish dialog lists: what it is, and Show, which goes to it. */
export interface MarkedPart {
  id: string;
  label: string;
  onShow: () => void;
}

export interface SiteTopBarActions {
  onPreview: () => void;
  previewing: boolean;
  marks: readonly { page: string; parts: readonly MarkedPart[] }[];
  clearMarks: () => boolean;
  /** Going to where the site check points (a node's id, or a page's): undefined when that is not on the canvas (a language, the app). */
  showWhere: (where: string) => (() => void) | undefined;
}

export interface SiteEditorProps {
  document: SiteDocument;
  language: string;
  scheme?: 'light' | 'dark';
  /**
   * Bar 1 and the publish toolbar; `onPreview` opens Preview as visitor. The
   * AI's marks, by page, are what the Publish dialog asks the person to look
   * at; `clearMarks` takes every one off as the person's change (Publishing
   * clears these marks).
   */
  topBar: (actions: SiteTopBarActions) => ReactNode;
  status: ReactNode;
  /** A Designer turn runs. */
  locked?: boolean;
  onStop?: () => void;
  readOnly?: boolean;
  /** Each change made here, for the host to keep. */
  onChange?: (document: SiteDocument, applied: SitePrimitive[], kind: ChangeKind) => void;
  /** The copy visitors see, and when it was published; null when it never was. */
  published?: { document: SiteDocument; when: string } | null;
  /** The session's own reads of its tables (the staff path). */
  readRows?: ReadRows;
  /** A template's sections, after the built-in ones. */
  library?: readonly LibrarySection[];
  pictures?: readonly AssetPicture[];
  slots?: SiteSlots;
  settings?: LinkSettings;
  /** The Agent tab's chat. */
  agent?: ReactNode;
  /** "Ask the Designer" on an element: the Agent tab opens, talking about it. */
  onAsk?: (id: string) => void;
  /** The Designer's changes as they arrive, each drawn once (by `id`) and put on its own Undo. */
  aiOps?: readonly AiChange[];
  /** What the Agent is talking about: the selected element, or nothing. */
  onTalking?: (talking: Talking | null) => void;
  onAddPicture?: () => void;
  /** What the canvas measured on the edited frame, a moment after it was last drawn (the render report). */
  onRendered?: (draw: RenderedDraw) => void;
}

/** How long the edited frame stays as drawn before it is measured. */
export const RENDER_SETTLE_MS = 1200;

/** One change of the Designer's, as the session's events bring it. */
export interface AiChange {
  id: string;
  ops: SiteOp[];
  /** The site's rev once it was kept. */
  rev?: number;
}

/** The element the next message is about. */
export interface Talking {
  page: string;
  node: string;
  label: string;
}

export function SiteEditor(props: SiteEditorProps): ReactNode {
  const doc = useCanvasDoc(props.document, { profile: 'site', ...(props.onChange !== undefined ? { onChange: props.onChange } : {}) });
  const view = useCanvasView();
  const document = doc.document;
  // The language being edited: the one the host gives, until a language chip on the Site tab picks another the site lists.
  const [picked, setPicked] = useState<string | null>(null);
  const language = picked !== null && document.languages.includes(picked) ? picked : props.language;
  const [page, setPage] = useState(document.home ?? document.pages[0]?.id ?? '');
  const [inspect, setInspect] = useState<'theme' | null>(null);
  const [chooseFor, setChooseFor] = useState<ChooseFor | null>(null);
  const [preview, setPreview] = useState(false);
  const [agentAsks, setAgentAsks] = useState(0);
  const rows = useCanvasRows(props.readRows);
  // The render report: measured once the edited frame has stayed as drawn for a moment, on what it draws then.
  const drawnNow = useRef({ document, page, language: language, scheme: props.scheme ?? 'light', onRendered: props.onRendered });
  drawnNow.current = { document, page, language: language, scheme: props.scheme ?? 'light', onRendered: props.onRendered };
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (settle.current !== null) clearTimeout(settle.current);
    },
    [],
  );
  const reports = props.onRendered !== undefined;
  const onDrawn = useMemo(
    () =>
      reports
        ? (frame: SiteFrame, root: HTMLElement) => {
            if (settle.current !== null) clearTimeout(settle.current);
            settle.current = setTimeout(() => {
              settle.current = null;
              const now = drawnNow.current;
              if (!root.isConnected || now.onRendered === undefined) return;
              now.onRendered({ page: now.page, frame, theme: now.scheme, lang: now.language, findings: measureFrame(root, now.document, frame) });
            }, RENDER_SETTLE_MS);
          }
        : undefined,
    [reports],
  );
  const readOnly = props.readOnly === true || props.locked === true;
  // Icons and prices drawn as a visitor sees them (money in the edited language, by the part's own currency).
  const slots: SiteSlots = { icon: siteIcon, money: siteMoney(language, null), ...props.slots, ...rows };
  const drawPicture =
    props.slots?.picture === undefined
      ? undefined
      : (picture: SitePicture) => props.slots?.picture?.(picture, { alt: '', decorative: true });

  const library = useMemo(
    () => [
      ...builtInSections(
        {
          hero: t('designer:canvas.insert.hero', 'Hero'),
          text: t('designer:canvas.insert.text', 'Heading and text'),
          columns: t('designer:canvas.insert.columns', 'Three columns'),
          faq: t('designer:canvas.insert.faq', 'Questions'),
          quote: t('designer:canvas.insert.quote', 'Quote'),
          cta: t('designer:canvas.insert.cta', 'Call to action'),
          split: '',
          other: '',
        },
        document.pages.find((one) => one.id !== page)?.id ?? document.pages[0]?.id,
      ),
      ...(props.library ?? []),
    ],
    [document.pages, page, props.library],
  );
  const fromSite = document.pages
    .filter((one) => one.id !== page)
    .flatMap((one) => one.sections.map((section) => sectionEntry(document, section, t('designer:canvas.insert.fromPage', '{section} ({page})', { section: section.name ?? section.id, page: one.address }))));

  const insert = (entry: LibrarySection) => {
    const sections = document.pages.find((one) => one.id === page)?.sections ?? [];
    const at = sections.findIndex((section) => section.id === view.selected);
    const { ops, id } = insertSectionOps(document, page, at === -1 ? sections.length : at + 1, entry);
    const outcome = doc.apply(ops);
    if (!outcome.ok) {
      view.toast('warn', t('designer:canvas.couldNot', 'Couldn’t change that: {reason}', { reason: outcome.message }));
      return;
    }
    view.select(id);
    view.say(t('designer:canvas.insert.done', '{section} inserted.', { section: entry.name }));
  };

  // The Designer's changes: each drawn once, in the order they came.
  const drawn = useRef(new Set<string>());
  const receive = doc.receive;
  useEffect(() => {
    for (const change of props.aiOps ?? []) {
      if (drawn.current.has(change.id)) continue;
      drawn.current.add(change.id);
      const outcome = receive(change.ops);
      if (!outcome.ok) view.toast('warn', t('designer:canvas.agent.notDrawn', 'A change of the Designer’s couldn’t be drawn: {reason}', { reason: outcome.message }));
    }
  }, [props.aiOps, receive, view]);

  const selectedNode = view.selected === null ? null : findNode(document, view.selected);
  const pageTitle = document.pages.find((one) => one.id === page)?.title;
  const talking: Talking | null =
    selectedNode === null || view.selected === null
      ? null
      : { page, node: view.selected, label: t('designer:canvas.agent.on', '{element} on {page}', { element: nodeChip(selectedNode.node), page: pageTitle === undefined ? page : wordText(document, pageTitle, language) }) };
  const talkingKey = talking === null ? '' : `${talking.page}/${talking.node}/${talking.label}`;
  const onTalking = useRef(props.onTalking);
  onTalking.current = props.onTalking;
  const talkingNow = useRef(talking);
  talkingNow.current = talking;
  useEffect(() => onTalking.current?.(talkingNow.current), [talkingKey]);

  const undoAi = () => {
    const outcome = doc.undoAi();
    if (outcome === null) return;
    if (outcome.ok) view.say(t('designer:canvas.agent.undone', 'The Designer’s change is taken back.'));
    else view.toast('warn', t('designer:canvas.undoChanged', 'Couldn’t undo: that part changed since.'));
  };
  const agent =
    props.agent === undefined ? undefined : (
      <div className="flex h-full min-h-0 flex-col">
        {talking === null && doc.aiChanges === 0 ? null : (
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-3.5 py-[9px]">
            {talking === null ? null : (
              <span className="inline-flex h-7 min-w-0 max-w-full items-center gap-1.5 rounded-full bg-accent-soft pe-[3px] ps-[9px] text-[12px] font-bold text-fg">
                <Crosshair aria-hidden="true" className="size-[13px] shrink-0 text-accent" />
                <span className="min-w-0 truncate">{t('designer:canvas.agent.talking', 'Talking about: {what}', { what: talking.label })}</span>
                <button
                  type="button"
                  aria-label={t('designer:canvas.agent.clear', 'Clear “{what}”', { what: talking.label })}
                  onClick={() => view.select(null)}
                  className="flex size-6 shrink-0 items-center justify-center rounded-full text-fg-muted hover:bg-surface-2"
                >
                  <X aria-hidden="true" className="size-[13px]" />
                </button>
              </span>
            )}
            {doc.aiChanges === 0 ? null : (
              <button type="button" disabled={readOnly} onClick={undoAi} className={`${BTN_SEC} ms-auto h-7 px-2.5`}>
                <Undo2 aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
                {t('designer:canvas.agent.undo', 'Undo the Designer’s change')}
              </button>
            )}
          </div>
        )}
        {props.agent}
      </div>
    );

  const markFor = (node: SiteNode, selected: boolean): ReactNode => {
    if (node.ai !== true) return null;
    const chip = (
      <span className="inline-flex h-[22px] items-center gap-[3px] whitespace-nowrap rounded-full border border-info bg-surface px-[7px] text-[11px] font-extrabold text-info">
        <Sparkles aria-hidden="true" className="size-3" />
        {t('designer:canvas.aiCheck', 'AI · check')}
      </span>
    );
    if (!selected || readOnly) return chip;
    return (
      <div className="flex w-[250px] flex-col gap-2 rounded-xl border border-border-strong bg-surface px-3 py-2.5 text-[12.5px] leading-normal text-fg shadow-[0_14px_34px_-12px_rgba(10,10,20,.4)]">
        {chip}
        <span>{t('designer:canvas.aiNote', 'The Designer wrote this. Read it through.')}</span>
        <button
          type="button"
          onClick={() => {
            const outcome = doc.apply([{ op: 'set', target: { node: node.id }, key: 'ai' }]);
            if (outcome.ok) view.say(t('designer:canvas.aiChecked', 'Marked as looked at.'));
          }}
          className={`${BTN_PRI} h-[30px] self-start px-2.5`}
        >
          <Check aria-hidden="true" className="size-3.5" />
          {t('designer:canvas.landing.looksRight', 'Looks right')}
        </button>
      </div>
    );
  };

  // The AI's marks by where they sit: each page by its title, then the header and footer.
  const marks: { page: string; parts: MarkedPart[] }[] = [];
  for (const place of nodesOf(document)) {
    if (place.node.ai !== true) continue;
    const home = place.home;
    const where =
      'chrome' in home
        ? home.chrome === 'header'
          ? t('designer:canvas.layers.header', 'Header')
          : t('designer:canvas.layers.footer', 'Footer')
        : (() => {
            const title = document.pages.find((one) => one.id === home.page)?.title;
            return title === undefined ? home.page : wordText(document, title, language);
          })();
    const part: MarkedPart = {
      id: place.node.id,
      label: nodeChip(place.node),
      onShow: () => {
        if ('page' in home) setPage(home.page);
        view.select(place.node.id);
      },
    };
    const group = marks.find((one) => one.page === where);
    if (group === undefined) marks.push({ page: where, parts: [part] });
    else group.parts.push(part);
  }
  const clearMarks = (): boolean => {
    const ops: SiteOp[] = marks.flatMap((group) => group.parts.map((part): SiteOp => ({ op: 'set', target: { node: part.id }, key: 'ai' })));
    return ops.length === 0 || doc.apply(ops).ok;
  };
  const showWhere = (where: string): (() => void) | undefined => {
    if (document.pages.some((one) => one.id === where)) return () => setPage(where);
    const place = findNode(document, where);
    if (place === null) return undefined;
    const home = place.home;
    return () => {
      if ('page' in home) setPage(home.page);
      view.select(where);
    };
  };

  const published = props.published ?? null;
  const previewArea =
    preview && published !== null
      ? {
          bar: (
            <div className="flex min-h-11 shrink-0 items-center gap-2.5 border-b border-border bg-surface px-3.5">
              <Eye aria-hidden="true" className="size-4 text-accent" />
              <span role="status" className="text-[13px] font-bold">
                {t('designer:canvas.previewLine', 'Preview as visitor: what visitors see now · published {when}', { when: published.when })}
              </span>
              <button type="button" onClick={() => setPreview(false)} className={`${BTN_SEC} ms-auto h-[30px] px-2.5`}>
                {t('designer:canvas.landing.previewClose', 'Close preview')}
              </button>
            </div>
          ),
          body: (
            <main aria-label={t('designer:canvas.pva', 'Preview as visitor')} className="min-w-0 flex-1 overflow-auto bg-surface-3 px-6 py-3">
              <div className="mx-auto max-w-[1280px] overflow-hidden rounded-[10px] shadow-[0_0_0_1px_var(--border-strong)]">
                <SiteView
                  document={published.document}
                  page={published.document.pages.some((one) => one.id === page) ? page : (published.document.home ?? published.document.pages[0]?.id ?? '')}
                  language={language}
                  mode="visitor"
                  scheme={props.scheme ?? 'light'}
                  idPrefix="preview-"
                  landmark={false}
                  {...(props.slots !== undefined ? { slots: props.slots } : {})}
                />
              </div>
            </main>
          ),
        }
      : null;

  return (
    <SiteCanvas
      doc={doc}
      view={view}
      page={page}
      language={language}
      scheme={props.scheme ?? 'light'}
      slots={slots}
      topBar={props.topBar({
        onPreview: () => {
          if (published === null) view.toast('info', t('designer:canvas.notPublished', 'Nothing is published yet: visitors see no site.'));
          else setPreview((now) => !now);
        },
        previewing: previewArea !== null,
        marks,
        clearMarks,
        showWhere,
      })}
      status={props.status}
      onDrawn={onDrawn}
      readOnly={props.readOnly === true}
      locked={props.locked === true}
      {...(props.onStop !== undefined ? { onStop: props.onStop } : {})}
      askLabel={t('designer:canvas.askDesigner', 'Ask the Designer')}
      {...(props.onAsk !== undefined || props.agent !== undefined
        ? {
            onAsk: (id: string) => {
              view.select(id);
              setAgentAsks((count) => count + 1);
              props.onAsk?.(id);
            },
          }
        : {})}
      markFor={markFor}
      preview={previewArea}
      profile="site"
      after={<InsertSection library={library} fromSite={fromSite} disabled={readOnly} onInsert={insert} />}
      left={
        <aside aria-label={t('designer:canvas.left.aria', 'Site parts')} className="relative z-10 flex w-[264px] shrink-0 flex-col border-e border-border bg-surface">
        <LeftPanel
          doc={doc}
          view={view}
          page={page}
          language={language}
          onLanguage={(one) => setPicked(one === document.defaultLanguage ? null : one)}
          readOnly={readOnly}
          onPage={(id) => {
            setPage(id);
            view.select(null);
          }}
          pictures={props.pictures ?? []}
          onTheme={() => setInspect('theme')}
          chooseFor={chooseFor}
          onChooseDone={() => setChooseFor(null)}
          aiLabel={t('designer:canvas.aiCheck', 'AI · check')}
          {...(drawPicture !== undefined ? { drawPicture } : {})}
          {...(props.onAddPicture !== undefined ? { onAddPicture: props.onAddPicture } : {})}
        />
        </aside>
      }
      right={
        <aside aria-label={t('designer:canvas.right.aria', 'Inspector')} className="relative z-10 flex w-[320px] shrink-0 flex-col border-s border-border bg-surface">
        <RightPanel
          doc={doc}
          view={view}
          page={page}
          language={language}
          profile="site"
          readOnly={props.readOnly === true}
          locked={props.locked === true}
          inspect={inspect}
          onInspect={setInspect}
          onChoosePagePicture={() => setChooseFor({ page })}
          onSwapPicture={(node) => setChooseFor({ node })}
          {...(props.pictures !== undefined ? { pictures: props.pictures } : {})}
          {...(agent !== undefined ? { agent } : {})}
          showAgent={agentAsks}
          {...(props.settings !== undefined ? { settings: props.settings } : {})}
          {...(drawPicture !== undefined ? { drawPicture } : {})}
        />
        </aside>
      }
    />
  );
}
