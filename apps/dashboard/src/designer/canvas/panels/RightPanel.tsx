// SPDX-License-Identifier: MIT
/**
 * THE RIGHT PANEL: Agent · Style.
 *
 * Style shows the Theme while it is open (from Site › Theme), else the
 * selected element's style, else the page's own inspector. While the
 * Designer is working the panel is read only and says when it can be edited
 * again. The Agent tab draws what the host gives it.
 */
import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { findNode, type SitePicture, type SiteProfile } from '@adminium/site';

import { t } from '../../../i18n/t.js';
import type { CanvasDoc } from '../model.js';
import type { CanvasView } from '../useCanvasView.js';
import type { LinkSettings } from './LinkPicker.js';
import { PageInspector } from './PageInspector.js';
import { StylePanel } from './StylePanel.js';
import { ThemePanel } from './ThemePanel.js';

export type RightTab = 'agent' | 'style';
const RIGHT_TABS: readonly RightTab[] = ['agent', 'style'];

export interface RightPanelProps {
  doc: CanvasDoc;
  view: CanvasView;
  page: string;
  language: string;
  profile?: SiteProfile;
  readOnly?: boolean;
  /** The Designer is working on the site: nothing can be edited until it stops. */
  locked?: boolean;
  /** What Style shows over the selection: the Theme, opened from Site › Theme. */
  inspect: 'theme' | null;
  onInspect: (inspect: 'theme' | null) => void;
  /** The Agent tab's content. */
  agent?: ReactNode;
  settings?: LinkSettings;
  onChoosePagePicture?: () => void;
  onSwapPicture?: (id: string) => void;
  pictures?: readonly { id: string; label: string }[];
  drawPicture?: (picture: SitePicture) => ReactNode;
  initial?: RightTab;
  /** Counts the asks to show the Agent ("Ask the Designer" on the canvas): each new one opens it. */
  showAgent?: number;
}

export function RightPanel(props: RightPanelProps): ReactNode {
  const { doc, view } = props;
  const id = useId();
  const [tab, setTab] = useState<RightTab>(props.initial ?? 'style');
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [seen, setSeen] = useState(props.inspect);
  const [agentAsks, setAgentAsks] = useState(props.showAgent ?? 0);
  if ((props.showAgent ?? 0) !== agentAsks) {
    setAgentAsks(props.showAgent ?? 0);
    setTab('agent');
  }
  if (seen !== props.inspect) {
    // The Theme opened from the left panel: Style shows it.
    setSeen(props.inspect);
    if (props.inspect !== null) setTab('style');
  }
  const toggle = (section: string) =>
    setClosed((now) => {
      const next = new Set(now);
      if (next.has(section)) next.delete(section);
      else next.add(section);
      return next;
    });
  const readOnly = props.readOnly === true || props.locked === true;
  const selected = view.selected === null ? null : findNode(doc.document, view.selected);
  const tabName = (one: RightTab) => (one === 'agent' ? t('designer:canvas.right.agent', 'Agent') : t('designer:canvas.right.style', 'Style'));
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'agent' : event.key === 'End' ? 'style' : tab === 'agent' ? 'style' : 'agent';
    setTab(next);
    requestAnimationFrame(() => globalThis.document.getElementById(`${id}-tab-${next}`)?.focus());
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div role="tablist" aria-label={t('designer:canvas.right.aria', 'Inspector')} onKeyDown={onKeyDown} className="flex shrink-0 gap-1 border-b border-border px-2.5">
        {RIGHT_TABS.map((one) => (
          <button
            key={one}
            id={`${id}-tab-${one}`}
            type="button"
            role="tab"
            aria-selected={one === tab}
            aria-controls={`${id}-panel`}
            tabIndex={one === tab ? 0 : -1}
            onClick={() => setTab(one)}
            className={`-mb-px inline-flex min-h-[42px] items-center border-b-2 px-2 text-[12.5px] ${one === tab ? 'border-accent font-extrabold text-fg' : 'border-transparent font-bold text-fg-muted'}`}
          >
            {tabName(one)}
          </button>
        ))}
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${tab}`} className="relative min-h-0 flex-auto overflow-y-auto">
        {tab === 'agent' ? (
          (props.agent ?? null)
        ) : (
          <>
            {props.locked === true ? (
              <p role="status" className="m-0 flex items-center gap-2 border-b border-border bg-surface-2 px-3.5 py-2.5 text-[12px] font-semibold text-fg-muted">
                <Lock aria-hidden="true" className="size-3.5 shrink-0" />
                {t('designer:canvas.right.locked', 'You can edit again when the Designer stops.')}
              </p>
            ) : null}
            {props.inspect === 'theme' ? (
              <ThemePanel doc={doc} view={view} readOnly={readOnly} closed={closed} onToggle={toggle} onClose={() => props.onInspect(null)} />
            ) : selected !== null ? (
              <StylePanel
                key={selected.node.id}
                doc={doc}
                view={view}
                node={selected.node}
                language={props.language}
                profile={props.profile ?? 'site'}
                readOnly={readOnly}
                closed={closed}
                onToggle={toggle}
                {...(props.settings !== undefined ? { settings: props.settings } : {})}
                {...(props.pictures !== undefined ? { pictures: props.pictures } : {})}
                {...(props.onSwapPicture !== undefined ? { onSwapPicture: props.onSwapPicture } : {})}
              />
            ) : (
              <PageInspector
                key={props.page}
                doc={doc}
                view={view}
                page={props.page}
                language={props.language}
                readOnly={readOnly}
                {...(props.onChoosePagePicture !== undefined ? { onChoosePicture: props.onChoosePagePicture } : {})}
                {...(props.drawPicture !== undefined ? { drawPicture: props.drawPicture } : {})}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
