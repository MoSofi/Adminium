// SPDX-License-Identifier: MIT
/**
 * THE HEADERS OF EVERY `/x/` DOOR — what a stranger's page, its API and its
 * files answer with, whichever plugin serves them.
 *
 * A Fastify hook belongs to the plugin that adds it, so a door registered as
 * its own plugin would otherwise answer with none of these. Each door calls
 * {@link xDoorHeaders} once, inside its own plugin, and gets the same last
 * word on its headers:
 *
 * - the page's own content policy ({@link xContentPolicy}): scripts, styles
 *   and fonts from `/x/assets/` on this host only, calls to `/x/` on this
 *   host only (a script that ran anyway could not reach `/api/v1/` with a
 *   member of staff's cookie), and Trusted Types required with no policy
 *   allowed, so no HTML is ever written into the page as markup;
 * - `Cross-Origin-Opener-Policy: same-origin`: a window this page opens, or
 *   one that opened it, from another site holds no handle on it;
 * - `frame-ancestors`: the listed websites ("Your websites") for an answer the
 *   door says is drawn for a website's frame, this host alone for a staff
 *   preview, and nobody for everything else;
 * - no referrer, no type sniffing, `noindex` (a stronger header the server
 *   already set, as a trial's, is kept), save on an answer the door says may
 *   be indexed (a live landing page on its canonical host);
 * - the dashboard's own `X-Frame-Options` taken off: the policy says who may
 *   frame, and that header would refuse every website;
 * - nothing cached, save the bundle's hashed files and the loader;
 * - a file the door serves with headers of its own (a page's picture, with
 *   its own sandboxing policy and its own cache time) keeps them.
 *
 * Which pages a website may frame is a list of path patterns
 * ({@link framedPageOf}): each door passes its own, so a new door's page is
 * framed only when it is listed, and only with `?frame=1`.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { markSource } from '../../demo/mark.js';
import { X_PREFIX } from './prefix.js';

/**
 * The policy every answer of a door carries, for the origin it was asked
 * on. `framers` are the origins that may frame this answer: none, unless it
 * is a page drawn for a frame and the owner listed websites.
 */
export function xContentPolicy(origin: string, framers: readonly string[] = [], opts: { siteFonts?: boolean; blobPictures?: boolean; worker?: XWorker | undefined } = {}): string {
  const assets = `${origin}${X_PREFIX}/assets/`;
  return [
    "default-src 'none'",
    `script-src ${assets}${markSource(origin)}`,
    `style-src ${assets}`,
    // A site's page also loads the faces its published copy lists, from its door's one fonts path.
    opts.siteFonts === true ? `font-src ${assets} ${origin}${X_PREFIX}/sites/fonts/` : `font-src ${assets}`,
    // Pictures from this host only: no bundle draws a `data:` picture, and a page's own pictures are served under `/x/`.
    // One page draws pictures it fetched itself, with its link's token in a body no address keeps (`blobPictures`).
    opts.blobPictures === true ? "img-src 'self' blob:" : "img-src 'self'",
    // Every call the pages make is under the doors' own prefix: never the dashboard's API.
    `connect-src ${origin}${X_PREFIX}/`,
    framers.length === 0 ? "frame-ancestors 'none'" : `frame-ancestors ${framers.join(' ')}`,
    "base-uri 'none'",
    "form-action 'none'",
    // One page has a worker, at one address; no other page may start any.
    ...(opts.worker === undefined ? [] : [`worker-src ${origin}${opts.worker.path}`]),
    // No script may write markup into the page: React draws text, and the bundle makes no policy, save the one a worker's address needs.
    "require-trusted-types-for 'script'",
    `trusted-types ${opts.worker?.policy ?? "'none'"}`,
  ].join('; ');
}

/** The worker of a door's page: its address on this host, and the name of the policy that may make that address. */
export interface XWorker {
  path: string;
  policy: string;
}

