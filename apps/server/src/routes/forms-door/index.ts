// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE FORMS DOOR — the pages a stranger sees at `/x/`, served like the pay
 * page: always registered, on every host a customer one included, and gated
 * per request by whether the outside can reach this server.
 *
 *   GET  /x/forms/:slug                    the form's page (the `x` bundle); `?frame=1` draws it for a website's frame;
 *                                          `?preview=1` its saved draft, for staff who may read the add-on's forms
 *   GET  /x/forms/api/:slug                what a stranger is shown of the form, in one of its languages; `?on=<page key>`:
 *                                          the form block on a landing page asking (counted as "opened" on that page)
 *   GET  /x/forms/api/:slug/challenge      the human check, bound to the form (solved when Send is pressed)
 *   POST /x/forms/api/:slug/answers        a stranger's answer (`forms/answer.ts`), with the boxes for texts ticked (`texts`)
 *   POST /x/forms/api/:slug/files          the file door: one file for a file question (`files.ts`)
 *   GET  /x/api/logo                       the business's logo (the pay page's)
 *   GET  /x/assets/*                       the bundle's own hashed files, and nothing else
 *   GET  /x/embed.js                       the website loader: draws a form in a frame on the owner's site
 *   GET  /x/*                              anything else: "This page isn't available"
 *
 * ─── THE RULES IT KEEPS ────────────────────────────────────────────────────
 * - Every request asks first whether the outside can reach this server, with
 *   the pay page's own check (`payments/reachability.ts`) about the server's
 *   public address, `proxy-hidden` included: behind a proxy that is not
 *   trusted every stranger would look like the proxy, and a form's limits
 *   count strangers by address. While it fails, every page is "not
 *   available", every API call the same 404, and nothing is written. The
 *   public API's own setting (`ADMINIUM_PUBLIC_API_ORIGINS`) is never read:
 *   a form needs no public API.
 * - A form that is not live answers exactly as one that does not exist
 *   (`forms/catalog.ts`), save a closed one, which says it is closed.
 * - A named survey is drawn only for its invitation's link (`?t=`, and the
 *   same `t` on its challenge and its files): without one it is "not
 *   available"; with one that is unknown or past its time "this link doesn't
 *   work"; with one answered already "already answered". Opening it spends
 *   nothing (a link scanner opens every link in a mail): only the answer
 *   that is sent with it does (`forms/answer.ts`).
 * - A stranger is never shown what an answer becomes, who is told, or the
 *   form's hourly cap (`forms/view.ts`).
 * - A form that ends on one of the business's landing pages (`landing`) is
 *   served with that page's address on the host asked, while the page is
 *   live, and with the default thanks otherwise (`landing/ending.ts`); a sent
 *   answer's `url` says the same.
 * - Every answer carries the page's own content policy ({@link xContentPolicy}),
 *   set by the `/x/` doors' shared `onSend` (`../x-door/headers.ts`), after the global hooks: scripts, styles and
 *   fonts from `/x/assets/` on this host only. A form drawn for a frame may be
 *   framed by the websites the owner listed ("Your websites"), and by nobody
 *   when none is listed; everything else by nobody. The dashboard's own
 *   `X-Frame-Options` is taken off here: the policy's `frame-ancestors` says it.
 * - Nothing is cached but the hashed files (and the loader, for minutes), and
 *   no referrer leaves.
 *
 * ─── COUNTING (`views/counter.ts`) ─────────────────────────────────────────
 * A live form's data read counts one view: `form-page` on its own page or in
 * a frame, `form-opened` with `?on=<page key>` (the form block on a landing
 * page, asking as it nears the screen; the place is that page's key). An
 * answer kept counts `form-sent` after its write stood, with the same
 * `?on=`; a trap, a refused or failed answer counts nothing. A form that is
 * not live, a preview and a made-up slug count nothing. Counting never
 * changes what the door answers.
 *
 * ─── A FORM ON A LANDING PAGE (`?on=<page key>`) ───────────────────────────
 * `on` names a place only when it is the key of a live landing page (of an
 * install switched on and vouched for, `landing/catalog.ts`) whose published
 * copy holds a Form block for exactly this form: the block's forms add-on and
 * form key, resolving to the slug asked. Then the form is the BLOCK's (found
 * by its add-on and key, never by the slug alone, so another forms install
 * holding the same slug never takes the page's answers), for the read, its
 * human check, its files and its answer alike. Anything else (a made-up key,
 * a page that does not hold this form) is no place: the read counts
 * `form-page` with none, and the form is found by its slug as on its own
 * page.
 *
 * At "Per visitor", a form's own page (never a frame, never a form block
 * asking with `?on=`) is told the banner's words and whether this browser
 * said yes (`views/visitor.ts`); a view of a visitor who said yes is kept as
 * a visit; and an answer kept with the visitor's cookie joins the answer's
 * address (its keyed hash) onto them; a second address sent from the same
 * browser starts a new visitor (a new cookie), so neither address holds the
 * other's visits. In a frame no cookie is read or set.
 *
 * ─── THE PREVIEW ───────────────────────────────────────────────────────────
 * `?preview=1` on the page and on its read draws a form's saved DRAFT,
 * whatever its state, for the forms builder's preview: only for a signed-in
 * person (the dashboard's own session, on this host) who may read the
 * add-on's forms table. Everyone else, and a draft with nothing to draw, gets
 * exactly the "not available" a stranger gets for a draft. It is not held to
 * whether the outside can reach the server (staff are on their own host). A
 * half-made draft is read leniently (`forms/preview.ts`): a word missing in a
 * language from the default one, a question that does not read left out and
 * named. The preview may be framed by this host alone (the builder shows it
 * in a frame), and nothing is sent from it: its human check, answer and file
 * routes refuse a request that says it is a preview, and write nothing.
 */
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';

