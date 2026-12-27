// SPDX-License-Identifier: MIT
/**
 * Zod schemas for `/api/v1/designer/*`.
 *
 * SYNC NOTE: the dashboard's mirror is `apps/dashboard/src/designer/api.ts`, a
 * type-only copy (the dashboard may not import server code). The replies are
 * un-enveloped, like the assistant's.
 */
import { RUN_EFFORTS } from '@adminium/llm';
import { SITE_OPS_MAX } from '@adminium/site';
import { z } from 'zod';

import { LICENCE_CODES } from '../../designer/licences.js';
import { SITE_RENDERED_CODES, SITE_RENDERED_FRAMES, SITE_RENDERED_KEPT } from '../../designer/site/rendered.js';
import { PICTURE_PAGES_MAX, PICTURE_SHAPES, SOURCE_NAMES } from '../../designer/pictures.js';
import { LEFT_OUT_REASONS, type LeftOutReason } from '../../designer/html-import/judge.js';

const target = z.enum(['auto', 'dashboard', 'web', 'mobile']);

export const designerSession = z.object({
  id: z.string(),
  appKey: z.string(),
  title: z.string(),
  target,
  connectionId: z.string(),
  model: z.string(),
  /** How hard the model is asked to work; absent at the model's own default. */
  effort: z.enum(RUN_EFFORTS).optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
  turns: z.number().int(),
  version: z.number().int().nullable(),
  createdApp: z.boolean(),
  tokens: z.object({ in: z.number().int(), out: z.number().int() }),
  /** A skin session (`designer/skin/`) or a site session (`designer/site/`): absent for an app's. */
  kind: z.enum(['skin', 'site']).optional(),
  skin: z
    .object({
      folder: z.string(),
      app: z.string(),
      contract: z.string(),
      address: z.string().nullable(),
      from: z.object({ kind: z.enum(['blank', 'built-in', 'installed', 'catalog', 'own']) }).passthrough(),
    })
    .optional(),
  /**
   * A site session's site: the app whose `site/` it edits. `remix`: the session began as a remix of a catalog template,
   * `asking` while its Remix card waits for the person's answer (nothing of the site is written yet), `done` after.
   */
  site: z.object({ appKey: z.string(), remix: z.object({ state: z.enum(['asking', 'done']), key: z.string(), version: z.string() }).optional() }).optional(),
});

/** A card as the page draws it. Its fields depend on its type. */
export const designerCard = z.object({ id: z.string(), type: z.enum(['question', 'package', 'needs', 'pictures', 'add-on', 'app', 'template', 'rows', 'removal', 'spots', 'keep-spot', 'html-plan', 'access-change', 'skins', 'site-reach']) }).passthrough();

/** An event as the page reads it. Its fields depend on its kind. */
export const designerEvent = z.object({ seq: z.number().int(), turn: z.number().int(), at: z.number(), kind: z.string() }).passthrough();

export const designerSessionParams = z.object({ id: z.string().regex(/^ds_[0-9a-z]{24}$/) });

export const designerStateReply = z.object({
  mode: z.enum(['local', 'live']),
  /** The folder's name, for the page's title. */
  project: z.string(),
  limits: z.object({ maxSteps: z.number().int(), turnTokens: z.number().int(), sessionTokens: z.number().int() }),
  active: z.object({ sessionId: z.string(), turn: z.number().int() }).nullable(),
  /** Whether the person asking is the owner `design` made, still with no password: the dashboard then offers to set one. */
  ownerNeedsPassword: z.boolean(),
  /** Names in the project's `.env` or config that were not obeyed, because the host decides them. Empty on a terminal. */
  ignoredEnv: z.array(z.string()),
});

/** `POST /designer/start-prompt`: the session the operator's start prompt runs in, and its turn. */
export const designerStartPromptReply = z.object({ sessionId: z.string(), turn: z.number().int() });
/** The start template's Remix card, waiting in a site session of its own: open `/design/<sessionId>`. */
export const designerStartTemplateReply = z.object({ sessionId: z.string(), appKey: z.string() });

export const designerOwnerPasswordBody = z.object({ email: z.string().min(3).max(254), password: z.string().min(1).max(1024) });
export const designerOwnerPasswordReply = z.object({ email: z.string() });

export const designerAppsReply = z.object({
  apps: z.array(
    z.object({
      key: z.string(),
      name: z.string(),
      /** The newest version of its newest session, or null. */
      version: z.number().int().nullable(),
      editedAt: z.number().nullable(),
      /** The newest session "Continue" opens; a site's is its newest site session, never a chat on its app. */
      sessionId: z.string().nullable(),
      /** The app is a site: a session on it is a site session (`site.appKey`). */
      site: z.boolean(),
      /** Every session on this app, newest first (the newest fifty): an earlier chat stays readable after a new session. */
      sessions: z.array(z.object({ id: z.string(), title: z.string(), updatedAt: z.number(), turns: z.number().int() })),
    }),
  ),
});

export const designerSessionCreateBody = z.object({
  appKey: z.string().max(80).optional(),
  name: z.string().max(80).optional(),
  /** The session's title until the Designer names the app: the first words of the request. */
  title: z.string().max(80).optional(),
  target: target.default('auto'),
  connectionId: z.string().max(64),
  model: z.string().min(1).max(200),
  effort: z.enum(RUN_EFFORTS).optional(),
  /** A style picked at the start, a design skill's key; left out to let the Designer choose. */
  style: z.string().regex(/^[a-z][a-z0-9-]{1,39}$/).optional(),
  /** The first message. Without it the session opens with no turn: "Continue" on an app no session built. */
  text: z.string().min(1).max(20_000).optional(),
  /** With a first message: the page that sends it will show the preview, and say what it sees of each build. */
  sees: z.boolean().optional(),
  /** A skin, not an app (`designer/skin/`): which marketplace app it is for, what it is called, and whose shop the preview wears it on. */
  kind: z.enum(['skin', 'site']).optional(),
  skin: z
    .object({
      app: z.string().regex(/^[a-z][a-z0-9-]{0,47}$/),
      name: z.string().min(1).max(60),
      address: z.string().max(200).nullable().optional(),
      /**
       * What to start from, absent for a blank: a skin on this server (a copy of it, or the shop's own next version),
       * or one of the app's built-in looks (`look`, one of its contract's `looks`), read off the preview wearing it.
       */
      from: z
        .union([z.object({ kind: z.enum(['installed', 'own']), key: z.string().max(80), version: z.string().max(64) }), z.object({ kind: z.literal('look'), id: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/) })])
        .optional(),
    })
    .optional(),
  /** A site (`designer/site/`), only where the server has sites: a new one by its name, or a site app of the folder by its key. */
  site: z.object({ name: z.string().min(1).max(80).optional(), appKey: z.string().max(80).optional() }).strict().optional(),
});