/** What a door tells the shared hook about each of its answers. */
export interface XDoorHeaderOptions {
  /** Whether this answer is a page a listed website may frame. */
  framed: (request: FastifyRequest) => boolean;
  /** The listed websites' origins, read only for a framed answer. */
  websites: () => Promise<readonly string[]>;
  /** Whether this answer is a staff preview: framed by this host alone, whatever else holds. */
  previewing: (request: FastifyRequest) => boolean;
  /** Whether a search engine may index this answer (a live landing page on its canonical host); absent, none may. */
  indexable?: ((request: FastifyRequest) => boolean) | undefined;
  /** Whether this answer is a file served with its own policy and cache time (a page's picture); absent, none is. */
  ownHeaders?: ((request: FastifyRequest) => boolean) | undefined;
  /** Whether the door's page draws pictures it fetched itself. */
  blobPictures?: true | undefined;
  /** The worker of the door's page, where it has one. */
  worker?: XWorker | undefined;
}

/**
 * A `framed` test for the pages a website may frame: a path that matches one
 * of `pages` whole, asked with `frame=1`. Anything else, an API call under
 * the same prefix included, is framed by nobody.
 */
export function framedPageOf(pages: readonly RegExp[]): (request: FastifyRequest) => boolean {
  return (request) => {
    const [path = '', query = ''] = request.url.split('?');
    return pages.some((page) => page.test(path)) && new URLSearchParams(query).get('frame') === '1';
  };
}

function originOf(request: FastifyRequest): string {
  return `${request.protocol}://${request.host}`;
}

/**
 * The `/x/` headers on one answer: the page policy (unless the answer is a
 * file with its own), the opener and referrer rules, `nosniff`, `noindex`
 * unless indexable, no `x-frame-options`, and `no-store` but for the bundle's
 * own files. Shared by every door's hook and by the site branch of the
 * surfaces' page reply, which sets them from its own plugin's hook.
 */
export function applyXHeaders(request: FastifyRequest, reply: FastifyReply, opts: { own: boolean; framers: readonly string[]; indexable: boolean; siteFonts?: boolean; blobPictures?: boolean; worker?: XWorker | undefined }): void {
  if (!opts.own) void reply.header('content-security-policy', xContentPolicy(originOf(request), opts.framers, { siteFonts: opts.siteFonts === true, blobPictures: opts.blobPictures === true, worker: opts.worker }));
  void reply.header('cross-origin-opener-policy', 'same-origin');
  void reply.header('referrer-policy', 'no-referrer');
  void reply.header('x-content-type-options', 'nosniff');
  // Kept when the server already said more (trial mode's `noindex, nofollow`, `trial/public-pages.ts`).
  if (reply.getHeader('x-robots-tag') === undefined && !opts.indexable) void reply.header('x-robots-tag', 'noindex');
  // The policy's frame-ancestors decides who may frame a page; the dashboard's own header would refuse every website.
  reply.removeHeader('x-frame-options');
  if (!opts.own && !request.url.startsWith(`${X_PREFIX}/assets/`) && !request.url.startsWith(`${X_PREFIX}/embed.js`)) void reply.header('cache-control', 'no-store');
}

/**
 * Add the door headers' hook to `app`, the door's own plugin instance: it
 * covers every answer that plugin gives, its errors and 404s included.
 */
export function xDoorHeaders(app: FastifyInstance, options: XDoorHeaderOptions): void {
  app.addHook('onSend', async (request, reply, payload) => {
    const own = options.ownHeaders?.(request) === true;
    // A file with its own policy (a picture's: nothing runs, sandboxed) keeps it; every other answer gets the page's.
    // A preview is framed by the builder on this host, and by nobody else.
    const framers = own ? [] : options.previewing(request) ? ["'self'"] : options.framed(request) ? await options.websites() : [];
    applyXHeaders(request, reply, { own, framers, indexable: options.indexable?.(request) === true, blobPictures: options.blobPictures === true, worker: options.worker });
    return payload;
  });
}
