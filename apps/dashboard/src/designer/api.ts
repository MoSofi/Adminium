// SPDX-License-Identifier: MIT
/**
 * Adminium Designer's API, as the pages use it.
 *
 * SYNC NOTE: a type-only copy of `apps/server/src/routes/designer/schema.ts`
 * (the dashboard may not import server code). Change both together.
 */
import type { SiteDocument, SitePrimitive } from '@adminium/site';
import { queryOptions } from '@tanstack/react-query';

import { api, ApiError, csrfHeaders } from '../app/api.js';

const BASE = '/api/v1/designer';

export type DesignerTarget = 'auto' | 'dashboard' | 'web' | 'mobile';

/** How an app's phone side stands (mirrors the server's `designerPhoneReply`). */
export type PhoneStanding =
  | { state: 'none' }
  | { state: 'shape' | 'no-packages' | 'failed'; words: string }
  /** `packages` are what its package.json asks for, by name: what the yes installs. */
  | { state: 'unapproved'; words: string; packages: string[] }
  | { state: 'built'; build: string }
  | { state: 'working'; step: 'adding' | 'installing' | 'building' };

/** The door a real phone comes through. `url` carries the code a phone scans. */
export type PhoneDoorState =
  | { state: 'off' }
  | { state: 'starting'; app: string }
  | { state: 'open'; app: string; url: string; qr: string; address: string; sdk: string | null; connected: boolean; phoneSdk: string | null; lastSeen: number | null }
  | { state: 'closed'; app: string; why: 'stopped' | 'idle' | 'network' | 'failed'; words: string };

export interface PhoneStatus {
  phone: PhoneStanding;
  door: PhoneDoorState;
  addresses: { address: string; name: string }[];
}

export interface DesignerSession {
  id: string;
  appKey: string;
  title: string;
  target: DesignerTarget;
  connectionId: string;
  model: string;
  /** How hard the model is asked to work; absent at the model's own default. */
  effort?: DesignerEffort;
  createdAt: number;
  updatedAt: number;
  turns: number;
  version: number | null;
  createdApp: boolean;
  tokens: { in: number; out: number };
  /** A skin session: its own prompt, tools and panel; a site session: an app session that edits the app's site. Absent for an app's. */
  kind?: 'skin' | 'site';
  /**
   * A site session's site: the app whose site it edits. `remix`: it began as a remix of a site template, `asking` while
   * its Remix card waits for the person's answer (nothing is written yet).
   */
  site?: { appKey: string; remix?: { state: 'asking' | 'done'; key: string; version: string } };
  skin?: {
    folder: string;
    app: string;
    contract: string;
    address: string | null;
    /**
     * What it started from. A copy of one of the app's built-in looks (`built-in`) names the look, its name and
     * author, whether the preview has read it yet (`copied`) and what the copy could not take (`losses`).
     */
    from: { kind: 'blank' | 'built-in' | 'installed' | 'catalog' | 'own'; key?: string; version?: string; look?: string; name?: string; author?: string; copied?: boolean; losses?: string[] };
  };
}

/** One of an app's built-in looks, as its skin contract lists it. */
export interface BuiltInLook {
  id: string;
  name: string;
  author: string;
}

/** A skin session's frame: the page to open first, and, while a built-in look is still to be read, the look and contract. */
export interface SkinFrame {
  url: string;
  origin: string;
  root: string;
  copy?: { look: BuiltInLook; contract: unknown };
}

/** A built-in look as the framed preview read it (the kit's `readBuiltInSkin`), its files base64. */
export interface SkinLookCopy {
  look: string;
  skin: unknown;
  files: Record<string, string>;
  losses: string[];
}

/** A skin installed on this server, for one app. */
export interface InstalledSkin {
  key: string;
  version: string;
  name: string;
  author: string;
  own: boolean;
  contract: string;
}

/** An app a skin can be made for here. */
export interface SkinApp {
  key: string;
  name: string;
  contract: string;
  installed: InstalledSkin[];
  /** The app's built-in looks: a skin can start as a copy of one. */
  looks: BuiltInLook[];
  sessions: { id: string; title: string; folder: string; updatedAt: number }[];
}

export interface SkinFinding {
  level: 'must-fix' | 'should-fix' | 'note' | string;
  code: string;
  where: string;
  words: string;
}

/** A skin session's skin: what its page stages as the preview's draft, and the kit's review. */
export interface SkinState {
  folder: string;
  app: string;
  address: string | null;
  contract: string;
  skin: {
    name?: string;
    defaultLanguage?: string;
    tokens?: { light?: Record<string, string>; dark?: Record<string, string> };
    faces?: { family: string; file: string; weight?: string; style?: string }[];
    words?: Record<string, Record<string, string>>;
    slots?: Record<string, unknown>;
    styles?: Record<string, string>;
  } | null;
  slots: string[];
  rulesSlots: string[];
  files: Record<string, string>;
  bytes: number;
  /** The files' mark: the browser's look check is reported against it. */
  mark: string;
  /** Every colour pair measured, with the nearest value that reads where one misses. */
  pairs: SkinPair[];
  /** The shop's own package: its key, its version, and the version "Use on this shop" saves it as (moved on past one installed here). */
  local: { key: string; version: string; next: string } | null;
  /** Whether the shop's pages can read their data in the preview: the public API on, off, or not served on this server. */
  publicApi?: 'on' | 'off' | 'unserved' | null;
  review: { verdict: 'pass' | 'changes'; findings: SkinFinding[]; languages: string[]; incomplete: { language: string; missing: string[] }[] } | null;
}

/** A colour pair a skin is drawn in, measured. */
export interface SkinPair {
  theme: 'light' | 'dark';
  fg: string;
  on: string;
  ratio: number;
  need: number;
  fix: { token: string; value: string } | null;
}

/** What the framed preview's look check found in the browser, for one page. */
export interface SkinRendered {
  mark: string;
  path: string;
  rules: boolean;
  theme: 'light' | 'dark';
  lang: string;
  findings: { level: 'must-fix' | 'should-fix' | 'note'; code: string; where: string; words: string }[];
}

export interface DesignerState {
  mode: 'local' | 'live';
  project: string;
  limits: { maxSteps: number; turnTokens: number; sessionTokens: number };
  active: { sessionId: string; turn: number } | null;
  /** The person asking is the owner `design` made, still with no password. */
  ownerNeedsPassword?: boolean;
  /** Names in the project's `.env` the app did not obey (it decides them itself). */
  ignoredEnv?: string[];
}

/** Who the preview signs in as: the dashboard says so when it is opened as them outside the Designer's frame. */
export const PREVIEW_USER_EMAIL = 'preview@adminium.localhost';

export interface YourApp {
  key: string;
  name: string;
  version: number | null;
  editedAt: number | null;
  sessionId: string | null;
  /** A site: a session on it opens the visual editor. Absent from an older server. */
  site?: boolean;
  /** Every session on this app, newest first. */
  sessions: { id: string; title: string; updatedAt: number; turns: number }[];
}

/** A copy of a published app being made: three steps, and the session that opens on it. */
export interface StartJob {
  id: string;
  key: string;
  newKey: string;
  name: string;
  state: 'running' | 'done' | 'failed';
  steps: { id: 'get' | 'make' | 'build'; state: 'waiting' | 'running' | 'done' | 'failed'; detail?: string }[];
  sessionId: string | null;
}

export interface CatalogApp {
  key: string;
  version: string;
  name: string;
  tagline: string;
  category: string | null;
  sides: ('staff' | 'customer')[];
  /** Whether the list says where its source is: only then can it be made one's own. */
  copyable: boolean;
  iconTint: string | null;
  iconPaths: string[];
  monogram: string | null;
  /** The app's first screenshot, at {@link catalogPictureUrl}; null when the list has none. */
  picture: { alt: string } | null;
  /** The app's live demo on adminium.dev, else its page there. */
  site: { url: string; kind: 'demo' | 'page' } | null;
}