const styleKey = z.string().regex(/^[a-z][a-z0-9-]{1,39}$/);
const swatch = z.object({ bg: z.string(), text: z.string(), accent: z.string() });
/** A look as the page is told it. `earlier`: kept before styles, drawn as it was until a style is picked. */
const publicLook = z.object({ skill: z.string(), title: z.string(), origin: z.enum(['built-in', 'project', 'earlier']), accent: z.string().optional(), swatch: swatch.optional(), pictures: z.enum(['placeholders', 'choose']).optional() });

export const designerSessionReply = z.object({
  session: designerSession,
  waiting: z.array(designerCard),
  active: z.boolean(),
  /** The look of the app's own screens, when it can be changed from the page; null for an app with no screens, or a copy of a published one. */
  look: publicLook.nullable(),
});

/** `direction` is the name this took before styles: read as the style of that name. */
export const designerLookBody = z
  .object({ skill: styleKey.optional(), direction: z.enum(['clean', 'warm', 'bold', 'calm']).optional(), accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional() })
  .refine((body) => body.skill !== undefined || body.direction !== undefined, { message: 'Give a style.' });
export const designerLookReply = z.object({
  look: publicLook,
  version: z.object({ n: z.number().int(), name: z.string() }).nullable(),
  applied: z.boolean(),
});

export const designerStyleUploadQuery = z.object({ filename: z.string().min(1).max(300) });
export const designerStyleAddedReply = z.object({ key: z.string(), left: z.array(z.string()) });
export const designerStyleParams = z.object({ key: z.string().regex(/^[a-z][a-z0-9-]{1,39}$/) });
export const designerStyleRemovedReply = z.object({ removed: z.literal(true) });
export const designerStylesReply = z.object({
  styles: z.array(
    z.object({
      key: z.string(),
      title: z.string(),
      description: z.string(),
      origin: z.enum(['built-in', 'project']),
      /** False for a style of words alone: applying it takes a turn. */
      hasTheme: z.boolean(),
      hasPreview: z.boolean(),
      swatch: swatch.optional(),
      /** Why it cannot be used, in a sentence. */
      problem: z.string().optional(),
    }),
  ),
});

export const designerSessionCreateReply = z.object({ session: designerSession, turn: z.number().int().nullable() });

/**
 * A remix of a site template the catalog lists: `POST /designer/remix` with `{template: {key, version}}` → 201
 * `{session: {id}, appKey}`, and nothing more (the desktop app reads this shape). The session waits on its Remix card,
 * read at `GET /designer/sessions/:id/remix`; nothing is written until the person answers it at
 * `POST /designer/sessions/:id/remix`.
 */
export const designerRemixBody = z
  .object({
    template: z.object({ key: z.string().regex(/^[a-z][a-z0-9-]{1,79}$/), version: z.string().min(1).max(64) }).strict(),
    /** The model the site session runs on; the server's own when left out. */
    connectionId: z.string().max(64).optional(),
    model: z.string().min(1).max(200).optional(),
  })
  .strict();
const remixTable = z.object({ table: z.string(), columns: z.array(z.string()) });
/** What the person is shown before anything is written: the template, what its site shows and takes, the mail its rules send, the add-ons it needs. */
export const designerRemixCard = z.object({
  template: z.object({ key: z.string(), version: z.string(), name: z.string(), author: z.string(), reviewed: z.boolean(), file: z.string().optional() }),
  name: z.string(),
  appKey: z.string(),
  shows: z.array(remixTable),
  takes: z.array(remixTable),
  sends: z.array(z.object({ rule: z.string(), table: z.string().nullable() })),
  addOns: z.array(z.object({ key: z.string(), name: z.string(), publisher: z.string().nullable() })),
  sampleRows: z.number().int(),
});
export const designerRemixReply = z.object({ session: z.object({ id: z.string() }).strict(), appKey: z.string() }).strict();
export const designerRemixCardReply = z.object({ card: designerRemixCard });
/** `GET /designer/templates`: whether this server makes sites, and the templates the list publishes now, in the server's words. */
export const designerTemplatesReply = z.object({
  sites: z.boolean(),
  /** `bundled`: it came with this build, shown because the templates list can't be read. */
  templates: z.array(z.object({ key: z.string(), version: z.string(), name: z.string(), author: z.string(), line: z.string(), bundled: z.boolean().optional() })),
});
/** The answer to the Remix card: no, or yes with the name and key (the card's when left out) and the add-ons to install. */
export const designerRemixAnswerBody = z.discriminatedUnion('accept', [
  z.object({ accept: z.literal(false) }).strict(),
  z
    .object({
      accept: z.literal(true),
      name: z.string().min(1).max(80).optional(),
      appKey: z.string().regex(/^[a-z][a-z0-9-]{1,39}$/).optional(),
      addOns: z.array(z.string().regex(/^[a-z][a-z0-9-]{1,79}$/)).max(24).optional(),
    })
    .strict(),
]);
export const designerRemixAnswerReply = z.union([
  z.object({ declined: z.literal(true) }),
  z.object({ session: designerSession, appKey: z.string(), applied: z.boolean(), problems: z.array(z.string()) }),
]);

export const designerSessionPatchBody = z.object({
  title: z.string().min(1).max(80).optional(),
  connectionId: z.string().max(64).optional(),
  model: z.string().min(1).max(200).optional(),
  /** `null` goes back to the model's own default. */
  effort: z.enum(RUN_EFFORTS).nullable().optional(),
});

export const designerTurnBody = z.object({
  text: z.string().min(1).max(20_000),
  /** Files already uploaded to this session, by the ids the upload answered with. */
  attachments: z.array(z.string().regex(/^att_[0-9a-f]{20}$/)).max(8).optional(),
  /** The page that sends this shows the preview, and will say what it sees of each build. */
  sees: z.boolean().optional(),
  /** The element of the preview the person pointed at, as the screen said it. The server holds each value to its shape, and refuses what is no element. */
  picked: z
    .object({
      side: z.enum(['staff', 'customer']),
      path: z.string().max(1000),
      page: z.number().nullable().optional(),
      part: z.string().max(300),
      text: z.string().max(400).optional(),
      label: z.string().max(400).optional(),
      within: z.array(z.string().max(200)).max(8).optional(),
      nth: z.number().optional(),
      of: z.number().optional(),
      width: z.number().optional(),
      height: z.number().optional(),
    })
    .optional(),
  /**
   * A site session only (422 `TURN_SELECTED` otherwise): what the person selected on the canvas, a page of the working
   * copy and a node on it, or `node: null` for the page itself (422 when either is not there). The server words it to
   * the model from its own copy, the node's words quoted as data; `turn-started` carries it back as sent.
   */
  selected: z.object({ page: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/), node: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/).nullable() }).optional(),
});

