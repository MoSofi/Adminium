// SPDX-License-Identifier: MIT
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
 *
 * The top bar is the publish toolbar: "Not online yet", "Unpublished changes"
 * or "Published · live to visitors", from the published rev (the read's, the
 * session's `site-published` events', or this tab's last Publish) against the
 * rev the canvas last saved. Publish opens the dialog (the AI's marks to look
 * at, what anyone can see and where forms go, as Studio says them); its
 * Publish clears the marks, waits for the save and publishes that rev.
 * Preview as visitor draws the published copy, read again at each new
 * published rev. When visitors can't reach this server the bar says so, in
 * the Studio site card's words and from the same check (`reachQuery()`).
 *
 * Under `adminium design`, or in the desktop app on a project being built,
 * publishing shows the site at this computer's address (the same Publish),
 * and "Put it online" opens the desktop's Share (or, on an app older than
 * sharing, its Export); a browser on `adminium design` has nowhere to put it
 * online from here, and leaves the button out.
 *
 * Its pictures are the session's own (`GET …/pictures`, the read the picture
 * dialog draws from, so an Apply shows here at once): each spot by its small
 * file, on the canvas, in the panels and as a tile under Assets.
 *
 * What the canvas measures on the frame it draws (words out of their box, too
 * faint, an empty section) goes to the server as the render report, with the
 * rev it drew once that is saved; the next turn reads it. It never blocks a
 * Publish.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LoaderCircle } from 'lucide-react';
import { parseSite, picturesOf, wordText, type SiteDocument, type SitePicture } from '@adminium/site';
import type { SiteSlots } from '@adminium/site/render';

import { systemInfoQuery } from '../../app/capabilities.js';
import { getI18nInstance, t } from '../../i18n/t.js';
import { getDesktopApi } from '../../lib/desktop-runtime.js';
import { useAppToasts } from '../../pages/toasts.js';
import { designerApi, designerKeys, type DesignerSession, type PicturesView, type SiteSelected } from '../api.js';
import { relativeTime } from '../../studio/api-keys/model.js';
import { siteFactsQuery } from '../../studio/apps/appsApi.js';
import { siteReachLink, siteReachReason, siteReachTitle } from '../../studio/apps/siteReach.js';
import { reachQuery } from '../../studio/privacy/privacyApi.js';
import { studioMessagesReady } from '../../studio/studioMessages.js';
import { PublishBar, PublishDialog, type PublishState, type ReachProblem, type Refusal } from '../canvas/PublishBar.js';
import { megabytes, PublishTemplate } from '../canvas/PublishTemplate.js';
import type { AssetPicture } from '../canvas/panels/AssetsTab.js';
import { SiteEditor, type AiChange, type SiteTopBarActions } from '../canvas/site/SiteEditor.js';
import type { ReadRows } from '../canvas/site/canvasRows.js';
import { putRendered, type RenderedDraw } from '../canvas/site/renderReport.js';
import { publishSite, readPublished, type FormEntryFix, type PublishedCopy, type PublishReason } from '../canvas/site/sitePublish.js';
import { fileStore, opsStore, useSiteSave, type SiteSaveState, type SiteStore } from '../canvas/site/siteSave.js';
import { licenceName } from '../parts/pictures/licence.js';
import { ExportDialog } from '../parts/DesktopExport.js';
import { useDesktopProject } from '../parts/DesktopProject.js';
import { ShareDialog } from '../parts/DesktopShare.js';

/** Where a site session keeps its site, in the app's folder. */
export const SITE_PATH = /(^|\/)site\/site\.json$/;

/** The most rows the session's rows read gives. */
export const SITE_ROWS_MAX = 50;

/** The site as read: from the site session's route (with its rev), or from its file where the server has no route yet. */
export type SiteRead = { from: 'route'; document: unknown; rev: number; published: { rev: number } | null; tag: string } | { from: 'file'; document: string; path: string; hash: string; tag: string };

export async function readSite(id: string): Promise<SiteRead> {
  try {
    const site = await designerApi.site(id);
    return { from: 'route', document: site.document, rev: site.rev, published: site.published, tag: `rev-${String(site.rev)}` };
  } catch (error) {
    if (!(typeof error === 'object' && error !== null && 'status' in error && (error as { status: number }).status === 404)) throw error;
  }
  const files = await designerApi.files(id);
  const path = files.groups.flatMap((group) => group.files).find((file) => SITE_PATH.test(file.path))?.path;
  if (path === undefined) throw new Error('no site file');
  const file = await designerApi.fileContent(id, path);
  return { from: 'file', document: file.content, path, hash: file.hash, tag: file.hash };
}

