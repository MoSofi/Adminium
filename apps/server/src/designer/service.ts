// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Adminium Designer, put together for one project folder.
 *
 * The server builds this once, in design mode, and hands it to the routes.
 * It owns the session files, the runner, and the end of every turn: the
 * engine's own check, build and apply, and the version that records what was
 * made. The model never applies anything itself; it writes files, and this
 * decides what becomes of them.
 */
import { withSessionLock, type Attachment, type Attachments } from './attachments.js';
import { PHONE_SIDE, hasPhoneCode } from '../project/apps/phone.js';
import { phoneNow } from '../project/apps/phone-build.js';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { MetaDb } from '@adminium/meta';
import type { SiteDocument, SitePrimitive } from '@adminium/site';

import type { AppInstallService, InstallActor, InstallHost } from '../apps/install-service.js';
import { AppError, ConflictError, NotFoundError, ValidationFailedError } from '../errors.js';
import type { AiConnections, ConnectionId } from '../llm/connections.js';
import { rebuildApps } from '../project/build.js';
import { appBuildDir } from '../project/apps/build-apps.js';
import { checkApp } from '../project/apps/check-app.js';
import { dashboardPageLine, designIssues } from '../project/apps/design-check.js';
import { builtInStylesDir, findDesignSkill, listDesignSkills, type DesignSkill } from '../project/apps/design-skills.js';
import { ICONS_PACKAGE, listedPackages } from './needs.js';
import { applyLook, cleanLook, DESIGN_CSS_START, isDirection, lookInUse, missingFonts, ownFontPatch, readLook, resolveLook, sideLookFiles, sidesWithScreens, type Look } from '../project/apps/look.js';
import { hasOwnBuild } from '../project/apps/own-build.js';
import type { ProjectApps } from '../project/apps/project-apps.js';
import { sideCallIssues, sideCallLines } from '../project/apps/side-calls.js';
import { outsidePictureLines, outsidePictures } from '../project/apps/side-pictures.js';
import { appKeyProblem, DEFAULT_LOOK, nameFromKey, scaffoldApp } from '../project/apps/scaffold-app.js';
import { appDir, APPS_DIR } from '../project/apps/read-app.js';
import { findProject } from '../project/locate.js';
import { personLog, type DesignerEvent, type DesignerEventBody, type EventLog } from './events.js';
import { appJsonProblem, groupFiles, hashOf, isAppJson, isLookFile, isText, listEditable, saveLabel, searchText, withLineEnds, FILES_SAVED_MAX, SEARCH_FILE_HITS_MAX, SEARCH_HITS_MAX, type FileGroup, type SearchHit, type SearchOptions } from './files.js';
import { createJail, JailError, MAX_WRITE_BYTES } from './jail.js';
import { APPLY_IDS_KEPT, emptyPictureRowCount, emptyPictureRows, picturesState, prepareFills, targetOf, writeFills, type Fill, type FillResult } from './pictures-apply.js';
import type { PictureDialog } from './picture-dialog.js';
import { UNSPLASH_HOST } from './pictures.js';
import { readSpots, SPOTS_FILE, spotScreens, spotsFileProblem, type SpotScreen } from './spots.js';
import { currentSnapshot, outsideChanges, pageTables, readApplied, withApproved, writeApplied } from './outside-check.js';
import { approvedAll, readHtmlPlan } from './html-import/plan.js';
import { HAND_EDITS_MAX, noCardRefusal } from './write-guard.js';
import { cleanSight, createSights, sightText } from './sight.js';
import { createDesignerRunner, type Actor, type BusyKind, type DesignerLimits, type DesignerRunner, type PipelineResult, type TurnHandle } from './runner.js';
import { patchSkinTokens } from './skin/edit.js';
import { createSkinJail } from './skin/jail.js';
import { copyingLook, lookOf as builtInLookOf, writeLookCopy, type LookCopy } from './skin/copy-look.js';
import { packSkin, skinAuthor, skinAware, skinPipeline, skinState, startSkin, type PackedSkinReply, type SkinStart, type SkinState } from './skin/session.js';
import { skinRenderedReports } from './skin/rendered.js';
import { writeBlankSite } from './site/blank.js';
import { readRemix, remixKey, remixKeyProblem, RemixRefused, writeRemix, type PreparedRemix, type RemixCard, type RemixDeps } from '../templates/remix.js';
import { isSiteSession, siteAware, type SiteStart } from './site/session.js';
import { checkSite } from './site/check.js';
import { siteFormEntry, siteTableFile, withFormEntry } from './site/form-entry.js';
import { siteRenderedReports, type SiteRenderedReport } from './site/rendered.js';
import { appFolderMark, mirrorSiteFiles, publishedRev, publishedStamp, publishWorkingSite, readWorkingSite, saveSite, selectedNote, siteEntryTables, siteOpsEvent, type SiteSaveRefusal } from './site/save.js';
import { publishedSite, sitesEnabled, workingFile } from '../sites/document.js';
import { createSessionStore, DESIGNER_TARGETS, type DesignerSession, type DesignerTarget, type SessionStore } from './session-store.js';
import type { DesignerTool } from './tool-types.js';
import type { Versions } from './versions.js';
import { anthropicEfforts, type RunEffort } from '@adminium/llm';
import { DESIGNER_MAX_OUTPUT_TOKENS, MENTIONS_WEB, WANTS_NO_SAMPLE_ROWS, WANTS_OWN_PICTURES, asksOnlyForPhoneApp } from './prompt.js';
import { refuseOwnCode } from '../trial/own-code.js';
import { isOperatorAiUsedUp } from '../llm/operator-ai.js';
import { customerFacingPath, enterScope, outsideReachRefusal, reachRefusal, recordApplied, releaseHold, SCOPE_LABEL, SCOPE_OFF_MESSAGE, scopedNow } from './operator-scope.js';
import { OffByOperatorError } from '../trial/refuse.js';
import { hasPublicScreens, needsOwnKeyTool } from './scope-gate.js';

export interface DesignerHost {
  /** The project folder. */
  root: string;
  /** This engine's version, which an app is checked and built against. */
  version: string;
  meta: MetaDb;
  connections: AiConnections;
  /** The server's folder apps, once they are put together (they are made after the routes). */
  projectApps: () => ProjectApps | null;
  service: AppInstallService;
  installHost: InstallHost;
  /** The person behind a turn, as the install service asks about them. */
  actorFor(by: Actor): InstallActor;
  publish(event: DesignerEvent & { sessionId: string }): void;
  limits(): Promise<DesignerLimits>;
  audit(action: string, actor: Actor | null, detail: Record<string, unknown>): Promise<void>;
  log: (message: string, error?: unknown) => void;
  /** What people attach to a message. */
  attachments?: Attachments;
  /** The most tokens a request to a session's model may carry. */
  windowOf?: (session: DesignerSession) => Promise<number>;
  /** The tools and what the model is told; given by the parts that build them. */
  tools?: (session: DesignerSession) => DesignerTool[];
  prompt?: (session: DesignerSession, messages: import('@adminium/llm').RunMessage[], opts?: import('./prompt.js').PromptOpts) => Promise<{ system: string; messages: import('@adminium/llm').RunMessage[] }>;
  /** Versions after each turn; absent in a harness that keeps none. */
  versions?: Versions | null;
  /** The sites this server lets pages load pictures from; absent in a harness with no policy. */
  pictureSites?: import('./tool-types.js').PictureSites;
  /** Where the built-in styles are; found beside the engine when left out. */
  stylesDir?: string | null;
  /** Asking the person for what a design needs, on one card. Absent in a harness that asks for nothing. */
  needs?: import('./ask-needs.js').NeedsAsker;
  /** How long a hand save, a style change or going back may hold the folder; the runner's own cap when left out. */
  holdCapMs?: number;
  /** For tests: called with a name as a hand save, a style change or going back reaches a step, so one can be held open or made to fail there. */
  seam?: (step: 'held' | 'write', detail?: string) => void | Promise<void>;
  /** Whether this Designer can look for pictures now (a source it may call). */
  findsPictures?: () => boolean;
  /** Take an app's sample rows out and add them again, as its files now have them (with pictures they did not have). */
  reseedSample?: (appKey: string) => Promise<void>;
  /** The picture dialog's searches and picks. Absent where the Designer looks for no pictures. */
  pictureDialog?: PictureDialog;
  /**
   * `ADMINIUM_AI_OPERATOR_SCOPE=dashboard`: a turn on the operator's AI connection builds dashboards only, held where
   * things take effect (`operator-scope.ts`). A turn on the person's own key is not held.
   */
  operatorScope?: boolean;
  /** The skin contract an app's served customer build speaks, or null: what a skin session is held to. Absent: no skin sessions. */
  skinContractOf?: (appKey: string) => Promise<import('@adminium/skin-kit').SkinContract | null>;
  /** The skins installed here a skin session can start from. */
  skinSources?: import('./skin/sources.js').SkinSources;
  /** Whether the shop's pages can read their data in a skin's preview: the public API on, off, or not served here. */
  publicApiState?: () => Promise<'on' | 'off' | 'unserved'>;
  /** The apps installed on this server (marketplace ones included), each once: a skin is made for one that takes one. */
  installedApps?: () => Promise<{ key: string; name: string }[]>;
  /** What strangers get may have changed (a site published): the operator's events look again. Absent: nobody is told. */
  publicChanged?: () => void;
  /**
   * Remixing a site template (`templates/remix.ts`): the catalog's templates, the keys either catalog lists, and the
   * add-ons' names. Absent: this Designer remixes nothing.
   */
  remix?: Omit<RemixDeps, 'root'>;
}

/** What a remix is started from: a template the catalog lists, by key and version. */
export interface RemixStartInput {
  template: { key: string; version: string };
  /** The model the site session starts with; the server's default when left out. */
  connectionId?: string | undefined;
  model?: string | undefined;
}

/** The person's answer to the Remix card. */
export type RemixAnswer =
  | { accept: false }
  | {
      accept: true;
      /** The remix's name and key; the card's when left out. */
      name?: string | undefined;
      appKey?: string | undefined;
      /** The add-ons of the card to install with it: the rest are only suggested. */
      addOns?: readonly string[] | undefined;
    };

/** What a remix the person said yes to became: its app, whether the server applied it, and why not. */
export interface RemixMade {
  session: DesignerSession;
  appKey: string;
  applied: boolean;
  problems: string[];
}

/** What the picture dialog draws: the app's spots and rows, where pictures may come from, and the mode. */
export type PicturesView = ReturnType<typeof picturesState> & {
  /** The sources this server can search, each with the minutes it is busy for. */
  sources: { name: string; busy: number | null }[];
  /** Whether a page may be let load pictures from Unsplash here: `closed` where the server cannot allow a site. */
  unsplash: 'ok' | 'closed';
  /** Which picture keys are kept, where the dialog may take one (the desktop app); `null` elsewhere. */
  keys: { Pexels: boolean; Unsplash: boolean; keeping: 'key-store' | 'plain'; pages: { Pexels: string; Unsplash: string } } | null;
  /** The session's version now: an Apply's Undo goes back from it. */
  version: number | null;
};

export interface PicturesApplied {
  results: FillResult[];
  version: { n: number; name: string } | null;
  applied: boolean;
  /** The version before this Apply: Undo goes back to it. */
  before: number | null;
}

export interface CreateSessionInput {
  /** An app already in the folder; absent to make a new one. */
  appKey?: string | undefined;
  /** What a new app is called. Its key is made from it. */
  name?: string | undefined;
  /** What the session is called until the app has a name: the first words of the request. Never the app's key. */
  title?: string | undefined;
  target: DesignerTarget;
  connectionId: string;
  model: string;
  /** How hard the model is asked to work; left out for its own default. */
  effort?: RunEffort | undefined;
  /** A style picked at the start: a design skill's key. */
  style?: string | undefined;
  /** A skin, not an app: `skin` says which app it is for and what it is called (`skin/session.ts`). */
  kind?: 'skin' | 'site' | undefined;
  skin?: SkinStart | undefined;
  /** A site (`site/session.ts`): a new one by its name, or a site app of the folder by its key. Only on a server that has sites. */
  site?: SiteStart | undefined;
}