/** Where a list app's screenshot is served: by this server, which fetched it from adminium.dev. */
export const catalogPictureUrl = (key: string): string => `${BASE}/apps/${encodeURIComponent(key)}/picture`;

/** How hard a model is asked to work on a reply, the least first. Mirrors `RUN_EFFORTS` of the server. */
export const DESIGNER_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type DesignerEffort = (typeof DESIGNER_EFFORTS)[number];

export interface ModelConnection {
  id: string;
  provider: string;
  source: 'database' | 'environment';
  state: 'ok' | 'unreachable';
  /** `efforts`: the levels the model takes, the least first; absent when it takes none. */
  models: { id: string; label: string; efforts?: DesignerEffort[] }[];
}

export interface DesignerModels {
  connections: ModelConnection[];
  selected: { connectionId: string; model: string } | null;
  verdicts: { connectionId: string; model: string; canBuild: boolean; message: string | null }[];
  canAdd: boolean;
  /** Inside the desktop app: where the app keeps keys (`null` and absent elsewhere: they are in the project's `.env`). */
  kept?: 'key-store' | 'plain' | null;
  /** Inside the desktop app: model names this project's `.env` sets, which are not used there. */
  ignoredEnv?: string[];
}

export interface ConnectionDraft {
  provider: 'anthropic' | 'openai' | 'openai-compatible' | 'ollama';
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}

export interface ListedModel {
  id: string;
  label: string;
  remote?: boolean;
}

export interface ConnectionTest {
  ok: boolean;
  /** `remote`: a local provider runs this model elsewhere (an Ollama `:cloud` model), which can need a paid plan. */
  models: ListedModel[];
  canBuild: { canBuild: true; reportsUsage: boolean } | { canBuild: false; reason: 'no-tool-call' | 'refused-result'; message: string } | null;
  error: { code: string; message: string } | null;
}

export type TurnOutcome = 'done' | 'stopped' | 'limit' | 'failed' | 'not-applied';
export type LimitKind = 'steps' | 'turn-tokens' | 'session-tokens';
/** A spending mark: passing one warns the person and ends nothing. */
export type SpendMark = 'turn-tokens' | 'session-tokens';

/** A file a person attached to a message. */
export interface DesignerAttachment {
  id: string;
  label: string;
  kind: 'image' | 'csv' | 'font' | 'doc' | 'html' | 'css' | 'site';
  mediaType: string;
  bytes: number;
  rows?: number;
  columns?: string[];
  /** An HTML site's pages and files kept, and what was left out (the first of them) with how many there were. */
  pages?: number;
  files?: number;
  leftOut?: SiteLeftOut[];
  leftOutCount?: number;
}

/** One change the access card asks about, as the server names it; the page words it. */
export type AccessChangeView =
  | { kind: 'access'; verb: 'read' | 'add' | 'change' | 'read-columns' | 'write-columns' | 'read-all' | 'no-check' | 'hidden-rows'; table: string; columns?: string[] }
  | { kind: 'role'; role: string; isNew: boolean; rights?: RoleRights }
  | { kind: 'call'; screen: string };

/** What a role could newly do, as the server sorted it: tables with their actions, pages counted, other grants as written. */
export interface RoleRights {
  tables: { table: string; actions: string[] }[];
  pages: number;
  limits: boolean;
  other: string[];
  more: number;
}

/** The project's HTML sites (`GET /designer/html-sites`): names only, and why a folder was not copied in. */
export interface HtmlSites {
  templates: { name: string; usable: boolean }[];
  more: number;
  note: { name: string; why: string } | null;
}

/** Why an HTML site's file was left out, as the server names it. */
export type LeftOutReason = 'php' | 'video' | 'sound' | 'scss' | 'map' | 'zip' | 'source' | 'build-file' | 'build-folder' | 'hidden' | 'link' | 'not-file' | 'kind' | 'not-picture' | 'not-font' | 'svg-runs' | 'not-svg' | 'not-text';
export interface SiteLeftOut {
  file: string;
  reason: LeftOutReason;
}

/** A person's Figma connection (`GET /designer/figma`): never the token. */
export interface FigmaStatus {
  connected: boolean;
  /** `mine`: kept on this server for them; `environment`: the project's own token, under `adminium design`. */
  source: 'mine' | 'environment' | null;
  handle: string | null;
  /** False when this server calls nothing outside itself. */
  network: boolean;
  /** False where what this server keeps of a frame does not outlive the next deploy. */
  lasting: boolean;
}

/** A frame imported from Figma and kept on the server until the message it goes with is sent. */
export interface FigmaImport {
  importId: string;
  outlineName: string;
  pictureName: string;
  width: number;
  height: number;
  /** Reads Figma counted: 0 when it came from the copy this server kept. */
  reads: number;
}

/** Why Figma could not be read (`details.figma` of a refusal), as the server lists it. */
export type FigmaRefusal =
  | { kind: 'network-off' | 'token' | 'no-access' | 'no-frame' | 'render-failed' | 'too-large' | 'document-too-large' | 'unreachable' | 'not-connected' }
  | { kind: 'limit'; type: 'low' | 'high'; retryAfterSeconds: number | null }
  | { kind: 'paused'; until: number; dated: boolean };

export type DesignerCard =
  | {
      id: string;
      type: 'question';
      question: string;
      choices: string[];
      /** A session made before styles: the choices are the four looks of then, worded here. */
      look?: true;
      /** The style of the app's screens: every style there is, to draw the choices from. `more`: the keys behind "Show all". */
      style?: StyleChoice[];
      more?: string[];
    }
  /** Everything a step needs from outside the project, on one card: a checkbox each. `pictures`: what a design does with the page's pictures, asked once per app. */
  | { id: string; type: 'needs'; items: NeedItem[]; pictures?: { preselect: PicturesMode } }
  /** The spots a design made, waiting for their pictures: opens the picture dialog. Waits for no answer: an Apply is its answer. */
  | { id: string; type: 'spots'; spots: { id: string; label: string; shape: PictureShape }[]; rows?: { table: string; count: number } }
  /** A turn took a picture the person placed off its screen: keep it there, or let it go. */
  | { id: string; type: 'keep-spot'; spot: string; label: string; screen: string }
  /** In a session of outside words: what the app would newly let strangers do, or its pages reach. Asked before it goes live. */
  | { id: string; type: 'access-change'; changes: AccessChangeView[]; /** Changes past those listed that the same answer is for. */ more?: number; planned: boolean }
  /** The plan for building an app from an HTML site, asked once before anything is written. */
  | ({ id: string } & TemplatePlanView)
  /** Free pictures the Designer found: tick the ones to use. `shelf` and a picture's id name its small copy on this server. */
  | { id: string; type: 'pictures'; shelf: string; groups: PictureGroup[]; /** A site some of these are shown from, never copied. */ site?: string }
  /** Rows of an attached CSV into one of the app's tables: asked before any is loaded. */
  | { id: string; type: 'rows'; attachment: string; file: string; table: string; rows: number; left: number; reasons: string[]; mapping: { from: string; to: string }[] }
  | { id: string; type: 'package'; name: string; version: string; why: string; also?: { name: string; version: string }[] }
  /** An add-on the app needs and this server lacks. `listOff`: a yes switches the list of adminium.dev on first. `here`: it is in this server's store, so nothing is fetched. */
  | { id: string; type: 'add-on'; key: string; name: string; version: string | null; line: string; listOff?: true; here?: true; tables?: number }
  /** A published app that already does what was asked for, offered before one is built. A yes opens the Apps page on it. `copy`: this server can also copy it into the project to be changed. */
  | { id: string; type: 'app'; key: string; name: string; version: string; line: string; copy?: true }
  /** A site template the list publishes, offered before an app is built. A yes starts a remix of it, in a session of its own. */
  | { id: string; type: 'template'; key: string; version: string; name: string; author: string; line: string }
  /** Skins that already fit the shop, offered before a new look is made. */
  | { id: string; type: 'skins'; app: string; skins: { key: string; version: string; name: string; author: string; source: 'installed' | 'catalog'; line?: string; own?: true }[] }
  /** A site change that opens a table, or more of it, to anyone: asked before it is written. `opens`: the table was not open before. `rows`: rows its filters kept back may be shown. */
  | { id: string; type: 'site-reach'; table: { ref: string; label: string }; columns: { ref: string; label: string }[]; opens: boolean; rows: boolean }
  | {
      id: string;
      type: 'removal';
      appKey: string;
      changes: { kind: 'table' | 'column' | 'narrow'; table: string; tableName: string; column?: string; rows: number; detail?: string }[];
    };