import { keepsNames } from '@adminium/add-on-contracts/forms';
import { filesRepo, paymentSettingsRepo, type MetaDb } from '@adminium/meta';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { auditExempt } from '../../audit/coverage.js';
import { answerBodySchema, formProofKeyId, HARDER_DIFFICULTY, type AnswerDoor, type TextBoxView } from '../../forms/answer.js';
import type { FormsCatalog, LiveForm } from '../../forms/catalog.js';
import { isNamedSurvey, type OpenInvitation, type SurveyInvitations } from '../../forms/invitation.js';
import type { PublicUploads } from '../../public-uploads/store.js';
import { formsReach } from '../../forms/reach.js';
import type { ListedWebsites } from '../../forms/websites.js';
import { previewForm, type PreviewForm } from '../../forms/preview.js';
import { businessToday, formLanguageFor, strangerBusiness, strangerForm, type StrangerForm } from '../../forms/view.js';
import { offeredLanguages, publicI18n } from '../../i18n/public-words.js';
import { servedEnding, type LandingEndings } from '../../landing/ending.js';
import { requestHostOrigin } from '../../security/public-origin.js';
import type { FileStore } from '../../files/store.js';
import { issueChallenge, PROOF_DIFFICULTY, proofKey } from '../../public-api/proof.js';
import { PAY_PAGE_DOC, payPageSchema } from '../payments/ways.js';
import { formsFileRoutes } from './files.js';
import { tagRoutes } from '../../security/route-audience.js';
import { framedPageOf, xContentPolicy, xDoorHeaders } from '../x-door/headers.js';
import { strangerDoor } from '../x-door/stranger.js';
import { directionOf, type XHead } from '../x-door/head.js';
import { xPages, type XPageWords } from '../x-door/page.js';
import type { ViewCounter } from '../../views/counter.js';
import type { VisitorDoor } from '../../views/visitor.js';
import type { Choices } from '../../views/choice.js';
import type { LandingCatalog } from '../../landing/catalog.js';
import { mayPreview } from '../x-door/preview-reader.js';

