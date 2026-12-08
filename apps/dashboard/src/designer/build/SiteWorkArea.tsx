// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SITE SESSION'S WORK AREA: the site canvas over the session's own
 * `site/site.json`. It reads the file, draws it with the canvas, and keeps
 * each change through the site store; while a Designer turn runs the canvas
 * is locked, and the file is read again when the turn ends. Once the
 * Designer's changes come as `site-ops` events they are drawn as they arrive
 * (and kept on the Designer's own Undo), so the file is not read again.
 * The chat sits in the canvas's Agent tab.
 *
 * The site is read from the session's site route (`{document, rev}`) and
 * kept through its operations route; a server without them yet gives the
 * file, kept as a file. Data elements read their rows through the session's
 * rows route; a read that fails draws sample rows.
 */
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LoaderCircle } from 'lucide-react';
import { parseSite, type SiteOp } from '@adminium/site';

import { t } from '../../i18n/t.js';
import { designerApi, type DesignerSession, type SiteSelected } from '../api.js';
import { BTN_SEC } from '../canvas/PublishBar.js';
import { SiteEditor, type AiChange } from '../canvas/site/SiteEditor.js';
import type { ReadRows } from '../canvas/site/canvasRows.js';
import { fileStore, opsStore, useSiteSave, type SiteSaveState, type SiteStore } from '../canvas/site/siteSave.js';

/** Where a site session keeps its site, in the app's folder. */
export const SITE_PATH = /(^|\/)site\/site\.json$/;

/** The most rows the session's rows read gives. */
export const SITE_ROWS_MAX = 50;

/** The site as read: from the site session's route (with its rev), or from its file where the server has no route yet. */
export type SiteRead = { from: 'route'; document: unknown; rev: number; tag: string } | { from: 'file'; document: string; path: string; hash: string; tag: string };

export async function readSite(id: string): Promise<SiteRead> {
  try {
    const site = await designerApi.site(id);
    return { from: 'route', document: site.document, rev: site.rev, tag: `rev-${String(site.rev)}` };
  } catch (error) {
    if (!(typeof error === 'object' && error !== null && 'status' in error && (error as { status: number }).status === 404)) throw error;
  }
  const files = await designerApi.files(id);
  const path = files.groups.flatMap((group) => group.files).find((file) => SITE_PATH.test(file.path))?.path;
  if (path === undefined) throw new Error('no site file');
  const file = await designerApi.fileContent(id, path);
  return { from: 'file', document: file.content, path, hash: file.hash, tag: file.hash };
}

/** The Designer's changes among the session's events: `site-ops` with `ai`, in order. */
export function siteOpsOf(events: readonly { seq: number; kind: string }[]): AiChange[] {
  return events.flatMap((event) => {
    const body = event as { seq: number; kind: string; ops?: unknown; rev?: unknown; ai?: unknown };
    // The person's own saves come back as events too: they are drawn already.
    if (body.kind !== 'site-ops' || body.ai !== true || !Array.isArray(body.ops)) return [];
    return [{ id: String(body.seq), ops: body.ops as SiteOp[], ...(typeof body.rev === 'number' ? { rev: body.rev } : {}) }];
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
  /** What the next message is about: the canvas's selection. */
  onSelected?: (selected: SiteSelected | null) => void;
}

const NO_OPS: readonly AiChange[] = [];

export function SiteWorkArea(props: SiteWorkAreaProps): ReactNode {
  const id = props.session.id;
  const aiOps = props.aiOps ?? NO_OPS;
  // Read again after each turn (the Designer may have changed it), until its changes come as events.
  const liveSince = useRef<number | null>(null);
  if (aiOps.length > 0 && liveSince.current === null) liveSince.current = props.turnsDone;
  const readAt = liveSince.current ?? props.turnsDone;
  // The Designer's changes the read already holds are not drawn again.
  const opsNow = useRef(aiOps);
  opsNow.current = aiOps;
  const heldByRead = useRef(0);
  const read = useQuery({
    queryKey: ['designer', 'site', id, readAt],
    queryFn: () => {
      heldByRead.current = opsNow.current.length;
      return readSite(id);
    },
    retry: false,
  });
  const newOps = useMemo(() => aiOps.slice(heldByRead.current), [aiOps, read.data]);
  const parsed = useMemo(() => (read.data === undefined ? null : parseSite(read.data.document, { profile: 'site', mode: 'read' })), [read.data]);
  const store = useMemo<(SiteStore & { seen?: (rev: number) => void }) | null>(() => (read.data === undefined ? null : read.data.from === 'route' ? opsStore(id, read.data.rev) : fileStore(id, read.data.path, read.data.hash)), [read.data, id]);
  // The Designer's changes move the rev the next write is based on.
  useEffect(() => {
    if (store?.seen === undefined) return;
    for (const change of newOps) if (change.rev !== undefined) store.seen(change.rev);
  }, [newOps, store]);
  const readRows = useMemo<ReadRows>(
    () => async (entry, limit) => (await designerApi.siteRows(id, entry, Math.min(limit, SITE_ROWS_MAX))).rows.map((row, at) => ({ id: row.id ?? `row-${String(at + 1)}`, values: row.values })),
    [id],
  );
  const save = useSiteSave(store);

  if (read.isError || (parsed !== null && !parsed.ok)) {
    return (
      <div role="alert" className="m-6 rounded-xl border border-border bg-surface p-4 text-[13px]">
        {t('designer:canvas.siteMissing', 'This session’s site can’t be read. Ask the Designer to check it.')}
      </div>
    );
  }
  if (parsed === null || read.data === undefined) {
    return (
      <div role="status" className="m-6 flex items-center gap-2 text-[13px] text-fg-muted">
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        {t('designer:canvas.siteLoading', 'Opening the site…')}
      </div>
    );
  }
  return (
    <SiteEditor
      key={`${read.data.tag}-${String(readAt)}`}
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
      readRows={readRows}
      aiOps={newOps}
      onTalking={(talking) => props.onSelected?.(talking === null ? null : { page: talking.page, node: talking.node })}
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