/** What the preview saw of the app's screen: what is measurably broken on it, and a picture of it as a JPEG data address. */
export const designerSightBody = z.object({
  side: z.enum(['staff', 'customer']),
  width: z.number().int().min(200).max(6000),
  /** What was measured: each a kind from a closed list with a few values. Anything else is left out by the server. */
  faults: z.array(z.record(z.string(), z.union([z.string().max(200), z.number()]))).max(40),
  picture: z.string().max(1_000_000).optional(),
  /** The page's own path on that side, as the screen said it. The server tidies it, and reads anything that is no path as the first page. */
  path: z.string().max(1000).optional(),
  /** Which look the page was drawn in: the preview follows the Designer's light or dark. */
  scheme: z.enum(['light', 'dark']).optional(),
  /** The page was out of sight (its tab in the background) and sent no picture of itself. */
  hidden: z.literal(true).optional(),
});
export const designerSightReply = z.object({ kept: z.boolean() });

export const designerAttachment = z.object({
  id: z.string(),
  label: z.string(),
  kind: z.enum(['image', 'csv', 'font', 'doc', 'html', 'css', 'site']),
  mediaType: z.string(),
  bytes: z.number().int(),
  rows: z.number().int().optional(),
  columns: z.array(z.string()).optional(),
  /** An HTML site's pages and files kept, and what was left out (the first of them) with how many there were. */
  pages: z.number().int().optional(),
  files: z.number().int().optional(),
  leftOut: z.array(z.object({ file: z.string(), reason: z.enum(Object.keys(LEFT_OUT_REASONS) as [LeftOutReason, ...LeftOutReason[]]) })).optional(),
  leftOutCount: z.number().int().optional(),
});
/** A reply with no body. */
export const designerNothingReply = z.null();
export const designerSiteFromProjectBody = z.object({
  /** A name the listing gave: never a path. */
  name: z.string().min(1).max(120),
  replace: z.string().regex(/^att_[0-9a-f]{20}$/).optional(),
});
export const designerHtmlSitesReply = z.object({
  templates: z.array(z.object({ name: z.string(), usable: z.boolean() })),
  more: z.number().int(),
  /** Why the folder the project was made in was not copied in as an HTML site; said once. */
  note: z.object({ name: z.string(), why: z.string() }).nullable(),
});
export const designerSiteQuery = z.object({
  /** The zip's name, or the folder's the page packed: the site is called by it. */
  filename: z.string().min(1).max(300),
  /** The site this one replaces, as the person said after being asked: without it, a session that holds a site keeps it. */
  replace: z.string().regex(/^att_[0-9a-f]{20}$/).optional(),
});
export const designerAttachmentQuery = z.object({
  filename: z.string().min(1).max(300),
  /** A part of a tall picture this session holds, as the page cut it for a model to read: the picture's id, which part (from 1, the top), and how many. */
  part_of: z.string().regex(/^att_[0-9a-f]{20}$/).optional(),
  part: z.coerce.number().int().min(1).max(8).optional(),
  parts: z.coerce.number().int().min(2).max(8).optional(),
  /** A picture's colours as the page read them: `rrggbb:share` (share in thousandths), the most first. */
  palette: z
    .string()
    .regex(/^[0-9a-f]{6}:\d{1,4}(,[0-9a-f]{6}:\d{1,4}){0,15}$/)
    .optional(),
  /** A frame the person imported from Figma (`POST /designer/figma/import`): the server copies in its own bytes, and no body is sent. */
  figma: z.string().regex(/^imp_[0-9a-f]{24}$/).optional(),
  /** Which half of that import: its picture or its design document. */
  figma_part: z.enum(['picture', 'outline']).optional(),
});
export const designerAttachmentParams = z.object({ id: z.string().regex(/^ds_[0-9a-z]{24}$/), attachment: z.string().regex(/^att_[0-9a-f]{20}$/) });
export const designerPictureThumbParams = z.object({ id: z.string().regex(/^ds_[0-9a-z]{24}$/), shelf: z.string().regex(/^shelf_[0-9a-f]{16}$/), picture: z.string().regex(/^pic_[0-9a-f]{12}$/) });
export const designerAttachmentReply = z.object({ attachment: designerAttachment });

const designerShelfId = z.string().regex(/^shelf_[0-9a-f]{16}$/);
const designerPictureId = z.string().regex(/^pic_[0-9a-f]{12}$/);
export const designerPictureSearchQuery = z.object({
  q: z.string().max(200),
  source: z.enum(SOURCE_NAMES),
  shape: z.enum(PICTURE_SHAPES).optional(),
  page: z.coerce.number().int().min(1).max(PICTURE_PAGES_MAX).optional(),
  shelf: designerShelfId.optional(),
});
const designerFoundPicture = z.object({
  id: z.string(),
  title: z.string(),
  creator: z.string(),
  source: z.string(),
  licence: z.object({ code: z.enum(LICENCE_CODES), name: z.string() }),
  page: z.string(),
  shown: z.literal(true).optional(),
});
export const designerPictureSearchReply = z.discriminatedUnion('state', [
  z.object({ state: z.literal('ok'), shelf: z.string(), pictures: z.array(designerFoundPicture), more: z.boolean(), page: z.number().int(), q: z.string().optional() }),
  z.object({ state: z.literal('busy'), source: z.enum(SOURCE_NAMES), minutes: z.number().int() }),
  z.object({ state: z.literal('refused'), source: z.enum(SOURCE_NAMES) }),
  z.object({ state: z.literal('off') }),
  z.object({ state: z.literal('failed') }),
]);
const designerLicenceCode = z.enum(LICENCE_CODES);
export const designerPicturesReply = z.object({
  ownBuild: z.boolean(),
  spots: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      shape: z.enum(PICTURE_SHAPES),
      shows: z.string(),
      search: z.string(),
      version: z.string(),
      thumb: z.string().nullable(),
      words: z.string(),
      alt: z.string(),
      decorative: z.boolean(),
      licence: z.object({ code: designerLicenceCode, name: z.string(), title: z.string(), creator: z.string() }).nullable(),
    }),
  ),
  tables: z.array(
    z.object({
      table: z.string(),
      label: z.string(),
      column: z.string(),
      rows: z.array(z.object({ row: z.number().int(), label: z.string(), version: z.string(), thumb: z.string().nullable(), words: z.string() })),
      people: z.boolean(),
      groups: z.array(z.object({ column: z.string(), label: z.string(), values: z.array(z.object({ value: z.string(), rows: z.array(z.number().int()), words: z.string() })) })),
    }),
  ),
  inApp: z.array(z.object({ key: z.string(), name: z.string(), thumb: z.string(), licence: designerLicenceCode })),
  /** Null for an app whose look was kept before styles: it keeps no choice, and the dialog asks none. */
  mode: z.enum(['placeholders', 'choose']).nullable(),
  legacy: z.number().int(),
  sources: z.array(z.object({ name: z.string(), busy: z.number().int().nullable() })),
  unsplash: z.enum(['ok', 'closed']),
  /** Which picture keys are kept, where the dialog may take one (the desktop app); null elsewhere. Never a key itself. */
  keys: z.object({ Pexels: z.boolean(), Unsplash: z.boolean(), keeping: z.enum(['key-store', 'plain']), pages: z.object({ Pexels: z.string(), Unsplash: z.string() }) }).nullable(),
  version: z.number().int().nullable(),
});
/** A picture source's key, given in the dialog: `null` takes it away. A key is letters, digits, `-` and `_`. */
export const designerPictureKeyBody = z
  .object({
    source: z.enum(['Pexels', 'Unsplash']),
    key: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{8,200}$/)
      .nullable(),
  })
  .strict();
