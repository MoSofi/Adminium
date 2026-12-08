// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SITE SESSION'S WORK AREA: the site canvas over the session's own
 * `site/site.json`. It reads the file, draws it with the canvas, and keeps
 * each change through the site store; while a Designer turn runs the canvas
 * is locked, and the file is read again when the turn ends. Once the
 * Designer's changes come as `site-ops` events they are drawn as they arrive
 * (and kept on the Designer's own Undo), so the file is not read again.
 * The chat sits in the canvas's Agent tab.
 */
import { useMemo, useRef, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LoaderCircle } from 'lucide-react';
import { parseSite, type SiteOp } from '@adminium/site';

import { t } from '../../i18n/t.js';
import { designerApi, designerKeys, type DesignerSession } from '../api.js';
import { BTN_SEC } from '../canvas/PublishBar.js';
import { SiteEditor, type AiChange } from '../canvas/site/SiteEditor.js';
import { fileStore, useSiteSave, type SiteSaveState } from '../canvas/site/siteSave.js';

/** Where a site session keeps its site, in the app's folder. */
export const SITE_PATH = /(^|\/)site\/site\.json$/;

/** The Designer's changes among the session's events: `site-ops`, in order. */
export function siteOpsOf(events: readonly { seq: number; kind: string }[]): AiChange[] {
  return events.flatMap((event) => {
    const body = event as { seq: number; kind: string; ops?: unknown };
    return body.kind === 'site-ops' && Array.isArray(body.ops) ? [{ id: String(body.seq), ops: body.ops as SiteOp[] }] : [];
  });
}

function saveLine(state: SiteSaveState): string {
  switch (state) {
    case 'saved':
      return t('designer:canvas.save.saved', 'Saved');
    case 'saving':
      return t('designer:canvas.save.saving', 'Saving…');
    case 'failed':
      return t('designer:canvas.save.failed', 'Couldn’t save. Your changes are kept here.');
    case 'conflict':
      return t('designer:canvas.save.conflict', 'The site changed elsewhere. Reload it to go on.');
  }
}

export interface SiteWorkAreaProps {
  session: DesignerSession;
  working: boolean;
  turnsDone: number;
  onStop?: () => void;
  /** The chat, for the Agent tab. */
  agent?: ReactNode;
  /** The Designer's changes so far (`siteOpsOf` the session's events). */
  aiOps?: readonly AiChange[];
}

const NO_OPS: readonly AiChange[] = [];

export function SiteWorkArea(props: SiteWorkAreaProps): ReactNode {
  const id = props.session.id;
  const aiOps = props.aiOps ?? NO_OPS;
  const files = useQuery({ queryKey: designerKeys.files(id), queryFn: () => designerApi.files(id), retry: false });
  const path = files.data?.groups.flatMap((group) => group.files).find((file) => SITE_PATH.test(file.path))?.path;
  // Read again after each turn (the Designer may have changed it), until its changes come as events.
  const liveSince = useRef<number | null>(null);
  if (aiOps.length > 0 && liveSince.current === null) liveSince.current = props.turnsDone;
  const readAt = liveSince.current ?? props.turnsDone;
  // The Designer's changes the read already holds are not drawn again.
  const opsNow = useRef(aiOps);
  opsNow.current = aiOps;
  const heldByRead = useRef(0);
  const content = useQuery({
    queryKey: ['designer', 'site', id, path, readAt],
    queryFn: () => {
      heldByRead.current = opsNow.current.length;
      return designerApi.fileContent(id, path ?? '');
    },
    enabled: path !== undefined,
    retry: false,
  });
  const newOps = useMemo(() => aiOps.slice(heldByRead.current), [aiOps, content.data]);
  const parsed = useMemo(() => (content.data === undefined ? null : parseSite(content.data.content, { profile: 'site', mode: 'read' })), [content.data]);
  const store = useMemo(() => (content.data === undefined || path === undefined ? null : fileStore(id, path, content.data.hash)), [content.data, id, path]);
  const save = useSiteSave(store);

  if (files.isError || content.isError || (files.data !== undefined && path === undefined) || (parsed !== null && !parsed.ok)) {
    return (
      <div role="alert" className="m-6 rounded-xl border border-border bg-surface p-4 text-[13px]">
        {t('designer:canvas.siteMissing', 'This session’s site can’t be read. Ask the Designer to check it.')}
      </div>
    );
  }
  if (parsed === null || content.data === undefined) {
    return (
      <div role="status" className="m-6 flex items-center gap-2 text-[13px] text-fg-muted">
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        {t('designer:canvas.siteLoading', 'Opening the site…')}
      </div>
    );
  }
  return (
    <SiteEditor
      key={`${content.data.hash}-${String(readAt)}`}
      document={parsed.document}
      language={parsed.document.defaultLanguage}
      locked={props.working}
      {...(props.onStop !== undefined ? { onStop: props.onStop } : {})}
      status={<span role="status">{saveLine(save.state)}</span>}
      onChange={(document, applied, kind) => {
        // The Designer's own changes are kept already.
        if (kind !== 'received') save.schedule(document, applied);
      }}
      published={null}
      aiOps={newOps}
      {...(props.agent !== undefined ? { agent: props.agent } : {})}
      topBar={({ onPreview, previewing }) => (
        <div className="flex min-h-11 shrink-0 items-center justify-end gap-2 border-b border-border bg-surface px-3.5">
          <button type="button" aria-pressed={previewing} onClick={onPreview} className={`${BTN_SEC} h-[30px] px-2.5`}>
            {t('designer:canvas.pva', 'Preview as visitor')}
          </button>
        </div>
      )}
    />
  );
}