export interface Designer {
  store: SessionStore;
  runner: DesignerRunner;
  createSession(input: CreateSessionInput, by: Actor): Promise<DesignerSession>;
  /** The engine's last word on a turn. Exposed for the tools that apply mid-turn. */
  pipeline(session: DesignerSession, handle: TurnHandle, opts?: { version?: boolean; askRemovals?: boolean; /** What the version is called after its number. */ label?: string }): Promise<PipelineResult>;
  /** The files of the session's app a person may read and save by hand, in groups; what has the folder now; the newest version. */
  listFiles(sessionId: string): Promise<{ groups: FileGroup[]; busy: BusyKind | null; version: number | null }>;
  /** One file of that list, as text, with the hash of its bytes. 404 for a path that is not on the list, whatever the reason. */
  readFile(sessionId: string, path: string): Promise<{ path: string; content: string; hash: string }>;
  /**
   * Every place some words are in the files of that list, as they are on disk: each file with its hash, so the page
   * knows which it holds another text for. `more`: there were more places than are named.
   */
  searchFiles(sessionId: string, query: string, opts: SearchOptions): Promise<{ files: { path: string; hash: string; hits: SearchHit[] }[]; more: boolean }>;
  /**
   * Save files by hand, all or none: each must be on the list and still be
   * what the person opened (`base`). Then the engine's check, build and apply,
   * and a version named for the files. No model is called.
   */
  saveFiles(sessionId: string, files: readonly SavedFile[], by: Actor): Promise<SaveResult>;
  /**
   * Begin a remix of a catalog template (`templates/remix.ts`): the catalog is asked now, the package reviewed here, and
   * a site session made that waits on the Remix card. Nothing of the site is written: the key it names is the one the
   * card suggests. 404 `SITES_OFF`, `NO_TEMPLATES`, `TEMPLATE_NOT_LISTED`; 422 `TEMPLATE_PACKAGE`, `TEMPLATE_REVIEW`.
   */
  startRemix(input: RemixStartInput, by: Actor): Promise<DesignerSession>;
  /** The Remix card of a session that waits on it. 409 `REMIX_ANSWERED` once it was answered. */
  remixCard(sessionId: string): Promise<RemixCard>;
  /**
   * The person's answer to the Remix card. No: the session goes, and nothing was ever written. Yes: the template is
   * asked of the catalog again (one withdrawn since is refused), written as the person's own app, applied (its sample
   * rows go in with no rule run about them), and the session works on it. 409 `KEY` for a key that can't be the
   * remix's, `REMIX_ANSWERED`; 422 `NAME`.
   */
  answerRemix(sessionId: string, answer: RemixAnswer, by: Actor): Promise<RemixMade | { declined: true }>;
  /** A site session's working copy, as the canvas opens it: the document and its revision, and the published copy's revision (null: never published). */
  siteDocument(sessionId: string): { rev: number; document: SiteDocument; published: { rev: number } | null };
  /** A site session's app, and the tables its site entries open, as its folder says them (applied or not). */
  siteEntries(sessionId: string): { appKey: string; entries: string[] };
  /**
   * The person's canvas saves a burst of the document's operations (`site/save.ts`): all or none, against the
   * revision it was made on. Written at once and saved as one version; nothing is checked, built or applied, since a
   * document change moves nothing of the manifest. 409 while a turn runs (one writer at a time).
   */
  saveSiteOps(sessionId: string, save: { baseRev: number; ops: readonly unknown[]; undo?: boolean | undefined }, by: Actor): Promise<SiteOpsResult>;
  /** What the canvas saw as it drew the working copy (`site/rendered.ts`): kept in memory, read by the next turn and `check_site`. */
  siteRendered(sessionId: string, report: Omit<SiteRenderedReport, 'at'>): void;
  /**
   * Publish the working copy at revision `rev`: what visitors get from then on (`site/.published/site.json`, written
   * whole through a file beside it). 409 `SITE_REV` when `rev` is not the working copy's; 422 `SITE_CHECK` with the
   * verdict while anything blocks it (`site/check.ts`), and nothing is written.
   */
  publishSite(sessionId: string, input: { rev: number }, by: Actor): Promise<{ published: { rev: number } }>;
  /**
   * The person's "Let the form write here": the forms entry a site's form writes through, for one table of the site's
   * app (`site/form-entry.ts`), written and applied as the person's own act. 422 when the table's columns don't make
   * one, or the app would not check with it (nothing is kept); 409 while anything else writes.
   */
  siteFormEntry(sessionId: string, input: { table: string; writable: readonly string[]; requires: readonly string[] }, by: Actor): Promise<{ applied: boolean; version: { n: number; name: string } | null }>;
  /**
   * What the site door serves for this session's site: the published copy where the app is served from (its build),
   * read as the door reads it, and when it was published (null for a copy published before that was kept). 404
   * `SITE_UNPUBLISHED` when there is none.
   */
  sitePublished(sessionId: string): Promise<{ rev: number; document: SiteDocument; at: string | null }>;
  /**
   * Put the folder back as version `n` was (0: before the session), and apply
   * it. With `record` that is a new version on top; without, it is "put
   * the files back" after a stopped turn.
   */
  restore(sessionId: string, n: number, opts: { record: boolean; by: Actor }): Promise<{ version: { n: number; name: string } | null; applied: boolean }>;
  /** The look of the app's own screens, when it has screens whose look can be changed here; else null. */
  lookOf(appKey: string): Look | null;
  /**
   * Whether the app still waits for its name: this session made it, nothing
   * of it is written or applied yet, and its key is still the first words of
   * the request.
   */
  needsName(session: DesignerSession): boolean;
  /**
   * Give a new app its name, and make its key from the name. Only while the
   * app is as bare as it was made: the folder is moved, and nothing that
   * names the key has been written yet.
   */
  nameApp(sessionId: string, name: string): Promise<{ key: string; name: string }>;
  /** After the app is next applied, its sample rows are added again: they were given pictures after they went in. */
  reseedAfterApply(appKey: string): void;
  /** What the preview saw of the app's screen (what is measurably broken on it, a picture of it). False when it is not a sight. */
  sawPage(sessionId: string, input: unknown): boolean;
  /** The styles a person can pick here: built in, and the project's own. */
  styles(): DesignSkill[];
  /** A look as the page is told it: the style, its name and where it is from; never the person's words. */
  publicLook(appKey: string): PublicLook | null;
  /**
   * "Change the style": write a style to every side, build, apply and save a
   * version. No model is called. Fonts the style names and the project lacks
   * are stood in for by the system's until the next message, which asks for them.
   */
  setLook(sessionId: string, look: { skill: string; accent?: string | undefined }, by: Actor): Promise<{ look: PublicLook; version: { n: number; name: string } | null; applied: boolean }>;
  /** What the picture dialog draws for a session's app: its spots, its tables' sample rows, the pictures already in it. */
  picturesOf(sessionId: string): PicturesView;
  /**
   * Fill spots and sample rows from the picture dialog, with no turn. The pictures are fetched first, outside the
   * hold; then each is checked against the version it was opened at, written whole, built, applied and saved as a
   * version. A repeat of one Apply (the same `id`) gets the first one's answer.
   */
  applyPictures(sessionId: string, input: { id: string; fills: readonly Fill[]; mode?: 'placeholders' | 'choose' }, by: Actor): Promise<PicturesApplied>;
  /** An Apply's Undo: back to the version before it, while the app is still at the version it saved. */
  undoPictures(sessionId: string, input: { from: number; to: number }, by: Actor): Promise<{ version: { n: number; name: string } | null; applied: boolean }>;
  /**
   * Build the folder's apps and apply them, with no turn behind it: what the
   * check, the build or the apply says is wrong with `key`, or nothing.
   */
  buildAndApply(key: string, signal?: AbortSignal): Promise<string[]>;
  /** Whether a session on this connection is held to the operator's dashboard scope (`operator-scope.ts`). */
  scopedConnection(connectionId: string): boolean;
  /**
   * What a skin can be made for here (`skin/`): each installed app whose served customer build speaks a skin
   * contract, the skins installed for it, and the skin sessions made for it.
   */
  skinApps(): Promise<SkinApp[]>;
  /** A skin session's skin: its files (for the preview's draft) and the kit's review of it. */
  skinState(sessionId: string, opts?: { catalog?: boolean }): Promise<SkinState>;
  /** Pack a skin session's skin: the shop's own package, or a catalog submission. */
  packSkin(sessionId: string, kind: 'private' | 'catalog', by: Actor): Promise<PackedSkinReply>;
  /** The person's own change to a skin's colours (the panel's editor): refused while a turn changes the skin. */
  setSkinTokens(sessionId: string, patches: { light?: Record<string, string> | undefined; dark?: Record<string, string> | undefined }, by: Actor): Promise<{ left: string[] }>;
  /**
   * A skin session still copying one of the app's built-in looks: the look and the contract its preview reads it
   * against (`skin/copy-look.ts`). Null once it is copied, or for any other skin.
   */
  skinLookCopy(sessionId: string): Promise<{ look: import('@adminium/skin-kit').BuiltInLook; contract: import('@adminium/skin-kit').SkinContract } | null>;
  /** Write the look's copy the person's preview read into the session's skin: refused while a turn changes the skin. */
  copySkinLook(sessionId: string, copy: LookCopy, by: Actor): Promise<{ losses: string[] }>;
  shutdown(): Promise<void>;
}

/** An app a skin can be made for, as the Designer lists it. */
export interface SkinApp {
  key: string;
  name: string;
  contract: string;
  installed: import('./skin/sources.js').InstalledSkin[];
  /** The app's built-in looks, as its contract lists them: a skin can start as a copy of one. */
  looks: { id: string; name: string; author: string }[];
  sessions: { id: string; title: string; folder: string; updatedAt: number }[];
}

/** A file as a hand save sends it: its path, its whole text, and the hash it had when the person opened it. */
export interface SavedFile {
  path: string;
  content: string;
  base: string;
}

export interface SaveResult {
  /** Whether the engine applied the app as it now is. When not, the files stay written and no version is made. */
  applied: boolean;
  version: { n: number; name: string } | null;
  /** Each saved file as it is on disk now. */
  files: { path: string; hash: string }[];
  /** Why it was not applied: the stage that said no, and its words. */
  problems?: { stage: 'check' | 'build' | 'apply'; lines: string[] };
}

/** The name a canvas burst's version takes after its number. */
export const SITE_BURST_LABEL = 'Changed on the canvas';

/** What a canvas burst answers: the document's revision now, the primitives as applied and their inverse, the version it made. */
export interface SiteOpsResult {
  rev: number;
  applied: SitePrimitive[];
  inverse: SitePrimitive[];
  version: { n: number; name: string } | null;
}

/** Words that ask, beyond doubt, for a screen of the app's own: a turn that ends with none is sent back. (A phone number is no screen.) */
export const ASKS_FOR_SCREENS =
  /\b(web ?site|web ?page|landing page|home ?page|public (page|site|form)|a (site|page) for|storefront|portal|booking page|order online|kiosk|staff (screen|side)|customers? (can|could|should|need to|must) (see|book|order|send|browse|view|track|reserve|request|sign up))\b/i;

export interface PublicLook {
  skill: string;
  title: string;
  origin: 'built-in' | 'project' | 'earlier';
  accent?: string;
  swatch?: { bg: string; text: string; accent: string };
  /** What a design does with the page's pictures: the mode the picture dialog's footer shows. */
  pictures?: 'placeholders' | 'choose';
}

export function emptyPictureColumns(root: string, appKey: string, manifest: unknown): { table: string; column: string }[] {
  const app = manifest as { kind?: string; publicAccess?: { table?: string; methods?: string[] }[]; requiredSchema?: { tables?: { ref: string; columns: { ref: string; type: string; semantic?: string }[] }[] } } | null;
  if (app === null || app.kind !== 'app') return [];
  let rows: Record<string, Record<string, unknown>[]> = {};
  try {
    const bundle = JSON.parse(readFileSync(join(root, APPS_DIR, appKey, 'seeds', 'sample.json'), 'utf8')) as { tables?: { ref: string; rows: Record<string, unknown>[] }[] };
    rows = Object.fromEntries((bundle.tables ?? []).map((table) => [table.ref, table.rows]));
  } catch {
    return [];
  }
  const read = new Set((app.publicAccess ?? []).filter((entry) => (entry.methods ?? []).includes('GET')).map((entry) => entry.table));
  return (app.requiredSchema?.tables ?? []).flatMap((table) =>
    !read.has(table.ref) || (rows[table.ref] ?? []).length === 0
      ? []
      : table.columns.filter((column) => column.type === 'text' && column.semantic === 'image' && (rows[table.ref] ?? []).every((row) => row[column.ref] === undefined || row[column.ref] === null)).map((column) => ({ table: table.ref, column: column.ref })),
  );
}

/** A key made from a name, free in this folder: `Repair desk` → `repair-desk`, then `-2`, `-3`. */
export function keyFromName(root: string, name: string): string {
  const base =
    name
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/^[^a-z]+/, '')
      .slice(0, 60) || 'my-app';
  const free = (key: string): boolean => appKeyProblem(key) === null && !existsSync(join(root, APPS_DIR, key));
  const first = appKeyProblem(base) === null ? base : `app-${base}`.slice(0, 60);
  if (free(first)) return first;
  for (let n = 2; n < 1000; n += 1) {
    if (free(`${first}-${String(n)}`)) return `${first}-${String(n)}`;
  }
  throw new ConflictError('No free key could be made for that name.', 'CONFLICT', { reason: 'NO_FREE_KEY' });
}

/**
 * The tables nobody can open: no dashboard page shows them, and no role is
 * granted them. A child table (lines, payments) is opened through its
 * parent's page, and an outbox is the engine's own, so neither is named.
 */
export function unopenedTables(manifest: unknown): string[] {
  const app = manifest as {
    requiredSchema?: { tables?: { ref: string; part?: string; columns: { type: string; references?: string }[] }[] };
    pages?: { bindings?: Record<string, string> }[];
    roles?: { permissions?: string[] }[];
    outbox?: { table?: string };
    publicAccess?: unknown[];
    frontends?: { side?: string; kind?: string }[];
  } | null;
  const tables = app?.requiredSchema?.tables ?? [];
  if (tables.length === 0) return [];
  const shown = new Set((app?.pages ?? []).flatMap((page) => Object.values(page.bindings ?? {})));
  const granted = new Set((app?.roles ?? []).flatMap((role) => role.permissions ?? []).flatMap((permission) => /^table:@([a-z0-9_]+):/.exec(permission)?.[1] ?? []));
  const out: string[] = [];
  for (const table of tables) {
    if (table.ref === app?.outbox?.table) continue;
    // A table that hangs off one that has a page is reached from there.
    const parentShown = table.columns.some((column) => column.type === 'fk' && column.references !== undefined && column.references !== table.ref && shown.has(column.references));
    if (!shown.has(table.ref) && !parentShown) out.push(`- The table "${table.ref}" has no dashboard page: nobody can open it.`);
    if (!granted.has(table.ref)) out.push(`- No role is granted the table "${table.ref}": staff cannot read it.`);
  }
  // Customers were given a way in, and no screen to come in by.
  // (A phone app is a way in too.)
  if ((app?.publicAccess ?? []).length > 0 && !(app?.frontends ?? []).some((side) => (side.side === 'customer' && side.kind !== 'none') || side.side === PHONE_SIDE)) {
    out.push('- Customers may reach the app’s data (access.json), and the app has no customer screen: if the person asked for a page their customers use, build the customer side.');
  }
  return out;
}

/** A column Adminium treats as a person's own by its name, and masks: the commonest ones, read as the engine reads them. */
const PERSONAL_COLUMN = /(^|_)(e_?mail|phone|mobile|telephone|tel)(_|$)/;

/**
 * A role that reads a table and not its personal columns. To that role an
 * email or a phone number reads as empty, and a board or a chart that shows
 * the column is refused outright: seen in the preview, which is shown as the
 * app's own role, as an error on the app's first page.
 */
export function unreadPersonalColumns(manifest: unknown): string[] {
  const app = manifest as { requiredSchema?: { tables?: { ref: string; columns: { ref: string }[] }[] }; roles?: { key?: string; name?: string; permissions?: string[] }[] } | null;
  const out: string[] = [];
  for (const table of app?.requiredSchema?.tables ?? []) {
    const personal = table.columns.map((column) => column.ref).filter((ref) => PERSONAL_COLUMN.test(ref));
    if (personal.length === 0) continue;
    for (const role of app?.roles ?? []) {
      const held = new Set(role.permissions ?? []);
      if (!held.has(`table:@${table.ref}:read`) || held.has(`table:@${table.ref}:read_pii`)) continue;
      out.push(
        `- The role "${role.key ?? role.name ?? ''}" reads the table "${table.ref}" and not its personal columns (${personal.join(', ')}): to that role they read as empty, and a board that shows one is refused. If these people work with them, add "table:@${table.ref}:read_pii" to the role in manifest/roles.json; if they should not see them, say so in a sentence.`,
      );
    }
  }
  return out;
}

/**
 * What customers read with nothing in it: a first preview that opens on an
 * empty list. Said only before the app's first version, since sample rows
 * are added once, at the first install.
 */