export const designerPictureKeyReply = z.object({ keys: z.object({ Pexels: z.boolean(), Unsplash: z.boolean(), keeping: z.enum(['key-store', 'plain']), pages: z.object({ Pexels: z.string(), Unsplash: z.string() }) }) });
export const designerPictureFileQuery = z.object({ path: z.string().min(1).max(300) });
const designerFillFrom = z.union([
  z.object({ shelf: designerShelfId, picture: designerPictureId }).strict(),
  z.object({ attachment: z.string().regex(/^att_[0-9a-f]{20}$/) }).strict(),
  z.object({ file: z.string().min(1).max(200) }).strict(),
  z.object({ placeholder: z.literal(true) }).strict(),
]);
export const designerPicturesApplyBody = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  fills: z
    .array(
      z
        .object({
          spot: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/).optional(),
          row: z.object({ table: z.string().min(1).max(200), row: z.number().int().min(1).max(10_000) }).optional(),
          version: z.string().regex(/^[0-9a-f]{16}$/),
          from: designerFillFrom,
          alt: z.string().max(1000).optional(),
          decorative: z.boolean().optional(),
        })
        .refine((fill) => (fill.spot === undefined) !== (fill.row === undefined), { message: 'Each fill names a spot or a row, not both.' }),
    )
    .max(60),
  /** What a design does with the page's pictures from now on, chosen in the dialog's footer: saved with this Apply. */
  mode: z.enum(['placeholders', 'choose']).optional(),
}).refine((body) => body.fills.length > 0 || body.mode !== undefined, { message: 'An Apply changes a picture, or what a design does with pictures.' });
export const designerPicturesApplyReply = z.object({
  results: z.array(z.object({ target: z.string(), state: z.enum(['applied', 'conflict', 'gone']), small: z.literal(true).optional() })),
  version: z.object({ n: z.number().int(), name: z.string() }).nullable(),
  applied: z.boolean(),
  before: z.number().int().nullable(),
});
export const designerPicturesUndoBody = z.object({ from: z.number().int().min(1), to: z.number().int().min(0) });

// ─── pictures made with AI ─────────────────────────────────────────
const designerMakeTarget = z.union([
  z.object({ spot: z.string().regex(/^[a-z0-9-]{1,40}$/) }).strict(),
  z.object({ table: z.string().min(1).max(120), row: z.number().int().min(1).max(10_000) }).strict(),
  z.object({ table: z.string().min(1).max(120), column: z.string().min(1).max(120), value: z.string().max(80) }).strict(),
]);
/** A made picture as the page sees it: our ids, the target's name, the service's label and model, the words. */
const designerMadePicture = z.object({
  id: designerPictureId,
  shelf: designerShelfId,
  title: z.string(),
  creator: z.string(),
  source: z.literal('AI'),
  licence: z.object({ code: z.literal('made'), name: z.string() }),
  page: z.literal(''),
  made: z.object({ label: z.string(), model: z.string(), words: z.string() }),
  target: designerMakeTarget.nullable(),
  pinned: z.boolean(),
  at: z.number(),
});
const designerLeft = z.object({ mine: z.number().int(), all: z.number().int() });
export const designerMakeJob = z.object({
  job: z.string(),
  state: z.enum(['running', 'done', 'stopped', 'lost']),
  stoppedBy: z.string().optional(),
  label: z.string(),
  model: z.string(),
  lines: z.array(
    z.object({
      target: designerMakeTarget.nullable(),
      name: z.string(),
      asked: z.number().int(),
      made: z.number().int(),
      refused: z.number().int(),
      failed: z.number().int(),
      state: z.enum(['waiting', 'making', 'done', 'gone']),
      code: z.string().optional(),
      pictures: z.array(designerMadePicture),
    }),
  ),
  left: designerLeft,
});
export const designerMakeBody = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
    lines: z.array(z.object({ words: z.string().min(1).max(2000), target: designerMakeTarget.optional() }).strict()).min(1).max(12),
    shape: z.enum(PICTURE_SHAPES),
    count: z.number().int().min(1).max(4),
  })
  .strict()
  .refine((body) => body.lines.length === 1 || body.count === 1, { message: 'A batch makes one picture a line.' });
const makerStates = ['none', 'changed', 'model-gone', 'not-here', 'off', 'switched-off'] as const;
export const designerMakeReply = z.discriminatedUnion('state', [
  z.object({ state: z.literal('accepted'), job: designerMakeJob }),
  z.object({ state: z.literal('allowance'), left: designerLeft, resetsAt: z.number() }),
  z.object({ state: z.literal('busy'), job: z.string().nullable() }),
  z.object({ state: z.literal('full') }),
  z.object({ state: z.literal('none') }),
  z.object({ state: z.literal('changed') }),
  z.object({ state: z.literal('model-gone') }),
  z.object({ state: z.literal('not-here') }),
  z.object({ state: z.literal('off') }),
  z.object({ state: z.literal('switched-off') }),
]);
export const designerMakeJobParams = z.object({ id: z.string().regex(/^ds_[0-9a-z]{24}$/), job: z.string().regex(/^job_[0-9a-f]{16}$/) });
export const designerMadeReply = z.object({ pictures: z.array(designerMadePicture), running: z.string().nullable() });
export const designerMakersReply = z.object({
  makers: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['openai', 'openai-compatible', 'google']),
      label: z.string(),
      local: z.boolean(),
      models: z.array(z.string()),
      listed: z.enum(['ok', 'unreachable']),
    }),
  ),
  chosen: z.object({ id: z.string(), label: z.string(), model: z.string(), local: z.boolean() }).nullable(),
  state: z.enum(['ok', ...makerStates]),
  usd: z.number().nullable(),
  left: designerLeft,
  limits: designerLeft,
  resetsAt: z.number(),
  chat: z.boolean(),
  canChoose: z.boolean(),
});
/** An OpenAI or Google key for pictures only: `null` takes it away. */
export const designerPictureMakerKeyBody = z
  .object({ provider: z.enum(['openai', 'google']), key: z.string().trim().regex(/^[A-Za-z0-9_.-]{20,300}$/).nullable() })
  .strict();
