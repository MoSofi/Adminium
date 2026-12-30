// SPDX-License-Identifier: MIT
/**
 * A SITE'S PAGE, on its app's customer side (the mount, a copy, a mapped
 * host): the stranger's bundle (`/x/`), told in its head which site it draws
 * and where the site's addresses start, under the `/x/` policy. The bundle
 * reads the site from its door (`/x/sites/api/<app>/site`), never from
 * `surface-config.json`, which its policy can't reach.
 *
 * The headers are set by this plugin's own hook, for the requests the site
 * branch marked: it runs after the server's own hooks (which would add
 * picture hosts and the map server to a dashboard page's policy), so the
 * `/x/` policy stands as written.
 *
 * A site with no published copy is not on line: its page answers 404, and
 * the bundle shows "not available".
 */
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import type { HostedSurface } from '../cli/surfaces-root.js';
import { withPageErrors } from '../error-reports/page-script.js';
import { escapeHtml } from '../routes/x-door/head.js';
import { applyXHeaders } from '../routes/x-door/headers.js';
import { noteArrivalOn } from '../views/arrival.js';
import { siteDoor } from '../views/counter.js';
import { publishedSite } from './document.js';

/** The head names the bundle reads a site page by. */
export const SITE_META = { app: 'adminium-site', base: 'adminium-site-base' } as const;

const UNBUILT = '<!doctype html><title>Not built</title><p>This server was started without its pages for visitors.</p>';

/**
 * Where a site's addresses start, for this request: the mount
 * (`/apps/<app>/customer`), a copy's (`/apps/<app>/<copy>/customer`), or the
 * host's root on a mapped host.
 */
export function siteBaseOf(path: string, surface: Pick<HostedSurface, 'appKey' | 'prefix'>): string {
  if (path === surface.prefix || path.startsWith(`${surface.prefix}/`)) return surface.prefix;
  const copy = new RegExp(`^/apps/${surface.appKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/([a-z0-9-]{1,64})/customer(?=/|$)`).exec(path);
  return copy === null ? '' : copy[0];
}

/** The site page sender, and the hook that puts the `/x/` headers on what it sends. */
export function sitePages(app: FastifyInstance) {
  const marked = new WeakSet<FastifyRequest>();
  app.addHook('onSend', async (request, reply, payload) => {
    if (marked.has(request)) applyXHeaders(request, reply, { own: false, framers: [], indexable: false, siteFonts: true });
    return payload;
  });

  async function send(request: FastifyRequest, reply: FastifyReply, surface: HostedSurface): Promise<FastifyReply> {
    marked.add(request);
    const spa = (app as unknown as { spaRoot?: string | null }).spaRoot;
    let html: string;
    try {
      if (spa === null || spa === undefined) throw new Error('no bundle');
      html = await readFile(join(spa, 'x', 'index.html'), 'utf8');
    } catch {
      return reply.status(503).type('text/html; charset=utf-8').send(UNBUILT);
    }
    const path = request.url.split('?')[0] ?? '/';
    const metas = `<meta name="${SITE_META.app}" content="${escapeHtml(surface.appKey)}"><meta name="${SITE_META.base}" content="${escapeHtml(siteBaseOf(path, surface))}">`;
    const named = html.replace(/<\/head>/i, () => `${metas}</head>`);
    const page = app.errorReports?.state().visitors === true ? withPageErrors(named, { app: surface.appKey }) : named;
    const live = (await publishedSite(dirname(surface.root))) !== null;
    // Where the visitor came from, for the site's first counted read.
    if (live) noteArrivalOn(app, request, [siteDoor(surface.appKey)]);
    return reply
      .status(live ? 200 : 404)
      .type('text/html; charset=utf-8')
      .send(page);
  }

  return { send };
}