export function emptyFirstPreview(manifest: unknown, personWrote = ''): string[] {
  const app = manifest as { kind?: string; publicAccess?: { table?: string; methods?: string[] }[]; sampleData?: unknown } | null;
  if (app === null || app.kind !== 'app' || app.sampleData !== undefined) return [];
  // The person asked for no sample rows: an empty first page is then what they asked for, and nothing asks to fill it.
  if (WANTS_NO_SAMPLE_ROWS.test(personWrote)) return [];
  const read = [...new Set((app.publicAccess ?? []).filter((entry) => (entry.methods ?? []).includes('GET') && typeof entry.table === 'string').map((entry) => entry.table as string))];
  if (read.length === 0) return [];
  return [
    `- Customers read ${read.map((table) => `"${table}"`).join(', ')} and the app brings no sample rows, so their page opens empty: write manifest/sample.json ({ "sampleData": { "file": "seeds/sample.json" } }) and seeds/sample.json with 4 to 8 believable rows for ${read.length === 1 ? 'it' : 'each'}. If the person asked for no sample rows, in whatever words or language, write none and tell them the page is empty until they add rows.`,
  ];
}

/** The text of every source file under a side's `src/`, a few dozen at most. */
function sourcesOf(dir: string): string[] {
  const out: string[] = [];
  const walk = (folder: string): void => {
    if (!existsSync(folder) || out.length >= 60) return;
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
      const path = join(folder, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile() && /\.(tsx?|jsx?|mjs)$/.test(entry.name) && out.length < 60) out.push(readFileSync(path, 'utf8'));
    }
  };
  walk(dir);
  return out;
}

/**
 * A side whose screen is still a placeholder: a few lines that show nothing,
 * or the starter's own screen over tables this app does not have.
 */
