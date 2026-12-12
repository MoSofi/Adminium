// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A skin session's work area: the shop wearing the skin as
 * it is now, and the skin's panel beside it.
 *
 * The preview is the server's skin draft: the skin's files are staged as this person's draft for
 * the install's main surface (`PUT …/skin-draft`), and a preview ticket opens
 * the shop wearing it, "Preview, not live yet". It is staged again whenever the
 * skin's files change (after each step and each turn). A preview on this
 * dashboard's own address is shown in the frame; one on the shop's own domain
 * can't be framed there, so it opens in a tab.
 *
 * The panel draws the skin from its files and the kit's review: its colours,
 * faces, languages and the parts it draws, then the check, each finding with
 * "Fix it" (a message to the Designer in the person's place).
 *
 * A skin started as a copy of one of the app's built-in looks is read here
 * first: the frame is served wearing the look (only this person's frame), and
 * once it reports, it is asked to read itself (`adminium:skin-copy`, with the
 * contract the frame ticket came with). Its answer is handed to the server,
 * which checks and writes it; the frame then wears the skin again, and the
 * panel names what the copy could not take.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Monitor, RotateCw, Smartphone } from 'lucide-react';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import { designerApi, designerKeys, type BuiltInLook, type DesignerEvent, type DesignerSession, type SkinFinding, type SkinLookCopy, type SkinRendered, type SkinState } from '../api.js';
import { SkinActions } from './SkinActions.js';
import { SkinColours } from './SkinColours.js';

/** The skin session's tools that change the skin's files (`designer/skin/tools.ts` on the server). */
const SKIN_WRITERS: ReadonlySet<string> = new Set(['write_file', 'edit_file', 'delete_file', 'set_skin_tokens', 'use_font', 'write_slot', 'write_slot_css', 'set_skin_words']);

/** How many of a session's steps have changed the skin's files: the work area reads the skin again at each. */
export function skinWrites(events: readonly DesignerEvent[]): number {
  return events.filter((event) => event.kind === 'step' && event.state === 'done' && SKIN_WRITERS.has(event.tool)).length;
}

export function SkinWorkArea({ session, turnsDone, wrote = 0, working, onFix }: { session: DesignerSession; turnsDone: number; /** {@link skinWrites} of the session's events. */ wrote?: number; working: boolean; onFix: (message: string) => void }) {
  const queries = useQueryClient();
  const [catalog, setCatalog] = useState(false);
  const state = useQuery({ queryKey: designerKeys.skinState(session.id, catalog), queryFn: () => designerApi.skinState(session.id, catalog) });
  // A turn that ended, or a step that wrote the skin, is read again: the new files are staged and the preview reloads,
  // so its look check is of the skin as it is now while the turn still runs (the model's check_skin reads it).
  useEffect(() => {
    void queries.invalidateQueries({ queryKey: ['designer', 'session', session.id, 'skin'] });
  }, [queries, session.id, session.updatedAt, turnsDone, wrote]);

  const [rendered, setRendered] = useState<SkinRendered | null>(null);
  return (
    <div className="flex min-h-0 flex-1">
      <SkinPreview session={session} state={state.data} working={working} catalog={catalog} onRendered={setRendered} />
      <aside aria-label={t('designer:skin.panel', 'The skin')} className="nb-scroll flex w-[360px] shrink-0 flex-col gap-5 overflow-y-auto border-s border-border bg-surface px-4 py-4">
        {state.isError ? (
          <p role="alert" className="m-0 text-[13px] text-danger">
            {t('designer:skin.unreadable', 'The skin could not be read: {message}', { message: state.error instanceof Error ? state.error.message : '' })}
          </p>
        ) : state.data === undefined ? null : (
          <SkinPanel state={state.data} rendered={rendered} catalog={catalog} onCatalog={setCatalog} onFix={working ? undefined : onFix} session={session} />
        )}
      </aside>
    </div>
  );
}

/** Where the preview runs: framed on the preview's own address, or (a server with none) the shop's own pages. */
type PreviewMode = { kind: 'frame'; origin: string; root: string; first: string } | { kind: 'shop' } | null;
/** What the framed page reports (`designer/skin/frame-script.ts` on the server). */
const FRAME_REPORT = 'adminium:skin-frame';
const FRAME_VIEW = 'adminium:skin-view';
const FRAME_COPY = 'adminium:skin-copy';
const FRAME_COPIED = 'adminium:skin-copied';

/** The frame's answer to {@link FRAME_COPY}: the look read, or why it could not be. */
type FrameCopied = { type: string; look: string } & ({ error: string; words?: string } | { skin: unknown; files: Record<string, string>; losses: string[] });

function isFrameCopied(data: unknown): data is FrameCopied {
  if (typeof data !== 'object' || data === null) return false;
  const r = data as Record<string, unknown>;
  if (r['type'] !== FRAME_COPIED || typeof r['look'] !== 'string') return false;
  if (typeof r['error'] === 'string') return true;
  const files = r['files'];
  return (
    typeof r['skin'] === 'object' &&
    r['skin'] !== null &&
    typeof files === 'object' &&
    files !== null &&
    Object.values(files).every((value) => typeof value === 'string') &&
    Array.isArray(r['losses']) &&
    (r['losses'] as unknown[]).every((loss) => typeof loss === 'string')
  );
}

function isFrameReport(data: unknown): data is Omit<SkinRendered, 'mark'> & { type: string; skinned: boolean; ran: boolean } {
  if (typeof data !== 'object' || data === null) return false;
  const r = data as Record<string, unknown>;
  return r['type'] === FRAME_REPORT && typeof r['path'] === 'string' && typeof r['rules'] === 'boolean' && (r['theme'] === 'light' || r['theme'] === 'dark') && typeof r['lang'] === 'string' && Array.isArray(r['findings']);
}

const LEVELS = new Set(['must-fix', 'should-fix', 'note']);
const clip = (value: unknown, most: number): string => String(value ?? '').slice(0, most);

function SkinPreview({ session, state, working, catalog, onRendered }: { session: DesignerSession; state: SkinState | undefined; working: boolean; catalog: boolean; onRendered: (report: SkinRendered | null) => void }) {
  const [mode, setMode] = useState<PreviewMode>(null);
  const [shopUrl, setShopUrl] = useState<{ url: string; framed: boolean } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [width, setWidth] = useState<'phone' | 'desktop'>('desktop');
  const [theme, setTheme] = useState<'auto' | 'light' | 'dark'>('auto');
  const [language, setLanguage] = useState('');
  const [path, setPath] = useState('');
  const [typed, setTyped] = useState('');
  const [rules, setRules] = useState(false);
  const [loads, setLoads] = useState(0);
  const [restage, setRestage] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const staged = useRef('');
  /** The files the frame's newest load wore: what its reports are of. */
  const worn = useRef('');
  const mark = state?.mark ?? '';
  const address = session.skin?.address ?? session.skin?.app ?? session.appKey;
  const queries = useQueryClient();
  /** A built-in look still to be read: the frame wears it, and is asked once to read itself. */
  const copy = useRef<{ look: BuiltInLook; contract: unknown; asked: boolean } | null>(null);
  const from = session.skin?.from;
  const copying = from?.kind === 'built-in' && from.copied !== true;
  const lookName = from?.name ?? from?.look ?? '';
  const [copyFailed, setCopyFailed] = useState<string | null>(null);

  // Stage the draft whenever the files change, then show it: the frame loads again; a shop page gets a new ticket.
  useEffect(() => {
    if (state === undefined || mark === '' || mark === staged.current) return;
    let cancelled = false;
    const run = async () => {
      try {
        const draft = await designerApi.stageSkinDraft(address, 'main', state.files);
        if (cancelled) return;
        staged.current = mark;
        if (mode === null) {
          try {
            const opened = await designerApi.skinFrame(session.id);
            if (cancelled) return;
            copy.current = opened.copy === undefined ? null : { ...opened.copy, asked: false };
            worn.current = mark;
            setMode({ kind: 'frame', origin: opened.origin, root: opened.root, first: opened.url });
            return;
          } catch (error) {
            if (!(error instanceof ApiError) || error.status !== 404) throw error;
            if (!cancelled) setMode({ kind: 'shop' });
          }
        }
        if (mode?.kind === 'frame') {
          worn.current = mark;
          setLoads((n) => n + 1);
          return;
        }
        const { url } = await designerApi.previewSkinDraft(address, 'main', draft.draftId);
        if (cancelled) return;
        setShopUrl({ url, framed: new URL(url, window.location.href).origin === window.location.origin });
        setFailed(null);
      } catch (error) {
        if (!cancelled) setFailed(error instanceof Error ? error.message : String(error));
      }
    };
    // While a turn writes, the preview follows each step, a moment after it.
    const timer = window.setTimeout(() => void run(), working ? 600 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // `restage` is the reload button on a shop page: it clears `staged`, so the files are staged again.
  }, [address, mark, mode, restage, session.id, state, working]);

  // The frame's reports: from its own window and origin only; anything else is not the preview's.
  useEffect(() => {
    if (mode?.kind !== 'frame') return;
    // The look as the frame read it: to the server, which checks and writes it; the frame then wears the skin again.
    const copied = async (data: FrameCopied) => {
      const asking = copy.current;
      if (asking === null || data.look !== asking.look.id) return;
      // A failed read is asked again only from "Try again": the frame's next report would ask straight away.
      if ('error' in data) {
        setCopyFailed(
          data.error === 'not-worn'
            ? t('designer:skin.copyNotWorn', 'The shop never said it wears {name}: this release may not take a look from its settings yet. Nothing was written.', { name: asking.look.name })
            : t('designer:skin.copyUnread', 'The look could not be read: {message}', { message: clip(data.words ?? data.error, 300) }),
        );
        return;
      }
      const body: SkinLookCopy = { look: asking.look.id, skin: data.skin, files: data.files, losses: data.losses.slice(0, 200).map((loss) => clip(loss, 1000)) };
      try {
        await designerApi.copySkinLook(session.id, body);
        copy.current = null;
        setCopyFailed(null);
        // The session says it is copied, the files are the copy: staged again, the frame reloads wearing it.
        await queries.invalidateQueries({ queryKey: designerKeys.session(session.id) });
      } catch (error) {
        setCopyFailed(t('designer:skin.copyRefused', 'The copy could not be written: {message}', { message: error instanceof Error ? error.message : String(error) }));
      }
    };
    const heard = (event: MessageEvent) => {
      if (event.origin !== mode.origin || event.source !== frame.current?.contentWindow) return;
      if (isFrameCopied(event.data)) {
        void copied(event.data);
        return;
      }
      if (!isFrameReport(event.data)) return;
      const data = event.data;
      const shown = data.path.startsWith(mode.root) ? `/${data.path.slice(mode.root.length)}` : data.path;
      setPath(shown);
      setTyped(shown);
      setRules(data.rules);
      // A frame wearing a built-in look to copy: asked once to read itself; what it shows is the look, not the skin.
      const asking = copy.current;
      if (asking !== null) {
        if (!asking.asked) {
          asking.asked = true;
          frame.current?.contentWindow?.postMessage({ type: FRAME_COPY, look: asking.look, contract: asking.contract }, mode.origin);
        }
        return;
      }
      const report: SkinRendered = {
        mark: worn.current,
        path: clip(shown, 500),
        rules: data.rules,
        theme: data.theme,
        lang: clip(data.lang, 35),
        findings: data.findings
          .filter((f) => typeof f === 'object' && f !== null && LEVELS.has(String((f as { level?: unknown }).level)))
          .slice(0, 60)
          .map((f) => ({ level: (f as { level: SkinRendered['findings'][number]['level'] }).level, code: clip(f.code, 60), where: clip(f.where, 200), words: clip(f.words, 400) })),
      };
      onRendered(report);
      void designerApi.reportSkinRendered(session.id, report).catch(() => undefined);
    };
    window.addEventListener('message', heard);
    return () => window.removeEventListener('message', heard);
  }, [mode, onRendered, queries, session.id]);

  // The view the frame is told: light or dark, the language its browser claims, and the check's levels.
  const tell = useCallback(() => {
    if (mode?.kind !== 'frame') return;
    frame.current?.contentWindow?.postMessage({ type: FRAME_VIEW, theme, lang: language, profile: catalog ? 'catalog' : 'private' }, mode.origin);
  }, [catalog, language, mode, theme]);
  useEffect(() => tell(), [tell]);

  const go = (next: string) => {
    const clean = `/${next.trim().replace(/^\/+/, '')}`;
    setPath(clean);
    setTyped(clean);
    setLoads((n) => n + 1);
  };
  const openTab = async () => {
    try {
      const opened = await designerApi.skinFrame(session.id, path);
      window.open(opened.url, '_blank', 'noopener');
    } catch (error) {
      setFailed(error instanceof Error ? error.message : String(error));
    }
  };

  const src = mode?.kind !== 'frame' ? null : loads === 0 ? mode.first : framePage(mode.origin, mode.root, path);
  const languages = state?.review?.languages ?? [];
  const control = 'inline-flex h-[30px] items-center gap-1.5 px-2.5 text-[12.5px] font-bold focus-visible:outline-2 focus-visible:outline-accent';
  return (
    <section aria-label={t('designer:skin.preview', 'The shop wearing the skin')} className="flex min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface px-3 py-2">
        {mode?.kind === 'frame' ? (
          <form
            className="flex min-w-[160px] flex-1 items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              go(typed);
            }}
          >
            <label className="sr-only" htmlFor={`skin-path-${session.id}`}>
              {t('designer:skin.page', 'Page')}
            </label>
            <input
              id={`skin-path-${session.id}`}
              dir="ltr"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder="/"
              className="h-[30px] min-w-0 flex-1 rounded-[9px] border border-border bg-surface-2 px-2.5 font-mono text-[12px] text-fg focus-visible:outline-2 focus-visible:outline-accent"
            />
            {rules ? <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[11.5px] font-bold text-fg-muted">{t('designer:skin.rulesChip', 'rules screen')}</span> : null}
          </form>
        ) : (
          <span className="flex-1" />
        )}
        <div role="group" aria-label={t('designer:skin.width', 'Width')} className="flex rounded-[9px] border border-border">
          {(['desktop', 'phone'] as const).map((one) => (
            <button key={one} type="button" aria-pressed={width === one} onClick={() => setWidth(one)} className={`${control} ${width === one ? 'bg-surface-3 text-fg' : 'text-fg-muted hover:text-fg'}`}>
              {one === 'desktop' ? <Monitor aria-hidden="true" className="size-[14px]" /> : <Smartphone aria-hidden="true" className="size-[14px]" />}
              {one === 'desktop' ? t('designer:skin.desktop', 'Desktop') : t('designer:skin.phone', 'Phone')}
            </button>
          ))}
        </div>
        {mode?.kind === 'frame' ? (
          <>
            <div role="group" aria-label={t('designer:skin.theme', 'Light or dark')} className="flex rounded-[9px] border border-border">
              {(['auto', 'light', 'dark'] as const).map((one) => (
                <button key={one} type="button" aria-pressed={theme === one} onClick={() => setTheme(one)} className={`${control} ${theme === one ? 'bg-surface-3 text-fg' : 'text-fg-muted hover:text-fg'}`}>
                  {one === 'auto' ? t('designer:skin.themeAuto', 'Auto') : one === 'light' ? t('designer:skin.light', 'Light') : t('designer:skin.dark', 'Dark')}
                </button>
              ))}
            </div>
            <label className="sr-only" htmlFor={`skin-lang-${session.id}`}>
              {t('designer:skin.previewLanguage', 'Preview language')}
            </label>
            <select
              id={`skin-lang-${session.id}`}
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              className="h-[30px] rounded-[9px] border border-border bg-surface-2 px-2 text-[12.5px] font-semibold text-fg focus-visible:outline-2 focus-visible:outline-accent"
            >
              <option value="">{t('designer:skin.browserLanguage', 'Your browser’s language')}</option>
              {[...new Set([...languages, 'en', 'de', 'ar'])].map((one) => (
                <option key={one} value={one}>
                  {one}
                </option>
              ))}
            </select>
          </>
        ) : null}
        <button
          type="button"
          onClick={() => {
            if (mode?.kind === 'frame') setLoads((n) => n + 1);
            else {
              staged.current = '';
              setRestage((n) => n + 1);
            }
          }}
          aria-label={t('designer:skin.reload', 'Reload the preview')} className="inline-flex size-[30px] items-center justify-center rounded-[9px] text-fg-muted hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent">
          <RotateCw aria-hidden="true" className="size-[15px]" />
        </button>
        {mode?.kind === 'frame' ? (
          <button type="button" onClick={() => void openTab()} className={`${control} rounded-[9px] border border-border-strong text-fg hover:bg-surface-2`}>
            <ExternalLink aria-hidden="true" className="size-[14px] rtl:-scale-x-100" />
            {t('designer:skin.newTab', 'Open in a new tab')}
          </button>
        ) : shopUrl === null ? null : (
          <a href={shopUrl.url} target="_blank" rel="noopener" className={`${control} rounded-[9px] border border-border-strong text-fg hover:bg-surface-2`}>
            <ExternalLink aria-hidden="true" className="size-[14px] rtl:-scale-x-100" />
            {t('designer:skin.newTab', 'Open in a new tab')}
          </a>
        )}
      </div>
      {rules && mode?.kind === 'frame' ? (
        <p className="m-0 border-b border-border bg-surface-2 px-3 py-1.5 text-[12.5px] text-fg-muted">
          {t('designer:skin.rulesNote', 'This is a rules screen: your skin draws only {slots} here.', { slots: (state?.rulesSlots ?? []).join(', ') })}
        </p>
      ) : null}
      {copying && mode?.kind === 'frame' ? (
        copyFailed === null ? (
          <p role="status" className="m-0 border-b border-border bg-surface-2 px-3 py-1.5 text-[12.5px] text-fg-muted">
            {t('designer:skin.copyReading', 'Reading {name} off the shop: its colours and faces…', { name: lookName })}
          </p>
        ) : (
          <div role="alert" className="flex flex-wrap items-center gap-2 border-b border-border bg-surface-2 px-3 py-1.5 text-[12.5px]">
            <span className="min-w-0 flex-1 text-pretty text-danger">{copyFailed}</span>
            <button
              type="button"
              onClick={() => {
                if (copy.current !== null) copy.current.asked = false;
                setCopyFailed(null);
                setLoads((n) => n + 1);
              }}
              className="rounded-[8px] border border-border-strong bg-surface px-2.5 py-1 text-[12px] font-bold text-fg hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-accent"
            >
              {t('designer:skin.copyAgain', 'Try again')}
            </button>
          </div>
        )
      ) : copying && mode?.kind === 'shop' ? (
        <p role="status" className="m-0 border-b border-border bg-surface-2 px-3 py-1.5 text-[12.5px] text-fg-muted">
          {t('designer:skin.copyNoFrame', 'A built-in look is read in the Designer’s own preview, and this server has no preview address: the skin stays a blank, on the app’s own look.')}
        </p>
      ) : null}
      {state?.publicApi === 'off' || state?.publicApi === 'unserved' ? <PublicApiOff state={state.publicApi} /> : null}
      <div className="flex min-h-0 flex-1 justify-center overflow-auto bg-bg p-3">
        {failed !== null ? (
          <p role="alert" className="m-auto max-w-[420px] text-pretty text-center text-[13px] text-fg-muted">
            {t('designer:skin.previewFailed', 'The shop could not be shown wearing the skin: {message}', { message: failed })}
          </p>
        ) : src !== null ? (
          <iframe
            ref={frame}
            key={`${String(loads)}`}
            title={t('designer:skin.preview', 'The shop wearing the skin')}
            src={src}
            onLoad={tell}
            className={`h-full rounded-[10px] border border-border bg-surface ${width === 'phone' ? 'w-[390px]' : 'w-full'}`}
          />
        ) : shopUrl === null ? (
          <p className="m-auto text-[13px] text-fg-muted">{t('designer:skin.staging', 'Putting the skin on the shop…')}</p>
        ) : shopUrl.framed ? (
          <iframe key={shopUrl.url} title={t('designer:skin.preview', 'The shop wearing the skin')} src={shopUrl.url} className={`h-full rounded-[10px] border border-border bg-surface ${width === 'phone' ? 'w-[390px]' : 'w-full'}`} />
        ) : (
          <div className="m-auto flex max-w-[420px] flex-col items-center gap-3 text-center">
            <p className="m-0 text-pretty text-[13px] text-fg-muted">{t('designer:skin.ownDomain', 'This shop has its own address, which can’t be shown inside the Designer. Open it in a tab: it wears the skin as it is now, for you alone.')}</p>
            <a href={shopUrl.url} target="_blank" rel="noopener" className="inline-flex h-[34px] items-center gap-1.5 rounded-[10px] bg-accent px-3 text-[13px] font-bold text-accent-fg focus-visible:outline-2 focus-visible:outline-accent">
              <ExternalLink aria-hidden="true" className="size-[15px] rtl:-scale-x-100" />
              {t('designer:skin.newTab', 'Open in a new tab')}
            </a>
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * The shop's pages read their products, prices and basket through the public API: with it off they answer "We
 * couldn't open the shop", and only the Designer can say why (every read is a 503 `PUBLIC_API_DISABLED`).
 */
function PublicApiOff({ state }: { state: 'off' | 'unserved' }) {
  return (
    <div role="status" className="flex flex-col gap-1 border-b border-border bg-surface-2 px-3 py-2 text-[12.5px]">
      <p className="m-0 font-semibold text-fg">
        {state === 'off'
          ? t('designer:skin.apiOffTitle', 'The shop can’t read its products here: its public API is off.')
          : t('designer:skin.apiUnservedTitle', 'The shop can’t read its products here: this server doesn’t serve its public API.')}
      </p>
      <p className="m-0 text-pretty text-fg-muted">
        {state === 'off'
          ? t('designer:skin.apiOffBody', 'The shop’s pages read their products, prices and basket through the public API. Turn on “Serve the public API” on Studio’s Public API page, then reload the preview.')
          : t('designer:skin.apiUnservedBody', 'Set ADMINIUM_PUBLIC_API_ORIGINS (for example to self) and restart the server, then reload the preview.')}
      </p>
      {state === 'off' ? (
        <a href="/studio/public-api" target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 self-start text-[12.5px] font-bold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">
          <ExternalLink aria-hidden="true" className="size-[13px] rtl:-scale-x-100" />
          {t('designer:skin.apiOffOpen', 'Open the Public API page')}
        </a>
      ) : null}
    </div>
  );
}

function SkinPanel({ state, rendered, catalog, onCatalog, onFix, session }: { state: SkinState; rendered: SkinRendered | null; catalog: boolean; onCatalog: (on: boolean) => void; onFix: ((message: string) => void) | undefined; session: DesignerSession }) {
  const skin = state.skin ?? {};
  const drawn = new Set(Object.keys(skin.slots ?? {}));
  const findings = state.review?.findings ?? [];
  const order = { 'must-fix': 0, 'should-fix': 1, note: 2 } as Record<string, number>;
  const sorted = [...findings].sort((a, b) => (order[a.level] ?? 3) - (order[b.level] ?? 3));
  const must = findings.filter((finding) => finding.level === 'must-fix').length;
  return (
    <>
      <header className="flex flex-col gap-0.5">
        <h2 className="m-0 text-[16px] font-bold text-fg">{skin.name ?? session.title}</h2>
        <p className="m-0 text-[12.5px] text-fg-muted">{t('designer:skin.forApp', 'For {app}, skin contract {contract}', { app: state.app, contract: state.contract })}</p>
      </header>

      <LookCopyLosses session={session} />

      <PanelPart title={t('designer:skin.colours', 'Colours')}>
        <SkinColours session={session} state={state} waiting={onFix === undefined} />
      </PanelPart>

      <PanelPart title={t('designer:skin.faces', 'Faces')}>
        {(skin.faces ?? []).length === 0 ? (
          <p className="m-0 text-[12.5px] text-fg-muted">{t('designer:skin.ownFaces', 'The app’s own faces.')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-[12.5px] text-fg">
            {[...new Set((skin.faces ?? []).map((face) => face.family))].map((family) => (
              <li key={family}>
                {family} <span className="text-fg-muted">· {(skin.faces ?? []).filter((face) => face.family === family).map((face) => `${face.weight ?? '400'}${face.style === 'italic' ? ' italic' : ''}`).join(', ')} · OFL</span>
              </li>
            ))}
          </ul>
        )}
      </PanelPart>

      <PanelPart title={t('designer:skin.languages', 'Languages')}>
        <p className="m-0 text-[12.5px] text-fg">{(state.review?.languages ?? []).join(', ') || t('designer:skin.noWords', 'No words of its own: the shop’s words show.')}</p>
        {(state.review?.incomplete ?? []).map((gap) => (
          <p key={gap.language} className="m-0 text-[12.5px] text-fg-muted">
            {t('designer:skin.missingWords', '{language} lacks {count, plural, one {# word} other {# words}}, so it doesn’t count yet.', { language: gap.language, count: gap.missing.length })}
          </p>
        ))}
      </PanelPart>

      <PanelPart title={t('designer:skin.parts', 'Parts of the shop')}>
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-[12.5px]">
          {state.slots.map((slot) => (
            <li key={slot} className="flex justify-between gap-2">
              <span className="font-mono text-fg">{slot}</span>
              <span className={drawn.has(slot) ? 'font-semibold text-fg' : 'text-fg-muted'}>{drawn.has(slot) ? t('designer:skin.drawn', 'Drawn by the skin') : t('designer:skin.shopsOwn', 'The shop’s own')}</span>
            </li>
          ))}
        </ul>
        <p className="m-0 text-[12px] text-fg-muted">{t('designer:skin.rulesLine', 'At checkout, the basket and the account pages only {slots} draw.', { slots: state.rulesSlots.join(', ') })}</p>
      </PanelPart>

      <PanelPart title={t('designer:skin.check', 'Check')}>
        <label className="flex items-center gap-2 text-[12.5px] font-semibold text-fg">
          <input type="checkbox" checked={catalog} onChange={(event) => onCatalog(event.target.checked)} className="size-[15px] accent-[var(--accent)]" />
          {t('designer:skin.forCatalog', 'For the catalog')}
        </label>
        <p role="status" className="m-0 text-[13px] font-semibold text-fg">
          {state.review === null
            ? t('designer:skin.noReview', 'Not checked: the app serves no skin contract here now.')
            : must === 0
              ? catalog
                ? t('designer:skin.readyCatalog', 'Nothing must be fixed for the catalog. Its own check reads the CSS after you submit.')
                : t('designer:skin.ready', 'Nothing must be fixed.')
              : t('designer:skin.mustFix', '{count, plural, one {# thing} other {# things}} must be fixed.', { count: must })}
        </p>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {sorted.slice(0, 30).map((finding, index) => (
            <FindingLine key={`${finding.code}-${String(index)}`} finding={finding} onFix={onFix} />
          ))}
        </ul>
        <h4 className="m-0 mt-1 text-[12px] font-bold text-fg">{t('designer:skin.lookCheck', 'In your browser')}</h4>
        {rendered === null ? (
          <p className="m-0 text-[12.5px] text-fg-muted">{t('designer:skin.lookNeedsPreview', 'The look check needs the preview open: it runs in your browser.')}</p>
        ) : rendered.mark !== state.mark ? (
          <p className="m-0 text-[12.5px] text-fg-muted">{t('designer:skin.lookEarlier', 'Reading the page again after the last change…')}</p>
        ) : rendered.findings.length === 0 ? (
          <p className="m-0 text-[12.5px] text-fg">{t('designer:skin.lookClear', 'Nothing to fix on {page}.', { page: rendered.path })}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {rendered.findings.slice(0, 20).map((finding, index) => (
              <FindingLine key={`r-${finding.code}-${String(index)}`} finding={{ ...finding, where: `${rendered.path} · ${finding.where}` }} onFix={onFix} />
            ))}
          </ul>
        )}
      </PanelPart>

      <SkinActions session={session} state={state} catalog={catalog} />
    </>
  );
}

/** A skin copied from one of the app's built-in looks: whose look it is, and what the copy could not take. */
function LookCopyLosses({ session }: { session: DesignerSession }) {
  const from = session.skin?.from;
  if (from?.kind !== 'built-in' || from.copied !== true) return null;
  const losses = from.losses ?? [];
  return (
    <PanelPart title={t('designer:skin.copyLosses', 'What the copy could not take')}>
      <p className="m-0 text-[12.5px] text-fg">{t('designer:skin.copyOf', 'A copy of {name} by {author}: its colours and faces.', { name: from.name ?? from.look ?? '', author: from.author ?? '' })}</p>
      {losses.length === 0 ? null : (
        <ul className="m-0 flex list-disc flex-col gap-1 ps-4 text-[12.5px] leading-[1.45] text-fg-muted">
          {losses.map((loss, index) => (
            <li key={`${String(index)}-${loss.slice(0, 24)}`}>{loss}</li>
          ))}
        </ul>
      )}
    </PanelPart>
  );
}

function FindingLine({ finding, onFix }: { finding: SkinFinding; onFix: ((message: string) => void) | undefined }) {
  const level = finding.level === 'must-fix' ? t('designer:skin.levelMust', 'Must fix') : finding.level === 'should-fix' ? t('designer:skin.levelShould', 'Should fix') : t('designer:skin.levelNote', 'To look at');
  return (
    <li className="flex flex-col gap-1 rounded-[10px] border border-border bg-surface-2 px-2.5 py-2">
      <span className={`text-[11.5px] font-bold uppercase tracking-[0.04em] ${finding.level === 'must-fix' ? 'text-danger' : 'text-fg-muted'}`}>{level}</span>
      <span className="text-[12.5px] leading-[1.45] text-fg">{finding.words}</span>
      <span className="font-mono text-[11px] text-fg-muted">{finding.where}</span>
      {onFix === undefined || finding.level === 'note' ? null : (
        <button
          type="button"
          onClick={() => onFix(t('designer:skin.fixMessage', 'Fix this in the skin: {words} ({where})', { words: finding.words, where: finding.where }))}
          className="self-start rounded-[8px] border border-border-strong bg-surface px-2.5 py-1 text-[12px] font-bold text-fg hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-accent"
        >
          {t('designer:skin.fixIt', 'Fix it')}
        </button>
      )}
    </li>
  );
}

function PanelPart({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="m-0 text-[12px] font-bold uppercase tracking-[0.05em] text-fg-muted">{title}</h3>
      {children}
    </section>
  );
}

/**
 * The preview origin's address for a typed shop path. The path is the person's
 * own text: it is URI-encoded, and anything that would leave the preview origin
 * (`//host`, a scheme) falls back to the shop's root.
 */
function framePage(origin: string, root: string, path: string): string {
  const base = `${origin}${root}`;
  try {
    const page = new URL(encodeURI(path.replace(/^\/+/, '')), base);
    return page.origin === origin ? page.href : base;
  } catch {
    return base;
  }
}
