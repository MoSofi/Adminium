// SPDX-License-Identifier: MIT
/**
 * `/api/v1/designer/*` — Adminium Designer's sessions, turns and models.
 *
 * Registered only when the server runs the Designer (`adminium design`).
 * Every route needs `system:designer:use`, which only Super Admin holds
 * unless it is granted on purpose: the Designer's model writes code this
 * server runs. Every route declares the `designer` rate bucket itself, so no
 * address pattern can take its limit away.
 */
import { anthropicEfforts, PictureError, type RunEffort } from '@adminium/llm';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';

import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import type { Designer } from '../../designer/service.js';
import type { Starter } from '../../designer/start-with-app.js';
import type { OfferedTemplate } from '../../designer/offer-template.js';
import { sitesEnabled, workingFile } from '../../sites/document.js';
import type { PhoneService } from '../../designer/phone-service.js';
import { sourceArchiveUrl } from '../../project/apps/source-archive.js';
import type { Actor } from '../../designer/runner.js';
import type { MetaDb } from '@adminium/meta';

import { ConflictError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { runStartPrompt, type StartPromptRetry } from '../../designer/start-prompt.js';
import { runStartTemplate, type StartTemplate } from '../../designer/start-template.js';
import { LocalOwnerError } from '../../auth/local-owner.js';
import type { Live } from '../../designer/live.js';
import type { Versions } from '../../designer/versions.js';
import type { ArchitectureDocument } from '../../designer/architecture.js';
import { safeTarget, type PreviewTickets } from '../../designer/preview.js';
import { skinRenderedReports } from '../../designer/skin/rendered.js';
import { parseSelected, type AiConnections, type ConnectionId } from '../../llm/connections.js';
import { pickLocalized } from '../../add-ons/catalog.js';
import { siteLink, type AppCatalog, type AppCatalogEntry } from '../../apps/catalog.js';
import type { z } from 'zod';
import { APPS_DIR, listAppKeys, MANIFEST_PARTS_DIR } from '../../project/apps/read-app.js';
import { nameFromKey } from '../../project/apps/scaffold-app.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { refuseOwnCodeHook } from '../../trial/own-code.js';
import { OffByOperatorError } from '../../trial/refuse.js';
import { SCOPE_OFF_MESSAGE } from '../../designer/operator-scope.js';
import { auditExempt, audited } from '../../audit/coverage.js';
import { ATTACHMENT_MAX_CSV_BYTES, AttachmentError, labelOf, withSessionLock, type Attachment, type Attachments } from '../../designer/attachments.js';
import { clearHtmlSiteNote, listHtmlSites, readHtmlSiteNote, HTML_SITES_DIR, walkFolder } from '../../designer/html-import/folder.js';
import { judgeHtmlSite, HtmlSiteRefusal, type HtmlSiteEntry } from '../../designer/html-import/judge.js';
import { readZipDirectory, readZipEntry, ZIP_MAX_BYTES, ZipRefusal } from '../../designer/html-import/zip.js';
import { FigmaError } from '../../designer/figma/client.js';
import type { FigmaImports } from '../../designer/figma/imports.js';
import type { FigmaReader } from '../../designer/figma/service.js';
import { readPictureFile } from '../../designer/spots.js';
import { plainWords } from '../../designer/untrusted.js';
import { figmaFailure, importNames } from './figma.js';
import { siteTemplateRoutes } from './site-template.js';
import { addDesignSkill, removeDesignSkill, SKILL_UPLOAD_MAX_BYTES, SkillUploadError } from '../../designer/skill-upload.js';
import {
  designerAnswerBody,
  designerAnswerReply,
  designerSkinCopyBody,
  designerSkinCopyReply,
  designerSkinFrameBody,
  designerSkinFrameReply,
  designerSkinRenderedBody,
  designerSiteFormEntryBody,
  designerSiteFormEntryReply,
  designerSitePublishBody,
  designerSitePublishReply,
  designerSitePublishedReply,
  designerSiteRenderedBody,
  designerSkinTokensBody,
  designerSkinTokensReply,
  designerAppsReply,
  designerConnectionDraft,
  designerConnectionReply,
  designerConnectionSaveBody,
  designerConnectionTestReply,
  designerAppsListReply,
  designerAppPictureParams,
  designerCatalogApp,
  designerEventsQuery,
  designerModelCheckBody,
  designerModelCheckReply,
  designerModelsReply,
  designerAttachmentParams,
  designerAttachmentQuery,
  designerAttachmentReply,
  designerSiteQuery,
  designerSiteFromProjectBody,
  designerHtmlSitesReply,
  designerNothingReply,
  designerReadsImagesBody,
  designerReadsImagesReply,
  designerPreviewBody,
  designerPreviewReply,
  designerEventsReply,
  designerSessionCreateBody,
  designerSkinAppsReply,
  designerSkinPackBody,
  designerSkinPackReply,
  designerSkinStateQuery,
  designerSkinStateReply,
  designerSessionCreateReply,
  designerRemixAnswerBody,
  designerTemplatesReply,
  designerRemixAnswerReply,
  designerRemixBody,
  designerRemixCardReply,
  designerRemixReply,
  designerSessionParams,
  designerSessionPatchBody,
  designerSessionReply,
  designerStateReply,
  designerOwnerPasswordBody,
  designerOwnerPasswordReply,
  designerRestoreBody,
  designerRestoreReply,
  designerLookBody,
  designerLookReply,
  designerPictureThumbParams,
  designerPictureKeyBody,
  designerPictureKeyReply,
  designerPicturePinBody,
  designerPictureFileQuery,
  designerPicturesApplyBody,
  designerPicturesApplyReply,
  designerPicturesReply,
  designerPicturesUndoBody,
  designerMakeBody,
  designerMakeJob,
  designerMakeJobParams,
  designerMakeReply,
  designerMadeReply,
  designerMakerBody,
  designerMakersReply,
  designerPictureMakerKeyBody,
  designerPicturePinReply,
  designerPictureSearchQuery,
  designerPictureSearchReply,
  designerStyleAddedReply,
  designerStyleParams,
  designerStyleRemovedReply,
  designerStyleUploadQuery,
  designerStylesReply,
  designerStopReply,
  designerVersionParams,
  designerVersionsReply,
  designerSightBody,
  designerSightReply,
  designerTurnBody,
  designerTurnReply,
  designerArchitectureReply,
  designerStartBody,
  designerStartCheckQuery,
  designerStartCheckReply,
  designerStartJob,
  designerStartParams,
  designerFileQuery,
  designerFileReply,
  designerFileSearchQuery,
  designerFileSearchReply,
  designerFilesReply,
  designerFilesSaveBody,
  designerFilesSaveReply,
  designerSiteOpsBody,
  designerSiteOpsReply,
  designerSiteReply,
  designerSiteRowsQuery,
  designerSiteRowsReply,
  designerPhoneOpenBody,
  designerPhoneReply,
  designerStartPromptReply,
  designerStartTemplateReply,
} from './schema.js';
import { FILES_SAVE_BODY_BYTES } from '../../designer/files.js';
import { SITE_OPS_BODY_BYTES } from '../../designer/site/save.js';
import { SITE_STAFF_ROWS_MOST, type SiteStaffRowsReader } from '../../sites/staff-rows.js';

export interface DesignerRoutesDeps {
  designer: Designer;
  /** A site entry's rows as the canvas draws them, read by staff (`sites/staff-rows.ts`). Absent: no rows to draw. */
  siteRows?: SiteStaffRowsReader;
  /** The operator's start prompt, decoded, and the store that says whether it ran (`designer/start-prompt.ts`). Absent: none. */
  startPrompt?: { meta: MetaDb; prompt: string | null; retry?: StartPromptRetry | null | undefined } | undefined;
  /** The catalog template a new instance offers to remix once, at the end of setup (`designer/start-template.ts`). */
  startTemplate?: { meta: MetaDb; template: StartTemplate | null } | undefined;
  /** The phone side's service: only where an app is designed on this computer (`adminium design`, the desktop app). */
  phone?: PhoneService;
  versions: Versions | null;
  connections: AiConnections;
  mode: 'local' | 'live';
  /** Names from the project's `.env` and config that the host did not obey (the desktop app decides them itself). */
  ignoredEnv?: readonly string[] | undefined;
  root: string;
  limits: () => Promise<{ maxSteps: number; turnTokens: number; sessionTokens: number }>;
  /** The adminium.dev app list, for "Start with an app". */
  appCatalog?:
    | {
        isEnabled(): Promise<boolean>;
        fetchCatalog(signal?: AbortSignal): Promise<AppCatalog>;
        fetchPicture?(src: string, signal?: AbortSignal): Promise<{ bytes: Uint8Array; type: string }>;
      }
    | undefined;
  /** The live Designer's switch: with it, every route here answers only while it is on. Absent on a `design` server. */
  live?: Live | undefined;
  /** "Start with an app": copying one of the list into the project. Absent where the server cannot. */
  starter?: Starter | undefined;
  /** The site templates the templates catalog publishes now, to start a site from. Absent where there is no list. */
  templates?: (() => Promise<OfferedTemplate[]>) | undefined;
  /** The preview's tickets and its address; null where the server has no preview name. */
  preview: { tickets: PreviewTickets; origin: string } | null;
  /** The names of the roles an app brings: whom its preview is seen as. */
  previewRoles?: ((appKey: string) => Promise<string[]>) | undefined;
  /** The owner `design` made, and their first password. Present only on a `design` server. */
  owner?: { needsPassword(userId: string | null): Promise<boolean>; set(input: { email: string; password: string }, by: Actor): Promise<string> } | undefined;
  /** What people attach to a message. */
  attachments: Attachments;
  /** Frames imported from Figma and not sent yet, and reading one again: an upload names one by its id. */
  figma?: { imports: FigmaImports; reader: FigmaReader } | undefined;
  /** A row in the audit log, for what the routes themselves change (a style added or removed). */
  audit?: (action: string, actor: Actor, detail: Record<string, unknown>) => Promise<void>;
  /** The pictures a card is showing, to serve each one's small copy. Absent where the Designer looks for none. */
  pictures?: import('../../designer/pictures.js').PictureShelf;
  /** The picture dialog: searching a source, and keeping what the person picks. */
  pictureDialog?: import('../../designer/picture-dialog.js').PictureDialog;
  /** Making pictures with AI: the service, the jobs, the pictures made. */
  pictureJobs?: import('../../designer/picture-jobs.js').PictureJobs;
  /** How an app fits together, from what the engine applied. */
  architecture?: ((appKey: string) => Promise<ArchitectureDocument>) | undefined;
}

/** The largest file a message takes (a CSV), and a little for the request around it. */
const ATTACHMENT_BODY_LIMIT = ATTACHMENT_MAX_CSV_BYTES + 64 * 1024;
/** An HTML site's zip, and a little for the request around it. */
const SITE_BODY_LIMIT = ZIP_MAX_BYTES + 64 * 1024;

/** How each kind the page may fetch back is served: a picture inline, the rest as a download. */
const SERVED: Record<'image' | 'csv' | 'font' | 'doc', { type: string; ext: string }> = {
  image: { type: 'image/png', ext: 'png' },
  csv: { type: 'text/csv; charset=utf-8', ext: 'csv' },
  font: { type: 'font/woff2', ext: 'woff2' },
  doc: { type: 'text/plain; charset=utf-8', ext: 'md' },
};

/** An attachment as the page is told of it: never its hash, never where it is kept. */
const publicAttachment = (entry: Attachment) => ({
  id: entry.id,
  label: entry.label,
  kind: entry.kind,
  mediaType: entry.mediaType,
  bytes: entry.bytes,
  ...(entry.rows === undefined ? {} : { rows: entry.rows }),
  ...(entry.columns === undefined ? {} : { columns: entry.columns }),
  ...(entry.kind === 'site' ? { pages: entry.pages ?? 0, files: entry.files ?? 0, leftOut: entry.leftOut ?? [], leftOutCount: entry.leftOutCount ?? 0 } : {}),
});

/** A site's name: the zip's, without `.zip`, or the folder's the page packed. */
const siteName = (filename: string): string => labelOf(filename).replace(/\.zip$/i, '') || 'site';

/** How long the adminium.dev list is kept. */
const CATALOG_CACHE_MS = 60 * 60 * 1000;

/** Where a card sends a person to see the app: its live demo on adminium.dev, else its page there. */
function siteFor(entry: AppCatalogEntry): { url: string; kind: 'demo' | 'page' } | null {
  const demo = siteLink(entry.demo);
  if (demo !== null) return { url: demo, kind: 'demo' };
  const page = siteLink(entry.page);
  return page === null ? null : { url: page, kind: 'page' };
}

/** How many events one catch-up read gives. */
export const EVENTS_PAGE = 2000;

const RATE = { rateLimitBucket: 'designer' } as const;

/** The person asking. */
function actorOf(request: FastifyRequest): Actor {
  const name = request.user?.name.trim() ?? '';
  return { id: request.user?.id ?? null, label: request.user?.email ?? 'unknown', ...(name === '' ? {} : { name }) };
}

/** An app's name as its `app.json` says it, or one made from its key. */
function appName(root: string, key: string): string {
  try {
    const parsed = JSON.parse(readFileSync(join(root, APPS_DIR, key, MANIFEST_PARTS_DIR, 'app.json'), 'utf8')) as { name?: unknown };
    if (typeof parsed.name === 'string' && parsed.name.trim() !== '') return parsed.name;
    if (parsed.name !== null && typeof parsed.name === 'object') {
      const text = (parsed.name as Record<string, unknown>)['en-US'] ?? (parsed.name as { fallback?: unknown }).fallback;
      if (typeof text === 'string' && text.trim() !== '') return text;
    }
  } catch {
    // A single manifest.json, or one that does not read: the key says enough.
  }
  return nameFromKey(key);
}

export function designerRoutes(deps: DesignerRoutesDeps): FastifyPluginAsyncZod {
  const { designer, connections } = deps;
  const { store, runner } = designer;

  return async (app) => {
    const guard = app.rbac.require(PERMISSIONS.designerUse);

    // A file attached to a message comes as its raw bytes, in this plugin only (there is no multipart parser in this server).
    app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, (_request, body, done) => {
      done(null, body);
    });

    // On a live server the Designer answers only while a Super Admin has it switched on.
    if (deps.live !== undefined) {
      const live = deps.live;
      app.addHook('preHandler', async () => {
        if (!(await live.state()).on) throw new ForbiddenError('Adminium Designer is switched off on this server.', 'FORBIDDEN', { reason: 'DESIGNER_OFF' });
      });
    }

    /*
     * On a live server a model's address is the server's own setting (Settings → AI, or the operator's
     * environment): someone who may use the Designer does not point the server at an address of their choosing.
     */
    const onLive = deps.mode === 'live';
    const refuseOnLive = (): void => {
      if (onLive) throw new ForbiddenError('On a live server, model connections are set in Settings → AI.', 'FORBIDDEN', { reason: 'LIVE' });
    };

    app.get('/designer/state', { preHandler: guard, config: RATE, schema: { response: { 200: designerStateReply } } }, async (request) => ({
      mode: deps.mode,
      project: basename(deps.root),
      limits: await deps.limits(),
      active: runner.active(),
      ownerNeedsPassword: deps.owner === undefined ? false : await deps.owner.needsPassword(request.user?.id ?? null),
      ignoredEnv: [...(deps.ignoredEnv ?? [])],
    }));

    // The owner `design` made, given an address and a password on the page (as `adminium owner set` does in the terminal).
    // Only on a `design` server, only for that owner, only while they have none: it never changes a password that exists.
    if (deps.owner !== undefined) {
      const owner = deps.owner;
      app.post(
        '/designer/owner-password',
        {
          preHandler: guard,
          config: { ...RATE, audit: auditExempt('setting the local owner’s first password is audited by the route itself, without the password') },
          schema: { body: designerOwnerPasswordBody, response: { 200: designerOwnerPasswordReply } },
        },
        async (request) => {
          const by = actorOf(request);
          if (!(await owner.needsPassword(by.id))) {
            throw new ConflictError('Only the owner this project was made with, while they have no password, sets one here. Change a password under your account.', 'CONFLICT', { reason: 'NOT_THE_LOCAL_OWNER' });
          }
          try {
            return { email: await owner.set(request.body, by) };
          } catch (error) {
            if (!(error instanceof LocalOwnerError)) throw error;
            if (error.reason === 'not-local' || error.reason === 'has-password') throw new ConflictError(error.message, 'CONFLICT', { reason: 'NOT_THE_LOCAL_OWNER' });
            throw new ValidationFailedError(error.message, { reason: error.reason === 'password-short' ? 'PASSWORD' : 'EMAIL' });
          }
        },
      );
    }

    // "Your apps": every app of the folder, with the newest session that built it.
    const publicLook = (appKey: string) => designer.publicLook(appKey);

    app.get('/designer/sessions', { preHandler: guard, config: RATE, schema: { response: { 200: designerAppsReply } } }, async () => {
      const sessions = store.list();
      return {
        apps: listAppKeys(deps.root).map((key) => {
          const newest = sessions.find((session) => session.appKey === key) ?? null;
          const site = sitesEnabled() && existsSync(workingFile(join(deps.root, 'apps', key)));
          return {
            key,
            name: appName(deps.root, key),
            version: newest?.version ?? null,
            editedAt: newest?.updatedAt ?? null,
            sessionId: (site ? sessions.find((session) => session.appKey === key && session.kind === 'site') : newest)?.id ?? null,
            site,
            sessions: sessions
              .filter((session) => session.appKey === key)
              .slice(0, 50)
              .map((session) => ({ id: session.id, title: session.title, updatedAt: session.updatedAt, turns: session.turns })),
          };
        }),
      };
    });

    // "Your skins": the apps a skin can be made for, what is installed for each, and the skin sessions made.
    app.get('/designer/skins', { preHandler: guard, config: RATE, schema: { response: { 200: designerSkinAppsReply } } }, async () => ({ apps: await designer.skinApps() }));

    // A skin session's skin: what its page stages as the preview's draft (`PUT …/skin-draft`), and the kit's review.
    app.get(
      '/designer/sessions/:id/skin',
      { preHandler: guard, config: RATE, schema: { params: designerSessionParams, querystring: designerSkinStateQuery, response: { 200: designerSkinStateReply } } },
      async (request) => designer.skinState(request.params.id, { catalog: request.query.catalog === 'true' }),
    );

    // A skin session's preview, framed on the preview's own address: the shop wears the person's newest draft there.
    app.post(
      '/designer/sessions/:id/skin/frame',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('a frame ticket shows the person their own staged draft, on the preview’s address, and signs nobody in') },
        schema: { params: designerSessionParams, body: designerSkinFrameBody, response: { 200: designerSkinFrameReply } },
      },
      async (request) => {
        const session = store.read(request.params.id);
        const target = session.skin;
        if (session.kind !== 'skin' || target === undefined) throw new ValidationFailedError('This is not a skin’s session.', { reason: 'NOT_A_SKIN' });
        if (deps.preview === null) throw new NotFoundError('This server has no preview address.', { reason: 'NO_PREVIEW' });
        const address = target.address ?? target.app;
        if (request.session === null || !(await request.can(`app:${address}:staff`))) {
          throw new ForbiddenError('Only someone who may open this app’s staff screens can preview its site.', 'FORBIDDEN', { reason: 'NO_STAFF_ACCESS', appKey: address });
        }
        const at = address.indexOf('~');
        const root = at === -1 ? `/apps/${address}/customer/` : `/apps/${address.slice(0, at)}/${address.slice(at + 1)}/customer/`;
        const path = (request.body.path ?? '').replace(/^\/+/, '');
        const to = safeTarget(`${root}${path}`, target.app);
        if (to === null) throw new ValidationFailedError('That is not a page of this shop.', { reason: 'PATH' });
        // The Designer's own origin, which the frame reports to: a write's Origin is already held to it (the CSRF check).
        const parentOrigin = `${request.protocol}://${request.host}`;
        // A skin still to be copied from a built-in look: this frame alone wears the look, for the page to read.
        const copy = await designer.skinLookCopy(session.id);
        const ticket = deps.preview.tickets.issueSkin({ appKey: target.app, sessionId: request.session.id, address, parentOrigin, ...(copy === null ? {} : { look: copy.look.id }) });
        return {
          url: `${deps.preview.origin}/designer-preview/enter?ticket=${ticket}&to=${encodeURIComponent(to)}`,
          origin: deps.preview.origin,
          root,
          ...(copy === null ? {} : { copy: { look: { id: copy.look.id, name: copy.look.name, author: copy.look.author }, contract: copy.contract } }),
        };
      },
    );

    // A built-in look's copy, read by the frame wearing it and handed on by the Designer's page: checked, then written.
    app.put(
      '/designer/sessions/:id/skin/copy',
      {
        preHandler: guard,
        bodyLimit: 30 * 1024 * 1024,
        config: { ...RATE, audit: auditExempt('the Designer audits a look’s copy written into a skin itself') },
        schema: { params: designerSessionParams, body: designerSkinCopyBody, response: { 200: designerSkinCopyReply } },
      },
      async (request) => {
        const copied = await designer.copySkinLook(request.params.id, request.body, actorOf(request));
        // The person's frames of the shop wear the skin again: the next page they load shows the copy.
        const target = store.read(request.params.id).skin;
        if (request.session !== null && target !== undefined && app.hasDecorator('skinDrafts')) app.skinDrafts.wearDrafts(request.session.id, target.address ?? target.app);
        return copied;
      },
    );

    // What the framed preview's look check found in the browser, handed on by the Designer's page: `check_skin` reads it.
    app.put(
      '/designer/sessions/:id/skin/rendered',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('a report of the person’s own preview, kept in memory for the Designer’s check; nothing changes') },
        schema: { params: designerSessionParams, body: designerSkinRenderedBody },
      },
      async (request, reply) => {
        const session = store.read(request.params.id);
        if (session.kind !== 'skin') throw new ValidationFailedError('This is not a skin’s session.', { reason: 'NOT_A_SKIN' });
        skinRenderedReports.put(session.id, { at: Date.now(), ...request.body });
        return reply.code(204).send();
      },
    );

    // The person's own change to the skin's colours, from the panel's editor: the same check as the Designer's own.
    app.put(
      '/designer/sessions/:id/skin/tokens',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('the Designer audits a hand change to a skin’s colours itself') },
        schema: { params: designerSessionParams, body: designerSkinTokensBody, response: { 200: designerSkinTokensReply } },
      },
      async (request) => designer.setSkinTokens(request.params.id, request.body, actorOf(request)),
    );

    // A skin session's skin, packed: to download, to submit to the catalog, or to upload and use on the shop.
    app.post(
      '/designer/sessions/:id/skin/pack',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('packing is audited by the Designer itself; the upload and use that may follow are audited by their routes') },
        schema: { params: designerSessionParams, body: designerSkinPackBody, response: { 200: designerSkinPackReply } },
      },
      async (request) => designer.packSkin(request.params.id, request.body.kind, actorOf(request)),
    );

    app.post(
      '/designer/sessions',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('the session and its first turn are audited by the Designer itself') },
        schema: { body: designerSessionCreateBody, response: { 201: designerSessionCreateReply } },
      },
      async (request, reply) => {
        const by = actorOf(request);
        const { text, sees, ...input } = request.body;
        // With a first message the folder is kept for its turn before the session is made: a session whose turn is then refused is not left behind.
        const claim = text === undefined ? null : runner.claim();
        try {
          const session = await designer.createSession(input, by);
          const turn = text === undefined || claim === null ? null : (await runner.start(session.id, { text, by, claim, ...(sees === true ? { sees: true } : {}) })).turn;
          return await reply.code(201).send({ session: store.read(session.id), turn });
        } finally {
          claim?.release();
        }
      },
    );

    // The site templates to start a site from, and whether this server makes sites at all: the start step asks before it offers either.
    app.get('/designer/templates', { preHandler: guard, config: RATE, schema: { response: { 200: designerTemplatesReply } } }, async () => {
      if (!sitesEnabled()) return { sites: false, templates: [] };
      const listed = deps.templates === undefined ? [] : await deps.templates().catch(() => []);
      return { sites: true, templates: listed.map((one) => ({ key: one.key, version: one.version, name: plainWords(one.name, 80) || one.key, author: plainWords(one.author, 80), line: plainWords(one.line, 160), ...(one.bundled === true ? { bundled: true } : {}) })) };
    });

    // A remix of a site template the catalog lists: a site session that waits on its Remix card, nothing written yet.
    app.post(
      '/designer/remix',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('the remix is audited by the Designer itself, asked and answered') },
        schema: { body: designerRemixBody, response: { 201: designerRemixReply } },
      },
      async (request, reply) => {
        const session = await designer.startRemix(request.body, actorOf(request));
        return reply.code(201).send({ session: { id: session.id }, appKey: session.appKey });
      },
    );
    app.get(
      '/designer/sessions/:id/remix',
      { preHandler: guard, config: RATE, schema: { params: designerSessionParams, response: { 200: designerRemixCardReply } } },
      async (request) => ({ card: await designer.remixCard(request.params.id) }),
    );
    app.post(
      '/designer/sessions/:id/remix',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('the answer is audited by the Designer itself, and what it applies by the apply') },
        schema: { params: designerSessionParams, body: designerRemixAnswerBody, response: { 200: designerRemixAnswerReply } },
      },
      async (request) => {
        const answer = request.body;
        // An add-on the template needs is installed on this server with it: only by someone who may install add-ons.
        if (answer.accept && (answer.addOns ?? []).length > 0 && !(await request.can(PERMISSIONS.manifestsManage))) {
          throw new ForbiddenError('Only someone who manages apps and add-ons can install the add-ons a template needs. Remix it without them.', 'FORBIDDEN', { reason: 'ADD_ONS' });
        }
        return designer.answerRemix(request.params.id, answer, actorOf(request));
      },
    );

    // The operator's start prompt: run once, after the first-run account step, as a new session's first message.
    app.post(
      '/designer/start-prompt',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('the session and its first turn are audited by the Designer itself') },
        schema: { response: { 201: designerStartPromptReply } },
      },
      async (request, reply) => {
        const start = deps.startPrompt;
        if (start === undefined) throw new NotFoundError('This server has no start prompt.', { reason: 'NO_START_PROMPT' });
        const started = await runStartPrompt({ meta: start.meta, prompt: start.prompt, designer, connections, ...(start.retry == null ? {} : { retry: start.retry }) }, actorOf(request));
        return reply.code(201).send(started);
      },
    );

    // The operator's start template: its Remix card, offered once at the end of setup, as a remix from the list is.
    app.post(
      '/designer/start-template',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('the remix is audited by the Designer itself, asked and answered') },
        schema: { response: { 201: designerStartTemplateReply } },
      },
      async (request, reply) => {
        const start = deps.startTemplate;
        if (start === undefined) throw new NotFoundError('This server has no start template.', { reason: 'NO_START_TEMPLATE' });
        const listedVersion = async (key: string): Promise<string | null> => (await (deps.templates?.() ?? Promise.resolve([]))).find((one) => one.key === key)?.version ?? null;
        const started = await runStartTemplate({ meta: start.meta, template: start.template, listedVersion }, designer, actorOf(request));
        return reply.code(201).send(started);
      },
    );

    app.get(
      '/designer/sessions/:id',
      { preHandler: guard, config: RATE, schema: { params: designerSessionParams, response: { 200: designerSessionReply } } },
      async (request) => {
        const session = store.read(request.params.id);
        return { session, waiting: runner.waiting(session.id), active: runner.active()?.sessionId === session.id, look: publicLook(session.appKey) };
      },
    );

    app.patch(
      '/designer/sessions/:id',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('a session’s title and model are the person’s working state, not configuration') },
        schema: { params: designerSessionParams, body: designerSessionPatchBody, response: { 200: designerSessionReply } },
      },
      async (request) => {
        const current = store.read(request.params.id);
        if (request.body.connectionId !== undefined && (await connections.find(request.body.connectionId)) === null) {
          throw new NotFoundError('There is no such model connection.', { connectionId: request.body.connectionId });
        }
        const session = store.update(current.id, {
          ...(request.body.title === undefined ? {} : { title: request.body.title, titled: true }),
          ...(request.body.connectionId === undefined ? {} : { connectionId: request.body.connectionId }),
          ...(request.body.model === undefined ? {} : { model: request.body.model }),
          // `null` takes the level away: the model then works at its own default.
          ...(request.body.effort === undefined ? {} : { effort: request.body.effort ?? undefined }),
        });
        return { session, waiting: runner.waiting(session.id), active: runner.active()?.sessionId === session.id, look: publicLook(session.appKey) };
      },
    );

    app.post(
      '/designer/sessions/:id/turns',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('every turn is audited by the Designer itself, start and end') },
        schema: { params: designerSessionParams, body: designerTurnBody, response: { 202: designerTurnReply } },
      },
      async (request, reply) => {
        const started = await runner.start(request.params.id, {
          text: request.body.text,
          by: actorOf(request),
          ...(request.body.attachments === undefined ? {} : { attachments: request.body.attachments }),
          ...(request.body.sees === true ? { sees: true } : {}),
          ...(request.body.picked === undefined ? {} : { picked: request.body.picked }),
          ...(request.body.selected === undefined ? {} : { selected: request.body.selected }),
        });
        return reply.code(202).send(started);
      },
    );

    // What the preview saw of the screen the turn built: kept for that turn to read, and nothing else is done with it.
    app.post(
      '/designer/sessions/:id/sight',
      {
        preHandler: guard,
        bodyLimit: 1_200_000,
        config: { rateLimitBucket: 'designer-files', audit: auditExempt('what the preview saw of a page changes nothing by itself; the turn that reads it is audited') },
        schema: { params: designerSessionParams, body: designerSightBody, response: { 200: designerSightReply } },
      },
      async (request) => ({ kept: designer.sawPage(store.read(request.params.id).id, request.body) }),
    );

    /*
     * A file for a message: a picture or a CSV, as raw bytes. Who is asking is
     * settled on the request's first line (`onRequest`), before a byte of the
     * body is read; the permission and the CSRF check follow as on every
     * Designer route. What the file is, is read from its bytes; a document in
     * Markdown alone is known by its name, and is held to plain text.
     */
    app.post(
      '/designer/sessions/:id/attachments',
      {
        onRequest: app.requireAuth,
        preHandler: guard,
        bodyLimit: ATTACHMENT_BODY_LIMIT,
        config: { rateLimitBucket: 'designer-files', audit: auditExempt('a file attached to a Designer message changes nothing by itself; the turn that carries it is audited') },
        schema: { params: designerSessionParams, querystring: designerAttachmentQuery, response: { 201: designerAttachmentReply } },
      },
      async (request, reply) => {
        const session = store.read(request.params.id);
        // A frame imported from Figma: the server's own bytes, stamped with where they came from. Nothing in the request is the file.
        if (request.query.figma !== undefined) {
          const part = request.query.figma_part;
          if (deps.figma === undefined || part === undefined) throw new ValidationFailedError('Say which half of the Figma import this is: its picture or its design document.', { reason: 'ATTACHMENT' });
          const userId = request.user?.id ?? '';
          const found = deps.figma.imports.find(userId, request.query.figma);
          if (found === null) throw new NotFoundError('That Figma import is no longer here. Import the frame again.');
          let done = found.held;
          if (done === null) {
            try {
              done = await deps.figma.reader.importFrame(userId, found.link, { by: 'person' });
            } catch (error) {
              if (error instanceof FigmaError) throw figmaFailure(error);
              throw error;
            }
          }
          const names = importNames(done.frame);
          const stamp = { fileKey: done.fileKey, nodeId: done.nodeId, version: done.version, frame: plainWords(done.frame, 200) };
          const imported = done;
          try {
            const made = await withSessionLock(session.id, () =>
              part === 'picture'
                ? deps.attachments.add(session.id, { filename: names.pictureName, bytes: imported.picture, imported: { source: 'figma', figma: stamp, label: names.pictureName }, ...(userId === '' ? {} : { by: userId }) })
                : deps.attachments.add(session.id, { filename: names.outlineName, bytes: Buffer.from(imported.outline, 'utf8'), imported: { source: 'figma', figma: { ...stamp, short: imported.short }, label: names.outlineName }, ...(userId === '' ? {} : { by: userId }) }),
            );
            return await reply.code(201).send({ attachment: publicAttachment(made) });
          } catch (error) {
            if (error instanceof AttachmentError) throw new ValidationFailedError(error.message, { reason: error.reason });
            throw error;
          }
        }
        if (!Buffer.isBuffer(request.body)) throw new ValidationFailedError('Send the file itself as the request body.', { reason: 'ATTACHMENT' });
        try {
          // A picture's colours, as the page read them: thousandths of the picture each.
          const palette = (request.query.palette ?? '')
            .split(',')
            .filter((entry) => entry !== '')
            .map((entry) => ({ hex: `#${entry.slice(0, 6)}`, share: Math.min(1, Number(entry.slice(7)) / 1000) }));
          const { part_of: whole, part, parts } = request.query;
          if ((whole === undefined) !== (part === undefined) || (whole === undefined) !== (parts === undefined)) throw new ValidationFailedError('A part of a picture names its picture, which part it is and how many there are.', { reason: 'ATTACHMENT' });
          const bytes = request.body;
          const made = await withSessionLock(session.id, () =>
            deps.attachments.add(session.id, {
              filename: request.query.filename,
              bytes,
              ...(palette.length === 0 ? {} : { palette }),
              ...(whole === undefined || part === undefined || parts === undefined ? {} : { partOf: { id: whole, part, parts } }),
              ...(request.user?.id === undefined ? {} : { by: request.user.id }),
            }),
          );
          return await reply.code(201).send({ attachment: publicAttachment(made) });
        } catch (error) {
          if (error instanceof AttachmentError) throw new ValidationFailedError(error.message, { reason: error.reason });
          throw error;
        }
      },
    );

    // The file back, for the page's own thumbnail and nothing else: its bytes can run nothing, whatever they hold.
    app.get(
      '/designer/sessions/:id/attachments/:attachment',
      { preHandler: guard, config: RATE, schema: { params: designerAttachmentParams } },
      async (request, reply) => {
        const session = store.read(request.params.id);
        const entry = deps.attachments.find(session.id, request.params.attachment);
        const bytes = entry === null ? null : deps.attachments.read(session.id, entry.id);
        // A template's page or stylesheet is never served back: a model reads it as data, and a browser never gets it to draw.
        if (entry === null || bytes === null || entry.kind === 'html' || entry.kind === 'css' || entry.kind === 'site') throw new NotFoundError('There is no such file in this session.');
        const served = SERVED[entry.kind];
        return reply
          .header('content-type', entry.kind === 'image' ? entry.mediaType : served.type)
          .header('x-content-type-options', 'nosniff')
          .header('content-security-policy', "default-src 'none'; sandbox")
          .header('cache-control', 'private, max-age=3600')
          .header('content-disposition', entry.kind === 'image' ? 'inline' : `attachment; filename="attachment.${served.ext}"`)
          .send(bytes);
      },
    );

    /**
     * Takes a site into a session, whichever way it came: one at a time per session (the lock is held
     * from the first byte read to the last written), the same site again is the one already here, and
     * a session that holds another is answered 409 with it until the person says to replace it.
     */
    const takeSite = (
      sessionId: string,
      label: string,
      name: string,
      replace: string | undefined,
      by: string | undefined,
      entries: () => Promise<HtmlSiteEntry[]>,
    ): Promise<{ attachment: Attachment; again: boolean }> =>
      withSessionLock(sessionId, async () => {
        const before = deps.attachments.list(sessionId).find((entry) => entry.kind === 'site');
        try {
          const judged = await judgeHtmlSite(label, await entries());
          if (before !== undefined && before.sha256 === judged.sha256) return { attachment: before, again: true };
          if (before !== undefined && replace !== before.id) {
            throw new ConflictError(`This replaces ${before.label}. What was already built from it stays.`, 'CONFLICT', { reason: 'SITE_REPLACES', site: { id: before.id, label: before.label } });
          }
          const made = deps.attachments.addSite(sessionId, { label: name, judged, ...(by === undefined ? {} : { by }) });
          // The site it replaces leaves the session now; its folder goes once no turn is reading it.
          if (before !== undefined && !made.again) {
            deps.attachments.remove(sessionId, before.id);
            if (runner.active()?.sessionId !== sessionId) deps.attachments.sweep(sessionId);
          }
          return made;
        } catch (error) {
          if (error instanceof ZipRefusal || error instanceof HtmlSiteRefusal || error instanceof AttachmentError) throw new ValidationFailedError(error.message, { reason: error.reason });
          throw error;
        }
      });

    /*
     * An HTML site, as a zip: the person's own dropped one, or a folder the page packed. Sent the
     * moment it is dropped, judged whole (`html-import/judge.ts`) by its own zip reader (`html-import/zip.ts`), and
     * kept as one attachment. One site arrives at a time per session: the session's lock is held from
     * the first byte read to the last written. A session holds one site; one that holds another is
     * answered 409 with that site, until the person says to replace it. The same site again is the
     * one already here.
     */
    app.post(
      '/designer/sessions/:id/attachments/site',
      {
        // A site's zip is an upload: refused before its bytes are read while the operator keeps them off (`trial/own-code.ts`).
        onRequest: [app.requireAuth, refuseOwnCodeHook('designerUploads')],
        preHandler: guard,
        bodyLimit: SITE_BODY_LIMIT,
        config: { rateLimitBucket: 'designer-files', audit: auditExempt('an HTML site attached to a Designer session changes nothing by itself; the turn that builds from it is audited') },
        schema: { params: designerSessionParams, querystring: designerSiteQuery, response: { 200: designerAttachmentReply, 201: designerAttachmentReply } },
      },
      async (request, reply) => {
        const session = store.read(request.params.id);
        if (!Buffer.isBuffer(request.body)) throw new ValidationFailedError('Send the zip itself as the request body.', { reason: 'ATTACHMENT' });
        const zip = request.body;
        const label = labelOf(request.query.filename);
        const done = await takeSite(session.id, label, siteName(request.query.filename), request.query.replace, request.user?.id, async () =>
          readZipDirectory(zip, label).map((entry) => ({ path: entry.name, size: entry.size, type: entry.type, read: () => readZipEntry(zip, entry, label) })),
        );
        return reply.code(done.again ? 200 : 201).send({ attachment: publicAttachment(done.attachment) });
      },
    );

    // The project's HTML sites, by name, and why one was not copied in when the project was made.
    app.get('/designer/html-sites', { preHandler: guard, config: RATE, schema: { response: { 200: designerHtmlSitesReply } } }, async () => ({
      ...(await listHtmlSites(deps.root)),
      note: await readHtmlSiteNote(deps.root),
    }));
    app.delete(
      '/designer/html-sites/note',
      { preHandler: guard, config: { ...RATE, audit: auditExempt('a line the Designer said once is put away; nothing changes') }, schema: { response: { 204: designerNothingReply } } },
      async (_request, reply) => {
        await clearHtmlSiteNote(deps.root);
        return reply.code(204).send(null);
      },
    );

    /*
     * An HTML site in the project's `site-templates/`: the page names one the listing gave, never a
     * path. The server finds the folder itself, walks it without following a link, and takes it as a
     * dropped zip is taken: the same judge, the same lock, the same question before a second site.
     */
    app.post(
      '/designer/sessions/:id/attachments/site-from-project',
      {
        preHandler: guard,
        config: { rateLimitBucket: 'designer-files', audit: auditExempt('an HTML site attached to a Designer session changes nothing by itself; the turn that builds from it is audited') },
        schema: { params: designerSessionParams, body: designerSiteFromProjectBody, response: { 200: designerAttachmentReply, 201: designerAttachmentReply } },
      },
      async (request, reply) => {
        const session = store.read(request.params.id);
        const { name } = request.body;
        const listed = (await listHtmlSites(deps.root)).templates.find((entry) => entry.name === name);
        if (listed === undefined) throw new NotFoundError(`There is no HTML site named ${name} in this project.`);
        if (!listed.usable) throw new ValidationFailedError(`${name}: rename this folder to use it (letters, digits, space, . _ -)`, { reason: 'SITE_NAME' });
        const folder = join(deps.root, HTML_SITES_DIR, name);
        const done = await takeSite(session.id, name, name, request.body.replace, request.user?.id, async () => {
          const walked = await walkFolder(folder);
          if (walked.stopped !== null) throw new HtmlSiteRefusal('SITE_LIMIT', walked.stopped === 'too-many' ? `${name} has more than 1,000 files and folders.` : `${name} took too long to read.`);
          return walked.entries;
        });
        return reply.code(done.again ? 200 : 201).send({ attachment: publicAttachment(done.attachment) });
      },
    );

    // A file taken off a message before it is sent (a site's folder whole, once no turn reads it). A file that went with a message stays.
    app.delete(
      '/designer/sessions/:id/attachments/:attachment',
      {
        preHandler: guard,
        config: { rateLimitBucket: 'designer-files', audit: auditExempt('taking a file off a Designer message before it is sent changes nothing') },
        schema: { params: designerAttachmentParams },
      },
      async (request, reply) => {
        const session = store.read(request.params.id);
        await withSessionLock(session.id, () => {
          const entry = deps.attachments.find(session.id, request.params.attachment);
          if (entry === null || entry.partOf !== undefined) throw new NotFoundError('There is no such file in this session.');
          if (entry.sent === true) throw new ConflictError('That file went with a message, so it stays in the session.', 'CONFLICT', { reason: 'SENT' });
          deps.attachments.remove(session.id, entry.id);
          if (runner.active()?.sessionId !== session.id) deps.attachments.sweep(session.id);
        });
        return reply.code(204).send();
      },
    );

    // A picture on a pictures card, as a small copy. The card names it by ids of this server's: the address it came from never reaches the page.
    app.get(
      '/designer/sessions/:id/picture-thumb/:shelf/:picture',
      { preHandler: guard, config: { rateLimitBucket: 'designer-files' as const }, schema: { params: designerPictureThumbParams } },
      async (request, reply) => {
        const session = store.read(request.params.id);
        // A picture made with AI is on disk, whole: no small copy is made of it (no encoder), and the tile loads it lazily.
        const thumb = deps.pictureJobs?.file(session.id, request.params.shelf, request.params.picture) ?? (await deps.pictures?.thumb(session.id, request.params.shelf, request.params.picture)) ?? null;
        if (thumb === null) throw new NotFoundError('There is no such picture on a card of this session.');
        return reply
          .header('content-type', thumb.mime)
          .header('x-content-type-options', 'nosniff')
          .header('content-security-policy', "default-src 'none'; sandbox")
          .header('cache-control', 'private, max-age=3600')
          .header('content-disposition', 'inline')
          .send(thumb.bytes);
      },
    );

    // What the picture dialog draws: the app's spots, its tables' sample rows, the pictures already in it.
    app.get(
      '/designer/sessions/:id/pictures',
      { preHandler: guard, config: RATE, schema: { params: designerSessionParams, response: { 200: designerPicturesReply } } },
      async (request) => designer.picturesOf(request.params.id),
    );

    // A picture of the app's, for the dialog's own tiles: a spot's picture or a sample row's, and nothing else of the folder.
    app.get(
      '/designer/sessions/:id/pictures/file',
      { preHandler: guard, config: { rateLimitBucket: 'designer-files' as const }, schema: { params: designerSessionParams, querystring: designerPictureFileQuery } },
      async (request, reply) => {
        const session = store.read(request.params.id);
        const path = request.query.path;
        const under = path.startsWith('assets/pictures/') ? 'assets/pictures' : path.startsWith('seeds/pictures/') ? 'seeds/pictures' : null;
        const picture = under === null ? null : readPictureFile(deps.root, session.appKey, path.slice(under.length + 1), under);
        if (picture === null) throw new NotFoundError('There is no such picture in this app.');
        return reply
          .header('content-type', picture.mime)
          .header('x-content-type-options', 'nosniff')
          .header('content-security-policy', "default-src 'none'; sandbox")
          .header('cache-control', 'private, max-age=60')
          .header('content-disposition', 'inline')
          .send(picture.bytes);
      },
    );

    // Apply: the spots and sample rows filled, with no turn. Saved as a version, said in the chat.
    app.post(
      '/designer/sessions/:id/pictures/apply',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('the Designer audits an Apply itself, with what it changed and the version it saved') },
        schema: { params: designerSessionParams, body: designerPicturesApplyBody, response: { 200: designerPicturesApplyReply } },
      },
      async (request) => {
        const fills = request.body.fills.map((fill) => ({
          ...(fill.spot === undefined ? {} : { spot: fill.spot }),
          ...(fill.row === undefined ? {} : { row: fill.row }),
          version: fill.version,
          from: fill.from,
          ...(fill.alt === undefined ? {} : { alt: fill.alt }),
          ...(fill.decorative === undefined ? {} : { decorative: fill.decorative }),
        }));
        return designer.applyPictures(request.params.id, { id: request.body.id, fills, ...(request.body.mode === undefined ? {} : { mode: request.body.mode }) }, actorOf(request));
      },
    );

    // An Apply's Undo: back to the version before it.
    app.post(
      '/designer/sessions/:id/pictures/undo',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('going back is audited by the Designer as a version restored') },
        schema: { params: designerSessionParams, body: designerPicturesUndoBody, response: { 200: designerRestoreReply } },
      },
      async (request) => designer.undoPictures(request.params.id, request.body, actorOf(request)),
    );

    // The picture dialog's search, one source at a time. Each source's allowance is this server's, kept by the search itself.
    app.get(
      '/designer/sessions/:id/pictures/search',
      { preHandler: guard, config: RATE, schema: { params: designerSessionParams, querystring: designerPictureSearchQuery, response: { 200: designerPictureSearchReply } } },
      async (request) => {
        const session = store.read(request.params.id);
        if (deps.pictureDialog === undefined) return { state: 'off' as const };
        const { q, source, shape, page, shelf } = request.query;
        return deps.pictureDialog.search(session.id, { q, source, ...(shape === undefined ? {} : { shape }), ...(page === undefined ? {} : { page }), ...(shelf === undefined ? {} : { shelf }) });
      },
    );

    // A picture put in "what changes": kept for the session, and its bytes fetched now, outside any hold of the app's folder.
    app.post(
      '/designer/sessions/:id/pictures/pin',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('a picked picture is kept for the session only: nothing of the app changes until Apply, which is audited') },
        schema: { params: designerSessionParams, body: designerPicturePinBody, response: { 200: designerPicturePinReply } },
      },
      async (request) => {
        const session = store.read(request.params.id);
        if (deps.pictureDialog === undefined) return { state: 'gone' as const };
        return deps.pictureDialog.pin(session.id, request.body.shelf, request.body.picture);
      },
    );

    /*
     * MAKING PICTURES WITH AI. Which service makes them is a setting that only
     * someone who may set up AI chooses; making one is the Designer's own right and a day's allowance. A Make
     * answers at once with its job, and the job says how it goes as session events.
     */
    const jobs = deps.pictureJobs;
    const pictureMakeError = (error: unknown): never => {
      if (error instanceof PictureError && error.code === 'config') {
        if (error.message.includes('request id')) throw new ConflictError('That request was already made with other words. Press Make again.', 'CONFLICT', { reason: 'REQUEST_ID_REUSED' });
        throw new ValidationFailedError(`The pictures could not be asked for: ${error.message}.`, { reason: 'MAKE_REFUSED' });
      }
      throw error;
    };

    app.get('/designer/pictures/makers', { preHandler: guard, config: RATE, schema: { response: { 200: designerMakersReply } } }, async (request) => {
      if (jobs === undefined) throw new NotFoundError('This server makes no pictures.');
      return jobs.view(request.user?.id ?? null, await request.can(PERMISSIONS.llmRun));
    });

    app.put(
      '/designer/pictures/maker',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('the Designer audits the choice of picture service itself, with the service and the model') },
        schema: { body: designerMakerBody, response: { 200: designerMakersReply } },
      },
      async (request) => {
        if (jobs === undefined) throw new NotFoundError('This server makes no pictures.');
        // Whose money a picture spends is the decision of someone who may set up AI.
        if (!(await request.can(PERMISSIONS.llmRun))) throw new ForbiddenError('Only someone who manages AI settings can choose the picture service.', 'FORBIDDEN', { reason: 'NOT_LLM_RUN' });
        try {
          return await jobs.choose(request.body, actorOf(request));
        } catch (error) {
          return pictureMakeError(error);
        }
      },
    );

    app.post(
      '/designer/sessions/:id/pictures/make',
      {
        preHandler: guard,
        config: { rateLimitBucket: 'designer-make' as const, audit: auditExempt('the Designer audits each make itself when it ends: the service, the model and the counts, never the words') },
        schema: { params: designerSessionParams, body: designerMakeBody, response: { 200: designerMakeReply } },
      },
      async (request) => {
        const session = store.read(request.params.id);
        if (jobs === undefined) return { state: 'none' as const };
        try {
          return await jobs.start(session, actorOf(request), request.body);
        } catch (error) {
          return pictureMakeError(error);
        }
      },
    );

    app.get(
      '/designer/sessions/:id/pictures/make/:job',
      { preHandler: guard, config: RATE, schema: { params: designerMakeJobParams, response: { 200: designerMakeJob } } },
      async (request) => {
        const session = store.read(request.params.id);
        const job = (await jobs?.get(session.id, request.params.job)) ?? null;
        if (job === null) throw new NotFoundError('There is no such make in this session.');
        return job;
      },
    );

    app.post(
      '/designer/sessions/:id/pictures/make/:job/stop',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('stopping a make asks for nothing more; the make is audited when it ends') },
        schema: { params: designerMakeJobParams, response: { 200: designerStopReply } },
      },
      async (request) => {
        const session = store.read(request.params.id);
        return { stopped: jobs?.stop(session.id, request.params.job, request.user?.id ?? null) ?? false };
      },
    );

    // A key for pictures only (OpenAI's or Google's): kept where keys are kept here, with no chat model chosen.
    app.put(
      '/designer/pictures/key',
      { preHandler: guard, config: { ...RATE, audit: audited('rbac') }, schema: { body: designerPictureMakerKeyBody, response: { 200: designerMakersReply } } },
      async (request) => {
        if (jobs === undefined) throw new NotFoundError('This server makes no pictures.');
        refuseOnLive();
        if (!(await request.can(PERMISSIONS.llmRun))) throw new ForbiddenError('Only someone who manages AI settings can add a picture service.', 'FORBIDDEN', { reason: 'NOT_LLM_RUN' });
        connections.savePictureKey(request.body.provider, request.body.key);
        // Which service only: a key is never in an audit entry.
        await app.rbac.audit(request, { category: 'settings', action: request.body.key === null ? 'designer.picture-key.removed' : 'designer.picture-key.saved', changes: { after: { provider: request.body.provider } } });
        return jobs.view(request.user?.id ?? null, true);
      },
    );

    app.get('/designer/sessions/:id/pictures/made', { preHandler: guard, config: RATE, schema: { params: designerSessionParams, response: { 200: designerMadeReply } } }, async (request) => {
      const session = store.read(request.params.id);
      return jobs?.list(session.id) ?? { pictures: [], running: null };
    });

    // A Pexels or Unsplash key, given in the picture dialog: kept by the host that keeps keys (the desktop app), in use from the next search.
    app.put(
      '/designer/picture-keys',
      { preHandler: guard, config: { ...RATE, audit: audited('rbac') }, schema: { body: designerPictureKeyBody, response: { 200: designerPictureKeyReply } } },
      async (request) => {
        const dialog = deps.pictureDialog;
        if (onLive || dialog === undefined || dialog.keys() === null) {
          throw new ConflictError('Picture keys are set in the server’s environment here: PEXELS_API_KEY and UNSPLASH_ACCESS_KEY.', 'CONFLICT', { reason: 'KEYS_NOT_KEPT_HERE' });
        }
        const { source, key } = request.body;
        dialog.keepKey(source, key);
        // The source only: a key is never in an audit entry.
        await app.rbac.audit(request, { category: 'settings', action: key === null ? 'designer.picture-key.removed' : 'designer.picture-key.saved', changes: { after: { source } } });
        const keys = dialog.keys();
        if (keys === null) throw new ConflictError('Picture keys are not kept here any more.', 'CONFLICT', { reason: 'KEYS_NOT_KEPT_HERE' });
        return { keys };
      },
    );

    app.post(
      '/designer/sessions/:id/stop',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('the turn’s end is audited, with how it ended') },
        schema: { params: designerSessionParams, response: { 200: designerStopReply } },
      },
      async (request) => {
        store.read(request.params.id);
        return { stopped: runner.stop(request.params.id) };
      },
    );

    app.post(
      '/designer/sessions/:id/answers',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('an answer is an event of the session; a removal it accepts is audited by the install service') },
        schema: { params: designerSessionParams, body: designerAnswerBody, response: { 200: designerAnswerReply } },
      },
      async (request) => {
        store.read(request.params.id);
        runner.answer(request.params.id, request.body.cardId, request.body.value, actorOf(request));
        return { answered: true as const };
      },
    );

    // The catch-up read: everything after the last event a page saw. Named `-since` so it keeps its rate limit.
    app.get(
      '/designer/sessions/:id/events-since',
      { preHandler: guard, config: RATE, schema: { params: designerSessionParams, querystring: designerEventsQuery, response: { 200: designerEventsReply } } },
      async (request) => {
        store.read(request.params.id);
        runner.events(request.params.id).flush();
        const { events, more } = store.eventsSince(request.params.id, request.query.after, EVENTS_PAGE);
        return { events, more, last: store.lastSeq(request.params.id) };
      },
    );

    app.get(
      '/designer/sessions/:id/versions',
      { preHandler: guard, config: RATE, schema: { params: designerSessionParams, response: { 200: designerVersionsReply } } },
      async (request) => {
        store.read(request.params.id);
        const available = deps.versions !== null && (await deps.versions.available());
        return { available, versions: available && deps.versions !== null ? await deps.versions.list(request.params.id) : [] };
      },
    );

    // "Change the look": a direction written to every side, built, applied and saved. No model is called.
    app.post(
      '/designer/sessions/:id/look',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('the Designer audits a change of look itself, with the direction') },
        schema: { params: designerSessionParams, body: designerLookBody, response: { 200: designerLookReply } },
      },
      async (request) => {
        const done = await designer.setLook(request.params.id, { skill: request.body.skill ?? (request.body.direction as string), accent: request.body.accent }, actorOf(request));
        return done;
      },
    );

    // "Add your own": a style's folder as a .zip, or one SKILL.md, checked and saved into the project's design-skills/.
    app.post(
      '/designer/styles',
      {
        preHandler: guard,
        // A style of one's own is an upload too (`trial/own-code.ts`).
        onRequest: [app.requireAuth, refuseOwnCodeHook('designerUploads')],
        bodyLimit: SKILL_UPLOAD_MAX_BYTES + 64 * 1024,
        config: { rateLimitBucket: 'designer-files' as const, audit: auditExempt('the Designer audits a style added to the project itself, with its name') },
        schema: { querystring: designerStyleUploadQuery, response: { 201: designerStyleAddedReply } },
      },
      async (request, reply) => {
        if (!Buffer.isBuffer(request.body)) throw new ValidationFailedError('Send the file itself, as its bytes.', { reason: 'NOT_A_SKILL' });
        try {
          const added = addDesignSkill(deps.root, { filename: request.query.filename, bytes: request.body });
          await deps.audit?.('designer.style.added', actorOf(request), { style: added.key });
          return reply.code(201).send(added);
        } catch (error) {
          if (error instanceof SkillUploadError) throw new ValidationFailedError(error.message, { reason: error.reason });
          throw error;
        }
      },
    );

    // A style of the project's own, removed: its folder is deleted. An app that uses it keeps the files it was given.
    app.delete(
      '/designer/styles/:key',
      { preHandler: guard, config: { ...RATE, audit: auditExempt('the Designer audits a style removed from the project itself, with its name') }, schema: { params: designerStyleParams, response: { 200: designerStyleRemovedReply } } },
      async (request) => {
        const style = designer.styles().find((entry) => entry.key === request.params.key && entry.origin === 'project');
        if (style === undefined || !removeDesignSkill(deps.root, style.key)) throw new NotFoundError('There is no style of this project by that name.', { style: request.params.key });
        await deps.audit?.('designer.style.removed', actorOf(request), { style: style.key });
        return { removed: true as const };
      },
    );

    // A style's own small picture. Shown through <img> only, under headers that let it run nothing.
    app.get('/designer/styles/:key/preview', { preHandler: guard, config: RATE, schema: { params: designerStyleParams } }, async (request, reply) => {
      const style = designer.styles().find((entry) => entry.key === request.params.key);
      const file = style === undefined || !style.hasPreview ? null : join(style.dir, 'preview.svg');
      if (file === null || !existsSync(file) || statSync(file).size > 48 * 1024) throw new NotFoundError('That style has no picture.');
      return reply
        .header('content-type', 'image/svg+xml')
        .header('x-content-type-options', 'nosniff')
        .header('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox")
        .header('cache-control', 'private, max-age=600')
        .header('content-disposition', 'inline')
        .send(readFileSync(file));
    });

    // The styles a person can pick: built in, and the project's own.
    app.get('/designer/styles', { preHandler: guard, config: RATE, schema: { response: { 200: designerStylesReply } } }, async () => ({
      styles: designer.styles().map((skill) => ({
        key: skill.key,
        title: skill.title,
        description: skill.description,
        origin: skill.origin,
        hasTheme: skill.hasTheme,
        hasPreview: skill.hasPreview,
        ...(skill.swatch === undefined ? {} : { swatch: skill.swatch }),
        ...(skill.problem === undefined ? {} : { problem: skill.problem }),
      })),
    }));

    // Going back to a version (O1: as a new version on top), or putting the files back after a stop.
    app.post(
      '/designer/sessions/:id/versions/:n/restore',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('the Designer audits a restore itself, with the version it went back to') },
        schema: { params: designerVersionParams, body: designerRestoreBody, response: { 200: designerRestoreReply } },
      },
      async (request) => designer.restore(request.params.id, request.params.n, { record: request.body.record, by: actorOf(request) }),
    );

    /*
     * The Code tab: the files of the app a person may open and change by hand. The list is the server's and is made
     * afresh for every call; a path is opened or saved only when it is on it. A save is all or none, runs the engine's
     * check, build and apply, and is kept as a version named for the files. None of the three calls a model.
     */
    app.get(
      '/designer/sessions/:id/files',
      { preHandler: guard, config: RATE, schema: { params: designerSessionParams, response: { 200: designerFilesReply } } },
      async (request, reply) => reply.header('cache-control', 'no-store').send(await designer.listFiles(request.params.id)),
    );
    app.get(
      '/designer/sessions/:id/files/content',
      { preHandler: guard, config: RATE, schema: { params: designerSessionParams, querystring: designerFileQuery, response: { 200: designerFileReply } } },
      async (request, reply) => reply.header('cache-control', 'no-store').send(await designer.readFile(request.params.id, request.query.path)),
    );
    // The words a person looks for, in every file of the list. It reads and changes nothing.
    app.get(
      '/designer/sessions/:id/files/search',
      { preHandler: guard, config: RATE, schema: { params: designerSessionParams, querystring: designerFileSearchQuery, response: { 200: designerFileSearchReply } } },
      async (request, reply) =>
        reply
          .header('cache-control', 'no-store')
          .send(await designer.searchFiles(request.params.id, request.query.q, { matchCase: request.query.case === '1', wholeWord: request.query.word === '1' })),
    );
    app.put(
      '/designer/sessions/:id/files',
      {
        // The Code tab's hand save: off with the Designer's uploads (`trial/own-code.ts`), said before the body is judged.
        preValidation: [app.requireAuth, refuseOwnCodeHook('designerUploads')],
        preHandler: guard,
        bodyLimit: FILES_SAVE_BODY_BYTES,
        config: { ...RATE, audit: auditExempt('the Designer audits a hand save itself, with the files and the version it made') },
        schema: { params: designerSessionParams, body: designerFilesSaveBody, response: { 200: designerFilesSaveReply } },
      },
      async (request) => designer.saveFiles(request.params.id, request.body.files, actorOf(request)),
    );

    // A site's canvas: its working copy, and a burst of its operations saved (`designer/site/save.ts`). Never the
    // Designer's uploads: it writes a document the engine draws, never a file of code, so trials take it too.
    app.get(
      '/designer/sessions/:id/site',
      { preHandler: guard, config: RATE, schema: { params: designerSessionParams, response: { 200: designerSiteReply } } },
      async (request, reply) => reply.header('cache-control', 'no-store').send(designer.siteDocument(request.params.id) as unknown as z.infer<typeof designerSiteReply>),
    );
    // What visitors get: the published copy as the site door reads it, and when it was published ("Preview as visitor").
    app.get(
      '/designer/sessions/:id/site/published',
      { preHandler: guard, config: RATE, schema: { params: designerSessionParams, response: { 200: designerSitePublishedReply } } },
      async (request, reply) => reply.header('cache-control', 'no-store').send((await designer.sitePublished(request.params.id)) as unknown as z.infer<typeof designerSitePublishedReply>),
    );
    // A site entry's rows, as its data elements draw them on the canvas: staff reads, only the entry's columns and rows.
    app.get(
      '/designer/sessions/:id/site/rows',
      { preHandler: guard, config: RATE, schema: { params: designerSessionParams, querystring: designerSiteRowsQuery, response: { 200: designerSiteRowsReply } } },
      async (request, reply) => {
        const { appKey, entries } = designer.siteEntries(request.params.id);
        if (!entries.includes(request.query.entry)) throw new NotFoundError('This site has no such entry.', { reason: 'SITE_ENTRY', entry: request.query.entry });
        const read = deps.siteRows === undefined ? ({ state: 'unapplied' } as const) : await deps.siteRows.rowsOf(appKey, request.query.entry, request.query.limit ?? SITE_STAFF_ROWS_MOST);
        if (read.state === 'unapplied') throw new ConflictError('This table is not on the server yet: apply the site first.', 'CONFLICT', { reason: 'SITE_UNAPPLIED', entry: request.query.entry });
        return reply.header('cache-control', 'no-store').send({ rows: read.rows });
      },
    );
    app.post(
      '/designer/sessions/:id/site/ops',
      {
        preHandler: guard,
        bodyLimit: SITE_OPS_BODY_BYTES,
        // A canvas saves a burst every second or so: the Designer's own budget, not the files'.
        config: { ...RATE, audit: auditExempt('the Designer audits a site save itself, with its revision and version') },
        schema: { params: designerSessionParams, body: designerSiteOpsBody, response: { 200: designerSiteOpsReply } },
      },
      async (request) => (await designer.saveSiteOps(request.params.id, request.body, actorOf(request))) as unknown as z.infer<typeof designerSiteOpsReply>,
    );
    // What the canvas saw as it drew the working copy: the next turn and `check_site` read it (`designer/site/rendered.ts`).
    app.put(
      '/designer/sessions/:id/site/rendered',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('a report of the person’s own canvas, kept in memory for the Designer; nothing changes') },
        schema: { params: designerSessionParams, body: designerSiteRenderedBody },
      },
      async (request, reply) => {
        designer.siteRendered(request.params.id, request.body);
        return reply.code(204).send();
      },
    );
    // "Publish as template": check, describe, pack (`designer/site/publish-template.ts`).
    siteTemplateRoutes(app, { designer, root: deps.root, guard });
    // Publish: the working copy becomes what visitors get, once nothing stops it (`designer/site/check.ts`).
    app.post(
      '/designer/sessions/:id/site/publish',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('the Designer audits a Publish itself, as the person’s act, with its revision') },
        schema: { params: designerSessionParams, body: designerSitePublishBody, response: { 200: designerSitePublishReply } },
      },
      async (request) => designer.publishSite(request.params.id, request.body, actorOf(request)),
    );

    // "Let the form write here": the forms entry a site's form writes a new row through, as the person's own act.
    app.post(
      '/designer/sessions/:id/site/form-entry',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('the Designer audits a form’s entry itself, as the person’s act, with the table and its columns') },
        schema: { params: designerSessionParams, body: designerSiteFormEntryBody, response: { 200: designerSiteFormEntryReply } },
      },
      async (request) => designer.siteFormEntry(request.params.id, request.body, actorOf(request)),
    );

    // The preview's way in: a one-use ticket, spent on the preview's own name for a session that holds only the app's roles.
    app.post(
      '/designer/sessions/:id/preview-ticket',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('a preview ticket signs in a user that holds only the app’s own roles, for a minute') },
        schema: { params: designerSessionParams, body: designerPreviewBody, response: { 200: designerPreviewReply } },
      },
      async (request) => {
        const session = store.read(request.params.id);
        if (deps.preview === null) throw new NotFoundError('This server has no preview.', { reason: 'NO_PREVIEW' });
        const to = safeTarget(request.body.to, session.appKey);
        if (to === null) throw new NotFoundError('That is not a page of this app.', { to: request.body.to });
        const ticket = deps.preview.tickets.issue(session.appKey);
        const url = `${deps.preview.origin}/designer-preview/enter?ticket=${ticket}&to=${encodeURIComponent(to)}`;
        return { url, origin: deps.preview.origin, seenAs: (await deps.previewRoles?.(session.appKey)) ?? [] };
      },
    );

    // The phone side: how it stands, a person's yes to adding it (Expo's install and build), and the door a phone comes through.
    const phoneOf = (sessionId: string): { service: NonNullable<DesignerRoutesDeps['phone']>; appKey: string } => {
      const session = store.read(sessionId);
      if (deps.phone === undefined) throw new NotFoundError('This server builds no phone app: that is done where an app is being designed on this computer.', { reason: 'NO_PHONE' });
      return { service: deps.phone, appKey: session.appKey };
    };
    app.get(
      '/designer/sessions/:id/phone',
      { preHandler: guard, config: RATE, schema: { params: designerSessionParams, response: { 200: designerPhoneReply } } },
      async (request, reply) => {
        const { service, appKey } = phoneOf(request.params.id);
        return reply.header('cache-control', 'no-store').send(service.status(appKey));
      },
    );
    app.post(
      '/designer/sessions/:id/phone/add',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('the Designer audits a phone side’s approval itself') },
        schema: { params: designerSessionParams, response: { 202: designerPhoneReply } },
      },
      async (request, reply) => {
        const { service, appKey } = phoneOf(request.params.id);
        return reply.code(202).send(service.add(appKey, actorOf(request)));
      },
    );
    app.post(
      '/designer/sessions/:id/phone/open',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('the Designer audits an opened phone preview itself') },
        schema: { params: designerSessionParams, body: designerPhoneOpenBody, response: { 200: designerPhoneReply } },
      },
      async (request) => {
        const { service, appKey } = phoneOf(request.params.id);
        return service.open(appKey, request.body.address, actorOf(request));
      },
    );
    app.post(
      '/designer/sessions/:id/phone/stop',
      { preHandler: guard, config: { ...RATE, audit: auditExempt('closing the phone preview changes nothing that is kept') }, schema: { params: designerSessionParams, response: { 200: designerPhoneReply } } },
      async (request) => {
        const { service, appKey } = phoneOf(request.params.id);
        service.stop();
        return service.status(appKey);
      },
    );

    // The Architecture tab: read only, from what the engine applied.
    app.get(
      '/designer/sessions/:id/architecture',
      { preHandler: guard, config: RATE, schema: { params: designerSessionParams, response: { 200: designerArchitectureReply } } },
      async (request) => {
        const session = store.read(request.params.id);
        if (deps.architecture === undefined) throw new NotFoundError('This server cannot draw the app.', { reason: 'NO_ARCHITECTURE' });
        return deps.architecture(session.appKey);
      },
    );

    // "Start with an app": the adminium.dev list, installable apps only, read on the server and kept an hour.
    let listed: { at: number; apps: z.infer<typeof designerCatalogApp>[] } | null = null;
    // Each app's screenshot address as the list last gave it, and the pictures fetched, kept while the server runs.
    const shots = new Map<string, string>();
    const pictures = new Map<string, { src: string; bytes: Uint8Array; type: string }>();
    app.get('/designer/apps', { preHandler: guard, config: RATE, schema: { response: { 200: designerAppsListReply } } }, async () => {
      if (deps.appCatalog === undefined || !(await deps.appCatalog.isEnabled())) return { state: 'off' as const, apps: [] };
      if (listed !== null && Date.now() - listed.at < CATALOG_CACHE_MS) return { state: 'ok' as const, apps: listed.apps };
      try {
        const catalog = await deps.appCatalog.fetchCatalog(AbortSignal.timeout(10_000));
        const apps = catalog.apps.map((entry) => ({
          key: entry.key,
          version: entry.version,
          name: pickLocalized(entry.name, 'en-US') ?? entry.key,
          tagline: pickLocalized(entry.tagline, 'en-US') ?? '',
          category: entry.categories[0] ?? null,
          sides: entry.sides,
          copyable: typeof entry.repo === 'string' && sourceArchiveUrl(entry.repo, entry.version) !== null,
          iconTint: entry.iconTint ?? null,
          iconPaths: entry.iconPaths ?? [],
          monogram: entry.monogram ?? null,
          picture: entry.shot === undefined ? null : { alt: pickLocalized(entry.shot.label, 'en-US') ?? '' },
          site: siteFor(entry),
        }));
        shots.clear();
        for (const entry of catalog.apps) if (entry.shot !== undefined) shots.set(entry.key, entry.shot.src);
        listed = { at: Date.now(), apps };
        return { state: 'ok' as const, apps };
      } catch {
        return { state: 'unreachable' as const, apps: [] };
      }
    });

    // A card's cover: the screenshot the list names, fetched by this server (the page's picture policy is this server only) and kept.
    app.get(
      '/designer/apps/:key/picture',
      { preHandler: guard, config: RATE, schema: { params: designerAppPictureParams } },
      async (request, reply) => {
        const src = shots.get(request.params.key);
        if (src === undefined || deps.appCatalog?.fetchPicture === undefined || !(await deps.appCatalog.isEnabled())) {
          throw new NotFoundError('This app has no picture here.', { reason: 'NO_PICTURE' });
        }
        let picture = pictures.get(request.params.key);
        if (picture === undefined || picture.src !== src) {
          try {
            picture = { src, ...(await deps.appCatalog.fetchPicture(src, AbortSignal.timeout(10_000))) };
          } catch {
            throw new NotFoundError('The picture could not be fetched.', { reason: 'NO_PICTURE' });
          }
          pictures.set(request.params.key, picture);
        }
        return reply
          .header('content-type', picture.type)
          .header('x-content-type-options', 'nosniff')
          .header('content-security-policy', "default-src 'none'; sandbox")
          .header('cache-control', 'private, max-age=86400')
          .header('content-disposition', 'inline')
          .send(Buffer.from(picture.bytes));
      },
    );

    // "Start with an app": the copy's key as it is typed, then the copy itself as a job the sheet watches.
    app.get(
      '/designer/start-check',
      { preHandler: guard, config: RATE, schema: { querystring: designerStartCheckQuery, response: { 200: designerStartCheckReply } } },
      async (request) => {
        if (deps.starter === undefined) throw new NotFoundError('This server cannot copy an app.', { reason: 'NO_STARTER' });
        const problem = await deps.starter.keyProblem(request.query.newKey);
        return { problem, build: problem === null ? deps.starter.buildFor(request.query.newKey) : null };
      },
    );
    app.post(
      '/designer/start',
      {
        // A copy fetches a repository and runs its build (`trial/own-code.ts`), said before the body is judged.
        preValidation: [app.requireAuth, refuseOwnCodeHook('ownBuilds')],
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('a copy is audited by the Designer itself, once it is applied') },
        schema: { body: designerStartBody, response: { 202: designerStartJob } },
      },
      async (request, reply) => {
        if (deps.starter === undefined) throw new NotFoundError('This server cannot copy an app.', { reason: 'NO_STARTER' });
        // A copy's build is a command this server runs: on a live server, approving one is a Super Admin's.
        if (onLive && !(await app.rbac.resolve(request)).superAdmin) {
          throw new ForbiddenError('On a live server, only a Super Admin copies an app: its build is a command the server runs.', 'FORBIDDEN', { reason: 'SUPER_ADMIN' });
        }
        // A copy is a whole app, its customer side and public pages too: not one for a session on the operator's AI that
        // builds dashboards only (`designer/operator-scope.ts`).
        if (designer.scopedConnection(request.body.connectionId)) throw new OffByOperatorError('customerScreensOnOperatorAi', 'operator-ai-scope', SCOPE_OFF_MESSAGE);
        const job = await deps.starter.start({ ...request.body, by: actorOf(request) });
        return reply.code(202).send(job);
      },
    );
    app.get(
      '/designer/start-status/:jobId',
      { preHandler: guard, config: RATE, schema: { params: designerStartParams, response: { 200: designerStartJob } } },
      async (request) => {
        if (deps.starter === undefined) throw new NotFoundError('This server cannot copy an app.', { reason: 'NO_STARTER' });
        return deps.starter.job(request.params.jobId);
      },
    );

    /** A model known only by its name (the list could not be read, or does not hold it), with the effort levels its name says it takes. */
    const named = (provider: string, id: string): { id: string; label: string; efforts?: RunEffort[] } => {
      const efforts = provider === 'anthropic' ? anthropicEfforts(id) : [];
      return { id, label: id, ...(efforts.length === 0 ? {} : { efforts }) };
    };

    // The models the picker lists: every connection with its models, the selected one, what is known to build.
    app.get('/designer/models', { preHandler: guard, config: RATE, schema: { response: { 200: designerModelsReply } } }, async () => {
      const all = await connections.list();
      const listedModels = await Promise.all(
        all.map(async (connection) => {
          try {
            const { models, source } = await connections.models(connection.id);
            const withSelected = connection.model !== null && !models.some((model) => model.id === connection.model) ? [named(connection.provider, connection.model), ...models] : models;
            return { id: connection.id, provider: connection.provider, source: connection.source, state: source === 'live' || withSelected.length > 0 ? ('ok' as const) : ('unreachable' as const), models: withSelected };
          } catch {
            return { id: connection.id, provider: connection.provider, source: connection.source, state: 'unreachable' as const, models: connection.model === null ? [] : [named(connection.provider, connection.model)] };
          }
        }),
      );
      const chosen = await connections.default();
      const selected = (() => {
        const env = parseSelected(connections.selected() ?? undefined);
        if (env !== null && all.some((connection) => connection.id === `env:${env.provider}`)) return { connectionId: `env:${env.provider}`, model: env.model };
        return chosen === null || chosen.model === null ? null : { connectionId: chosen.connection.id, model: chosen.model };
      })();
      const verdicts = listedModels.flatMap((connection) =>
        connection.models.flatMap((model) => {
          const verdict = connections.verdict(connection.id as ConnectionId, model.id);
          return verdict === null ? [] : [{ connectionId: connection.id, model: model.id, canBuild: verdict.canBuild, message: verdict.canBuild ? null : verdict.message }];
        }),
      );
      return { connections: listedModels, selected, verdicts, canAdd: connections.envWritable && !onLive, kept: connections.keptBy(), ignoredEnv: connections.ignoredEnv() };
    });

    // Whether one model can build: a round trip, kept for the process.
    app.post(
      '/designer/models/check',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('a check calls the model and saves nothing') },
        schema: { body: designerModelCheckBody, response: { 200: designerModelCheckReply } },
      },
      async (request) => {
        if ((await connections.find(request.body.connectionId)) === null) throw new NotFoundError('There is no such model connection.', { connectionId: request.body.connectionId });
        const verdict = await connections.canBuildWith(request.body.connectionId as ConnectionId, request.body.model);
        if (verdict.canBuild) return { canBuild: true, message: null };
        return { canBuild: verdict.reason === 'error' ? null : false, message: verdict.message };
      },
    );

    // Whether a model reads pictures: asked when a person first attaches one, kept for the process's life.
    app.post(
      '/designer/models/reads-images',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('a check calls the model and saves nothing') },
        schema: { body: designerReadsImagesBody, response: { 200: designerReadsImagesReply } },
      },
      async (request) => {
        if ((await connections.find(request.body.connectionId)) === null) throw new NotFoundError('There is no such model connection.', { connectionId: request.body.connectionId });
        return { readsImages: await connections.readsImages(request.body.connectionId as ConnectionId, request.body.model) };
      },
    );

    // Models: try one without saving it, and keep one in the project's .env.
    app.post(
      '/designer/connections/test',
      {
        preHandler: guard,
        config: { ...RATE, audit: auditExempt('a test saves nothing') },
        schema: { body: designerConnectionDraft, response: { 200: designerConnectionTestReply } },
      },
      async (request) => {
        refuseOnLive();
        return connections.test(request.body);
      },
    );

    app.put(
      '/designer/connections',
      { preHandler: guard, config: RATE, schema: { body: designerConnectionSaveBody, response: { 200: designerConnectionReply } } },
      async (request) => {
        refuseOnLive();
        const saved = await connections.save(request.body);
        // Provider and model only: the key is never in an audit entry.
        await app.rbac.audit(request, {
          category: 'llm',
          action: 'designer.model.saved',
          changes: { after: { provider: saved.provider, model: saved.model, baseUrl: saved.baseUrl } },
        });
        return saved;
      },
    );
  };
}