export { siteOpsOf } from './siteEvents.js';

/** When the copy was published, for the preview's line: "5 min. ago", or its version where the server gives no time. */
export function publishedWhen(copy: PublishedCopy, now: number): string {
  const at = copy.at === null ? Number.NaN : Date.parse(copy.at);
  if (Number.isNaN(at)) return t('designer:canvas.publish.whenRev', 'as version {rev}', { rev: copy.rev });
  return relativeTime(at, now, getI18nInstance()?.language ?? 'en-US') ?? '';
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
  /** The rev of the session's latest `site-published` event (`sitePublishedOf`). */
  publishedRev?: number;
  /** Opens the picture dialog ("Add a picture" under Assets). */
  onAddPicture?: () => void;
  /** Starts a Designer turn with this message (a template check's "Fix it"). */
  onFix?: (message: string) => void;
}

/** Where a Publish stands in the bar: the dialog open, a publish running, the server's refusal. */
interface Publishing {
  open: boolean;
  busy: boolean;
  refused: readonly PublishReason[] | null;
  /** This tab's last Publish. */
  rev: number | null;
}

const NO_OPS: readonly AiChange[] = [];
const NO_SPOTS: PicturesView['spots'] = [];

/** The site's pictures as the canvas draws them: a spot by its small file; one with no file yet is left to its description. */
export function sitePictures(spots: PicturesView['spots'], document: SiteDocument | null): { slot: NonNullable<SiteSlots['picture']>; tiles: AssetPicture[] } {
  const files = new Map(spots.flatMap((spot) => (spot.thumb === null ? [] : [[spot.id, spot.thumb] as const])));
  const used = new Map<string, SitePicture>(document === null ? [] : picturesOf(document).map((picture) => [picture.src, picture]));
  return {
    slot: (picture, { alt }) => {
      const file = files.get(picture.src);
      return file === undefined ? null : <img src={file} alt={alt} decoding="async" />;
    },
    tiles: spots.flatMap((spot) => {
      if (spot.thumb === null) return [];
      return [
        {
          id: spot.id,
          label: spot.label,
          licence: spot.licence === null ? licenceName('own') : licenceName(spot.licence.code),
          picture: used.get(spot.id) ?? { src: spot.id, decorative: true },
          thumb: <img src={spot.thumb} alt="" loading="lazy" decoding="async" className="size-full object-cover" />,
        },
      ];
    }),
  };
}

/** Where a site answers on this computer under `adminium design`: the preview's own name (`localhost`), never the Designer's. */
export function siteAddressHere(appKey: string): string {
  const address = new URL(`/apps/${encodeURIComponent(appKey)}/customer/`, window.location.origin);
  address.protocol = 'http:';
  address.hostname = 'localhost';
  return address.href;
}