export interface FormsDoorDeps {
  meta: MetaDb;
  catalog: FormsCatalog;
  /** `ADMINIUM_SECRET`: what a form's human check is signed under. */
  secret: string;
  /** The logo's bytes. */
  storage: Pick<FileStore, 'read'>;
  /** The websites that may frame a form ("Your websites"). */
  websites: ListedWebsites;
  /** What takes an answer; absent, every answer is "not available". */
  answers?: AnswerDoor | undefined;
  /** A named survey's invitations, found by the token its link carries; absent, no named survey is drawn. */
  invitations?: SurveyInvitations | undefined;
  networkFeatures: boolean;
  desktop: boolean;
  trustProxy: boolean;
  /** The store strangers' files go to: the file door is open with it, and "not available" without. */
  uploads?: PublicUploads | undefined;
  /** A form's `landing` ending, looked up as it is served (`landing/ending.ts`); absent, such an ending is the default thanks. */
  endings?: LandingEndings | undefined;
  /** The view counter; absent, nothing is counted. */
  views?: Pick<ViewCounter, 'count'> | undefined;
  /** "Per visitor": the banner's words, the visitor's cookie and the join; absent, nothing of it. */
  visitors?: VisitorDoor | undefined;
  /** What a visitor said and what they are asked here: sent with the form's read as `choice`. */
  choices?: Pick<Choices, 'block'> | undefined;
  /** The landing pages a form block's `?on=` names (`landing/catalog.ts`); absent, `on` names no place. */
  landing?: Pick<LandingCatalog, 'formBlockOn'> | undefined;
  now?: () => number;
}

export { formProofKeyId, HARDER_DIFFICULTY };

/** The largest answer taken: sixty questions, the longest of them a few thousand characters. */
const ANSWER_BODY_LIMIT = 256 * 1024;

/** How long a browser may keep the loader: a change reaches the owner's site within minutes. */
export const EMBED_MAX_AGE_SECONDS = 300;

const ASSET_TYPES: Readonly<Record<string, string>> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const LOGO_TYPES: ReadonlySet<string> = new Set(['image/png', 'image/jpeg', 'image/webp']);

/**
 * The policy every answer of the door carries, shared with every `/x/` door
 * (`../x-door/headers.ts`).
 */
export { xContentPolicy };

const slugParams = z.object({ slug: z.string().min(1).max(120) });
/** A named survey's token, as its link carries it: anything that is not one opens nothing (`forms/invitation.ts`). */
const tokenField = z.string().max(2000).optional();
const pageQuery = z.object({ frame: z.string().max(8).optional(), lang: z.string().max(20).optional(), t: tokenField, preview: z.string().max(8).optional(), on: z.string().max(64).optional() }).passthrough();
/** An answer's query: the landing page the form block sat on, when it sat on one. */
const answerQuery = z.object({ on: z.string().max(64).optional() }).passthrough();

/** A landing page's key as `?on=` may name it: a numbered key (every landing table has one); anything else is no place, unread. */
export function placeOf(on: unknown): string | null {
  return typeof on === 'string' && /^[0-9]{1,19}$/.test(on) ? on : null;
}
const challengeQuery = z.object({ t: tokenField, preview: z.string().max(8).optional() }).passthrough();

/** Whether a request says it is a form's preview. */
function asksPreview(request: FastifyRequest): boolean {
  return (request.query as { preview?: unknown } | undefined)?.preview !== undefined;
}

/** A form as the door may serve it, with the invitation a named survey's link opened. */
export type DoorLookup = { state: 'live'; live: LiveForm; invitation: OpenInvitation | null } | { state: 'closed' } | { state: 'unavailable' } | { state: 'already' } | { state: 'dead' };

/** What a browser with no script reads on a form's page, by its state. */
const FORMS_PAGE_WORDS: XPageWords = {
  live: { key: 'x:ending.noScript', fallback: 'This form needs JavaScript.' },
  closed: { key: 'x:ending.closed', fallback: 'This form is closed.' },
  unavailable: { key: 'x:ending.unavailable', fallback: 'This page isn’t available.' },
};

/**
 * The head of a live form's page (`../x-door/head.ts`): its language and
 * direction, and its title in that language when it is one line; undefined
 * (the bundle's own head) for a form with no such title.
 */
function formHead(live: LiveForm, asked: unknown, acceptLanguage: string | undefined, offered: readonly string[]): XHead | undefined {
  const language = formLanguageFor(live.form.definition, asked, acceptLanguage, offered);
  const title = live.form.definition.title[language];
  if (title === undefined || /[\r\n]/.test(title) || title.trim() === '') return undefined;
  return { lang: language, dir: directionOf(language), title, indexable: false };
}

