// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LEFT PANEL: Site, Pages, Layers and Assets, as tabs.
 *
 * One tab stop for the tab list (the arrows move between tabs, mirrored under
 * RTL), the chosen tab's panel under it. "Change" on the icon or the logo in
 * Site opens Assets to choose one, and choosing goes back to Site. A landing
 * page shows Layers only (it has no site parts of its own).
 */
import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { findNode, type SiteDocument, type SiteOp, type SitePicture } from '@adminium/site';

import { t } from '../../../i18n/t.js';
import type { CanvasDoc } from '../model.js';
import type { CanvasView } from '../useCanvasView.js';
import { AssetsTab, type AssetPicture } from './AssetsTab.js';
import { LayersTree } from './LayersTree.js';
import { PagesTab } from './PagesTab.js';
import { SiteTab } from './SiteTab.js';

/** What Assets is asked to choose a picture for. */
export type ChooseFor = { page: string } | { node: string };

/** A picture element takes the chosen picture's file and keeps its own words (alt text or decorative). */
export function swapOp(doc: SiteDocument, id: string, chosen: SitePicture): SiteOp {
  const node = findNode(doc, id)?.node;
  const own = node?.kind === 'picture' ? node.picture : chosen;
  return { op: 'set', target: { node: id }, key: 'picture', value: { ...own, src: chosen.src } };
}

export type LeftTab = 'site' | 'pages' | 'layers' | 'assets';
export const LEFT_TABS: readonly LeftTab[] = ['site', 'pages', 'layers', 'assets'];

export function leftTabName(tab: LeftTab): string {
  switch (tab) {
    case 'site':
      return t('designer:canvas.left.site', 'Site');
    case 'pages':
      return t('designer:canvas.left.pages', 'Pages');
    case 'layers':
      return t('designer:canvas.left.layers', 'Layers');
    case 'assets':
      return t('designer:canvas.left.assets', 'Assets');
  }
}

export interface LeftPanelProps {
  doc: CanvasDoc;
  view: CanvasView;
  page: string;
  language: string;
  /** A language chip pressed on the Site tab: the canvas draws, and its text fields write, that language. */
  onLanguage?: (language: string) => void;
  readOnly?: boolean;
  onPage: (id: string) => void;
  pictures?: readonly AssetPicture[];
  drawPicture?: (picture: SitePicture) => ReactNode;
  onAddPicture?: () => void;
  onTheme?: () => void;
  aiLabel?: string;
  /** The tab it opens on (the comp opens on Layers). */
  initial?: LeftTab;
  /** "Choose a picture" for a page's shared link, or "Swap the picture" of a picture element: Assets opens to choose it. */
  chooseFor?: ChooseFor | null;
  onChooseDone?: () => void;
}

export function LeftPanel(props: LeftPanelProps): ReactNode {
  const [tab, setTab] = useState<LeftTab>(props.initial ?? 'layers');
  const [choosing, setChoosing] = useState<'icon' | 'logo' | null>(null);
  const forPage = props.chooseFor ?? null;
  const [seenPage, setSeenPage] = useState<ChooseFor | null>(null);
  if (forPage !== seenPage) {
    // A new request from the Page inspector or a picture's Swap: Assets, choosing for it.
    setSeenPage(forPage);
    if (forPage !== null) {
      setChoosing(null);
      setTab('assets');
    }
  }
  const id = useId();
  const pick = (next: LeftTab, focus = false) => {
    setTab(next);
    if (next !== 'assets') {
      setChoosing(null);
      if (forPage !== null) props.onChooseDone?.();
    }
    if (focus) requestAnimationFrame(() => globalThis.document.getElementById(`${id}-tab-${next}`)?.focus());
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    const at = LEFT_TABS.indexOf(tab);
    const step = event.key === 'ArrowRight' ? (rtl ? -1 : 1) : event.key === 'ArrowLeft' ? (rtl ? 1 : -1) : 0;
    const next = event.key === 'Home' ? LEFT_TABS[0] : event.key === 'End' ? LEFT_TABS[LEFT_TABS.length - 1] : step === 0 ? undefined : LEFT_TABS[(at + step + LEFT_TABS.length) % LEFT_TABS.length];
    if (next === undefined) return;
    event.preventDefault();
    pick(next, true);
  };
  const choose = (picture: AssetPicture) => {
    if (choosing === null && forPage === null) return;
    const ops: SiteOp[] = [choosing !== null ? { op: 'set', target: { site: true }, key: choosing, value: picture.picture } : forPage !== null && 'node' in forPage ? swapOp(props.doc.document, forPage.node, picture.picture) : { op: 'set', target: { page: forPage?.page ?? '' }, key: 'picture', value: picture.picture }];
    const outcome = props.doc.apply(ops);
    if (outcome.ok) props.view.say(t('designer:canvas.assets.chosen', '{picture} chosen.', { picture: picture.label }));
    else props.view.toast('warn', t('designer:canvas.couldNot', 'Couldn’t change that: {reason}', { reason: outcome.message }));
    // Leaving Assets ends the page's request.
    pick(choosing === null ? 'layers' : 'site');
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div role="tablist" aria-label={t('designer:canvas.left.aria', 'Site parts')} onKeyDown={onKeyDown} className="flex shrink-0 gap-1 border-b border-border px-2.5">
        {LEFT_TABS.map((one) => (
          <button
            key={one}
            id={`${id}-tab-${one}`}
            type="button"
            role="tab"
            aria-selected={one === tab}
            aria-controls={`${id}-panel`}
            tabIndex={one === tab ? 0 : -1}
            onClick={() => pick(one)}
            className={`-mb-px inline-flex min-h-[42px] items-center border-b-2 px-2 text-[12.5px] ${one === tab ? 'border-accent font-extrabold text-fg' : 'border-transparent font-bold text-fg-muted'}`}
          >
            {leftTabName(one)}
          </button>
        ))}
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${tab}`} className="relative min-h-0 flex-auto overflow-y-auto">
        {tab === 'site' ? (
          <SiteTab
            doc={props.doc}
            view={props.view}
            language={props.language}
            {...(props.onLanguage !== undefined ? { onLanguage: props.onLanguage } : {})}
            readOnly={props.readOnly === true}
            onChoosePicture={(spot) => {
              setChoosing(spot);
              setTab('assets');
            }}
            {...(props.drawPicture !== undefined ? { drawPicture: props.drawPicture } : {})}
            {...(props.onTheme !== undefined ? { onTheme: props.onTheme } : {})}
          />
        ) : tab === 'pages' ? (
          <PagesTab doc={props.doc} view={props.view} page={props.page} language={props.language} readOnly={props.readOnly === true} onPage={props.onPage} />
        ) : tab === 'assets' ? (
          <AssetsTab
            document={props.doc.document}
            pictures={props.pictures ?? []}
            readOnly={props.readOnly === true}
            choosing={choosing ?? (forPage === null ? null : 'node' in forPage ? 'element' : 'page')}
            onChoose={choose}
            onCancelChoose={() => pick(choosing === null ? 'layers' : 'site')}
            {...(props.onAddPicture !== undefined ? { onAddPicture: props.onAddPicture } : {})}
          />
        ) : (
          <LayersTree doc={props.doc} view={props.view} page={props.page} language={props.language} readOnly={props.readOnly === true} {...(props.aiLabel !== undefined ? { aiLabel: props.aiLabel } : {})} />
        )}
      </div>
    </div>
  );
}