export const designerMakerBody = z.union([
  z.object({ id: z.enum(['database', 'env:openai', 'env:openai-compatible', 'env:ollama', 'google']), model: z.string().min(1).max(120), chat: z.boolean().optional() }).strict(),
  z.object({ chat: z.boolean() }).strict(),
]);
export const designerPicturePinBody = z.object({ shelf: designerShelfId, picture: designerPictureId });
export const designerPicturePinReply = z.discriminatedUnion('state', [
  z.object({ state: z.literal('kept'), small: z.boolean(), shown: z.literal(true).optional() }),
  z.object({ state: z.literal('gone') }),
  z.object({ state: z.literal('failed') }),
]);
export const designerReadsImagesBody = z.object({ connectionId: z.string().min(1).max(200), model: z.string().min(1).max(200) });
export const designerReadsImagesReply = z.object({ readsImages: z.boolean().nullable() });
export const designerTurnReply = z.object({ turn: z.number().int() });
export const designerStopReply = z.object({ stopped: z.boolean() });
export const designerAnswerBody = z.object({ cardId: z.string().max(64), value: z.unknown() });
export const designerAnswerReply = z.object({ answered: z.literal(true) });

export const designerVersionsReply = z.object({
  /** False when git is not on this machine: the page says versions are off. */
  available: z.boolean(),
  versions: z.array(z.object({ n: z.number().int(), name: z.string(), at: z.number(), current: z.boolean() })),
});
export const designerVersionParams = designerSessionParams.extend({ n: z.coerce.number().int().min(0).max(100_000) });
export const designerRestoreBody = z.object({ record: z.boolean().default(true) });
export const designerRestoreReply = z.object({
  version: z.object({ n: z.number().int(), name: z.string() }).nullable(),
  applied: z.boolean(),
});

/** What has the app's folder: a turn, or something a person does from the page. */
const designerBusy = z.enum(['turn', 'save', 'style', 'restore', 'start', 'pictures', 'site']);
const designerFileHash = z.string().regex(/^[0-9a-f]{64}$/);
/** A file's path in the project. Held against the server's own list, as a string; its shape is not what lets it in. */
const designerFilePath = z.string().min(1).max(300);

/** The files of an app a person may open and save by hand, in the groups the page draws. */
export const designerFilesReply = z.object({
  groups: z.array(
    z.object({
      key: z.enum(['customer', 'staff', 'mobile', 'dashboard', 'settings']),
      files: z.array(z.object({ path: z.string(), label: z.string(), hash: designerFileHash, size: z.number().int(), note: z.enum(['brief']).optional() })),
    }),
  ),
  busy: designerBusy.nullable(),
  version: z.number().int().nullable(),
});
export const designerFileQuery = z.object({ path: designerFilePath });
export const designerFileReply = z.object({ path: z.string(), content: z.string(), hash: designerFileHash });
/** A search of those files: the words as they are (no pattern), and how they are held against the text. */
export const designerFileSearchQuery = z.object({ q: z.string().min(1).max(200), case: z.enum(['1']).optional(), word: z.enum(['1']).optional() });
export const designerFileSearchReply = z.object({
  files: z.array(
    z.object({
      path: z.string(),
      hash: designerFileHash,
      hits: z.array(z.object({ line: z.number().int(), col: z.number().int(), len: z.number().int(), text: z.string(), at: z.number().int() })),
    }),
  ),
  more: z.boolean(),
});
/** A hand save: each file whole, with the hash it had when the person opened it. */
export const designerFilesSaveBody = z.object({
  files: z
    .array(z.object({ path: designerFilePath, content: z.string().max(262_144), base: designerFileHash }))
    .min(1)
    .max(40),
});
/**
 * A site's canvas saves a burst: `POST /designer/sessions/:id/site/ops`.
 *
 *   baseRev   the document's `rev` the operations were made against
 *   ops       1 to 500 of `@adminium/site`'s operations (`insert`, `remove`, `move`, `set`, `word`, `duplicate`,
 *             `wrap`), each judged by `applySiteSave`; the whole save is refused when one is
 *   undo      the canvas's own undo or redo: the primitives are applied as they are given (never the Designer's)
 *
 * 200 `{rev, applied, inverse, version}`: the revision now, the primitives as applied (marks included) and what undoes
 * them, and the version the burst was saved as (null with versions off or nothing changed). Nothing is checked, built
 * or applied. 409 `CONFLICT` with `reason`: `SITE_REV` (stale `baseRev`; `rev` names the revision now), `SITE_GONE`
 * (an operation's target or list is gone; `rev`, `op`), `TURN_RUNNING`/`DESIGNER_BUSY` (one writer at a time),
 * `NOT_A_SITE`. 422 `SITE_OPS` with `code`, `op`, `problems`: the save is no save, or what it makes does not read.
 * 404 `SITES_OFF` on a server without sites. Taken on trials too: it writes a document, never code.
 */
export const designerSiteOpsBody = z.object({
  baseRev: z.number().int().min(0),
  ops: z.array(z.record(z.string(), z.unknown())).min(1).max(SITE_OPS_MAX),
  undo: z.boolean().optional(),
});
const sitePrimitives = z.array(z.record(z.string(), z.unknown()));
export const designerSiteOpsReply = z.object({
  rev: z.number().int(),
  applied: sitePrimitives,
  inverse: sitePrimitives,
  version: z.object({ n: z.number(), name: z.string() }).nullable(),
});
/**
 * A site session's working copy, as the canvas opens it: `GET /designer/sessions/:id/site` → `{document, rev,
 * published}`. `rev` is what `site/ops` checks `baseRev` against; `published` is the published copy's revision, or null
 * while the site was never published.
 */