/** What a known package is for: its line on the card is worded from this. */
export type NeedRole = 'screens' | 'public-client' | 'tailwind' | 'icons' | 'ui' | 'other';
export type NeedItem =
  | { id: string; kind: 'package'; name: string; version: string; role: NeedRole; why?: string }
  | { id: string; kind: 'font'; family: string; name: string; version: string; use: 'heading' | 'body' | 'other'; why?: string }
  | { id: string; kind: 'picture-site'; host: string; why?: string };

/**
 * What the template plan card shows. Every word in it is the template's or the model's, cleaned by the
 * server: it is drawn as text, never as markup.
 */
export interface TemplatePlanView {
  type: 'html-plan';
  site: { attachment: string; name: string; pages: number; files: number };
  tables: {
    table: string;
    label: string;
    columns: { column: string; label: string }[];
    /** The pages that show it. */
    shownOn: string[];
    /** Sample rows from the template's own blocks; of those, how many repeat another; how many it did not have. */
    fromTemplate: number;
    filler: number;
    madeUp: number;
    block?: string;
    publicRead: string[];
    addOn?: string;
    addOnInfo?: { key: string; name: string; installed: boolean };
  }[];
  forms: { form: string; label: string; table: string; tableLabel: string; writable: string[]; lines?: string; linesWritable?: string[]; perHour: number | null }[];
  /** What the template shows: what works as it is, what an add-on does, what is not available and how it is handled. */
  report: { id: string; label: string; where: string; status: 'works' | 'add-on' | 'not-available'; addOn?: string; build?: string; buildServerCode: boolean; replace?: string; leave?: string }[];
  /** Links that lead nowhere. */
  links: { id: string; label: string }[];
  /** Not shown: kept as approved. */
  roles: { role: string; tables: string[] }[];
  added: NeedItem[];
}

/** How a thing the template shows and Adminium does not have is handled. */
export type PlanChoice = 'build' | 'replace' | 'leave';

/** The answer to the template plan card. With `changes`, nothing is approved: the Designer makes a new plan from them. */
export interface TemplatePlanAnswer {
  tables: string[];
  decisions: Record<string, PlanChoice>;
  links: Record<string, string>;
  takeOutEmpty: boolean;
  added: string[];
  changes?: string;
}

export type PictureShape = 'wide' | 'tall' | 'square';
/** What a design does with the page's pictures: leaves placeholders, or opens the picture dialog after it. */
export type PicturesMode = 'placeholders' | 'choose';
/** A licence's code, as the server reads it from the source: its badge is decided from it. */
export type LicenceCode = 'cc0' | 'pdm' | 'by' | 'by-sa' | 'pexels' | 'unsplash' | 'pixabay' | 'own' | 'template' | 'made' | 'remixed';
export type PictureSourceName = 'Openverse' | 'Pexels' | 'Unsplash' | 'Pixabay';

/** What the picture dialog draws for an app (`GET …/pictures`). */
export interface PicturesView {
  /** The app builds its own screens: its pictures are in its own files, and the dialog does not open. */
  ownBuild: boolean;
  spots: { id: string; label: string; shape: PictureShape; shows: string; search: string; version: string; thumb: string | null; words: string; alt: string; decorative: boolean; licence: { code: LicenceCode; name: string; title: string; creator: string } | null }[];
  tables: {
    table: string;
    label: string;
    column: string;
    rows: { row: number; label: string; version: string; thumb: string | null; words: string }[];
    /** The table holds people: no row's name goes into a made picture's words. */
    people: boolean;
    /** Columns whose rows share a few values: one picture for each value. */
    groups: { column: string; label: string; values: { value: string; rows: number[]; words: string }[] }[];
  }[];
  /** Pictures already in the app, to use again: a file of `assets/pictures/`, or a picture attached in this session. */
  inApp: { key: string; name: string; thumb: string; licence: LicenceCode }[];
  /** What a design does with the page's pictures; null for an app whose look was kept before styles, which keeps no choice. */
  mode: PicturesMode | null;
  /** Pictures the app's screens import themselves (made before spots). */
  legacy: number;
  /** The sources this server can search, each with the minutes it is busy for. */
  sources: { name: PictureSourceName; busy: number | null }[];
  /** `closed`: a page here may not be let load pictures from Unsplash. */
  unsplash: 'ok' | 'closed';
  /** Which picture keys are kept, where the dialog may take one (the desktop app); null elsewhere. Never a key itself. */
  keys?: PictureKeys | null;
  version: number | null;
}
/** The sources that take a key of the person's own. */
export type KeyedPictureSource = 'Pexels' | 'Unsplash';
export interface PictureKeys {
  Pexels: boolean;
  Unsplash: boolean;
  keeping: 'key-store' | 'plain';
  /** Where each source gives a key: said by the server, so the app's own pages name no outside address. */
  pages: Readonly<Record<KeyedPictureSource, string>>;
}
/** A picture a search found, named by the server's own ids. */
export interface FoundPicture {
  id: string;
  title: string;
  creator: string;
  source: string;
  licence: { code: LicenceCode; name: string };
  /** The picture's own page. */
  page: string;
  /** Shown from its source's site, never copied. */
  shown?: true;
  /** Made with AI: the service, the model, and the words it was made from. */
  made?: { label: string; model: string; words: string };
}

// ─── pictures made with AI ─────────────────────────────────────────
export type MakeTarget = { spot: string } | { table: string; row: number } | { table: string; column: string; value: string };
/** A made picture, as the server names it: its ids, the target's name, the service and model, the words. */
export interface MadePicture extends FoundPicture {
  shelf: string;
  source: 'AI';
  licence: { code: 'made'; name: string };
  made: { label: string; model: string; words: string };
  target: MakeTarget | null;
  pinned: boolean;
  at: number;
}
export interface MakeJobLine {
  target: MakeTarget | null;
  name: string;
  asked: number;
  made: number;
  refused: number;
  failed: number;
  state: 'waiting' | 'making' | 'done' | 'gone';
  code?: string;
  pictures: MadePicture[];
}
export interface MakeJob {
  job: string;
  state: 'running' | 'done' | 'stopped' | 'lost';
  stoppedBy?: string;
  label: string;
  model: string;
  lines: MakeJobLine[];
  left: { mine: number; all: number };
}
/** Why the tab cannot make a picture now, in its own words; `ok` when it can. */
export type MakerState = 'ok' | 'none' | 'changed' | 'model-gone' | 'not-here' | 'off' | 'switched-off';
export type MakeReply =
  | { state: 'accepted'; job: MakeJob }
  | { state: 'allowance'; left: { mine: number; all: number }; resetsAt: number }
  | { state: 'busy'; job: string | null }
  | { state: 'full' }
  | { state: Exclude<MakerState, 'ok'> };