export function placeholderScreens(root: string, appKey: string, tables: readonly string[] = []): string[] {
  const out: string[] = [];
  for (const side of ['staff', 'customer'] as const) {
    const file = join(root, APPS_DIR, appKey, side, 'src', 'App.tsx');
    if (!existsSync(file)) continue;
    const source = readFileSync(file, 'utf8');
    const starter = /const ITEMS = 'items'/.test(source) && !tables.includes('items');
    // The whole side is read: a screen may keep its calls in a file beside App.tsx.
    const all = sourcesOf(join(root, APPS_DIR, appKey, side, 'src')).join('\n');
    const calls = /\.(list|create|get|update|remove)\(|createPublicClient|fetch\(/.test(all);
    if (starter) out.push(`- apps/${appKey}/${side}/src/App.tsx is still the starter's screen, over tables this app does not have: write it for this app's tables.`);
    else if (!calls) out.push(`- apps/${appKey}/${side}/src/ shows nothing real yet (it reads no table): write the screen the person asked for.`);
    // A screen that left the starter's parts behind is the browser's default look: bare.
    if (/\ben\(\s*['"`]en-[A-Z]{2}\s*:/.test(all)) out.push(`- apps/${appKey}/${side}/src/ calls en('en-US: …'): en() takes the English text alone, so people see "en-US:" on the page. Take the tag out.`);
  }
  return out;
}

export function createDesigner(host: DesignerHost): Designer {
  const store = createSessionStore(host.root);
  /**
   * What the person wrote in a session: the first block of each turn's first message. Never the engine's own notes to
   * the model, which follow it as blocks of their own.
   */
  const personWrote = (sessionId: string): string => {
    const opened = new Set<number>();
    const wrote: string[] = [];
    for (const { turn, message } of store.messages(sessionId)) {
      if (opened.has(turn)) continue;
      opened.add(turn);
      const first = message.role === 'user' ? message.content[0] : undefined;
      if (first?.type === 'text') wrote.push(first.text);
    }
    return wrote.join(' ');
  };
  const project = (): { root: string; configFile: string } => {
    const found = findProject(host.root, {});
    if (found === null) throw new ConflictError('The project folder has no adminium.config file any more.', 'CONFLICT', { reason: 'NOT_A_PROJECT' });
    return found;
  };

  /** A copy of a published app keeps its authors' styles; an app with no side has nothing to restyle. */
  const lookOf = (appKey: string): Look | null => {
    if (hasOwnBuild(host.root, appKey)) return null;
    const themed = sidesWithScreens(host.root, appKey).filter((side) => existsSync(join(host.root, APPS_DIR, appKey, side, 'src', 'theme.css')));
    return themed.length === 0 ? null : lookInUse(host.root, appKey, DEFAULT_LOOK);
  };
  const stylesDir = host.stylesDir === undefined ? builtInStylesDir() : host.stylesDir;
  const places = { builtInDir: stylesDir };
  const publicLook = (appKey: string): PublicLook | null => {
    const look = lookOf(appKey);
    if (look === null) return null;
    const resolved = resolveLook(host.root, look, places);
    const theme = resolved.theme;
    return {
      skill: look.skill,
      title: resolved.title,
      // A look kept before styles is drawn with its own old values: it is none of the list's.
      origin: look.direction !== undefined ? 'earlier' : (resolved.skill?.origin ?? 'project'),
      ...(look.accent === undefined ? {} : { accent: look.accent }),
      ...(theme === null ? {} : { swatch: { bg: theme.light.bg, text: theme.light.text, accent: theme.light.accent } }),
      pictures: look.pictures ?? 'placeholders',
    };
  };

  /**
   * A session's title follows the name its app was given, while the title is
   * still the one made from the first words of the request and the session
   * made the app. A person who renamed the session keeps their name.
   */
  const followName = (session: DesignerSession): void => {
    if (!session.createdApp || session.titled === true) return;
    const manifest = checkApp(host.root, session.appKey, { version: host.version }).manifest;
    const name = manifest !== null && typeof manifest.name === 'string' ? manifest.name.trim() : '';
    if (name !== '' && name !== session.title && name.length <= 80) store.update(session.id, { title: name });
  };

  /**
   * A session on the operator's AI under its dashboard scope: its turns, and the person's own actions in it, are held to
   * it. Never a site session: the AI the server includes may build simple sites, which carry no code (`site/session.ts`).
   */
  const scopedSession = (session: Pick<DesignerSession, 'connectionId' | 'kind'>): boolean => host.operatorScope === true && !isSiteSession(session) && host.connections.isOperator(session.connectionId);
  /** The person's own action in such a session, refused as the scope refuses it in a turn. */
  const refuseScoped = (): never => {
    throw new OffByOperatorError('customerScreensOnOperatorAi', 'operator-ai-scope', SCOPE_OFF_MESSAGE);
  };

  /**
   * A site session: a new site written blank under a key made from its name, or a site app the folder holds already.
   * Only where the host turned sites on. Not held to the operator's dashboard scope; a new site is the person's own
   * start, so what it reaches is kept as an apply keeps it.
   */
  async function startSite(start: SiteStart | undefined, connectionId: string, input: CreateSessionInput, by: Actor): Promise<DesignerSession> {
    const name = (start?.name ?? '').trim();
    const given = start?.appKey;
    if ((given === undefined) === (name === '')) throw new ValidationFailedError('A site session says either the new site’s name or the site it works on.', { reason: 'SITE' });
    let appKey: string;
    let title: string;
    if (given !== undefined) {
      if (appKeyProblem(given) !== null || !existsSync(join(host.root, APPS_DIR, given))) throw new NotFoundError(`There is no app "${given}" in this project.`, { appKey: given });
      if (!existsSync(workingFile(join(host.root, APPS_DIR, given)))) throw new ConflictError(`apps/${given} has no site.`, 'CONFLICT', { reason: 'NOT_A_SITE' });
      appKey = given;
      const manifest = checkApp(host.root, appKey, { version: host.version }).manifest;
      title = manifest?.name ?? nameFromKey(appKey);
    } else {
      if (name.length > 80) throw new ValidationFailedError('A site’s name is at most 80 characters.', { reason: 'NAME' });
      appKey = keyFromName(host.root, name);
      writeBlankSite(host.root, { key: appKey, name, version: host.version });
      // The person's own start: what the new site reaches is what a turn on the operator's AI may keep reaching.
      recordApplied(host.root, appKey);
      title = name;
    }
    const session = store.create({
      kind: 'site',
      site: { appKey },
      appKey,
      title: title.slice(0, 80),
      named: true,
      target: 'web',
      connectionId,
      model: input.model,
      ...(input.effort === undefined ? {} : { effort: input.effort }),
      createdApp: given === undefined,
    });
    // What the folder held as the session began: "put the files back" in its first turn returns to the blank site.
    await host.versions?.snapshot(session).catch((error: unknown) => {
      host.log('could not record the folder before a Designer session', error);
    });
    await host.audit('designer.session.created', by, { sessionId: session.id, appKey, kind: 'site', createdApp: given === undefined });
    return session;
  }

  /** Build the folder's apps and apply them, with no turn behind it: what is wrong with `key`, or nothing. */
  async function buildAndApply(key: string, signal?: AbortSignal): Promise<string[]> {
    const built = await rebuildApps(project(), { version: host.version, dev: true, ...(signal === undefined ? {} : { signal }) });
    const app = built.apps.find((candidate) => candidate.key === key);
    if (app === undefined) return [`apps/${key} was not built.`];
    if ((app.problems ?? []).length > 0) return app.problems ?? [];
    const apps = host.projectApps();
    if (apps === null) return ['This server runs no project apps.'];
    const result = (await apps.reconcile()).find((candidate) => candidate.key === key);
    const applied = result !== undefined && (result.state === 'installed' || result.state === 'applied' || result.state === 'unchanged');
    return applied ? [] : [`It was not applied${result?.stage === undefined ? '' : ` (${result.stage})`}: ${result?.message ?? 'the server did not say why.'}`];
  }

  /** Remixes waiting on their card, by session: what the person was shown, read again only after a restart. */
  const asking = new Map<string, PreparedRemix>();
  const remixDeps = (): RemixDeps => {
    if (host.remix === undefined) throw new NotFoundError('This Designer remixes no templates.', { reason: 'NO_TEMPLATES' });
    return { root: host.root, ...host.remix };
  };
  /** The keys remixes waiting on their card suggest: another remix suggests none of them. */
  const askedKeys = (): Set<string> => new Set([...asking.keys()].flatMap((id) => (store.read(id).site?.remix?.state === 'asking' ? [store.read(id).appKey] : [])));
  /** A remix the template or its package refused, as the page acts on it. */
  function remixRefusal(error: unknown): unknown {
    if (!(error instanceof RemixRefused)) return error;
    switch (error.reason) {
      case 'NO_CATALOG':
        return new NotFoundError(error.message, { reason: 'NO_TEMPLATES' });
      case 'NOT_LISTED':
        return new NotFoundError(error.message, { reason: 'TEMPLATE_NOT_LISTED' });
      case 'CATALOG_OFF':
        return new NotFoundError(error.message, { reason: 'TEMPLATES_OFF' });
      case 'NEWER':
        return new ConflictError(error.message, 'CONFLICT', { reason: 'REQUIRES_NEWER_ADMINIUM' });
      case 'UNREACHABLE':
        return new AppError(502, 'CATALOG_UNREACHABLE', error.message, { reason: 'CATALOG_UNREACHABLE' });
      case 'REVIEW':
        return new ValidationFailedError(error.message, { reason: 'TEMPLATE_REVIEW', findings: error.findings.map((finding) => ({ code: finding.code, where: finding.where, words: finding.words })) });
      case 'KEY':
        return new ConflictError(error.message, 'CONFLICT', { reason: 'KEY' });
      case 'NAME':
        return new ValidationFailedError(error.message, { reason: 'NAME' });
      case 'WRITE':
        return new ConflictError(error.message, 'CONFLICT', { reason: 'REMIX_WRITE' });
      default:
        return new ValidationFailedError(error.message, { reason: 'TEMPLATE_PACKAGE' });
    }
  }
  async function readRemixFor(template: { key: string; version: string }, sessionId: string | null): Promise<PreparedRemix> {
    const taken = askedKeys();
    if (sessionId !== null) taken.delete(store.read(sessionId).appKey);
    try {
      return await readRemix({ kind: 'catalog', key: template.key, version: template.version }, remixDeps(), taken);
    } catch (error) {
      throw remixRefusal(error);
    }
  }
  /** A session waiting on its Remix card; 409 once it was answered. */
  function askingSession(sessionId: string): DesignerSession & { site: { remix: { key: string; version: string } } } {
    const session = siteSession(sessionId);
    const remix = session.site?.remix;
    if (remix === undefined || remix.state !== 'asking') throw new ConflictError('This remix was already answered.', 'CONFLICT', { reason: 'REMIX_ANSWERED' });
    return session as DesignerSession & { site: { remix: { key: string; version: string } } };
  }

  async function startRemix(input: RemixStartInput, by: Actor): Promise<DesignerSession> {
    if (!sitesEnabled()) throw new NotFoundError('This server does not make sites.', { reason: 'SITES_OFF' });
    remixDeps();
    // The session is a site's like any other: on the model the person chose, else the server's own.
    let connectionId = input.connectionId ?? '';
    let model = input.model ?? '';
    if (connectionId === '' || model === '') {
      const chosen = await host.connections.default().catch(() => null);
      connectionId = chosen?.connection.id ?? '';
      model = chosen?.model ?? '';
    } else if ((await host.connections.find(connectionId)) === null) throw new NotFoundError('There is no such model connection.', { connectionId });
    const prepared = await readRemixFor(input.template, null);
    const session = store.create({
      kind: 'site',
      site: { appKey: prepared.card.appKey, remix: { state: 'asking', key: prepared.from.key, version: prepared.from.version } },
      appKey: prepared.card.appKey,
      title: prepared.card.name.slice(0, 80),
      named: true,
      target: 'web',
      connectionId,
      model,
      createdApp: true,
    });
    asking.set(session.id, prepared);
    await host.audit('designer.remix.asked', by, { sessionId: session.id, template: prepared.from.key, version: prepared.from.version });
    return session;
  }

  async function answerRemix(sessionId: string, answer: RemixAnswer, by: Actor): Promise<RemixMade | { declined: true }> {
    const session = askingSession(sessionId);
    const { key, version } = session.site.remix;
    if (!answer.accept) {
      asking.delete(sessionId);
      store.remove(sessionId);
      await host.audit('designer.remix.declined', by, { sessionId, template: key, version });
      return { declined: true };
    }
    const deps = remixDeps();
    const name = (answer.name ?? '').trim();
    // The catalog is asked again now: a template withdrawn while the card was open is not remixed.
    const prepared = await readRemixFor({ key, version }, sessionId);
    const others = askedKeys();
    others.delete(session.appKey);
    // The key the card showed, unless it was taken since: then the next free one from the name.
    const appKey = answer.appKey ?? ((await remixKeyProblem(session.appKey, deps, others)) === null ? session.appKey : await remixKey(name === '' ? prepared.card.name : name, deps, others));
    if (answer.appKey !== undefined && others.has(answer.appKey)) throw new ConflictError(`Another remix waiting for its answer holds "${answer.appKey}": choose another key.`, 'CONFLICT', { reason: 'KEY' });
    const hold = runner.hold('start', sessionId);
    try {
      hold.announce();
      try {
        await writeRemix(prepared, { appKey, name: name === '' ? prepared.card.name : name, addOns: answer.addOns ?? [] }, deps);
      } catch (error) {
        throw remixRefusal(error);
      }
      asking.delete(sessionId);
      // The person's own start: what the remix reaches is what a turn on the operator's AI may keep reaching.
      recordApplied(host.root, appKey);
      const next = store.update(sessionId, { appKey, site: { appKey, remix: { state: 'done', key, version } }, title: (name === '' ? prepared.card.name : name).slice(0, 80) });
      const problems = await buildAndApply(appKey, hold.signal);
      if (problems.length === 0) appliedMarks.set(appKey, appFolderMark(host.root, appKey));
      // What the folder holds as the session begins: "put the files back" in its first turn returns to the remix.
      await host.versions?.snapshot(next).catch((error: unknown) => {
        host.log('could not record the folder after a remix', error);
      });
      await host.audit('designer.remix.made', by, { sessionId, appKey, template: key, version, reviewed: prepared.from.reviewed === true, addOns: [...(answer.addOns ?? [])], applied: problems.length === 0 });
      return { session: store.read(sessionId), appKey, applied: problems.length === 0, problems };
    } finally {
      hold.release();
    }
  }

  async function remixCard(sessionId: string): Promise<RemixCard> {
    const session = askingSession(sessionId);
    let prepared = asking.get(sessionId);
    if (prepared === undefined) {
      // Read again after a restart: what the catalog says now, under the key the session holds.
      prepared = await readRemixFor(session.site.remix, sessionId);
      asking.set(sessionId, prepared);
    }
    return { ...prepared.card, appKey: session.appKey };
  }

  /** Apps whose sample rows are to be added again once they are next applied. */
  const reseeds = new Set<string>();
  /** What the last install or apply of each app said about its pages. */
  const pageWarnings = new Map<string, string[]>();
  /** Public access the last apply left as it was: the screens are refused what the manifest grants until it is settled. */
  const accessWarnings = new Map<string, string[]>();
  /**
   * Apps whose last apply left public access waiting for a person's yes (a server with no config file to say it:
   * `project-apps.ts`, `accessBy: 'person'`). Nothing in the folder changes that, so it is not a problem to fix: the
   * model is told once to say where the person allows it.
   */
  const accessWaits = new Set<string>();
  const ACCESS_WAITS =
    '- The app’s customer screens can read and save nothing yet: nobody has allowed its public access, and only a person can, on the app’s own page in Adminium (Studio → Apps → this app → “Public access”), where the server lists what would open. ' +
    'Nothing in the app’s files changes this, so change nothing for it: tell the person, in a sentence, that this is where they allow it.';

  /** Each site app's folder as its last apply in this process left it, its document aside (`appFolderMark`). */
  const appliedMarks = new Map<string, string>();
  /**
   * Whether all that changed in a site's app since its last apply here is its document: the rest of its folder is as
   * that apply left it. Never before a first apply in this process (a new site's tables are made by one).
   */
  async function documentOnly(session: DesignerSession): Promise<boolean> {
    const mark = appliedMarks.get(session.appKey);
    return mark !== undefined && mark === appFolderMark(host.root, session.appKey);
  }

  async function pipeline(session: DesignerSession, handle: TurnHandle, opts: { version?: boolean; askRemovals?: boolean; label?: string; saved?: readonly string[] } = {}): Promise<PipelineResult> {
    const { events, turn } = handle;
    const key = session.appKey;
    // On the person's own key, what the operator's AI was refused is theirs to apply: the app's build is no longer held.
    if (!scopedSession(session)) releaseHold(host.root, key);

    // 1. The judge: the same check `adminium app check` runs.
    const check = checkApp(host.root, key, { version: host.version });
    const findings = check.findings.slice(0, 40).map((finding) => ({ file: finding.file, path: finding.path, message: finding.message, level: finding.level }));
    const errors = check.findings.filter((finding) => finding.level === 'error');
    events.emit(turn, { kind: 'check', ok: errors.length === 0, findings });
    if (errors.length > 0) return { ok: false, version: null };

    // A turn on the operator's AI that builds dashboards only: an app that now reaches more of the public than at its last
    // apply is neither built nor applied, whichever tool wrote it (the turn then ends with the card). The person's own
    // action in such a session, outside a turn, is held the same.
    if (reachRefusal(host.root, key) !== null || (scopedSession(session) && !scopedNow(host.root) && outsideReachRefusal(host.root, key) !== null)) {
      events.emit(turn, { kind: 'apply', ok: false, state: 'not-applied', stage: 'operator', message: SCOPE_LABEL });
      return { ok: false, version: null };
    }

    // A site whose only change is its document (its pages, words and theme, its faces): nothing of the manifest moved,
    // so nothing is built or applied. The build's preview copy is brought up to date, and the version is saved.
    if (isSiteSession(session) && (await documentOnly(session))) {
      mirrorSiteFiles(host.root, key);
      if (opts.version === false || host.versions == null) return { ok: true, version: null };
      const version = await host.versions.commit(session, opts.label);
      if (version !== null) {
        store.update(session.id, { version: version.n });
        events.emit(turn, { kind: 'version', n: version.n, name: version.name });
      }
      return { ok: true, version };
    }

    // In a turn: a picture the person placed is never taken off its screen without their word.
    if (opts.askRemovals !== false) {
      const kept = await keptSpots(session, handle);
      if (kept !== null) {
        events.emit(turn, { kind: 'apply', ok: false, state: 'not-applied', stage: 'pictures', message: kept });
        return { ok: false, version: null };
      }
    }
    // In a session that holds words from outside: what strangers could now do, asked before it goes live. Outside a turn
    // (a restore, a hand save, a style or a picture applied) nothing can be asked, so it is refused until it is answered.
    const outside = await outsideAllowed(session, handle, opts.askRemovals !== false, opts.saved);
    if (outside !== null) {
      events.emit(turn, { kind: 'apply', ok: false, state: 'not-applied', stage: 'access', message: outside });
      return { ok: false, version: null };
    }

    // Told to stop (Stop, a cap, a shutdown): nothing more is built or applied.
    if (handle.signal.aborted) return { ok: false, version: null };

    // 2. Built as `adminium build` builds it: the manifest put together, the screens bundled.
    const built = await rebuildApps(project(), { version: host.version, dev: true, signal: handle.signal });
    const app = built.apps.find((candidate) => candidate.key === key);
    const problems = app?.problems ?? (app === undefined ? [`apps/${key} was not built.`] : []);
    events.emit(turn, { kind: 'build', ok: problems.length === 0, problems: problems.slice(0, 20) });
    if (problems.length > 0) return { ok: false, version: null };

    if (handle.signal.aborted) return { ok: false, version: null };

    // 3. Applied by the server, as `adminium dev` applies a saved file.
    const apps = host.projectApps();
    if (apps === null) {
      events.emit(turn, { kind: 'apply', ok: false, state: 'not-applied', stage: 'server', message: 'This server runs no project apps.' });
      return { ok: false, version: null };
    }
    const results = await apps.reconcile();
    const result = results.find((candidate) => candidate.key === key);
    const applied = result !== undefined && (result.state === 'installed' || result.state === 'applied' || result.state === 'unchanged');
    events.emit(turn, {
      kind: 'apply',
      ok: applied,
      state: result?.state ?? 'not-applied',
      ...(result?.stage === undefined ? {} : { stage: result.stage }),
      ...(result?.message === undefined ? {} : { message: result.message }),
    });
    if (!applied) return { ok: false, version: null };

    // Sample rows that were given pictures after they went in: taken out and added again, now that the server has the files.
    if (reseeds.delete(key) && host.reseedSample !== undefined) {
      await host.reseedSample(key).catch((error: unknown) => {
        host.log('could not add an app’s sample rows again with their pictures', error);
      });
    }

    // What the manifest no longer declares, and holds data, waits for the person here.
    const waiting = opts.askRemovals === false ? null : await host.service.removals.pending(key);
    if (waiting !== null) {
      const answer = await handle.ask({ type: 'removal', appKey: key, changes: waiting.changes });
      if (answer.type === 'removal') {
        await host.service.answerRemoval(host.actorFor(handle.by), host.installHost, { key, accept: answer.accept });
      }
    }

    // What the app allows now is what the next apply in a session of outside words is compared with.
    writeApplied(host.root, key, currentSnapshot(host.root, key));
    // A site's folder as applied: a later change of its document alone needs no apply.
    if (isSiteSession(session)) appliedMarks.set(key, appFolderMark(host.root, key));
    // And what it reaches of the public, what a turn on the operator's AI may keep reaching.
    recordApplied(host.root, key);
    // An apply that changes nothing says nothing about its pages: what the last real one said still holds.
    if (result?.state === 'installed' || result?.state === 'applied') {
      pageWarnings.set(key, result.pageWarnings ?? []);
      accessWarnings.set(key, result.accessWarnings ?? []);
      if (result.accessWaits === true) accessWaits.add(key);
      else accessWaits.delete(key);
    }
    const kept = pageWarnings.get(key) ?? [];
    // What is served now, as a mark: the build's own, and more when applying it changed the server (a table made, a page
    // written), since open pages are then told to open again whatever the build was.
    const mark = `${app?.hash ?? ''}:${app?.sidesHash ?? ''}`;
    const warnings = { ...(kept.length === 0 ? {} : { warnings: kept }), built: result?.state === 'unchanged' ? mark : `${mark}:${result?.state ?? ''}@${String(Date.now())}` };
    followName(session);
    if (opts.version === false || host.versions == null) return { ok: true, version: null, ...warnings };
    const version = await host.versions.commit(session, opts.label);
    if (version !== null) {
      store.update(session.id, { version: version.n });
      events.emit(turn, { kind: 'version', n: version.n, name: version.name });
    }
    return { ok: true, version, ...warnings };
  }

  /**
   * A CSV the person attached to this turn's message whose rows nobody tried
   * to load: said once, so a model that shaped the table and stopped is sent
   * back for the half the person came for. A load that was asked and refused,
   * or that failed, is not said again.
   */
  /** The CSV files attached to this turn's message whose rows nobody tried to load. */
  const unloadedCsv = (session: DesignerSession): { messages: import('@adminium/llm').RunMessage[]; files: Attachment[] } => {
    if (host.attachments === undefined) return { messages: [], files: [] };
    const messages = store.messages(session.id).filter((entry) => entry.turn === session.turns).map((entry) => entry.message);
    const noted = messages.flatMap((message) => (message.role === 'user' ? message.content.flatMap((block) => (block.type === 'text' ? [...block.text.matchAll(/\(attachment (att_[0-9a-f]{20});/g)].map((match) => match[1] as string) : [])) : []));
    const tried = new Set(messages.flatMap((message) => message.content.flatMap((block) => (block.type === 'tool_call' && block.name === 'load_rows' && typeof block.input['attachment'] === 'string' ? [block.input['attachment']] : []))));
    const files = [...new Set(noted)].filter((id) => !tried.has(id)).flatMap((id) => {
      const entry = host.attachments?.find(session.id, id) ?? null;
      return entry === null || entry.kind !== 'csv' ? [] : [entry];
    });
    return { messages, files };
  };
  const unloadedFiles = (session: DesignerSession): string[] => {
    const { messages, files } = unloadedCsv(session);
    return files.map((entry) => {
      const first = `- The person attached "${entry.label}" (${String(entry.rows ?? 0)} rows) and its rows were not loaded: once the app is applied, call the tool load_rows with attachment ${entry.id} for the table the file belongs to (the person is asked first). If its rows belong in no table, say so in a sentence and finish.`;
      // Said among other things and passed over: said once more, alone in its words, since it is what the person attached the file for.
      const again = `- "${entry.label}" is still not loaded, and the person attached it to have its rows in the app. Call the tool load_rows now (not check_app, not apply_app): attachment ${entry.id}, the table, and which CSV column goes to which column. Or say in one sentence why its rows are not loaded.`;
      const toldFirst = messages.some((message) => message.role === 'user' && message.content.some((block) => block.type === 'text' && block.text.includes(first)));
      return toldFirst ? again : first;
    });
  };

  // What each session's preview last saw. Its picture is a file of the session, under a name of this server's.
  const sights = createSights();
  const SIGHT_FILE = /^the (staff|customer) page as it shows\.jpg$/;

  const skinContractOf = host.skinContractOf ?? (() => Promise.resolve(null));
  const runner = createDesignerRunner(skinAware(siteAware({
    store,
    // A session worked in while versions were off gets its folder recorded as it stands, before this turn touches it.
    beforeLaterTurn: async (session) => {
      const caught = (await host.versions?.catchUp(session)) ?? null;
      if (caught !== null) store.update(session.id, { version: caught.n });
    },
    sight: async (session, opts) => {
      // Nothing to look at: a copy of a published app is its authors', and a dashboard-only app has no screen of its own.
      if (hasOwnBuild(host.root, session.appKey) || sidesWithScreens(host.root, session.appKey).length === 0) return null;
      const sight = await sights.wait(session.id, opts.since, { signal: opts.signal });
      if (sight === null) return null;
      if (opts.again) return sight.stopped ? { text: sightText(sight, session.appKey, false, true) as string, side: sight.side, path: sight.path ?? '/' } : null;
      // The picture goes only to a model that reads pictures, as a file of this session: one at a time, the last one replaced.
      const reads = sight.picture !== null && host.attachments !== undefined && (await host.connections.readsImages(session.connectionId as ConnectionId, session.model).catch(() => null)) === true;
      let image: { ref: string; mediaType: string; name: string } | undefined;
      if (reads && sight.picture !== null && host.attachments !== undefined) {
        const files = host.attachments;
        const picture = sight.picture;
        // One writer of the session's files at a time: a site being judged writes them too.
        image = await withSessionLock(session.id, () => {
          // The last picture of the page gives way to this one: found by its name, so one kept before a restart goes too.
          for (const old of files.list(session.id)) if (SIGHT_FILE.test(old.label)) files.remove(session.id, old.id);
          try {
            const kept = files.add(session.id, { filename: `the ${sight.side} page as it shows.jpg`, bytes: picture });
            return { ref: kept.id, mediaType: kept.mediaType, name: kept.label };
          } catch {
            // The session holds as many files as it may: the measured lines go without the picture.
            return undefined;
          }
        });
      }
      // The pictures the person attached go with it again (the two newest): a page is held to the design only by a model that sees both at once.
      const designs =
        image === undefined || host.attachments === undefined
          ? []
          : host.attachments
              .list(session.id)
              // (A tall picture's parts are the picture again: the runner sends them in its place.)
              .filter((entry) => entry.kind === 'image' && entry.partOf === undefined && !SIGHT_FILE.test(entry.label))
              .slice(-2)
              .map((entry) => ({ ref: entry.id, mediaType: entry.mediaType, name: entry.label }));
      const text = sightText(sight, session.appKey, image !== undefined, false, designs.length > 0);
      return text === null ? null : { text, ...(image === undefined ? {} : { image }), ...(designs.length === 0 ? {} : { designs }), side: sight.side, path: sight.path ?? '/' };
    },
    runnerFor: async (session) => {
      // A Designer run is a build: on the operator's gateway it goes with the build key (`ADMINIUM_AI_BUILD_API_KEY`).
      const resolved = await host.connections.runner(session.connectionId as ConnectionId, session.model, { purpose: 'build' });
      // The level the person chose goes only to a model that takes it: one kept from another model would cost the whole request.
      const effort = session.effort !== undefined && resolved.provider === 'anthropic' && anthropicEfforts(session.model).includes(session.effort) ? session.effort : undefined;
      return { runner: resolved.runner, maxTokens: DESIGNER_MAX_OUTPUT_TOKENS, ...(effort === undefined ? {} : { effort }) };
    },
    ...(host.attachments === undefined ? {} : { attachments: host.attachments }),
    ...(host.windowOf === undefined ? {} : { windowOf: host.windowOf }),
    tools: (session) => host.tools?.(session) ?? [],
    // A node the person selected on a site's canvas: from the working copy, its words quoted (a template's fenced).
    selectedNote: (session, selected) => {
      if (!isSiteSession(session)) return { refused: 'not-a-site' };
      const read = readWorkingSite(host.root, session.appKey);
      const note = read.ok ? selectedNote(read.document, selected) : null;
      return note === null ? { refused: 'gone' } : { note };
    },
    prompt: async (session, messages, opts) => host.prompt?.(session, messages, opts) ?? { system: 'You are Adminium Designer.', messages },
    pipeline: (session, handle) => pipeline(session, handle),
    problems: (session) => [
      ...checkApp(host.root, session.appKey, { version: host.version })
        .findings.filter((finding) => finding.level === 'error')
        .map((finding) => `- ${finding.file} · ${finding.path} · ${finding.message}`),
      // A page the server wrote with nothing in it is as unfinished as an error.
      ...(pageWarnings.get(session.appKey) ?? []).map((warning) => `- ${warning} (the page was made empty: fix it or make it a "page-crud")`),
      ...(accessWarnings.get(session.appKey) ?? []).map((warning) => `- ${warning} The customer screen is refused what access.json now grants there: change the entry so the server takes it, or tell the person what is left for them.`),
      // A site with something that stops its Publish is unfinished too (the app's own errors are said above; the
      // release it asks for is not the model's to change).
      ...(isSiteSession(session)
        ? checkSite(host.root, session.appKey, { version: host.version })
            .blocking.filter((finding) => finding.code !== 'app' && finding.code !== 'release')
            .map((finding) => `- the site · ${finding.where} · ${finding.words}`)
        : []),
    ],
    advice: (session) => {
      const manifest = checkApp(host.root, session.appKey, { version: host.version }).manifest;
      const tables = manifest !== null && manifest.kind === 'app' ? (manifest.requiredSchema?.tables ?? []).map((table) => table.ref) : [];
      const waits = accessWaits.has(session.appKey) ? [ACCESS_WAITS] : [];
      // A copy of a published app is as its authors laid it out: its tables without pages and its screens are theirs.
      if (hasOwnBuild(host.root, session.appKey)) return waits;
      // A name of four words or more is the first words of the request, not a name: it is what customers read in the page's header.
      const named = manifest !== null && typeof manifest.name === 'string' ? manifest.name : '';
      const unnamed =
        session.createdApp && session.titled !== true && session.version === null && named === session.title && named.trim().split(/\s+/).length > 3
          ? [`- The app is still named after the request ("${named}"), and that is what its pages show as the business's name: set "name" in manifest/app.json to what the business would call it, two or three words.`]
          : [];
      // Asked for a website or a screen, and built tables and dashboard pages alone: the half the person came for is missing.
      const asked = store
        .messages(session.id)
        .filter((entry, index, all) => entry.message.role === 'user' && all.findIndex((other) => other.turn === entry.turn) === index)
        .flatMap((entry) => entry.message.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])))
        .join(' ');
      const noScreens =
        // (A phone app and nothing for a browser: the words are about the phone app. And an app that has a phone app has
        // screens of its own: it is told to add a page for a browser only when one is asked for by name.)
        session.target !== 'dashboard' && session.target !== 'mobile' && !asksOnlyForPhoneApp(asked) && !(hasPhoneCode(host.root, session.appKey) && !MENTIONS_WEB.test(asked)) && ASKS_FOR_SCREENS.test(asked) && sidesWithScreens(host.root, session.appKey).length === 0
          ? [
              `- The person asked for ${/\bwebsite|\bsite\b|public|customers?\b/i.test(asked) ? 'a page customers see' : 'screens of the app\'s own'}, and the app has none yet: call add_side (${/\bstaff\b/i.test(asked) && !/\bwebsite|public|customers?\b/i.test(asked) ? '"staff"' : '"customer"'}) and build it now. Do not ask whether to: it is what they asked for.`,
            ]
          : [];
      // The phone app as its files are now did not build: nobody sees it until it does.
      const phone = phoneNow(host.root, session.appKey);
      const phoneFailed = phone.state === 'failed' ? [`- ${phone.words.split('\n').slice(0, 12).join('\n  ')}\n  Fix it in apps/${session.appKey}/mobile/App.tsx or the file under mobile/src/ it names, then call build_sides.`] : [];
      return [
        ...waits,
        ...noScreens,
        ...phoneFailed,
        ...unloadedFiles(session),
        ...unopenedTables(manifest),
        ...unreadPersonalColumns(manifest),
        ...placeholderScreens(host.root, session.appKey, tables),
        // A call the page makes that Adminium refuses: the person would meet it as "That did not work".
        ...sideCallLines(sideCallIssues(host.root, session.appKey, manifest)),
        // A picture from a site this server does not let through: the person would meet it as an empty frame.
        ...(host.pictureSites === undefined ? [] : outsidePictureLines(outsidePictures(host.root, session.appKey), host.pictureSites.covers, host.pictureSites.closed() === null)),
        ...(session.version === null ? emptyFirstPreview(manifest, personWrote(session.id)) : []),
        ...unnamed,
      ];
    },
    // The design, held last: a class nothing styles, an emoji for an icon, no logo, no brief.
    design: async (session) => {
      // The person brings the pictures, or asked for no pictures: a page without one is then as asked.
      const ownPictures = WANTS_OWN_PICTURES.test(personWrote(session.id));
      const lines = (
        await designIssues(host.root, session.appKey, {
          builtInDir: stylesDir,
          fresh: session.createdApp && session.version === null,
          icons: listedPackages(host.root).has(ICONS_PACKAGE),
          asksForPictures: !ownPictures,
        })
      ).map((issue) => issue.line);
      // Asked for a look, and a dashboard page was written in this turn: those are Adminium's own.
      const all = store.messages(session.id);
      const turn = all.reduce((last, entry) => Math.max(last, entry.turn), 0);
      const mine = all.filter((entry) => entry.turn === turn);
      const request = (mine.find((entry) => entry.message.role === 'user')?.message.content ?? []).flatMap((block) => (block.type === 'text' ? [block.text] : [])).join(' ');
      const written = mine.flatMap((entry) =>
        entry.message.content.flatMap((block) => (block.type === 'tool_call' && (block.name === 'write_file' || block.name === 'edit_file') && typeof block.input['path'] === 'string' ? [block.input['path']] : [])),
      );
      const page = dashboardPageLine(request, written);
      return page === null ? lines : [...lines, page];
    },
    // Before the model is asked: a side made before styles gets the stylesheet of its own it lacks, and fonts a style
    // changed from the page still waits for are asked for, on one card.
    opening: async (session, handle) => {
      const key = session.appKey;
      // Where the person's pictures are as the turn begins: a turn that takes one off is asked about it.
      spotsAtStart.set(session.id, { turn: handle.turn, screens: spotScreens(host.root, key), answers: new Map() });
      if (hasOwnBuild(host.root, key)) return;
      const look = lookOf(key);
      if (look === null) return;
      for (const side of sidesWithScreens(host.root, key)) {
        const file = join(host.root, APPS_DIR, key, side, 'src', 'design.css');
        if (existsSync(join(host.root, APPS_DIR, key, side, 'src', 'theme.css')) && !existsSync(file)) writeFileSync(file, DESIGN_CSS_START);
      }
      if (host.needs === undefined || look.direction !== undefined) return;
      const wants = missingFonts(host.root, look, { ...places, key })
        .filter((font) => !(look.without ?? []).includes(font.family))
        .map((font) => ({ kind: 'font' as const, family: font.family, use: font.use }));
      if (wants.length > 0) await host.needs({ ask: handle.ask, signal: handle.signal, handle, session }, key, wants);
    },
    // The app's picture spots, as a turn that applied ends: the card that opens the dialog, or a line about what is still empty.
    afterApplied: (session, { turn, tools }) => {
      const key = session.appKey;
      if (hasOwnBuild(host.root, key)) return [];
      const empty = readSpots(host.root, key).filter((spot) => spot.file === null);
      const mode = readLook(host.root, key)?.pictures;
      if (tools.has('add_spots') && mode === 'choose') {
        const rows = emptyPictureRows(host.root, key, host.version);
        if (empty.length === 0 && rows === null) return [];
        return [{ kind: 'card', card: { id: `spots-${String(turn)}`, type: 'spots', spots: empty.map((spot) => ({ id: spot.id, label: spot.label, shape: spot.shape })), ...(rows === null ? {} : { rows }) } }];
      }
      // Counted as the Pictures button counts: the empty spots and the sample rows with no picture (a note of 6 under a
      // button saying 10 was seen on 2026-11-26).
      const toFill = empty.length + emptyPictureRowCount(host.root, key, host.version);
      if (toFill === 0) return [];
      // No choice was asked (no needs card was due): placeholders, said once with the turn that made them.
      return [{ kind: 'pictures-note', note: tools.has('add_spots') && mode === undefined ? 'placeholders' : 'still-empty', count: toFill }];
    },
    // What the person is told when the turn ends and a file they attached is still in no table: the model said nothing of it, so the Designer does.
    closing: (session) =>
      unloadedCsv(session).files.map(
        (entry) => `"${entry.label}" was not loaded: its rows are in no table yet. Ask for it again in a message of its own ("load ${entry.label} into …"), or use Import on the table's page in the dashboard.`,
      ),
    // On the operator's AI, under its dashboard scope: the turn is held to dashboards, and the person's request for anything
    // customer-facing is answered with the fixed card. The target is forced, whatever the session was made with.
    operatorScope: async (session) => {
      if (!scopedSession(session)) {
        releaseHold(host.root, session.appKey);
        return null;
      }
      if (session.target !== 'dashboard') store.update(session.id, { target: 'dashboard' });
      return { ...enterScope(host.root, session.appKey), tool: needsOwnKeyTool(host.root) };
    },
    operatorConnection: (session) => host.connections.isOperator(session.connectionId),
    limits: () => host.limits(),
    publish: (event) => {
      host.publish(event);
    },
    audit: (action, session, detail) => host.audit(action, null, { sessionId: session.id, appKey: session.appKey, ...detail }),
    auditCard: (sessionId, by, detail) => host.audit('designer.card.answered', by, { sessionId, ...detail }),
    log: host.log,
    ...(host.holdCapMs === undefined ? {} : { holdCapMs: host.holdCapMs }),
  }), { pipeline: (session, handle) => skinPipeline(host.root, session, handle, skinContractOf, { rendered: skinRenderedReports }) }));

  /** The turn a person's own action stands in for: no turn at all, its events marked so, and nobody to ask. */
  const outsideATurn = (session: DesignerSession, by: Actor, signal: AbortSignal, events: EventLog = personLog(runner.events(session.id))): TurnHandle => ({
    turn: session.turns,
    by,
    events,
    signal,
    ask: () => Promise.reject(new Error('nothing is asked outside a turn')),
  });
  /**
   * A session whose app's folder a person's own action works on: never a skin session, whose app is a marketplace
   * app's and is not in the folder (its skin is in `skins/`, and has actions of its own).
   */
  function appSession(sessionId: string): DesignerSession {
    const session = store.read(sessionId);
    if (session.kind === 'skin') throw new ConflictError('This is a skin’s session: its files are the skin’s, not an app’s.', 'CONFLICT', { reason: 'SKIN_SESSION' });
    return session;
  }
  /** A site session, on a server that has sites; 404 for one that has none, 409 for a session that is no site's. */
  function siteSession(sessionId: string): DesignerSession {
    if (!sitesEnabled()) throw new NotFoundError('This server has no sites.', { reason: 'SITES_OFF' });
    const session = store.read(sessionId);
    if (!isSiteSession(session)) throw new ConflictError('This session is not a site’s.', 'CONFLICT', { reason: 'NOT_A_SITE' });
    return session;
  }
  /**
   * A save the document refused, as the canvas acts on it: a stale revision, or an operation whose target is gone, is a
   * conflict naming the revision now (the canvas reloads); anything else is a bad save, with where and why.
   */
  function siteRefusal(refusal: SiteSaveRefusal): Error {
    const at = { ...(refusal.rev === null ? {} : { rev: refusal.rev }), ...(refusal.op === undefined ? {} : { op: refusal.op }) };
    if (refusal.code === 'rev') return new ConflictError('The site changed since you opened it. Reload it.', 'CONFLICT', { reason: 'SITE_REV', ...at });
    if (refusal.code === 'gone') return new ConflictError('A part this change names is not on the site any more. Reload it.', 'CONFLICT', { reason: 'SITE_GONE', message: refusal.message, ...at });
    if (refusal.code === 'missing') return new NotFoundError('This site has no document.', { reason: 'SITE_MISSING' });
    if (refusal.code === 'unreadable') return new ConflictError('The site’s document does not read.', 'CONFLICT', { reason: 'SITE_UNREADABLE', ...(refusal.problems === undefined ? {} : { problems: refusal.problems }) });
    return new ValidationFailedError(`This change was not saved: ${refusal.message}.`, { reason: 'SITE_OPS', code: refusal.code, message: refusal.message, ...at, ...(refusal.problems === undefined ? {} : { problems: refusal.problems }) });
  }
  const jailOf = (appKey: string) => createJail(host.root, appKey);
  const editable = (appKey: string) => listEditable(host.root, appKey, { look: lookOf(appKey) !== null });

  /** A new app, as bare as `createSession` made it: its two starting files and nothing the Designer wrote. */
  const stillBare = (appKey: string): boolean => {
    const dir = join(host.root, APPS_DIR, appKey);
    const walk = (folder: string, rel: string): string[] =>
      existsSync(folder) ? readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(folder, entry.name), `${rel}${entry.name}/`) : [`${rel}${entry.name}`])) : [];
    return walk(dir, '').every((file) => ['manifest/app.json', 'manifest/roles.json', 'README.md', 'tests/app.test.mjs', '.DS_Store'].includes(file));
  };
  const needsName = (session: DesignerSession): boolean => session.createdApp && session.named !== true && session.version === null && stillBare(session.appKey);

  async function restore(sessionId: string, n: number, opts: { record: boolean; by: Actor }): Promise<{ version: { n: number; name: string } | null; applied: boolean }> {
    const session = appSession(sessionId);
    // The folder is taken before anything is awaited: a turn, a save or a style change cannot begin under this.
    const hold = runner.hold('restore', session.id);
    try {
      if (host.versions == null || !(await host.versions.available())) {
        throw new ConflictError('Versions are off: git is not on this machine.', 'CONFLICT', { reason: 'VERSIONS_OFF' });
      }
      hold.announce();
      await host.seam?.('held', 'restore');
      const version = await host.versions.restore(session, n, { record: opts.record });
      // The files are a version's again: none of them is the person's own edit any more.
      store.update(session.id, { ...(version === null ? {} : { version: version.n }), ...((session.handEdits ?? []).length === 0 ? {} : { handEdits: [] }) });
      const handle = outsideATurn(store.read(session.id), opts.by, hold.signal);
      if (version !== null) handle.events.emit(session.turns, { kind: 'version', n: version.n, name: version.name });
      // Applied as a save is: a removal that would lose data waits in Studio, and in the next turn.
      const applied = await pipeline(store.read(session.id), handle, { version: false, askRemovals: false });
      await host.audit('designer.version.restored', opts.by, { sessionId, appKey: session.appKey, to: n, recorded: version?.n ?? null });
      return { version, applied: applied.ok };
    } finally {
      hold.release();
    }
  }

  /** Which screens drew each spot as the session's turn began, and what the person said of a filled one a turn took off: by session. */
  const spotsAtStart = new Map<string, { turn: number; screens: Map<string, SpotScreen[]>; answers: Map<string, boolean> }>();

  /**
   * A picture the person placed stays where they placed it: a filled spot that a turn took off every screen it was on,
   * or moved to another, is not applied silently. The person is asked, once a turn for each; "Keep it there" stops the
   * apply with what to put back. Null when nothing stands in the way.
   */
  async function keptSpots(session: DesignerSession, handle: TurnHandle): Promise<string | null> {
    const start = spotsAtStart.get(session.id);
    if (start === undefined || start.turn !== handle.turn) return null;
    const now = spotScreens(host.root, session.appKey);
    const lines: string[] = [];
    for (const spot of readSpots(host.root, session.appKey)) {
      const before = start.screens.get(spot.id) ?? [];
      if (spot.file === null || before.length === 0) continue;
      const after = now.get(spot.id) ?? [];
      if (after.some((one) => before.some((was) => was.file === one.file))) continue;
      const was = before[0] as SpotScreen;
      let keep = start.answers.get(spot.id);
      if (keep === undefined) {
        const answer = await handle.ask({ type: 'keep-spot', spot: spot.id, label: spot.label, screen: was.screen });
        keep = answer.type === 'keep-spot' && answer.accept;
        start.answers.set(spot.id, keep);
      }
      if (keep) lines.push(`The person wants their picture "${spot.label}" kept on ${was.screen}: put <Picture spot="${spot.id}" /> back in ${was.file} where it was, then apply_app again.`);
    }
    return lines.length === 0 ? null : lines.join('\n');
  }

  /** What the person said of each outside change, by session, for the turn they said it in. */
  const outsideAnswers = new Map<string, { turn: number; answers: Map<string, boolean> }>();

  /**
   * In a session that holds words from outside (an HTML site, a Figma frame), what the app would
   * newly let strangers do, or its pages reach, is asked before it goes live: once a turn for each.
   * Null when nothing stands in the way; else what the model is to take out.
   */
  /** Whether a session or its app holds words from outside: an HTML site or a Figma design attached, or an app built from a template. */
  const holdsOutsideWords = (session: DesignerSession): boolean => {
    const files = host.attachments?.list(session.id) ?? [];
    if (files.some((entry) => entry.kind === 'site' || entry.kind === 'html' || entry.kind === 'css' || entry.source === 'figma')) return true;
    return readHtmlPlan(host.root, session.appKey) !== null || (readLook(host.root, session.appKey)?.templateSides ?? []).length > 0;
  };

  /** Changes said in a line for the model: the first twelve, and how many more. */
  const changeLines = (changes: readonly { line: string }[]): string => `${changes.slice(0, 12).map((change) => change.line).join('; ')}${changes.length > 12 ? `; and ${String(changes.length - 12)} more` : ''}`;

  /**
   * In a session that holds words from outside (an HTML site, a Figma frame), what the app would
   * newly let strangers do, or its pages reach, is asked before it goes live: once a turn for each.
   * Outside a turn nothing can be asked, so a change not yet allowed keeps the app from being applied.
   * Null when nothing stands in the way; else what is to be taken out.
   */
  async function outsideAllowed(session: DesignerSession, handle: TurnHandle, canAsk: boolean, saved: readonly string[] = []): Promise<string | null> {
    if (!holdsOutsideWords(session)) return null;
    const key = session.appKey;
    // What the person approved on the template's plan is not asked again: only what goes beyond it.
    const plan = readHtmlPlan(host.root, key);
    const now = currentSnapshot(host.root, key);
    const changes = outsideChanges(host.root, key, withApproved(readApplied(host.root, key), now, plan === null ? undefined : approvedAll(plan), pageTables(host.root, key)), now);
    if (changes.length === 0) return null;
    let held = outsideAnswers.get(session.id);
    if (canAsk && (held === undefined || held.turn !== handle.turn)) {
      held = { turn: handle.turn, answers: new Map() };
      outsideAnswers.set(session.id, held);
    }
    const answers = held?.answers ?? new Map<string, boolean>();
    // A screen the person saved by hand that calls an outside address is theirs: their own save is their yes. (access.json and
    // roles.json are never saved by hand here: they need the Designer's card.)
    const theirs = (id: string): boolean => id.startsWith('call:') && saved.some((path) => path === id.slice(5) || path.endsWith(`/${id.slice(5)}`));
    const pending = changes.filter((change) => !(canAsk ? false : theirs(change.id)));
    const unasked = pending.filter((change) => !answers.has(change.id));
    if (unasked.length > 0) {
      if (!canAsk) return `Not applied: the app would let strangers do more than the person allowed (${changeLines(unasked)}). Nothing of it is live: the Designer asks about it in its next turn.`;
      // One answer for all of them: the card lists twelve and says how many more.
      const answer = await handle.ask({ type: 'access-change', changes: unasked.slice(0, 12).map((change) => change.view), ...(unasked.length > 12 ? { more: unasked.length - 12 } : {}), planned: plan !== null });
      const yes = answer.type === 'access-change' && answer.accept;
      for (const change of unasked) answers.set(change.id, yes);
    }
    const refused = pending.filter((change) => answers.get(change.id) === false);
    if (refused.length === 0) return null;
    return canAsk
      ? `The person did not allow this: ${changeLines(refused)}. Build without it (take it out of access.json, roles.json or the page's code), then apply_app again. Do not ask for it again in this turn.`
      : `Not applied: the person did not allow this, and it is still in the app's files: ${changeLines(refused)}. Ask the Designer to take it out.`;
  }

  /** Apply that is running or done, by session and the page's own id for it. */
  const appliedPictures = new Map<string, Map<string, Promise<PicturesApplied>>>();

  async function applyPicturesNow(session: DesignerSession, fills: readonly Fill[], by: Actor, mode?: 'placeholders' | 'choose'): Promise<PicturesApplied> {
    const key = session.appKey;
    if (hasOwnBuild(host.root, key)) throw new ConflictError('This app builds its own screens: its pictures are in its own files.', 'CONFLICT', { reason: 'OWN_BUILD' });
    // A session on the operator's AI builds dashboards: pictures on a customer side or the phone app are not placed from it.
    if (scopedSession(session) && hasPublicScreens(host.root, key)) refuseScoped();
    if (host.pictureDialog === undefined) throw new ConflictError('This Designer fills no picture spots.', 'CONFLICT', { reason: 'NO_PICTURES' });
    // While a turn runs, nothing is fetched for an Apply that would only wait: "Wait for the Designer to finish, then apply."
    const busy = runner.busy();
    if (busy !== null) throw new ConflictError('The app is being changed. Try again in a moment.', 'CONFLICT', { reason: busy.kind === 'turn' ? 'TURN_RUNNING' : 'DESIGNER_BUSY', busy: busy.kind });
    // 1. Every picture in hand first, outside the hold.
    const { ready, gone } = await prepareFills(fills, { root: host.root, key, sessionId: session.id, dialog: host.pictureDialog, ...(host.attachments === undefined ? {} : { attachments: host.attachments }) });
    // 2. Then the folder, and the writes in their order.
    const hold = runner.hold('pictures', session.id);
    try {
      hold.announce();
      await host.seam?.('held', 'pictures');
      const before = store.read(session.id).version;
      const written = await writeFills(ready, {
        root: host.root,
        key,
        version: host.version,
        by,
        ...(host.pictureSites === undefined ? {} : { pictureSites: host.pictureSites }),
        seam: (step, detail) => host.seam?.(step, detail),
      });
      const byTarget = new Map([...written.results, ...gone].map((result) => [result.target, result]));
      const results = fills.map((fill) => byTarget.get(targetOf(fill)) ?? { target: targetOf(fill), state: 'gone' as const });
      // The choice of the dialog's footer: kept with the look, and saved with these pictures.
      // An app made with no look kept goes by the one its sides are drawn with: keeping the choice writes it down.
      const look = mode === undefined ? null : lookInUse(host.root, key, DEFAULT_LOOK);
      const modeChanged = look !== null && look.direction === undefined && look.pictures !== mode;
      if (modeChanged && mode !== undefined) applyLook(host.root, key, { ...look, pictures: mode }, places);
      if (!results.some((result) => result.state === 'applied') && !modeChanged) return { results, version: null, applied: false, before };
      // A sample row took a new picture: the installed sample rows nobody changed are added again with it.
      if (written.rows) reseeds.add(key);
      const handle = outsideATurn(store.read(session.id), by, hold.signal);
      const verdict = await pipeline(store.read(session.id), handle, { askRemovals: false, label: written.names.length === 0 ? `Pictures: ${mode === 'choose' ? 'chosen after each design' : 'placeholders after each design'}` : `Pictures: ${written.names.join(', ')}` });
      if (written.names.length > 0) handle.events.emit(session.turns, { kind: 'pictures', names: written.names, version: verdict.version });
      // Unsplash is told once, after the write, and never again: a count is not worth a second call.
      for (const picture of written.chosen) void host.pictureDialog.chosen(picture);
      await host.audit('designer.pictures.applied', by, { sessionId: session.id, appKey: key, changed: written.names, version: verdict.version?.n ?? null, applied: verdict.ok });
      return { results, version: verdict.version, applied: verdict.ok, before };
    } finally {
      hold.release();
    }
  }

  return {
    store,
    runner,
    pipeline,
    needsName,
    async nameApp(sessionId, given) {
      const session = appSession(sessionId);
      const name = given.replace(/\s+/g, ' ').trim();
      if (name === '' || name.length > 40 || name.split(' ').length > 4) throw new ValidationFailedError('A name is one to four words, 40 characters at most: what the business would call it.', { reason: 'NAME' });
      if (!needsName(session)) throw new ConflictError('The app already has its name and its files: its key stays as it is.', 'CONFLICT', { reason: 'ALREADY_NAMED' });
      const from = join(host.root, APPS_DIR, session.appKey);
      // The folder is taken out of the way first, so the name it has now is free to be the name it keeps.
      const key = keyFromName(host.root, name) === `${session.appKey}-2` ? session.appKey : keyFromName(host.root, name);
      if (key !== session.appKey) {
        rmSync(from, { recursive: true, force: true });
        scaffoldApp({ root: host.root, key, name, sides: [], version: host.version, bare: true });
      } else {
        const file = join(from, 'manifest', 'app.json');
        const app = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
        writeFileSync(file, `${JSON.stringify({ ...app, name, navGroups: [{ key: 'main', label: { 'en-US': name }, order: 1 }] }, null, 2)}\n`);
      }
      const next = store.update(session.id, { appKey: key, named: true, ...(session.titled === true ? {} : { title: name }) });
      // What "put the files back" returns to is the app as it is named now.
      await host.versions?.snapshot(next).catch((error: unknown) => {
        host.log('could not record the folder after an app was named', error);
      });
      await host.audit('designer.app.named', null, { sessionId: session.id, appKey: key, was: session.appKey });
      return { key, name };
    },
    startRemix,
    remixCard,
    answerRemix,
    async createSession(input, by) {
      // Said before anything else: a server without sites has no such thing to start.
      if (input.kind === 'site' && !sitesEnabled()) throw new ValidationFailedError('This server does not make sites.', { reason: 'SITES_OFF' });
      if (!(DESIGNER_TARGETS as readonly string[]).includes(input.target)) {
        throw new ValidationFailedError('Choose what to build for: auto, dashboard or web.', { reason: 'TARGET' });
      }
      const connection = await host.connections.find(input.connectionId);
      if (connection === null) throw new NotFoundError('There is no such model connection.', { connectionId: input.connectionId });
      if (input.model.trim() === '') throw new ValidationFailedError('Choose a model.', { reason: 'MODEL' });
      // A model that cannot call tools cannot build: said before anything is made. The operator's AI used up is
      // said by the first turn, with its card: the session is made all the same.
      const verdict = await host.connections.canBuildWith(connection.id, input.model).catch((error: unknown) => {
        if (isOperatorAiUsedUp(error)) return { canBuild: true as const, reportsUsage: false };
        throw error;
      });
      if (!verdict.canBuild && verdict.reason === 'error') {
        throw new ConflictError(`The model could not be asked: ${verdict.message}`, 'CONFLICT', { reason: 'MODEL_UNREACHABLE', code: verdict.code });
      }
      if (!verdict.canBuild) {
        throw new ConflictError(`This model cannot build: ${verdict.message}`, 'CONFLICT', { reason: 'MODEL_CANNOT_BUILD', why: verdict.reason });
      }

      if (input.kind === 'skin') {
        if (input.skin === undefined) throw new ValidationFailedError('A skin session says which app the skin is for and what it is called.', { reason: 'SKIN' });
        // A skin is what customers see: never on the operator's AI held to dashboards.
        if (host.operatorScope === true && host.connections.isOperator(connection.id)) refuseScoped();
        const skin = await startSkin(host.root, input.skin, skinContractOf, by, host.skinSources);
        const session = store.create({
          kind: 'skin',
          skin,
          appKey: skin.app,
          title: input.skin.name.trim().slice(0, 80),
          named: true,
          target: 'web',
          connectionId: connection.id,
          model: input.model,
          ...(input.effort === undefined ? {} : { effort: input.effort }),
          createdApp: false,
        });
        await host.audit('designer.session.created', by, { sessionId: session.id, appKey: skin.app, kind: 'skin', skin: skin.folder });
        return session;
      }
      if (input.kind === 'site') return startSite(input.site, connection.id, input, by);
      let appKey = input.appKey;
      let createdApp = false;
      if (appKey === undefined) {
        // No name given: the Designer names the app in its first step, and the key is made from that name. Until then it is "new-app".
        const name = (input.name ?? '').trim() || 'New app';
        if (name.length > 80) throw new ValidationFailedError('An app’s name is at most 80 characters.', { reason: 'NAME' });
        appKey = keyFromName(host.root, name);
        // Bare: the model writes this app's own tables, with nothing of the starter's to clear away first.
        scaffoldApp({ root: host.root, key: appKey, name, sides: [], version: host.version, bare: true });
        createdApp = true;
      } else {
        const problem = appKeyProblem(appKey);
        if (problem !== null || !existsSync(join(host.root, APPS_DIR, appKey))) {
          throw new NotFoundError(`There is no app "${appKey}" in this project.`, { appKey });
        }
      }
      const session = store.create({
        appKey,
        title: input.name?.trim() || input.title?.trim() || nameFromKey(appKey),
        // A name the person gave is the app's name: the Designer is not asked for another.
        ...(createdApp && (input.name ?? '').trim() === '' ? {} : { named: true }),
        // The operator's AI under its dashboard scope builds dashboards: so says the session, whatever was asked.
        target: host.operatorScope === true && host.connections.isOperator(connection.id) ? 'dashboard' : input.target,
        connectionId: connection.id,
        model: input.model,
        ...(input.effort === undefined ? {} : { effort: input.effort }),
        createdApp,
        // A key that is no style here is left out: the Designer chooses, as if none was picked.
        ...(input.style !== undefined && findDesignSkill(host.root, stylesDir, input.style)?.problem === undefined && findDesignSkill(host.root, stylesDir, input.style) !== null ? { style: input.style } : {}),
      });
      // What the folder held before the session: "put the files back" in its first turn returns to it.
      await host.versions?.snapshot(session).catch((error: unknown) => {
        host.log('could not record the folder before a Designer session', error);
      });
      await host.audit('designer.session.created', by, { sessionId: session.id, appKey, createdApp });
      return session;
    },
    restore,
    async listFiles(sessionId) {
      // A skin session's files are drawn by its own panel.
      if (store.read(sessionId).kind === 'skin') return { groups: [], busy: runner.busy()?.kind ?? null, version: null };
      const session = appSession(sessionId);
      return { groups: groupFiles(await editable(session.appKey)), busy: runner.busy()?.kind ?? null, version: session.version };
    },
    async readFile(sessionId, path) {
      const session = appSession(sessionId);
      const listed = (await editable(session.appKey)).find((file) => file.path === path);
      // Not there and not allowed are one answer: the list is the only thing a path is held against.
      if (listed === undefined) throw new NotFoundError('That is not a file of this app that can be opened here.', { path: path.slice(0, 300) });
      if (!listed.text) throw new ValidationFailedError('This file is not text, so it cannot be opened here.', { reason: 'NOT_TEXT', path });
      const bytes = await readFile(jailOf(session.appKey).resolve(path, 'read'));
      if (!isText(bytes)) throw new ValidationFailedError('This file is not text, so it cannot be opened here.', { reason: 'NOT_TEXT', path });
      return { path, content: bytes.toString('utf8'), hash: await hashOf(bytes) };
    },
    async searchFiles(sessionId, query, opts) {
      const session = appSession(sessionId);
      const jail = jailOf(session.appKey);
      const files: { path: string; hash: string; hits: SearchHit[] }[] = [];
      let more = false;
      let left = SEARCH_HITS_MAX;
      for (const listed of await editable(session.appKey)) {
        if (!listed.text) continue;
        if (left <= 0) {
          more = true;
          break;
        }
        let bytes: Buffer;
        try {
          bytes = await readFile(jail.resolve(listed.path, 'read'));
        } catch {
          // Gone since the list was made: the next list says so.
          continue;
        }
        if (!isText(bytes)) continue;
        const found = searchText(bytes.toString('utf8'), query, opts, Math.min(left, SEARCH_FILE_HITS_MAX));
        if (found.more) more = true;
        if (found.hits.length === 0) continue;
        left -= found.hits.length;
        files.push({ path: listed.path, hash: await hashOf(bytes), hits: found.hits });
      }
      return { files, more };
    },
    async saveFiles(sessionId, files, by) {
      // A hand save is an upload of files: not while the operator keeps uploads to the Designer off (`trial/own-code.ts`).
      refuseOwnCode('designerUploads');
      const session = appSession(sessionId);
      const key = session.appKey;
      if (files.length === 0 || files.length > FILES_SAVED_MAX) throw new ValidationFailedError(`A save holds 1 to ${String(FILES_SAVED_MAX)} files.`, { reason: 'FILES' });
      if (new Set(files.map((file) => file.path)).size !== files.length) throw new ValidationFailedError('A save names each file once.', { reason: 'FILES' });
      // The folder is taken before anything is awaited: nothing else writes it until this is over, however it ends.
      const hold = runner.hold('save', session.id);
      try {
        // An app that still waits for its name is moved to another folder when it gets one: nothing is saved into it before.
        if (needsName(session)) throw new ConflictError('The app has no name yet. Send the Designer a message first.', 'CONFLICT', { reason: 'APP_UNNAMED' });

        // A session on the operator's AI builds dashboards: a customer side, the phone app or an HTML site is not saved from it.
        if (scopedSession(session) && files.some((file) => customerFacingPath(file.path))) refuseScoped();

        // 1. The list, made now: a path that is not on it is not saved, and neither is anything else of this save.
        const listed = new Map((await editable(key)).map((file) => [file.path, file]));
        const missing = files.find((file) => !listed.has(file.path));
        if (missing !== undefined) throw new NotFoundError('That is not a file of this app that can be saved here.', { path: missing.path.slice(0, 300) });
        const notText = files.find((file) => listed.get(file.path)?.text !== true);
        if (notText !== undefined) throw new ValidationFailedError('This file is not text, so it cannot be saved here.', { reason: 'NOT_TEXT', path: notText.path });

        // 2. Each file is still what the person opened.
        const changed = files.filter((file) => listed.get(file.path)?.hash !== file.base).map((file) => ({ path: file.path, hash: listed.get(file.path)?.hash ?? '' }));
        if (changed.length > 0) {
          throw new ConflictError('A file changed since you opened it.', 'CONFLICT', { reason: 'FILES_CHANGED', changed });
        }

        // 3. Each content is text a file may hold, and may be written with nobody asked.
        const jail = jailOf(key);
        const before = new Map<string, Buffer>();
        const next = new Map<string, string>();
        for (const file of files) {
          if (file.content.includes('\0')) throw new ValidationFailedError('A file is text, and this has a NUL in it.', { reason: 'NOT_TEXT', path: file.path });
          const old = await readFile(jail.resolve(file.path, 'read'));
          // Read again, so what is kept to write back is what is there now: a file that changed in between is refused as changed.
          if ((await hashOf(old)) !== file.base) throw new ConflictError('A file changed since you opened it.', 'CONFLICT', { reason: 'FILES_CHANGED', changed: [{ path: file.path, hash: await hashOf(old) }] });
          const content = withLineEnds(old.toString('utf8'), file.content);
          if (Buffer.byteLength(content, 'utf8') > MAX_WRITE_BYTES) throw new ValidationFailedError(`A file is at most ${String(MAX_WRITE_BYTES / 1024)} KB.`, { reason: 'TOO_LARGE', path: file.path });
          const refusal = noCardRefusal(host.root, key, file.path, content);
          if (refusal !== null) {
            throw new ValidationFailedError(
              refusal === 'build-command' ? 'An app’s own build command is not set here. Leave "build" out of app.json.' : 'This file is not changed by hand here.',
              { reason: 'NOT_ALLOWED', path: file.path, why: refusal },
            );
          }
          if (isAppJson(key, file.path)) {
            const problem = appJsonProblem(old.toString('utf8'), content);
            if (problem !== null) throw new ValidationFailedError(problem.message, { reason: 'APP_JSON', path: file.path, ...(problem.field === null ? {} : { field: problem.field }) });
          }
          // The picture spots, read as the server reads them: a spot that would not draw is said now, not at the build.
          if (file.path === `${APPS_DIR}/${key}/${SPOTS_FILE}`) {
            const problem = spotsFileProblem(host.root, key, content);
            if (problem !== null) throw new ValidationFailedError(problem, { reason: 'SPOTS', path: file.path, message: problem });
          }
          before.set(file.path, old);
          next.set(file.path, content);
        }

        // 4. A look is read, and its files worked out, before anything is written: one that cannot be applied refuses the whole save.
        const lookPath = files.find((file) => isLookFile(key, file.path))?.path;
        let look: Look | null = null;
        if (lookPath !== undefined) {
          const refuse = (message: string): never => {
            throw new ValidationFailedError(message, { reason: 'LOOK', path: lookPath, message });
          };
          let raw: unknown;
          try {
            raw = JSON.parse(next.get(lookPath) as string);
          } catch (error) {
            refuse(`This is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
          }
          if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) refuse('look.json holds one object.');
          const given = raw as Record<string, unknown>;
          if (typeof given['skill'] === 'string') {
            const skill = findDesignSkill(host.root, stylesDir, given['skill']);
            if (skill === null || skill.problem !== undefined) refuse(skill?.problem ?? `There is no style called "${given['skill'].slice(0, 40)}".`);
            else if (!skill.hasTheme) refuse('This style is words alone: ask for it in the chat, and the Designer applies it.');
          } else if (!isDirection(given['direction'])) {
            // A look kept before styles has a direction and no style: it is read as it always was.
            refuse('look.json names a style: "skill", with the key of one of the styles.');
          }
          look = cleanLook({ skill: given['skill'], direction: given['direction'], accent: given['accent'], words: given['words'], theme: given['theme'], without: given['without'], ownFonts: given['ownFonts'], pictures: given['pictures'], templateSides: given['templateSides'] });
          try {
            sideLookFiles(host.root, look, places);
          } catch (error) {
            refuse(`This look cannot be applied: ${error instanceof Error ? error.message : String(error)}`);
          }
        }

        // 5. The engine applies the whole folder, so the folder must hold this save and nothing half-done beside it.
        const paths = files.map((file) => file.path);
        const loose = ((await host.versions?.changed(session).catch(() => null)) ?? []).filter((path) => !paths.includes(path));
        if (loose.length > 0) {
          throw new ConflictError('The Designer’s last change was not finished. Ask it to finish, or put the files back.', 'CONFLICT', { reason: 'UNFINISHED_CHANGE' });
        }
        // Everything that could refuse this save has been asked: from here it writes, and the session's pages are told.
        hold.announce();
        await host.seam?.('held', 'save');

        // 6. Written, all or none: a write that fails puts back, byte for byte, what the earlier ones replaced.
        const styleBefore = lookPath === undefined ? null : (readLook(host.root, key)?.skill ?? null);
        const written: string[] = [];
        try {
          for (const path of paths) {
            await host.seam?.('write', path);
            jail.write(path, next.get(path) as string);
            written.push(path);
          }
          // 7. What the Designer is told next turn is kept before the look is applied: whatever comes after, it is on record.
          store.update(session.id, { handEdits: [...new Set([...(session.handEdits ?? []), ...paths])].slice(-HAND_EDITS_MAX) });
          if (look !== null) applyLook(host.root, key, look, places);
        } catch (error) {
          for (const path of written) {
            try {
              writeFileSync(jail.resolve(path, 'write'), before.get(path) as Buffer);
            } catch (failed) {
              host.log('a file could not be put back after a hand save failed', failed);
            }
          }
          store.update(session.id, { handEdits: session.handEdits ?? [] });
          if (error instanceof JailError) throw new ValidationFailedError(error.message, { reason: 'NOT_ALLOWED' });
          throw error;
        }

        // 8. Check, build, apply, and a version named for the files. What each stage says is kept for the reply.
        const said: DesignerEventBody[] = [];
        const log = personLog(runner.events(session.id));
        const handle = outsideATurn(store.read(session.id), by, hold.signal, {
          ...log,
          emit: (turn, body) => {
            said.push(body);
            return log.emit(turn, body);
          },
        });
        if (look !== null && look.skill !== styleBefore) {
          const resolved = resolveLook(host.root, look, places);
          const fonts = missingFonts(host.root, look, { ...places, key: session.appKey }).map((font) => font.family);
          handle.events.emit(session.turns, { kind: 'style', skill: look.skill, title: resolved.title, ...(fonts.length === 0 ? {} : { fonts }) });
        }
        const verdict = await pipeline(store.read(session.id), handle, { askRemovals: false, saved: paths, label: saveLabel(paths.map((path) => listed.get(path)?.label ?? path)) });
        const after = new Map((await editable(key)).map((file) => [file.path, file.hash]));
        const result: SaveResult = {
          applied: verdict.ok,
          version: verdict.version,
          files: paths.flatMap((path) => (after.has(path) ? [{ path, hash: after.get(path) as string }] : [])),
        };
        if (!verdict.ok) {
          const check = said.find((body): body is Extract<DesignerEventBody, { kind: 'check' }> => body.kind === 'check' && !body.ok);
          const build = said.find((body): body is Extract<DesignerEventBody, { kind: 'build' }> => body.kind === 'build' && !body.ok);
          const apply = said.find((body): body is Extract<DesignerEventBody, { kind: 'apply' }> => body.kind === 'apply' && !body.ok);
          result.problems = hold.signal.aborted
            ? { stage: 'build', lines: ['The save was stopped before it was applied: it took too long, or the server is stopping.'] }
            : check !== undefined
              ? { stage: 'check', lines: check.findings.filter((finding) => finding.level === 'error').slice(0, 12).map((finding) => `${finding.file} · ${finding.message}`) }
              : build !== undefined
                ? { stage: 'build', lines: build.problems.slice(0, 12) }
                : { stage: 'apply', lines: [apply?.message ?? apply?.stage ?? apply?.state ?? 'The server did not say why.'] };
        }
        await host.audit('designer.files.saved', by, { sessionId, appKey: key, files: paths, version: verdict.version?.n ?? null, applied: verdict.ok });
        return result;
      } finally {
        hold.release();
      }
    },
    siteDocument(sessionId) {
      const session = siteSession(sessionId);
      const read = readWorkingSite(host.root, session.appKey);
      if (!read.ok) throw siteRefusal(read);
      return { rev: read.document.rev, document: read.document, published: publishedRev(host.root, session.appKey) };
    },
    siteEntries(sessionId) {
      const session = siteSession(sessionId);
      return { appKey: session.appKey, entries: siteEntryTables(host.root, session.appKey) };
    },
    async saveSiteOps(sessionId, save, by) {
      const session = siteSession(sessionId);
      if (save.ops.length === 0) throw new ValidationFailedError('A save holds at least one operation.', { reason: 'SITE_OPS', code: 'save' });
      // One writer at a time: refused at once while a turn runs or anything else holds the folder. Never announced: a
      // burst is short, and the pages are told what it changed by the `site-ops` event.
      const hold = runner.hold('site', session.id);
      try {
        const saved = saveSite(host.root, session.appKey, { baseRev: save.baseRev, ops: save.ops }, { writer: 'person', ...(save.undo === true ? { undo: true } : {}) });
        if (!saved.ok) throw siteRefusal(saved);
        // One version per burst. A document change moves nothing of the manifest: no check, no build, no apply.
        const version =
          (await host.versions?.commit(store.read(session.id), SITE_BURST_LABEL).catch((error: unknown) => {
            host.log('could not record a version of a site change', error);
            return null;
          })) ?? null;
        if (version !== null) store.update(session.id, { version: version.n });
        personLog(runner.events(session.id)).emit(store.read(session.id).turns, siteOpsEvent(saved, { ai: false, version }));
        await host.audit('designer.site.saved', by, { sessionId, appKey: session.appKey, rev: saved.rev, ops: saved.applied.length, version: version?.n ?? null, undo: save.undo === true });
        return { rev: saved.rev, applied: saved.applied, inverse: saved.inverse, version };
      } finally {
        hold.release();
      }
    },
    siteRendered(sessionId, report) {
      const session = siteSession(sessionId);
      siteRenderedReports.put(session.id, { at: Date.now(), ...report });
    },
    async publishSite(sessionId, input, by) {
      const session = siteSession(sessionId);
      // One writer at a time: a turn or a save cannot change the working copy while it is checked and copied.
      const hold = runner.hold('site', session.id);
      try {
        const read = readWorkingSite(host.root, session.appKey);
        if (!read.ok) throw siteRefusal(read);
        const rev = read.document.rev;
        if (input.rev !== rev) throw new ConflictError('The site changed since you looked. Check it again before you publish.', 'CONFLICT', { reason: 'SITE_REV', rev });
        const verdict = checkSite(host.root, session.appKey, { version: host.version });
        if (verdict.rev !== rev) throw new ConflictError('The site changed since you looked. Check it again before you publish.', 'CONFLICT', { reason: 'SITE_REV', ...(verdict.rev === null ? {} : { rev: verdict.rev }) });
        if (verdict.blocking.length > 0) throw new ValidationFailedError('The site can’t be published yet: some things must be fixed first.', { reason: 'SITE_CHECK', rev, blocking: verdict.blocking, advice: verdict.advice });
        publishWorkingSite(host.root, session.appKey, { rev, at: new Date() });
        personLog(runner.events(session.id)).emit(store.read(session.id).turns, { kind: 'site-published', rev });
        await host.audit('designer.site.published', by, { sessionId, appKey: session.appKey, rev });
        host.publicChanged?.();
        return { published: { rev } };
      } finally {
        hold.release();
      }
    },
    async siteFormEntry(sessionId, input, by) {
      const session = siteSession(sessionId);
      const key = session.appKey;
      const table = siteTableFile(host.root, key, input.table);
      if (table === null) throw new NotFoundError('This site’s app has no such table.', { reason: 'SITE_TABLE', table: input.table });
      const made = siteFormEntry(table, input.writable, input.requires);
      if (!made.ok) throw new ValidationFailedError(made.problem, { reason: 'SITE_FORM_ENTRY' });
      const hold = runner.hold('site', session.id);
      try {
        hold.announce();
        const access = join(appDir(host.root, key), 'manifest', 'access.json');
        const was = existsSync(access) ? readFileSync(access) : null;
        const errorsOf = (): Set<string> => new Set(checkApp(host.root, key, { version: host.version }).findings.filter((finding) => finding.level === 'error').map((finding) => `${finding.file} · ${finding.path} · ${finding.message}`));
        const before = errorsOf();
        let current: unknown = null;
        try {
          current = was === null ? null : (JSON.parse(was.toString('utf8')) as unknown);
        } catch {
          throw new ConflictError('The app’s access file does not read: ask the Designer to check the app.', 'CONFLICT', { reason: 'SITE_ACCESS' });
        }
        writeFileSync(access, `${JSON.stringify(withFormEntry(current, made.entry), null, 2)}\n`);
        const added = [...errorsOf()].filter((error) => !before.has(error));
        if (added.length > 0) {
          if (was === null) rmSync(access, { force: true });
          else writeFileSync(access, was);
          throw new ValidationFailedError('The app would not check with this form’s entry: nothing was changed.', { reason: 'SITE_FORM_ENTRY', errors: added.slice(0, 12) });
        }
        const handle = outsideATurn(store.read(session.id), by, hold.signal);
        const verdict = await pipeline(store.read(session.id), handle, { askRemovals: false, label: `Form: writes into ${input.table}` });
        await host.audit('designer.site.form-entry', by, { sessionId, appKey: key, table: input.table, writable: made.entry['writable'], applied: verdict.ok, version: verdict.version?.n ?? null });
        return { applied: verdict.ok, version: verdict.version };
      } finally {
        hold.release();
      }
    },
    async sitePublished(sessionId) {
      const session = siteSession(sessionId);
      const document = await publishedSite(appBuildDir(host.root, session.appKey));
      if (document === null) throw new NotFoundError('This site is not published yet.', { reason: 'SITE_UNPUBLISHED' });
      return { rev: document.rev, document, at: publishedStamp(host.root, session.appKey, document.rev) };
    },
    lookOf,
    publicLook,
    reseedAfterApply: (appKey) => void reseeds.add(appKey),
    sawPage(sessionId, input) {
      const sight = cleanSight(input);
      if (sight === null) return false;
      sights.put(store.read(sessionId).id, sight);
      return true;
    },
    styles: () => listDesignSkills(host.root, stylesDir),
    async setLook(sessionId, input, by) {
      const session = appSession(sessionId);
      // The folder is taken before anything is awaited: a turn, a save or going back cannot begin under this.
      const hold = runner.hold('style', session.id);
      try {
        if (lookOf(session.appKey) === null) {
          throw new ConflictError('This app has no screens whose look can be changed here.', 'CONFLICT', { reason: 'NO_LOOK' });
        }
        const skill = findDesignSkill(host.root, stylesDir, input.skill);
        if (skill === null || skill.problem !== undefined) {
          throw new NotFoundError(skill?.problem ?? 'There is no such style.', { skill: input.skill });
        }
        // A style of words alone has no values to write: it is the Designer's to apply, in a turn.
        if (!skill.hasTheme) throw new ConflictError('This style is words alone: ask for it in the chat, and the Designer applies it.', 'CONFLICT', { reason: 'STYLE_NEEDS_A_TURN' });
        hold.announce();
        await host.seam?.('held', 'style');
        const before = readLook(host.root, session.appKey);
        // A font file of the person's own stays in use across a change of style.
        const look = cleanLook({ skill: skill.key, accent: input.accent, words: before?.words, without: before?.without, ownFonts: before?.ownFonts, theme: ownFontPatch(before), pictures: before?.pictures, templateSides: before?.templateSides });
        applyLook(host.root, session.appKey, look, places);
        const handle = outsideATurn(store.read(session.id), by, hold.signal);
        const fonts = missingFonts(host.root, look, { ...places, key: session.appKey }).map((font) => font.family);
        handle.events.emit(session.turns, { kind: 'style', skill: skill.key, title: skill.title, ...(fonts.length === 0 ? {} : { fonts }) });
        const applied = await pipeline(store.read(session.id), handle, { askRemovals: false });
        await host.audit('designer.look.changed', by, { sessionId, appKey: session.appKey, style: look.skill });
        return { look: publicLook(session.appKey) as PublicLook, version: applied.version, applied: applied.ok };
      } finally {
        hold.release();
      }
    },
    skinState: (sessionId, opts) => skinState(host.root, store.read(sessionId), skinContractOf, { ...opts, sources: host.skinSources, publicApi: host.publicApiState }),
    async setSkinTokens(sessionId, patches, by) {
      const session = store.read(sessionId);
      const target = session.skin;
      if (session.kind !== 'skin' || target === undefined) throw new ValidationFailedError('This is not a skin’s session.', { reason: 'NOT_A_SKIN' });
      const busy = runner.busy();
      if (busy !== null) throw new ConflictError('The skin is being changed. Try again in a moment.', 'CONFLICT', { reason: busy.kind === 'turn' ? 'TURN_RUNNING' : 'DESIGNER_BUSY', busy: busy.kind });
      const contract = await skinContractOf(target.app).catch(() => null);
      if (contract === null) throw new ConflictError(`${target.app} serves no skin contract here now.`, 'CONFLICT', { reason: 'NO_SKIN_CONTRACT' });
      const jail = createSkinJail(host.root, target.folder);
      const done = patchSkinTokens(host.root, target.folder, contract, { light: patches.light ?? {}, dark: patches.dark ?? {} }, (content) => jail.write(`${jail.root}/skin.json`, content));
      if ('refused' in done) throw new ValidationFailedError(done.refused[0] ?? 'Give the colours to change.', { reason: 'SKIN_TOKENS', problems: done.refused });
      await host.audit('designer.skin.colours', by, { sessionId, appKey: session.appKey, tokens: [...Object.keys(patches.light ?? {}), ...Object.keys(patches.dark ?? {})] });
      return { left: done.left.map((problem) => `${problem.path}: ${problem.message}`) };
    },
    async skinLookCopy(sessionId) {
      const session = store.read(sessionId);
      if (session.kind !== 'skin' || !copyingLook(session.skin)) return null;
      const contract = await skinContractOf(session.skin.app).catch(() => null);
      const look = builtInLookOf(contract, session.skin.from.look);
      return contract === null || look === null ? null : { look, contract };
    },
    async copySkinLook(sessionId, copy, by) {
      const session = store.read(sessionId);
      const target = session.skin;
      if (session.kind !== 'skin' || target === undefined) throw new ValidationFailedError('This is not a skin’s session.', { reason: 'NOT_A_SKIN' });
      if (target.from.kind !== 'built-in') throw new ValidationFailedError('This skin was not started as a copy of a built-in look.', { reason: 'NOT_A_LOOK_COPY' });
      if (!copyingLook(target)) throw new ConflictError('This look was copied already: the skin is yours to change now.', 'CONFLICT', { reason: 'LOOK_COPIED' });
      const busy = runner.busy();
      if (busy !== null) throw new ConflictError('The skin is being changed. Try again in a moment.', 'CONFLICT', { reason: busy.kind === 'turn' ? 'TURN_RUNNING' : 'DESIGNER_BUSY', busy: busy.kind });
      const contract = await skinContractOf(target.app).catch(() => null);
      if (contract === null) throw new ConflictError(`${target.app} serves no skin contract here now.`, 'CONFLICT', { reason: 'NO_SKIN_CONTRACT' });
      const look = builtInLookOf(contract, target.from.look);
      if (look === null) throw new ConflictError(`${target.app} no longer lists the look ${target.from.look}.`, 'CONFLICT', { reason: 'NO_SUCH_LOOK' });
      const from = writeLookCopy(host.root, target, look, contract, copy, { author: skinAuthor(by) });
      store.update(sessionId, { skin: { ...target, from } });
      await host.audit('designer.skin.look-copied', by, { sessionId, appKey: session.appKey, look: look.id, files: Object.keys(copy.files).length, losses: from.losses?.length ?? 0 });
      return { losses: from.losses ?? [] };
    },
    async packSkin(sessionId, kind, by) {
      const session = store.read(sessionId);
      const packed = await packSkin(host.root, session, kind, skinContractOf, host.skinSources);
      await host.audit('designer.skin.packed', by, { sessionId, appKey: session.appKey, kind, key: packed.key, version: packed.version });
      return packed;
    },
    async skinApps() {
      const apps = (await host.installedApps?.().catch(() => [])) ?? [];
      const sessions = store.list().filter((session) => session.kind === 'skin');
      const out: SkinApp[] = [];
      for (const app of apps) {
        const contract = await skinContractOf(app.key).catch(() => null);
        if (contract === null) continue;
        out.push({
          key: app.key,
          name: app.name,
          contract: contract.contract,
          installed: (await host.skinSources?.installed(app.key).catch(() => [])) ?? [],
          looks: (contract.looks ?? []).map((look) => ({ id: look.id, name: look.name, author: look.author })),
          sessions: sessions.filter((session) => session.appKey === app.key).map((session) => ({ id: session.id, title: session.title, folder: session.skin?.folder ?? '', updatedAt: session.updatedAt })),
        });
      }
      return out;
    },
    scopedConnection: (connectionId) => scopedSession({ connectionId }),
    buildAndApply,
    picturesOf(sessionId) {
      const session = appSession(sessionId);
      const base = `/api/v1/designer/sessions/${session.id}`;
      const state = picturesState(host.root, session.appKey, {
        sessionId: session.id,
        version: host.version,
        ...(host.attachments === undefined ? {} : { attachments: host.attachments }),
        fileUrl: (path) => `${base}/pictures/file?path=${encodeURIComponent(path)}`,
        attachmentUrl: (id) => `${base}/attachments/${id}`,
      });
      return {
        ...state,
        sources: host.pictureDialog?.sources() ?? [],
        keys: host.pictureDialog?.keys() ?? null,
        unsplash: host.pictureSites !== undefined && (host.pictureSites.covers(UNSPLASH_HOST) || host.pictureSites.closed() === null) ? 'ok' : 'closed',
        version: session.version,
      };
    },
    applyPictures(sessionId, input, by) {
      const session = appSession(sessionId);
      // The same Apply sent again (a page that timed out and asked again) gets the first one's answer.
      const kept = appliedPictures.get(session.id) ?? new Map<string, Promise<PicturesApplied>>();
      appliedPictures.set(session.id, kept);
      const first = kept.get(input.id);
      if (first !== undefined) return first;
      const work = applyPicturesNow(session, input.fills, by, input.mode);
      kept.set(input.id, work);
      while (kept.size > APPLY_IDS_KEPT) kept.delete(kept.keys().next().value as string);
      // A refusal is not an answer to keep: the next try is a try of its own.
      work.catch(() => kept.delete(input.id));
      return work;
    },
    async undoPictures(sessionId, input, by) {
      const session = appSession(sessionId);
      if (session.version !== input.from) throw new ConflictError('The app changed since these pictures were applied. Go back from the versions instead.', 'CONFLICT', { reason: 'PICTURES_CHANGED' });
      const back = await restore(session.id, input.to, { record: true, by });
      personLog(runner.events(session.id)).emit(store.read(session.id).turns, { kind: 'pictures-undone', to: input.to });
      return back;
    },
    shutdown: () => runner.shutdown(),
  };
}