export const designerSiteReply = z.object({ rev: z.number().int(), document: z.record(z.string(), z.unknown()), published: z.object({ rev: z.number().int() }).nullable() });
/**
 * What a site's canvas saw as it drew the working copy: `PUT /designer/sessions/:id/site/rendered` → 204. Kept in this
 * server's memory, the newest per session (`designer/site/rendered.ts`), and told to the next turn and `check_site` as
 * data; it never blocks a Publish.
 *
 *   rev        the working copy's revision the canvas drew
 *   page       the page drawn, by its id
 *   frame      the width it was drawn at: desktop, tablet or phone
 *   theme      light or dark; lang: the language drawn ('' for the site's default)
 *   findings   up to 60: {level: must-fix | should-fix | note, code: overflow | contrast | empty-section,
 *              node?: the element's id, words: what a person would read}
 *
 * 404 `SITES_OFF`; 409 `NOT_A_SITE`.
 */
const siteRenderedFinding = z
  .object({
    level: z.enum(['must-fix', 'should-fix', 'note']),
    code: z.enum(SITE_RENDERED_CODES),
    node: z.string().regex(/^[A-Za-z0-9_-]{1,80}$/).optional(),
    words: z.string().max(400),
  })
  .strict();
export const designerSiteRenderedBody = z
  .object({
    rev: z.number().int().min(0),
    page: z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),
    frame: z.enum(SITE_RENDERED_FRAMES),
    theme: z.enum(['light', 'dark']),
    lang: z.string().max(35),
    findings: z.array(siteRenderedFinding).max(SITE_RENDERED_KEPT),
  })
  .strict();
/**
 * Publish a site: `POST /designer/sessions/:id/site/publish` with `{rev}` → 200 `{published: {rev}}`. The working copy
 * at `rev` becomes what visitors get (`site/.published/site.json`), and the session's pages are told with a
 * `site-published` event. 409 `CONFLICT` `SITE_REV` (`rev`: the revision now) when `rev` is not the working copy's,
 * or `TURN_RUNNING`/`DESIGNER_BUSY` (one writer at a time); 422 `SITE_CHECK` with `blocking` and `advice` (each
 * `{code, where, words}`) while `check_site` finds something that stops it, and nothing is written; 404 `SITES_OFF`;
 * 409 `NOT_A_SITE`.
 */
export const designerSitePublishBody = z.object({ rev: z.number().int().min(0) }).strict();
export const designerSitePublishReply = z.object({ published: z.object({ rev: z.number().int() }) });
const columnRef = z.string().regex(/^[a-z][a-z0-9_]{0,62}$/);
export const designerSiteFormEntryBody = z.object({ table: columnRef, writable: z.array(columnRef).min(1).max(30), requires: z.array(columnRef).max(30).default([]) }).strict();
export const designerSiteFormEntryReply = z.object({ applied: z.boolean(), version: z.object({ n: z.number().int(), name: z.string() }).nullable() });
/**
 * What visitors get, for the canvas's "Preview as visitor": `GET /designer/sessions/:id/site/published` →
 * `{rev, document, at}`, the published copy where the site door reads it, and `at` the ISO time it was published (kept
 * beside it by Publish; null for a copy published before that was kept). 404 `SITE_UNPUBLISHED` when there is none.
 */
export const designerSitePublishedReply = z.object({ rev: z.number().int(), document: z.record(z.string(), z.unknown()), at: z.string().nullable() });
/**
 * A site entry's rows as the canvas draws them: `GET /designer/sessions/:id/site/rows?entry=<table>&limit=<n>` →
 * `{rows: [{id, values}]}`, read by staff through the app's own tables: the entry's columns only, under its filters,
 * at most 50. 404 `SITE_ENTRY` for an entry the site's folder does not name; 409 `SITE_UNAPPLIED` while its table is not
 * on the server yet.
 */
export const designerSiteRowsQuery = z.object({ entry: z.string().regex(/^[a-z][a-z0-9_]{0,62}$/), limit: z.coerce.number().int().min(1).max(50).optional() });
export const designerSiteRowsReply = z.object({ rows: z.array(z.object({ id: z.string().nullable(), values: z.record(z.string(), z.unknown()) })) });

export const designerFilesSaveReply = z.object({
  applied: z.boolean(),
  version: z.object({ n: z.number().int(), name: z.string() }).nullable(),
  files: z.array(z.object({ path: z.string(), hash: designerFileHash })),
  problems: z.object({ stage: z.enum(['check', 'build', 'apply']), lines: z.array(z.string()) }).optional(),
});

/** One app of the adminium.dev list, as a card draws it. */
export const designerCatalogApp = z.object({
  key: z.string(),
  version: z.string(),
  name: z.string(),
  tagline: z.string(),
  category: z.string().nullable(),
  sides: z.array(z.enum(['staff', 'customer'])),
  iconTint: z.string().nullable(),
  iconPaths: z.array(z.string()),
  monogram: z.string().nullable(),
  /** Whether the list says where its source is: only then can it be copied. */
  copyable: z.boolean(),
  /** The app's first screenshot, served at `/designer/apps/:key/picture`; null when the list has none. */
  picture: z.object({ alt: z.string() }).nullable(),
  /** The app's live demo on adminium.dev, else its page there; null when the list gives neither. */
  site: z.object({ url: z.string(), kind: z.enum(['demo', 'page']) }).nullable(),
});
export const designerAppPictureParams = z.object({ key: z.string().max(80) });
/** "Start with an app": the key a copy would take, checked as it is typed, with the build it would be given. */
export const designerStartCheckQuery = z.object({ newKey: z.string().max(80) });
export const designerStartCheckReply = z.object({
  problem: z.string().nullable(),
  build: z.object({ install: z.string(), command: z.string(), output: z.string(), fingerprint: z.string() }).nullable(),
});
export const designerStartBody = z.object({
  key: z.string().max(80),
  newKey: z.string().max(80),
  name: z.string().min(1).max(80),
  /** The fingerprint of the build the person read and approved. */
  approve: z.string().max(100),
  connectionId: z.string().max(64),
  model: z.string().min(1).max(200),
});
export const designerStartJob = z.object({
  id: z.string(),
  key: z.string(),
  newKey: z.string(),
  name: z.string(),
  state: z.enum(['running', 'done', 'failed']),
  steps: z.array(z.object({ id: z.enum(['get', 'make', 'build']), state: z.enum(['waiting', 'running', 'done', 'failed']), detail: z.string().optional() })),
  sessionId: z.string().nullable(),
});
export const designerStartParams = z.object({ jobId: z.string().max(80) });