export interface MakersView {
  makers: { id: string; kind: 'openai' | 'openai-compatible' | 'google'; label: string; local: boolean; models: string[]; listed: 'ok' | 'unreachable' }[];
  chosen: { id: string; label: string; model: string; local: boolean } | null;
  state: MakerState;
  /** About what one picture costs at the chosen model, in US dollars; null when not known. */
  usd: number | null;
  left: { mine: number; all: number };
  limits: { mine: number; all: number };
  resetsAt: number;
  chat: boolean;
  canChoose: boolean;
}
export type PictureSearchReply =
  /** `q`: the fewer words that found these, when the words asked for found none. */
  | { state: 'ok'; shelf: string; pictures: FoundPicture[]; more: boolean; page: number; q?: string }
  | { state: 'busy'; source: PictureSourceName; minutes: number }
  /** The source turned down the key it was asked with. */
  | { state: 'refused'; source: PictureSourceName }
  | { state: 'off' }
  | { state: 'failed' };
export type PicturePinReply = { state: 'kept'; small: boolean; shown?: true } | { state: 'gone' } | { state: 'failed' };
export type PictureFillFrom = { shelf: string; picture: string } | { attachment: string } | { file: string } | { placeholder: true };
export interface PictureFill {
  spot?: string;
  row?: { table: string; row: number };
  version: string;
  from: PictureFillFrom;
  alt?: string;
  decorative?: boolean;
}
export interface PicturesApplied {
  results: { target: string; state: 'applied' | 'conflict' | 'gone'; small?: true }[];
  version: { n: number; name: string } | null;
  applied: boolean;
  before: number | null;
}

export interface PictureGroup {
  id: string;
  label: string;
  shape: 'wide' | 'tall' | 'square';
  pictures: { id: string; title: string; creator: string; licence: string; source: string }[];
}

export interface Swatch {
  bg: string;
  text: string;
  accent: string;
}
/** A style as a card offers it. */
export interface StyleChoice {
  key: string;
  title: string;
  description: string;
  swatch?: Swatch;
  origin: 'built-in' | 'project';
}
/** A style as the list holds it. */
export interface DesignerStyle extends StyleChoice {
  /** False for a style of words alone: applying it takes a turn. */
  hasTheme: boolean;
  hasPreview: boolean;
  problem?: string;
}
/** The look an app has. `earlier`: kept before styles, drawn as it was until a style is picked. */
export interface AppLook {
  skill: string;
  title: string;
  origin: 'built-in' | 'project' | 'earlier';
  accent?: string;
  swatch?: Swatch;
  /** What a design does with the page's pictures. */
  pictures?: PicturesMode;
}

/** The four looks of before styles: an older session's card still names them. */
export const LOOK_DIRECTIONS = ['clean', 'warm', 'bold', 'calm'] as const;
export type LookDirection = (typeof LOOK_DIRECTIONS)[number];

export interface SessionReply {
  session: DesignerSession;
  waiting: DesignerCard[];
  active: boolean;
  /** The look of the app's own screens, when it can be changed from the page. */
  look?: AppLook | null;
}

export type StepFacts = {
  subject?: string;
  count?: number;
  outcome?: 'added' | 'declined' | 'refused' | 'failed';
  ended?: 'stopped' | 'error' | 'miss';
  look?: string;
  /** A Figma read that did not happen: the person's reads are paused until then (epoch ms), dated when Figma said when. */
  until?: number;
  dated?: boolean;
  /** The server's operator turned this off (trial mode, the hosted profile): the line says so in fixed words. */
  operator?: string;
};

/** One element of the previewed page, as the person pointed at it: what the screen said of it. */
export interface DesignerPicked {
  side: 'staff' | 'customer';
  /** The page of that side it is on. */
  path: string;
  /** The window's width the page was drawn in; null when the screen did not say. */
  page: number | null;
  /** Its tag and first classes: `button btn primary`. */
  part: string;
  /** The words it shows, on one line. */
  text: string;
  /** Its name where it has one that is not its words. */
  label: string;
  /** What it sits in, nearest first. */
  within: string[];
  nth: number;
  of: number;
  width: number;
  height: number;
}

export type DesignerEventBody =
  | { kind: 'turn-started'; text: string; attachments?: Pick<DesignerAttachment, 'id' | 'label' | 'kind' | 'rows' | 'pages' | 'files'>[]; picked?: DesignerPicked; /** What on a site's canvas the message is about. */ selected?: SiteSelected }
  | { kind: 'text'; delta: string }
  /** A burst of changes to the site's document: the person's from the canvas, or the Designer's (`ai`) from a turn. `version`: what it was saved as. */
  | { kind: 'site-ops'; rev: number; ops: SitePrimitive[]; inverse: SitePrimitive[]; ai?: true; version?: { n: number; name: string } }
  /** The site's working copy at `rev` was published: visitors see it now. */
  | { kind: 'site-published'; rev: number }
  | ({ kind: 'step'; id: string; tool: string; label: string; state: 'running' | 'done' | 'failed'; ms?: number; detail?: string } & StepFacts)
  | { kind: 'usage'; step: number; tokensIn: number; tokensOut: number; estimated: boolean; turnTokens: number }
  | { kind: 'spend'; which: SpendMark; mark: number; used: number }
  | { kind: 'card'; card: DesignerCard }
  | { kind: 'card-answered'; id: string; value: unknown }
  | { kind: 'check'; ok: boolean; findings: { file: string; path: string; message: string; level: string }[] }
  | { kind: 'build'; ok: boolean; problems: string[] }
  | { kind: 'apply'; ok: boolean; state: string; stage?: string; message?: string }
  | { kind: 'version'; n: number; name: string }
  | { kind: 'look'; direction: string }
  | { kind: 'style'; skill: string; title: string; fonts?: string[] }
  | { kind: 'limit'; which: LimitKind; value: number }
  | { kind: 'stopped' }
  /** A status with no provider: a model call on the connection the operator set, whose provider the server does not name. */
  | { kind: 'error'; code: string; message: string; provider?: string; status?: number }
  | { kind: 'turn-finished'; outcome: TurnOutcome }
  /** The app's folder taken, and handed back, by something a person did from a page: no turn runs. */
  | { kind: 'hold'; what: FolderHold }
  | { kind: 'released'; what: FolderHold }
  /** The Designer was shown the page after a build. */
  | { kind: 'sight'; side: string; path: string }
  /** Pictures put in their spots from the picture dialog, with no turn: what changed, and the version it was saved as. */
  | { kind: 'pictures'; names: string[]; version: { n: number; name: string } | null }
  /** The pictures' Undo: back to this version. */
  | { kind: 'pictures-undone'; to: number }
  /** The server's word on the page's pictures as a turn ends. */
  | { kind: 'pictures-note'; note: 'placeholders' | 'still-empty'; count: number }
  /** A make of pictures with AI: the dialog's progress (by the person), or what the chat's make_pictures made (in its turn). */
  | { kind: 'picture-make'; job: MakeJob }
  /** The fixed card a turn on the operator's AI ends with: the request needs customer-facing screens (`scope`), or the AI included is spent (`used-up`). */
  | { kind: 'operator-ai'; card: OperatorAiCard }
  /** What the person can do next, as buttons under the turn's reply: the last one of a turn stands. */
  | { kind: 'next-steps'; steps: NextStep[] };

/**
 * A button under a reply. `ask`: its words are sent as the person's next message. `add-on`: an add-on by the
 * server's own name, asked for with a press. `rows`: a table the person fills, and its page in the dashboard.
 */
export type NextStep =
  | { kind: 'ask'; text: string }
  | { kind: 'add-on'; key: string; name: string; text: string; installed: boolean }
  | { kind: 'rows'; table: string; name: string; path: string };