/** The engine's words a form's page reads. */
const X_NAMESPACES = ['x'] as const;

/** The pages of this door a listed website may frame, with `?frame=1`: a form's page. */
export const FORMS_FRAMED_PAGES: readonly RegExp[] = [/^\/x\/forms\/[^/]+$/];

export function formsDoorRoutes(deps: FormsDoorDeps): FastifyPluginAsyncZod {
  const { meta, catalog } = deps;
  const now = deps.now ?? Date.now;
  const key = proofKey(deps.secret);

  async function reachable(request: FastifyRequest): Promise<boolean> {
    return (await formsReach(meta, deps, request)).state === 'reachable';
  }

  /** What a request's `?on=` resolves to, once per request: the Form block on a live landing page, for the slug asked. */
  const blocks = new WeakMap<FastifyRequest, Promise<{ addOn: string; form: string; place: string } | null>>();
  function blockOn(request: FastifyRequest, slug: string): Promise<{ addOn: string; form: string; place: string } | null> {
    let found = blocks.get(request);
    if (found === undefined) {
      const on = placeOf((request.query as { on?: unknown } | undefined)?.on);
      const landing = deps.landing;
      found =
        on === null || landing === undefined
          ? Promise.resolve(null)
          : landing
              .formBlockOn(on, slug, async (addOn, key) => {
                const form = await catalog.byKey(addOn, key);
                return form.state === 'live' ? form.live.slug : null;
              })
              .then((block) => (block === null ? null : { addOn: block.addOn, form: block.form, place: block.page.key }))
              .catch(() => null);
      blocks.set(request, found);
    }
    return found;
  }

  /**
   * The form a request names as the catalog has it, a named survey included;
   * never live while the outside cannot reach the server. With a `?on=` that
   * resolves (see the header), the Form block's own form.
   */
  async function findForm(request: FastifyRequest, slug: string) {
    if (!(await reachable(request))) return { state: 'unavailable' as const };
    const block = await blockOn(request, slug);
    return block === null ? catalog.find(slug) : catalog.byKey(block.addOn, block.form);
  }

  /**
   * The form a request names, as strangers may be served it now: a named
   * survey only for its invitation's token, which is read and never spent.
   */
  async function lookUp(request: FastifyRequest, slug: string, token: string | undefined): Promise<DoorLookup> {
    const found = await findForm(request, slug);
    if (found.state !== 'live') return found;
    if (!isNamedSurvey(found.live.form)) return { state: 'live', live: found.live, invitation: null };
    // A named survey is answered by invitation only: no open link draws it.
    if (token === undefined || deps.invitations === undefined) return { state: 'unavailable' };
    const invited = await deps.invitations.find(found.live, token, now());
    return invited.state === 'open' ? { state: 'live', live: found.live, invitation: invited.invitation } : invited;
  }

  /** The origin a request is served on (the host the form is drawn on), or null for a Host no address can be written for. */
  function servedOrigin(request: FastifyRequest): string | null {
    try {
      return requestHostOrigin(request);
    } catch {
      return null;
    }
  }

  /**
   * A form as a stranger is served it on this request's host: a `landing`
   * ending becomes its live page's address there, or the default thanks
   * (`landing/ending.ts`). Every other ending goes out as it is.
   */
  async function withEnding(request: FastifyRequest, form: StrangerForm, connectionId: string): Promise<StrangerForm> {
    const { definition } = form;
    if (definition.ending.kind !== 'landing') return form;
    if (deps.endings === undefined) return { ...form, definition: { ...definition, ending: servedEnding(definition.ending, null, null) } };
    return { ...form, definition: await deps.endings.serve(definition, connectionId, servedOrigin(request)) };
  }

  /** The boxes for texts the page draws (`forms/answer.ts`), as the read carries them: absent when there are none. */
  async function textBoxesOf(live: LiveForm, language: string): Promise<{ textBoxes?: TextBoxView[] }> {
    const read = deps.answers?.textBoxesFor;
    const boxes = read === undefined ? [] : await read(live, language).catch(() => []);
    return boxes.length === 0 ? {} : { textBoxes: boxes };
  }

  /** The requests answered with a preview: framed by this host alone. */
  const previewing = new WeakSet<FastifyRequest>();

  /**
   * A form's draft for its preview: only for a signed-in person who may read
   * the forms table that holds it whole (a role held to some of its rows is
   * refused, `../x-door/preview-reader.ts`); null for everyone else, and for
   * a draft with nothing to draw (see the header).
   */
  async function previewOf(request: FastifyRequest, slug: string): Promise<(PreviewForm & { connectionId: string }) | null> {
    if (request.user === null || request.user === undefined || request.session === null || request.session === undefined) return null;
    const found = await catalog.draft(slug);
    if (found === null || !(await mayPreview(meta, request, found.connectionId, found.formsTable))) return null;
    const drawn = previewForm(found.definition, found.settings);
    if (drawn === null) return null;
    previewing.add(request);
    return { ...drawn, connectionId: found.connectionId };
  }

  return async (app) => {
    // Doors anybody may open: hidden with the other public pages (`security/route-audience.ts`).
    tagRoutes(app, 'public');
    // A stranger's door: a signed-in person's session or key is let go, a preview's read aside (`../x-door/stranger.ts`).
    strangerDoor(app);
    // Last word on the headers of everything this plugin answers (`../x-door/headers.ts`).
    xDoorHeaders(app, { framed: framedPageOf(FORMS_FRAMED_PAGES), websites: deps.websites, previewing: (request) => previewing.has(request) });

    // The bundle's page, with a form's own words for a browser with no script (`../x-door/page.ts`).
    const { xRoot, page } = xPages(app, meta, FORMS_PAGE_WORDS);

    /** "Not available", as an API call is answered: one body, whatever the reason. */
    async function unavailable(reply: FastifyReply): Promise<FastifyReply> {
      return reply.status(404).send({ state: 'unavailable', ...(await strangerBusiness(meta)) });
    }

    app.get('/x/forms/:slug', { config: { rateLimitBucket: 'forms-door' }, schema: { hide: true, params: slugParams, querystring: pageQuery } }, async (request, reply) => {
      if (request.query.preview !== undefined) return page(request, reply, request.query.preview === '1' && (await previewOf(request, request.params.slug)) !== null ? 'live' : 'unavailable');
      const found = await lookUp(request, request.params.slug, request.query.t);
      // A live form's page is titled with the form's own title, in the language it is drawn in; never indexed.
      if (found.state === 'live') return page(request, reply, 'live', formHead(found.live, request.query.lang, request.headers['accept-language'], await offeredLanguages(meta)));
      // A survey answered already is a page the script draws its card on; a link that does not work is a page that is not there.
      return page(request, reply, found.state === 'already' ? 'live' : found.state === 'dead' ? 'unavailable' : found.state);
    });

    app.get('/x/forms/api/:slug', { config: { rateLimitBucket: 'forms-door' }, schema: { hide: true, params: slugParams, querystring: pageQuery } }, async (request, reply) => {
      if (request.query.preview !== undefined) {
        const draft = request.query.preview === '1' ? await previewOf(request, request.params.slug) : null;
        if (draft === null) return unavailable(reply);
        const offered = await offeredLanguages(meta);
        const language = formLanguageFor(draft.form.definition, request.query.lang, request.headers['accept-language'], offered);
        return {
          state: 'live',
          ...(await strangerBusiness(meta)),
          ...(await publicI18n(meta, language, X_NAMESPACES)),
          form: await withEnding(request, strangerForm(draft.form, language, offered), draft.connectionId),
          today: await businessToday(meta, draft.connectionId, now()),
          // The page sends nothing, and says so; the questions the draft could not draw are named for the builder.
          preview: true,
          skipped: draft.skipped,
        };
      }
      const found = await lookUp(request, request.params.slug, request.query.t);
      if (found.state === 'unavailable') return unavailable(reply);
      const shared = await strangerBusiness(meta);
      if (found.state === 'closed' || found.state === 'already' || found.state === 'dead') return { state: found.state, ...shared };
      const { live, invitation } = found;
      const offered = await offeredLanguages(meta);
      const language = formLanguageFor(live.form.definition, request.query.lang, request.headers['accept-language'], offered);
      const frame = request.query.frame === '1';
      // One view of a live form: opened as a live landing page's form block (`?on=`, resolved), else on its own page or in a frame.
      const place = (await blockOn(request, request.params.slug))?.place ?? null;
      deps.views?.count({ installId: live.installId, kind: place === null ? 'form-page' : 'form-opened', thing: live.id, place: place ?? '', request, framed: frame });
      // The banner on a form's own page only: never in a frame (the block says nothing there), never for a form block a landing page draws.
      const visitor = deps.visitors === undefined || request.query.on !== undefined ? {} : await deps.visitors.block(request, { language, framed: frame });
      // What this visitor is asked here, decided for them (never cached: an `/x/` answer is `no-store`); not in a frame or a block.
      const choice = deps.choices === undefined || frame || request.query.on !== undefined ? {} : { choice: deps.choices.block(request, 'forms') };
      return {
        state: 'live',
        ...shared,
        ...visitor,
        ...choice,
        // With the app's own boxes for texts, unticked, under the questions: only where the form fills the number they are about.
        // The words people changed for the page, in the language it is drawn in, and this server's languages.
        ...(await publicI18n(meta, language, X_NAMESPACES)),
        form: { ...(await withEnding(request, strangerForm(live.form, language, offered), live.connectionId)), ...(await textBoxesOf(live, language)) },
        today: await businessToday(meta, live.connectionId, now()),
        // Only a frame asks which websites it may answer: the loader's first message must come from one.
        ...(frame ? { frameOrigins: [...(await deps.websites())] } : {}),
        // A named survey's invitation: whom it greets (only where answers keep names) and what it is about.
        ...(invitation === null ? {} : { invitation: { firstName: keepsNames(live.form.settings) ? invitation.firstName : null, about: invitation.about } }),
      };
    });

    app.get('/x/forms/api/:slug/challenge', { config: { rateLimitBucket: 'forms-door' }, schema: { hide: true, params: slugParams, querystring: challengeQuery } }, async (request, reply) => {
      // A preview solves no check: nothing is sent from it.
      if (request.query.preview !== undefined || !(await reachable(request))) return unavailable(reply);
      const found = await findForm(request, request.params.slug);
      // A named survey's check only for a send that carries a token: the answer door then says whether it opens anything.
      const live = found.state === 'live' && (!isNamedSurvey(found.live.form) || request.query.t !== undefined) ? found.live : null;
      // An unknown form still gets a challenge: the answer must not tell which forms exist.
      return issueChallenge(key, live === null ? 'form:none' : formProofKeyId(live), 'form', now(), live?.form.settings.limits.harder === true ? HARDER_DIFFICULTY : PROOF_DIFFICULTY);
    });

    const posted = {
      rateLimitBucket: 'forms-door' as const,
      csrf: 'origin' as const,
      audit: auditExempt('a stranger sending a form: the answer row is the record; a stranger is not an actor the audit log names'),
    };

    // A stranger's answer: taken by the answer door, all or nothing (a named survey's token is the door's to read, after the human check).
    app.post('/x/forms/api/:slug/answers', { bodyLimit: ANSWER_BODY_LIMIT, config: posted, schema: { hide: true, params: slugParams, querystring: answerQuery } }, async (request, reply) => {
      // A preview's answer is never taken: refused before the form is even looked up, and nothing is written.
      if (asksPreview(request)) return unavailable(reply);
      const found = await findForm(request, request.params.slug);
      if (found.state === 'unavailable' || deps.answers === undefined) return unavailable(reply);
      if (found.state === 'closed') return { state: 'closed' };
      const parsed = answerBodySchema.safeParse(request.body);
      const answered = await deps.answers.takeAnswer(request, found.live, parsed.success ? parsed.data : null);
      if (answered.status === 404) return unavailable(reply);
      if (answered.status === 200 && 'kept' in answered && answered.kept !== undefined) {
        // An answer kept, as an event: never a trap, a refusal or a failure. A frame's answer says where it sat (`from`).
        const framed = parsed.success && parsed.data.from !== undefined;
        deps.views?.count({ installId: found.live.installId, kind: 'form-sent', thing: found.live.id, place: (await blockOn(request, request.params.slug))?.place ?? '', request, framed });
        if (!framed && answered.kept.email !== null) await deps.visitors?.join(request, reply, answered.kept.email);
      }
      // A sent answer of a form that ends on a landing page: that page's address on this host, while it is live.
      const { ending } = found.live.form.definition;
      if (answered.status === 200 && answered.body.state === 'sent' && ending.kind === 'landing') {
        const served = servedEnding(ending, deps.endings === undefined ? null : await deps.endings.target(ending, found.live.connectionId), servedOrigin(request));
        return reply.status(200).send(served.kind === 'page' ? { ...answered.body, url: served.url } : answered.body);
      }
      return reply.status(answered.status).send(answered.body);
    });

    // Kept for the file door on a server with no upload store: nothing is taken here, and nothing is written.
    if (deps.uploads === undefined) {
      app.post('/x/forms/api/:slug/files', { config: posted, schema: { hide: true, params: slugParams } }, async (_request, reply) => unavailable(reply));
    } else {
      await app.register(
        formsFileRoutes({
          meta,
          uploads: deps.uploads,
          key,
          lookUp,
          unavailable,
          proofOf: (live) => ({ keyId: formProofKeyId(live), difficulty: live.form.settings.limits.harder === true ? HARDER_DIFFICULTY : PROOF_DIFFICULTY }),
          now,
        }),
      );
    }

    app.get('/x/api/logo', { config: { rateLimitBucket: 'forms-door' }, schema: { hide: true } }, async (request, reply) => {
      if (!(await reachable(request))) return reply.status(404).send();
      const settings = await paymentSettingsRepo(meta).get(PAY_PAGE_DOC, payPageSchema).catch(() => null);
      if (settings?.logoFileId == null) return reply.status(404).send();
      const file = await filesRepo(meta).findById(settings.logoFileId);
      if (file === null || !LOGO_TYPES.has(file.mime) || file.deletedAt !== null) return reply.status(404).send();
      return reply.type(file.mime).send(await deps.storage.read(file));
    });

    app.get('/x/assets/*', { config: { rateLimitBucket: 'forms-door' }, schema: { hide: true } }, async (request, reply) => {
      const root = await xRoot();
      const wanted = (request.params as { '*': string })['*'];
      const type = ASSET_TYPES[extname(wanted)];
      if (root === null || type === undefined || !/^[A-Za-z0-9._/-]{1,200}$/.test(wanted) || wanted.includes('..')) return reply.status(404).send();
      const base = join(root, 'assets');
      const file = normalize(join(base, wanted));
      if (!file.startsWith(`${base}${sep}`)) return reply.status(404).send();
      try {
        if (!(await stat(file)).isFile()) return reply.status(404).send();
      } catch {
        return reply.status(404).send();
      }
      // The names carry a hash of what is in them: kept for good.
      return reply.type(type).header('cache-control', 'public, max-age=31536000, immutable').send(createReadStream(file));
    });

    app.get('/x/embed.js', { config: { rateLimitBucket: 'forms-door' }, schema: { hide: true } }, async (_request, reply) => {
      const root = await xRoot();
      let script: string;
      try {
        if (root === null) throw new Error('not built');
        script = await readFile(join(root, 'embed.js'), 'utf8');
      } catch {
        return reply.status(404).send();
      }
      return reply
        .type('text/javascript; charset=utf-8')
        .header('cache-control', `public, max-age=${String(EMBED_MAX_AGE_SECONDS)}`)
        // The owner's website loads it with a plain <script src>: from another origin, so not same-origin only.
        .header('cross-origin-resource-policy', 'cross-origin')
        .send(script);
    });

    // Everything else under the door: not here, and never the dashboard's page.
    const elsewhere = async (request: FastifyRequest, reply: FastifyReply) => page(request, reply, 'unavailable');
    app.get('/x', { config: { rateLimitBucket: 'forms-door' }, schema: { hide: true } }, elsewhere);
    app.get('/x/*', { config: { rateLimitBucket: 'forms-door' }, schema: { hide: true } }, elsewhere);
  };
}