/** Why visitors can't reach this server, once the Studio's words for it are in; null while they can (or the check can't be read). */
function useUnreached(): ReachProblem | null {
  const reach = useQuery({ ...reachQuery(), retry: false });
  const state = reach.data?.state;
  const [wordsIn, setWordsIn] = useState(false);
  useEffect(() => {
    if (state === undefined || state === 'reachable' || wordsIn) return;
    let alive = true;
    void studioMessagesReady().then(
      () => alive && setWordsIn(true),
      () => alive && setWordsIn(true),
    );
    return () => {
      alive = false;
    };
  }, [state, wordsIn]);
  if (state === undefined || !wordsIn) return null;
  const text = siteReachReason(state);
  return text === null ? null : { title: siteReachTitle(), text, link: siteReachLink(state) };
}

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
  const store = useMemo<(SiteStore & { seen?: (rev: number) => void; rev?: () => number }) | null>(() => (read.data === undefined ? null : read.data.from === 'route' ? opsStore(id, read.data.rev) : fileStore(id, read.data.path, read.data.hash)), [read.data, id]);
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
  // The picture dialog's own read: an Apply reads it again, and the canvas shows the new picture.
  const spots = useQuery({ queryKey: designerKeys.pictures(id), queryFn: () => designerApi.pictures(id), retry: false }).data?.spots ?? NO_SPOTS;
  const pictures = useMemo(() => sitePictures(spots, parsed?.ok === true ? parsed.document : null), [spots, parsed]);
  const slots = useMemo<SiteSlots>(() => ({ picture: pictures.slot }), [pictures]);
  const [publishing, setPublishing] = useState<Publishing>({ open: false, busy: false, refused: null, rev: null });
  const appKey = props.session.site?.appKey;
  const facts = useQuery({ ...siteFactsQuery(appKey ?? ''), enabled: appKey !== undefined && publishing.open, retry: false });
  const toasts = useAppToasts();
  // The editor's top-bar actions as last drawn: Publish clears the marks through them.
  const bar = useRef<SiteTopBarActions | null>(null);
  const routeRead = read.data?.from === 'route' ? read.data : null;
  const revs = [routeRead?.published?.rev, props.publishedRev, publishing.rev ?? undefined].filter((rev): rev is number => rev !== undefined);
  const publishedRev = revs.length === 0 ? null : Math.max(...revs);
  const savedRev = store?.rev?.() ?? null;
  const copy = useQuery({ queryKey: ['designer', 'site-published', id, publishedRev], queryFn: () => readPublished(id), enabled: publishedRev !== null, retry: false });
  const published = useMemo(() => {
    if (copy.data === undefined || copy.data === null) return null;
    const one = parseSite(copy.data.document, { profile: 'site', mode: 'read' });
    return one.ok ? { document: one.document, when: publishedWhen(copy.data, Date.now()) } : null;
  }, [copy.data]);
  const unreached = useUnreached();
  const onServer: PublishState = publishedRev === null ? 'never' : save.state !== 'saved' || savedRev !== publishedRev ? 'changes' : 'live';
  // On this computer: the same Publish shows it at this computer's address; Put it online is the desktop's Share, or its Export.
  const info = useQuery(systemInfoQuery());
  const desktop = useDesktopProject();
  const local = info.data?.designer?.mode === 'local' || desktop?.mode === 'design';
  const publishState: PublishState = local && onServer !== 'live' ? 'local' : onServer;
  const here = local && appKey !== undefined ? siteAddressHere(appKey) : undefined;
  const [putting, setPutting] = useState<'share' | 'export' | null>(null);
  const bridge = getDesktopApi()?.project;
  const putOnline = desktop === null ? undefined : bridge?.share !== undefined ? () => setPutting('share') : bridge?.export !== undefined ? () => setPutting('export') : undefined;

  // The render report: what the canvas measured on the frame it drew, sent with the rev it drew once that is saved.
  const [drawn, setDrawn] = useState<RenderedDraw | null>(null);
  const reported = useRef('');
  const routed = read.data?.from === 'route';
  useEffect(() => {
    if (drawn === null || !routed || save.state !== 'saved' || savedRev === null) return;
    const report = { ...drawn, rev: savedRev };
    const key = JSON.stringify(report);
    if (key === reported.current) return;
    reported.current = key;
    void putRendered(id, report);
  }, [drawn, routed, save.state, savedRev, id]);

  // A refusal's fix, taken as the person: the form's table gets its forms entry, and that reason goes.
  const [fixing, setFixing] = useState(false);
  const takeFix = async (fix: FormEntryFix) => {
    setFixing(true);
    try {
      await designerApi.siteFormEntry(id, { table: fix.table, writable: fix.writable, requires: fix.requires });
      setPublishing((now) => {
        const left = now.refused?.filter((reason) => reason.fix?.table !== fix.table) ?? null;
        return { ...now, refused: left === null || left.length === 0 ? null : left };
      });
      toasts.push({ variant: 'success', title: t('designer:canvas.publish.formWrites', 'The form can write into {table} now. Publish again.', { table: fix.table }) });
    } catch (error) {
      toasts.push({ variant: 'error', title: t('designer:canvas.publish.fixFailed', 'Couldn’t change that: {reason}', { reason: error instanceof Error ? error.message : String(error) }) });
    } finally {
      setFixing(false);
    }
  };

  const publish = async () => {
    setPublishing((now) => ({ ...now, busy: true }));
    const cleared = bar.current?.clearMarks() ?? true;
    await save.flush();
    const rev = store?.rev?.() ?? null;
    const outcome = !cleared ? ({ ok: false, kind: 'stale' } as const) : rev === null ? ({ ok: false, kind: 'missing' } as const) : await publishSite(id, rev);
    if (outcome.ok) {
      setPublishing({ open: false, busy: false, refused: null, rev: outcome.rev });
      if (here === undefined) toasts.push({ variant: 'success', title: t('designer:canvas.publish.done', 'Published: visitors see it now.') });
      else toasts.push({ variant: 'success', title: t('designer:canvas.publish.doneHere', 'Published. It’s at this computer’s address now.'), description: here });
      return;
    }
    setPublishing((now) => ({ ...now, open: false, busy: false, refused: outcome.kind === 'refused' ? outcome.reasons : now.refused }));
    if (outcome.kind === 'missing') toasts.push({ variant: 'info', title: t('designer:canvas.publish.missing', 'Publishing isn’t on this server yet.') });
    else if (outcome.kind === 'busy') toasts.push({ variant: 'info', title: t('designer:canvas.publish.busy', 'The app is being changed. Publish again in a moment.') });
    else if (outcome.kind === 'stale') toasts.push({ variant: 'warning', title: t('designer:canvas.publish.stale', 'The site changed while publishing. Look again, then publish.') });
    else if (outcome.kind === 'failed') toasts.push({ variant: 'error', title: t('designer:canvas.publish.failed', 'Couldn’t publish: {reason}', { reason: outcome.message }) });
  };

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
      // The canvas bar's status line is the live region.
      status={saveLine(save.state)}
      onChange={(document, applied, kind) => {
        // The Designer's own changes are kept already.
        if (kind !== 'received') save.schedule(document, applied);
      }}
      published={published}
      onRendered={setDrawn}
      readRows={readRows}
      slots={slots}
      pictures={pictures.tiles}
      {...(props.onAddPicture !== undefined ? { onAddPicture: props.onAddPicture } : {})}
      aiOps={newOps}
      onTalking={(talking) => props.onSelected?.(talking === null ? null : { page: talking.page, node: talking.node })}
      {...(props.agent !== undefined ? { agent: props.agent } : {})}
      topBar={(actions) => {
        bar.current = actions;
        // Show me goes to what a reason is about, where that is on the canvas.
        const refusals: Refusal[] | null =
          publishing.refused === null
            ? null
            : publishing.refused.map((reason) => {
                const fix = reason.fix;
                return {
                  text: reason.words,
                  onShow: reason.where === null ? undefined : actions.showWhere(reason.where),
                  fix: fix === undefined ? undefined : { label: t('designer:canvas.publish.letWrite', 'Let the form write'), run: () => void takeFix(fix), busy: fixing },
                };
              });
        return (
          <div className="flex min-h-11 shrink-0 items-center justify-end gap-2 border-b border-border bg-surface px-3.5">
            <PublishBar
              state={publishState}
              unreached={unreached}
              refused={refusals}
              onDismissRefused={() => setPublishing((now) => ({ ...now, refused: null }))}
              onPreview={() => {
                // A server without the published read gives its rev, not the copy: say so rather than "nothing is published".
                if (publishedRev === null || published !== null) actions.onPreview();
                else toasts.push({ variant: 'info', title: t('designer:canvas.publish.previewSoon', 'The published copy can’t be shown here yet. Visitors see it at the site’s address.') });
              }}
              onPublish={() => setPublishing((now) => ({ ...now, open: true, refused: null }))}
              onShowHere={() => setPublishing((now) => ({ ...now, open: true, refused: null }))}
              onPutOnline={putOnline}
              address={publishedRev === null ? undefined : here}
              busy={publishing.busy}
            />
            <PublishTemplate sessionId={id} onFix={props.working ? undefined : props.onFix} onSaved={(file, bytes) => toasts.push({ variant: 'success', title: t('designer:canvas.template.saved', 'Saved {file} · {size} MB', { file, size: megabytes(bytes) }) })} />
            {/* How an export went is said by the build page's top bar (its project button's `useExportOutcome`). */}
            {putting === 'share' ? <ShareDialog open onOpenChange={(open) => setPutting(open ? 'share' : null)} /> : null}
            {putting === 'export' && desktop !== null ? <ExportDialog name={desktop.name} open onOpenChange={(open) => setPutting(open ? 'export' : null)} /> : null}
            <PublishDialog
              open={publishing.open}
              name={parsed.document.name === undefined ? (appKey ?? '') : wordText(parsed.document, parsed.document.name, parsed.document.defaultLanguage)}
              first={publishedRev === null}
              aiParts={actions.marks.map((group) => ({ page: group.page, parts: group.parts.map((part) => ({ label: part.label, onShow: () => { setPublishing((now) => ({ ...now, open: false })); part.onShow(); } })) }))}
              anyone={(facts.data?.anyone ?? []).map((one) => `${one.table}: ${one.columns.join(', ')}`)}
              formsInto={(facts.data?.formsInto ?? []).map((one) => one.table)}
              busy={publishing.busy}
              onPublish={() => void publish()}
              onCancel={() => setPublishing((now) => ({ ...now, open: false }))}
            />
          </div>
        );
      }}
    />
  );
}