/** Which fixed card a turn on the operator's AI ended with. */
export type OperatorAiCard = 'scope' | 'used-up';

/** What a person can do from a page that takes the app's folder for a moment. */
/** What the person selected on a site's canvas: a page, and on it a node (null: the page itself). */
export interface SiteSelected {
  page: string;
  node: string | null;
}

export interface SiteReply {
  rev: number;
  document: SiteDocument;
  published: { rev: number } | null;
}

export interface SiteOpsReply {
  rev: number;
  applied: SitePrimitive[];
  inverse: SitePrimitive[];
  version: { n: number; name: string } | null;
}

/** A row of a site entry: `id` is its key as text, `values` only the entry's columns. */
export interface SiteRow {
  id: string | null;
  values: Record<string, unknown>;
}

export type FolderHold = 'save' | 'style' | 'restore' | 'start' | 'pictures' | 'site';

/** `by: 'person'`: caused from a page, outside any turn. It carries the last turn's number and belongs to none. */
export type DesignerEvent = DesignerEventBody & { seq: number; turn: number; at: number; by?: 'person' };

export type DesignerFileGroup = 'customer' | 'staff' | 'mobile' | 'dashboard' | 'settings';
/** A file a person may open: where it is in the project, what it is called on the page, and what it holds now (by hash). */
export interface DesignerFile {
  path: string;
  label: string;
  hash: string;
  size: number;
  note?: 'brief';
}
export interface DesignerFiles {
  groups: { key: DesignerFileGroup; files: DesignerFile[] }[];
  /** What has the app's folder right now. */
  busy: FolderHold | 'turn' | null;
  version: number | null;
}
/** Where some words are in the files, as they are on disk: by file (with its hash), by line. */
export interface DesignerFileHit {
  line: number;
  col: number;
  len: number;
  text: string;
  at: number;
}
export interface DesignerFilesFound {
  files: { path: string; hash: string; hits: DesignerFileHit[] }[];
  /** There were more places than are named. */
  more: boolean;
}
export interface DesignerFilesSaved {
  applied: boolean;
  version: { n: number; name: string } | null;
  files: { path: string; hash: string }[];
  /** Written and not applied: what the check, the build or the apply said. */
  problems?: { stage: 'check' | 'build' | 'apply'; lines: string[] };
}

export interface DesignerVersion {
  n: number;
  name: string;
  at: number;
  current: boolean;
}

export type ArchitectureCell = 'read' | 'write' | 'none';
export type ArchitectureEdgeKind = 'session' | 'customer-key' | 'uses' | 'relation' | 'add-on' | 'email';
export type BuiltIn = 'sign-in' | 'files' | 'automations' | 'import-export' | 'reports' | 'api';

/** How an app fits together, from what the engine applied. */
export interface ArchitectureDoc {
  name: string;
  applied: boolean;
  people: { id: string; kind: 'role' | 'customers'; label: string }[];
  uses: { id: 'dashboard' | 'staff' | 'customer'; label: string; count: number }[];
  tables: { id: string; ref: string; name: string; rows: number | null; columns: { name: string; type: string }[]; relations: { to: string; column: string }[] }[];
  addOns: { id: string; key: string; name: string; need: 'required' | 'suggested'; state: 'installed' | 'not-installed'; version: string | null; reason: string }[];
  builtIn: BuiltIn[];
  emails: { id: string; key: string; name: string; when: string }[];
  edges: { id: string; from: string; to: string; kind: ArchitectureEdgeKind; reads?: number; writes?: number; does?: 'posts' | 'prices' }[];
  lists: {
    pages: { ref: string; name: string; kind: string; shows: string }[];
    roles: { tables: string[]; rows: { id: string; role: string; cells: ArchitectureCell[]; notes: (string | null)[] }[] };
    access: string[];
    screens: { id: string; name: string; side: 'staff' | 'customer' }[];
  };
  pending: { part: string; node: string | null }[];
}

export const designerKeys = {
  state: ['designer', 'state'] as const,
  apps: ['designer', 'your-apps'] as const,
  catalog: ['designer', 'catalog'] as const,
  models: ['designer', 'models'] as const,
  styles: ['designer', 'styles'] as const,
  session: (id: string) => ['designer', 'session', id] as const,
  skinApps: ['designer', 'skins'] as const,
  skinState: (id: string, catalog: boolean) => ['designer', 'session', id, 'skin', catalog] as const,
  figma: ['designer', 'figma'] as const,
  versions: (id: string) => ['designer', 'versions', id] as const,
  architecture: (id: string) => ['designer', 'architecture', id] as const,
  files: (id: string) => ['designer', 'files', id] as const,
  pictures: (id: string) => ['designer', 'pictures', id] as const,
  makers: ['designer', 'picture-makers'] as const,
  made: (id: string) => ['designer', 'made', id] as const,
  htmlSites: ['designer', 'html-sites'] as const,
  templates: ['designer', 'templates'] as const,
  remix: (id: string) => ['designer', 'remix', id] as const,
};

/** A site template the list publishes, as the server words it. */
export interface SiteTemplate {
  key: string;
  version: string;
  name: string;
  author: string;
  line: string;
}

/** What a remix's card shows before anything is written: what its site shows and takes, the mail it sends, the add-ons it needs. */
export interface RemixCard {
  template: { key: string; version: string; name: string; author: string; reviewed: boolean; file?: string };
  name: string;
  appKey: string;
  shows: { table: string; columns: string[] }[];
  takes: { table: string; columns: string[] }[];
  sends: { rule: string; table: string | null }[];
  addOns: { key: string; name: string; publisher: string | null }[];
  sampleRows: number;
}

/** The answer to a Remix card: no, or yes with the name, key and add-ons to install. */
export type RemixAnswer = { accept: false } | { accept: true; name?: string; appKey?: string; addOns?: string[] };

/** A file for a message, as its raw bytes (this client is JSON-only, so the call and its CSRF header are written out). */
/** A style of a person's own, sent as its raw bytes: a .zip of its folder, or one SKILL.md. */
async function addStyle(file: File): Promise<{ key: string; left: string[] }> {
  const response = await fetch(`${BASE}/styles?filename=${encodeURIComponent(file.name === '' ? 'style.zip' : file.name)}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { accept: 'application/json', 'content-type': 'application/octet-stream', ...csrfHeaders() },
    body: file,
  });
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Said below.
  }
  if (!response.ok) {
    const envelope = (body ?? {}) as { error?: { code?: unknown; message?: unknown; requestId?: unknown; details?: unknown } };
    throw new ApiError(
      response.status,
      typeof envelope.error?.code === 'string' ? envelope.error.code : 'INTERNAL',
      typeof envelope.error?.message === 'string' ? envelope.error.message : `The style could not be added (${String(response.status)}).`,
      typeof envelope.error?.requestId === 'string' ? envelope.error.requestId : null,
      envelope.error?.details,
    );
  }
  return body as { key: string; left: string[] };
}

/** `part`: the file is one part of a tall picture this session holds, cut for a model to read. */
async function uploadAttachment(sessionId: string, file: Blob & { name?: string }, palette = '', part?: { of: string; part: number; parts: number }): Promise<DesignerAttachment> {
  const name = file.name === undefined || file.name === '' ? 'pasted' : file.name;
  const response = await fetch(`${BASE}/sessions/${sessionId}/attachments?filename=${encodeURIComponent(name)}${palette === '' ? '' : `&palette=${palette}`}${part === undefined ? '' : `&part_of=${part.of}&part=${String(part.part)}&parts=${String(part.parts)}`}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { accept: 'application/json', 'content-type': 'application/octet-stream', ...csrfHeaders() },
    body: file,
  });
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Said below.
  }
  if (!response.ok) {
    const envelope = (body ?? {}) as { error?: { code?: unknown; message?: unknown; requestId?: unknown; details?: unknown } };
    throw new ApiError(
      response.status,
      typeof envelope.error?.code === 'string' ? envelope.error.code : 'INTERNAL',
      typeof envelope.error?.message === 'string' ? envelope.error.message : `The file could not be attached (${String(response.status)}).`,
      typeof envelope.error?.requestId === 'string' ? envelope.error.requestId : null,
      envelope.error?.details,
    );
  }
  return (body as { attachment: DesignerAttachment }).attachment;
}