export const designerAppsListReply = z.object({
  /** `off`: network features or the online app list are switched off. `unreachable`: adminium.dev did not answer. */
  state: z.enum(['ok', 'off', 'unreachable']),
  apps: z.array(designerCatalogApp),
});

export const designerModelsReply = z.object({
  connections: z.array(
    z.object({
      id: z.string(),
      provider: z.string(),
      source: z.enum(['database', 'environment']),
      /** `unreachable`: listing its models failed; the other connections still list. */
      state: z.enum(['ok', 'unreachable']),
      models: z.array(z.object({ id: z.string(), label: z.string(), /** The effort levels the model takes, the least first; absent when it takes none. */ efforts: z.array(z.enum(RUN_EFFORTS)).optional() })),
    }),
  ),
  /** The model a new session uses: the environment's selected one, else the saved setting's. */
  selected: z.object({ connectionId: z.string(), model: z.string() }).nullable(),
  /** What this process knows about which models can build. A model not listed was not tested yet. */
  verdicts: z.array(z.object({ connectionId: z.string(), model: z.string(), canBuild: z.boolean(), message: z.string().nullable() })),
  /** Whether a model can be added here (a project .env to keep it in). */
  canAdd: z.boolean(),
  /** Inside the desktop app: keys are kept by the app, by the system's key store or (where there is none) in plain text. `null` elsewhere. */
  kept: z.enum(['key-store', 'plain']).nullable(),
  /** Inside the desktop app: model names this project's `.env` sets, which are not used there. */
  ignoredEnv: z.array(z.string()),
});

export const designerModelCheckBody = z.object({ connectionId: z.string().max(64), model: z.string().min(1).max(200) });
/** `canBuild: null`: the model could not be asked (a refused key, no answer); `message` says why. */
export const designerModelCheckReply = z.object({ canBuild: z.boolean().nullable(), message: z.string().nullable() });

export const designerPreviewBody = z.object({ to: z.string().min(1).max(500) });
export const designerPreviewReply = z.object({
  url: z.string(),
  origin: z.string(),
  /** The names of the roles the preview's user holds: whom the preview is seen as. */
  seenAs: z.array(z.string()),
});

export const designerEventsQuery = z.object({ after: z.coerce.number().int().min(0).default(0) });
export const designerEventsReply = z.object({ events: z.array(designerEvent), last: z.number().int(), more: z.boolean() });

const provider = z.enum(['anthropic', 'openai', 'openai-compatible', 'ollama']);
export const designerConnectionDraft = z.object({
  provider,
  apiKey: z.string().max(500).optional(),
  baseUrl: z.string().url().max(500).optional(),
  model: z.string().min(1).max(200).optional(),
});
export const designerConnectionTestReply = z.object({
  ok: z.boolean(),
  /** `remote`: a local provider runs this model elsewhere (an Ollama `:cloud` model), which can need a paid plan. */
  models: z.array(z.object({ id: z.string(), label: z.string(), remote: z.boolean().optional() })),
  canBuild: z
    .union([
      z.object({ canBuild: z.literal(true), reportsUsage: z.boolean() }),
      z.object({ canBuild: z.literal(false), reason: z.enum(['no-tool-call', 'refused-result']), message: z.string() }),
    ])
    .nullable(),
  error: z.object({ code: z.string(), message: z.string() }).nullable(),
});
export const designerConnectionSaveBody = designerConnectionDraft.extend({ model: z.string().min(1).max(200) });
export const designerConnectionReply = z.object({
  id: z.string(),
  provider: z.string(),
  source: z.enum(['database', 'environment']),
  baseUrl: z.string().nullable(),
  hasKey: z.boolean(),
  model: z.string().nullable(),
});

const cell = z.enum(['read', 'write', 'none']);
/** How an app fits together (`designer/architecture.ts`). */
export const designerArchitectureReply = z.object({
  name: z.string(),
  applied: z.boolean(),
  people: z.array(z.object({ id: z.string(), kind: z.enum(['role', 'customers']), label: z.string() })),
  uses: z.array(z.object({ id: z.enum(['dashboard', 'staff', 'customer']), label: z.string(), count: z.number().int() })),
  tables: z.array(
    z.object({
      id: z.string(),
      ref: z.string(),
      name: z.string(),
      rows: z.number().int().nullable(),
      columns: z.array(z.object({ name: z.string(), type: z.string() })),
      relations: z.array(z.object({ to: z.string(), column: z.string() })),
      posts: z.array(z.object({ addOn: z.string(), ledger: z.string(), action: z.string() })).optional(),
    }),
  ),
  addOns: z.array(
    z.object({
      id: z.string(),
      key: z.string(),
      name: z.string(),
      need: z.enum(['required', 'suggested']),
      state: z.enum(['installed', 'not-installed']),
      version: z.string().nullable(),
      reason: z.string(),
    }),
  ),
  builtIn: z.array(z.enum(['sign-in', 'files', 'automations', 'import-export', 'reports', 'api'])),
  emails: z.array(z.object({ id: z.string(), key: z.string(), name: z.string(), when: z.string() })),
  edges: z.array(
    z.object({
      id: z.string(),
      from: z.string(),
      to: z.string(),
      kind: z.enum(['session', 'customer-key', 'uses', 'relation', 'add-on', 'email']),
      reads: z.number().int().optional(),
      writes: z.number().int().optional(),
      does: z.enum(['posts', 'prices']).optional(),
    }),
  ),
  lists: z.object({
    pages: z.array(z.object({ ref: z.string(), name: z.string(), kind: z.string(), shows: z.string() })),
    roles: z.object({
      tables: z.array(z.string()),
      rows: z.array(z.object({ id: z.string(), role: z.string(), cells: z.array(cell), notes: z.array(z.string().nullable()) })),
    }),
    access: z.array(z.string()),
    screens: z.array(z.object({ id: z.string(), name: z.string(), side: z.enum(['staff', 'customer']) })),
  }),
  pending: z.array(z.object({ part: z.string(), node: z.string().nullable() })),
});

// ── the phone side ───────────────────────────────────────────────────────────

/** How an app's phone side stands: one of these, with the engine's words where there is something to say. */
const designerPhoneStanding = z.discriminatedUnion('state', [
  z.object({ state: z.literal('none') }),
  z.object({ state: z.literal('shape'), words: z.string() }),
  z.object({ state: z.literal('unapproved'), words: z.string(), packages: z.array(z.string()) }),
  z.object({ state: z.literal('no-packages'), words: z.string() }),
  z.object({ state: z.literal('failed'), words: z.string() }),
  z.object({ state: z.literal('built'), build: z.string() }),
  z.object({ state: z.literal('working'), step: z.enum(['adding', 'installing', 'building']) }),
]);