/**
 * An HTML site, as a zip: sent the moment it is dropped, with how far it has gone. `replace` is the
 * site the person said this one replaces. A refusal throws the server's words; a session that already
 * holds a site answers 409 with that site in its details.
 */
function uploadSite(sessionId: string, zip: Blob, filename: string, opts: { replace?: string; onProgress?: (fraction: number) => void; signal?: AbortSignal } = {}): Promise<DesignerAttachment> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', `${BASE}/sessions/${sessionId}/attachments/site?filename=${encodeURIComponent(filename)}${opts.replace === undefined ? '' : `&replace=${opts.replace}`}`);
    request.withCredentials = true;
    request.setRequestHeader('accept', 'application/json');
    request.setRequestHeader('content-type', 'application/octet-stream');
    for (const [name, value] of Object.entries(csrfHeaders())) request.setRequestHeader(name, value);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) opts.onProgress?.(event.loaded / event.total);
    };
    const abort = (): void => request.abort();
    opts.signal?.addEventListener('abort', abort, { once: true });
    request.onabort = () => reject(new DOMException('The upload was cancelled.', 'AbortError'));
    request.onerror = () => reject(new ApiError(0, 'NETWORK', 'The site could not be sent. Check the connection and drop it again.', null));
    request.onload = () => {
      opts.signal?.removeEventListener('abort', abort);
      let body: unknown = null;
      try {
        body = JSON.parse(request.responseText) as unknown;
      } catch {
        // Said below.
      }
      if (request.status >= 200 && request.status < 300) {
        resolve((body as { attachment: DesignerAttachment }).attachment);
        return;
      }
      const envelope = (body ?? {}) as { error?: { code?: unknown; message?: unknown; requestId?: unknown; details?: unknown } };
      reject(
        new ApiError(
          request.status,
          typeof envelope.error?.code === 'string' ? envelope.error.code : 'INTERNAL',
          request.status === 413 ? `${filename} is over 25 MB.` : typeof envelope.error?.message === 'string' ? envelope.error.message : `The site could not be attached (${String(request.status)}).`,
          typeof envelope.error?.requestId === 'string' ? envelope.error.requestId : null,
          envelope.error?.details,
        ),
      );
    };
    request.send(zip);
  });
}

/** One half of a Figma import, sent with a message: the server copies its own bytes in, so no body goes up. */
async function uploadFigma(sessionId: string, importId: string, part: 'picture' | 'outline'): Promise<DesignerAttachment> {
  const response = await fetch(`${BASE}/sessions/${sessionId}/attachments?filename=figma&figma=${encodeURIComponent(importId)}&figma_part=${part}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { accept: 'application/json', ...csrfHeaders() },
  });
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Said below.
  }
  if (!response.ok) {
    const envelope = (body ?? {}) as { error?: { code?: unknown; message?: unknown; requestId?: unknown; details?: unknown } };
    throw new ApiError(
      response.status,
      typeof envelope.error?.code === 'string' ? envelope.error.code : 'INTERNAL',
      typeof envelope.error?.message === 'string' ? envelope.error.message : `The file could not be attached (${String(response.status)}).`,
      typeof envelope.error?.requestId === 'string' ? envelope.error.requestId : null,
      envelope.error?.details,
    );
  }
  return (body as { attachment: DesignerAttachment }).attachment;
}

/** A packed skin's bytes to the add-on upload route: raw, with its sha512, and the CSRF header `api` would add. */
async function uploadSkin(bytes: Uint8Array, integrity: string): Promise<{ key: string; version: string; held: boolean }> {
  const response = await fetch(`/api/v1/add-ons/upload?${new URLSearchParams({ expectedSha512: integrity }).toString()}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { accept: 'application/json', 'content-type': 'application/octet-stream', ...csrfHeaders() },
    body: new Blob([bytes as Uint8Array<ArrayBuffer>]),
  });
  const body = (await response.json().catch(() => null)) as { key?: string; version?: string; review?: unknown; error?: { message?: unknown; code?: unknown } } | null;
  if (!response.ok) throw new ApiError(response.status, typeof body?.error?.code === 'string' ? body.error.code : 'UPLOAD_FAILED', typeof body?.error?.message === 'string' ? body.error.message : `Upload failed with status ${String(response.status)}.`, null);
  // Held for the operator's check on a review-on server: it is used on the shop once it passes.
  return { key: String(body?.key ?? ''), version: String(body?.version ?? ''), held: body?.review !== undefined && body.review !== null };
}

export const designerApi = {
  figma: () => api.get<FigmaStatus>(`${BASE}/figma`),
  /** Checked with Figma before it is kept; a token Figma refuses is not kept. */
  saveFigmaToken: (token: string) => api.put<FigmaStatus>(`${BASE}/figma`, { token }),
  removeFigma: () => api.delete<FigmaStatus>(`${BASE}/figma`),
  importFigma: (link: string) => api.post<FigmaImport>(`${BASE}/figma/import`, { link }),
  uploadFigma,
  state: () => api.get<DesignerState>(`${BASE}/state`),
  yourApps: () => api.get<{ apps: YourApp[] }>(`${BASE}/sessions`),
  catalog: () => api.get<{ state: 'ok' | 'off' | 'unreachable'; apps: CatalogApp[] }>(`${BASE}/apps`),
  startCheck: (newKey: string) =>
    api.get<{ problem: string | null; build: { install: string; command: string; output: string; fingerprint: string } | null }>(`${BASE}/start-check?newKey=${encodeURIComponent(newKey)}`),
  start: (input: { key: string; newKey: string; name: string; approve: string; connectionId: string; model: string }) => api.post<StartJob>(`${BASE}/start`, input),
  startStatus: (jobId: string) => api.get<StartJob>(`${BASE}/start-status/${encodeURIComponent(jobId)}`),
  models: () => api.get<DesignerModels>(`${BASE}/models`),
  checkModel: (connectionId: string, model: string) => api.post<{ canBuild: boolean | null; message: string | null }>(`${BASE}/models/check`, { connectionId, model }),
  testConnection: (draft: ConnectionDraft) => api.post<ConnectionTest>(`${BASE}/connections/test`, draft),
  saveConnection: (draft: ConnectionDraft & { model: string }) => api.put<ModelConnection>(`${BASE}/connections`, draft),
  session: (id: string) => api.get<SessionReply>(`${BASE}/sessions/${id}`),
  patchSession: (id: string, patch: { title?: string; connectionId?: string; model?: string; /** `null`: back to the model's own default. */ effort?: DesignerEffort | null }) => api.patch<SessionReply>(`${BASE}/sessions/${id}`, patch),
  styles: () => api.get<{ styles: DesignerStyle[] }>(`${BASE}/styles`),
  addStyle,
  removeStyle: (key: string) => api.delete<{ removed: true }>(`${BASE}/styles/${encodeURIComponent(key)}`),
  stylePreviewUrl: (key: string) => `${BASE}/styles/${encodeURIComponent(key)}/preview`,
  setLook: (id: string, skill: string) => api.post<{ look: AppLook; version: { n: number; name: string } | null; applied: boolean }>(`${BASE}/sessions/${id}/look`, { skill }),
  /** `sees`: this page shows the preview and will say what it sees of each build. */
  /** `selected`: a site session only, what the person has selected on the canvas, told to the Designer with the message. */
  startTurn: (id: string, text: string, attachments: readonly string[] = [], sees = false, picked: DesignerPicked | null = null, selected: SiteSelected | null = null) =>
    api.post<{ turn: number }>(`${BASE}/sessions/${id}/turns`, {
      text,
      ...(attachments.length === 0 ? {} : { attachments }),
      ...(sees ? { sees: true } : {}),
      ...(picked === null ? {} : { picked }),
      ...(selected === null ? {} : { selected }),
    }),
  /** What the preview saw of the app's screen, for the turn that built it. */
  sendSight: (id: string, sight: { side: 'staff' | 'customer'; width: number; faults: Record<string, string | number>[]; picture?: string; path?: string; scheme?: 'light' | 'dark'; hidden?: true }) => api.post<{ kept: boolean }>(`${BASE}/sessions/${id}/sight`, sight),
  uploadAttachment,
  uploadSite,
  htmlSites: () => api.get<HtmlSites>(`${BASE}/html-sites`),
  clearHtmlSiteNote: () => api.delete<void>(`${BASE}/html-sites/note`),
  /** An HTML site of the project, taken into a session by its name: the server finds and reads the folder. */
  siteFromProject: (id: string, name: string, replace?: string) =>
    api.post<{ attachment: DesignerAttachment }>(`${BASE}/sessions/${id}/attachments/site-from-project`, { name, ...(replace === undefined ? {} : { replace }) }).then((reply) => reply.attachment),
  /** A file taken off a message before it is sent. */
  removeAttachment: (id: string, attachment: string) => api.delete<void>(`${BASE}/sessions/${id}/attachments/${attachment}`),
  attachmentUrl: (id: string, attachment: string) => `${BASE}/sessions/${id}/attachments/${attachment}`,
  pictureThumbUrl: (id: string, shelf: string, picture: string) => `${BASE}/sessions/${id}/picture-thumb/${shelf}/${picture}`,
  pictures: (id: string) => api.get<PicturesView>(`${BASE}/sessions/${id}/pictures`),
  searchPictures: (id: string, input: { q: string; source: PictureSourceName; shape?: PictureShape; page?: number; shelf?: string }) =>
    api.get<PictureSearchReply>(
      `${BASE}/sessions/${id}/pictures/search?${new URLSearchParams({ q: input.q, source: input.source, ...(input.shape === undefined ? {} : { shape: input.shape }), ...(input.page === undefined ? {} : { page: String(input.page) }), ...(input.shelf === undefined ? {} : { shelf: input.shelf }) }).toString()}`,
    ),
  /** Keep a Pexels or Unsplash key where the host keeps keys (the desktop app); `null` takes it away. */
  keepPictureKey: (source: KeyedPictureSource, key: string | null) => api.put<{ keys: PictureKeys }>(`${BASE}/picture-keys`, { source, key }),
  makers: () => api.get<MakersView>(`${BASE}/pictures/makers`),
  chooseMaker: (input: { id: string; model: string; chat?: boolean } | { chat: boolean }) => api.put<MakersView>(`${BASE}/pictures/maker`, input),
  savePictureMakerKey: (provider: 'openai' | 'google', key: string | null) => api.put<MakersView>(`${BASE}/pictures/key`, { provider, key }),
  makePictures: (id: string, body: { id: string; lines: { words: string; target?: MakeTarget }[]; shape: PictureShape; count: number }) => api.post<MakeReply>(`${BASE}/sessions/${id}/pictures/make`, body),
  makeJob: (id: string, job: string) => api.get<MakeJob>(`${BASE}/sessions/${id}/pictures/make/${job}`),
  stopMake: (id: string, job: string) => api.post<{ stopped: boolean }>(`${BASE}/sessions/${id}/pictures/make/${job}/stop`, {}),
  madePictures: (id: string) => api.get<{ pictures: MadePicture[]; running: string | null }>(`${BASE}/sessions/${id}/pictures/made`),
  pinPicture: (id: string, shelf: string, picture: string) => api.post<PicturePinReply>(`${BASE}/sessions/${id}/pictures/pin`, { shelf, picture }),
  applyPictures: (id: string, applyId: string, fills: readonly PictureFill[], mode?: PicturesMode) =>
    api.post<PicturesApplied>(`${BASE}/sessions/${id}/pictures/apply`, { id: applyId, fills, ...(mode === undefined ? {} : { mode }) }),
  undoPictures: (id: string, from: number, to: number) => api.post<{ version: { n: number; name: string } | null; applied: boolean }>(`${BASE}/sessions/${id}/pictures/undo`, { from, to }),
  readsImages: (connectionId: string, model: string) => api.post<{ readsImages: boolean | null }>(`${BASE}/models/reads-images`, { connectionId, model }),
  stop: (id: string) => api.post<{ stopped: boolean }>(`${BASE}/sessions/${id}/stop`, {}),
  answer: (id: string, cardId: string, value: unknown) => api.post<{ answered: true }>(`${BASE}/sessions/${id}/answers`, { cardId, value }),
  eventsSince: (id: string, after: number) => api.get<{ events: DesignerEvent[]; last: number; more: boolean }>(`${BASE}/sessions/${id}/events-since?after=${String(after)}`),
  versions: (id: string) => api.get<{ available: boolean; versions: DesignerVersion[] }>(`${BASE}/sessions/${id}/versions`),
  restore: (id: string, n: number, record: boolean) =>
    api.post<{ version: { n: number; name: string } | null; applied: boolean }>(`${BASE}/sessions/${id}/versions/${String(n)}/restore`, { record }),
  architecture: (id: string) => api.get<ArchitectureDoc>(`${BASE}/sessions/${id}/architecture`),
  /** The app's files a person may open and save by hand, in the groups the Code tab draws. */
  files: (id: string) => api.get<DesignerFiles>(`${BASE}/sessions/${id}/files`),
  /** A hand save: each file whole, with the hash it had when it was opened. All of them are written, or none. */
  searchFiles: (id: string, find: { query: string; matchCase: boolean; wholeWord: boolean }) =>
    api.get<DesignerFilesFound>(`${BASE}/sessions/${id}/files/search?q=${encodeURIComponent(find.query)}${find.matchCase ? '&case=1' : ''}${find.wholeWord ? '&word=1' : ''}`),
  saveFiles: (id: string, files: readonly { path: string; content: string; base: string }[]) => api.put<DesignerFilesSaved>(`${BASE}/sessions/${id}/files`, { files }),
  /** One of the app's files a person may open, whole, with the hash it has now. */
  fileContent: (id: string, path: string) => api.get<{ path: string; content: string; hash: string }>(`${BASE}/sessions/${id}/files/content?path=${encodeURIComponent(path)}`),
  /** The app's phone side: how it stands, the door a phone comes through, this computer's addresses. */
  phone: (id: string) => api.get<PhoneStatus>(`${BASE}/sessions/${id}/phone`),
  /** A person's yes: add the phone app (or get its packages), build it and apply the app. Answers at once; watch `phone`. */
  phoneAdd: (id: string) => api.post<PhoneStatus>(`${BASE}/sessions/${id}/phone/add`, {}),
  phoneOpen: (id: string, address: string) => api.post<PhoneStatus>(`${BASE}/sessions/${id}/phone/open`, { address }),
  phoneStop: (id: string) => api.post<PhoneStatus>(`${BASE}/sessions/${id}/phone/stop`, {}),
  previewTicket: (id: string, to: string) => api.post<{ url: string; origin: string; seenAs?: string[] }>(`${BASE}/sessions/${id}/preview-ticket`, { to }),
  /** A one-use link that signs this project's local owner in from the system's browser, landing on `to` (a path). */
  browserLink: (to: string) => api.post<{ data: { url: string } }>('/api/v1/auth/design-link', { to }),
  setOwnerPassword: (input: { email: string; password: string }) => api.post<{ email: string }>(`${BASE}/owner-password`, input),
  skinApps: () => api.get<{ apps: SkinApp[] }>(`${BASE}/skins`),
  skinState: (id: string, catalog: boolean) => api.get<SkinState>(`${BASE}/sessions/${id}/skin${catalog ? '?catalog=true' : ''}`),
  /** Stage the skin as this person's draft for one surface of the install, then open a preview wearing it. */
  stageSkinDraft: (address: string, surface: string, files: Record<string, string>) =>
    api.put<{ draftId: string; bytes: number }>(`/api/v1/surfaces/${encodeURIComponent(address)}/customer-surfaces/${encodeURIComponent(surface)}/skin-draft`, { files }),
  previewSkinDraft: (address: string, surface: string, draft: string) =>
    api.post<{ url: string; expiresAt: number }>(`/api/v1/surfaces/${encodeURIComponent(address)}/customer-surfaces/${encodeURIComponent(surface)}/preview`, { skin: { draft } }),
  /** A frame of the preview on the preview's own address, wearing this person's newest draft; 404 `NO_PREVIEW` without one. */
  skinFrame: (id: string, path?: string) => api.post<SkinFrame>(`${BASE}/sessions/${id}/skin/frame`, path === undefined ? {} : { path }),
  /** A built-in look's copy, read by the frame wearing it: written into the skin, with what it could not take. */
  copySkinLook: (id: string, copy: SkinLookCopy) => api.put<{ losses: string[] }>(`${BASE}/sessions/${id}/skin/copy`, copy),
  /** Hand the frame's look check to the server, for the Designer's own check. */
  reportSkinRendered: (id: string, report: SkinRendered) => api.put<void>(`${BASE}/sessions/${id}/skin/rendered`, report),
  /** The person's own change to the skin's colours. */
  setSkinTokens: (id: string, patches: { light?: Record<string, string>; dark?: Record<string, string> }) => api.put<{ left: string[] }>(`${BASE}/sessions/${id}/skin/tokens`, patches),
  packSkin: (id: string, kind: 'private' | 'catalog') => api.post<{ fileName: string; key: string; version: string; integrity: string; tarball: string }>(`${BASE}/sessions/${id}/skin/pack`, { kind }),
  /** The shop's own package, uploaded as a sideload (the route checks its sha512), then used on the install. */
  uploadSkin,
  useSkin: (key: string, version: string, addresses: string[]) =>
    api.post<{ key: string; version: string; app: string; installs: { address: string; change: string }[] }>(`/api/v1/add-ons/skins/${encodeURIComponent(key)}/use`, { version, installs: addresses }),
  createSkinSession: (input: { connectionId: string; model: string; effort?: DesignerEffort; skin: { app: string; name: string; address?: string | null; from?: { kind: 'installed' | 'own'; key: string; version: string } | { kind: 'look'; id: string } }; text?: string }) =>
    api.post<{ session: DesignerSession; turn: number | null }>(`${BASE}/sessions`, { ...input, kind: 'skin', target: 'web' }),
  /** A site session: a new site, blank, under the name given, or one the project holds already. */
  createSiteSession: (input: { connectionId: string; model: string; site: { name: string } | { appKey: string } }) =>
    api.post<{ session: DesignerSession; turn: number | null }>(`${BASE}/sessions`, { ...input, kind: 'site', target: 'web' }),
  /** Whether this server makes sites, and the templates the list publishes now. */
  templates: () => api.get<{ sites: boolean; templates: SiteTemplate[] }>(`${BASE}/templates`),
  /** A remix of a listed template: a site session that waits on its Remix card (`remixCard`). Nothing is written yet. */
  startRemix: (input: { template: { key: string; version: string }; connectionId?: string; model?: string }) => api.post<{ session: { id: string }; appKey: string }>(`${BASE}/remix`, input),
  remixCard: (id: string) => api.get<{ card: RemixCard }>(`${BASE}/sessions/${id}/remix`),
  /** No: the session goes. Yes: the remix is written, applied and opened. 409 `KEY`: the key is taken. */
  answerRemix: (id: string, answer: RemixAnswer) =>
    api.post<{ declined: true } | { session: DesignerSession; appKey: string; applied: boolean; problems: string[] }>(`${BASE}/sessions/${id}/remix`, answer),
  createSession: (input: { appKey?: string; name?: string; /** The session's title until the Designer names the app. */ title?: string; /** A style picked at the start. */ style?: string; target: DesignerTarget; connectionId: string; model: string; effort?: DesignerEffort; text?: string; /** With `text`: this page will show the preview and say what it sees. */ sees?: boolean }) =>
    api.post<{ session: DesignerSession; turn: number | null }>(`${BASE}/sessions`, input),
  /** A site session's working document and the revision a save names as `baseRev`; `published`: the revision of the copy live on the site. */
  site: (id: string) => api.get<SiteReply>(`${BASE}/sessions/${id}/site`),
  /** A burst of the canvas's changes, saved at once as one version: 409 `SITE_REV` (with `rev`) when `baseRev` is not the working copy's. */
  siteOps: (id: string, body: { baseRev: number; ops: readonly SitePrimitive[]; undo?: boolean }) => api.post<SiteOpsReply>(`${BASE}/sessions/${id}/site/ops`, body),
  /** Rows a site entry shows, read as staff: its columns only, within its filter. 404 `SITE_ENTRY`, 409 `SITE_UNAPPLIED`. */
  siteRows: (id: string, entry: string, limit?: number) =>
    api.get<{ rows: SiteRow[] }>(`${BASE}/sessions/${id}/site/rows?${new URLSearchParams({ entry, ...(limit === undefined ? {} : { limit: String(limit) }) }).toString()}`),
  /** Let the site's forms write new rows into an app table (its forms entry): 404 `SITE_TABLE`, 422 `SITE_FORM_ENTRY` or `SITE_CHECK`. */
  siteFormEntry: (id: string, body: { table: string; writable: readonly string[]; requires: readonly string[] }) =>
    api.post<{ applied: boolean; version: number }>(`${BASE}/sessions/${id}/site/form-entry`, body),
  /** The operator's start prompt, run once after the first-run account step: 404 without one, 409 once it ran. */
  startPrompt: () => api.post<{ sessionId: string; turn: number }>(`${BASE}/start-prompt`, {}),
};

export const designerStateQuery = () => queryOptions({ queryKey: designerKeys.state, queryFn: designerApi.state });
export const figmaQuery = () => queryOptions({ queryKey: designerKeys.figma, queryFn: designerApi.figma, staleTime: 30_000, retry: false });
export const yourAppsQuery = () => queryOptions({ queryKey: designerKeys.apps, queryFn: designerApi.yourApps });
export const catalogQuery = () => queryOptions({ queryKey: designerKeys.catalog, queryFn: designerApi.catalog, staleTime: 5 * 60_000, retry: false });
export const modelsQuery = () => queryOptions({ queryKey: designerKeys.models, queryFn: designerApi.models, staleTime: 30_000 });
export const sessionQuery = (id: string) => queryOptions({ queryKey: designerKeys.session(id), queryFn: () => designerApi.session(id) });
export const versionsQuery = (id: string) => queryOptions({ queryKey: designerKeys.versions(id), queryFn: () => designerApi.versions(id) });
export const architectureQuery = (id: string) => queryOptions({ queryKey: designerKeys.architecture(id), queryFn: () => designerApi.architecture(id) });