/** The door a real phone comes through. `url` carries the code: it is for the page that draws it, and is never logged. */
const designerPhoneDoor = z.discriminatedUnion('state', [
  z.object({ state: z.literal('off') }),
  z.object({ state: z.literal('starting'), app: z.string() }),
  z.object({
    state: z.literal('open'),
    app: z.string(),
    url: z.string(),
    qr: z.string(),
    address: z.string(),
    sdk: z.string().nullable(),
    connected: z.boolean(),
    phoneSdk: z.string().nullable(),
    lastSeen: z.number().nullable(),
  }),
  z.object({ state: z.literal('closed'), app: z.string(), why: z.enum(['stopped', 'idle', 'network', 'failed']), words: z.string() }),
]);

export const designerPhoneReply = z.object({
  phone: designerPhoneStanding,
  door: designerPhoneDoor,
  /** This computer's addresses a phone on the same network could reach, the likeliest first. */
  addresses: z.array(z.object({ address: z.string(), name: z.string() })),
});

export const designerPhoneOpenBody = z.object({ address: z.string().min(7).max(15) }).strict();

/** A person's Figma connection, as their dialog and their Security page show it: never the token. */
export const designerFigmaReply = z.object({
  connected: z.boolean(),
  /** `mine`: kept here for them; `environment`: the project's own token, under `adminium design`. */
  source: z.enum(['mine', 'environment']).nullable(),
  handle: z.string().nullable(),
  /** False when this server calls nothing outside itself (`ADMINIUM_NETWORK_FEATURES` off). */
  network: z.boolean(),
  /** False where what is kept of a frame does not outlive the next deploy. */
  lasting: z.boolean(),
});
export const designerFigmaTokenBody = z.object({ token: z.string().trim().min(1).max(500) });
export const designerFigmaImportBody = z.object({ link: z.string().trim().min(1).max(2048) });
export const designerFigmaImportReply = z.object({
  importId: z.string(),
  outlineName: z.string(),
  pictureName: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  /** Reads Figma counted for this import: 0 when it came from the copy this server kept. */
  reads: z.number().int(),
});

/** What a skin can be made for here: apps whose served customer build speaks a skin contract. */
export const designerSkinAppsReply = z.object({
  apps: z.array(
    z.object({
      key: z.string(),
      name: z.string(),
      contract: z.string(),
      installed: z.array(z.object({ key: z.string(), version: z.string(), name: z.string(), author: z.string(), own: z.boolean(), contract: z.string() })),
      /** The app's built-in looks, as its contract lists them: a skin can start as a copy of one. */
      looks: z.array(z.object({ id: z.string(), name: z.string(), author: z.string() })),
      sessions: z.array(z.object({ id: z.string(), title: z.string(), folder: z.string(), updatedAt: z.number() })),
    }),
  ),
});

/** A skin session's skin: its files for the preview's draft, and the kit's review. */
export const designerSkinStateQuery = z.object({ catalog: z.enum(['true', 'false']).optional() });
export const designerSkinStateReply = z.object({
  folder: z.string(),
  app: z.string(),
  address: z.string().nullable(),
  contract: z.string(),
  skin: z.unknown(),
  slots: z.array(z.string()),
  rulesSlots: z.array(z.string()),
  files: z.record(z.string(), z.string()),
  bytes: z.number().int(),
  mark: z.string(),
  pairs: z.array(
    z.object({ theme: z.enum(['light', 'dark']), fg: z.string(), on: z.string(), ratio: z.number(), need: z.number(), fix: z.object({ token: z.string(), value: z.string() }).nullable() }),
  ),
  local: z.object({ key: z.string(), version: z.string(), next: z.string() }).nullable(),
  publicApi: z.enum(['on', 'off', 'unserved']).nullable(),
  review: z
    .object({
      verdict: z.enum(['pass', 'changes']),
      findings: z.array(z.object({ level: z.string(), code: z.string(), where: z.string(), words: z.string() })),
      languages: z.array(z.string()),
      incomplete: z.array(z.object({ language: z.string(), missing: z.array(z.string()) })),
    })
    .nullable(),
});

/** A skin session's preview in a frame on the preview's own address: the page to open first, from the shop's root. */
export const designerSkinFrameBody = z.object({ path: z.string().max(500).optional() }).strict();
export const designerSkinFrameReply = z.object({
  /** Opens the frame (a one-use ticket). */
  url: z.string(),
  /** The preview's own origin: the one the frame's reports come from. */
  origin: z.string(),
  /** The shop's root there: a page is `origin + root + path`. */
  root: z.string(),
  /**
   * While the skin is still a copy of a built-in look to read: the frame wears the look, and the page asks it to
   * read itself against the contract (`designer/skin/copy-look.ts`).
   */
  copy: z.object({ look: z.object({ id: z.string(), name: z.string(), author: z.string() }), contract: z.unknown() }).optional(),
});

/** A built-in look's copy, read by the framed preview wearing it: the kit's `readBuiltInSkin`, its files base64. */
export const designerSkinCopyBody = z
  .object({
    look: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/),
    skin: z.unknown(),
    files: z.record(z.string().max(120), z.string()),
    losses: z.array(z.string().max(1000)).max(200),
  })
  .strict();
export const designerSkinCopyReply = z.object({ losses: z.array(z.string()) });

/** What the preview's look check found in the browser, handed on by the Designer's page (`designer/skin/rendered.ts`). */
const renderedFinding = z.object({ level: z.enum(['must-fix', 'should-fix', 'note']), code: z.string().max(60), where: z.string().max(200), words: z.string().max(400) }).strict();
export const designerSkinRenderedBody = z
  .object({
    mark: z.string().max(64),
    path: z.string().max(500),
    rules: z.boolean(),
    theme: z.enum(['light', 'dark']),
    lang: z.string().max(35),
    findings: z.array(renderedFinding).max(60),
  })
  .strict();

/** The person's own change to a skin's colours: token → `#rrggbb` (or a one-value token's value), per theme. */
const tokenPatch = z.record(z.string().max(40), z.string().max(200)).refine((patch) => Object.keys(patch).length <= 40, 'at most 40 tokens at once');
export const designerSkinTokensBody = z.object({ light: tokenPatch.optional(), dark: tokenPatch.optional() }).strict();
export const designerSkinTokensReply = z.object({ left: z.array(z.string()) });

export const designerSkinPackBody = z.object({ kind: z.enum(['private', 'catalog']) }).strict();
export const designerSkinPackReply = z.object({ fileName: z.string(), key: z.string(), version: z.string(), integrity: z.string(), tarball: z.string() });
