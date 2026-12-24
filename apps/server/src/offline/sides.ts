// SPDX-License-Identifier: MIT
/**
 * WHICH FOLDER HAS A WORKER. A worker reaches what lies below the folder it is
 * served from and no further, so the folder is the whole of its name:
 *
 *   /add-ons/                       the add-ons' own pages
 *   /apps/<app>/staff/              an app's staff side
 *   /apps/<app>/<copy>/staff/       a later copy's
 *   /                               on a domain mapped to a staff side
 *
 * The script is answered BEFORE every gate, and always: a phone nobody is
 * signed in on, or one whose app was removed last week, must still be told to
 * empty itself. It says only which of the two scripts its folder has.
 *
 * Left alone: a customer side, and any side that says nothing of `offline`
 * and ships a `sw.js` of its own. A customer's domain without one answers the
 * worker that leaves: the domain may have been a staff side's.
 */
import { offlineSideSchema, type OfflineSide } from '@adminium/manifest';
import { readJson, type MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import type { HostedSurface } from '../cli/surfaces-root.js';
import { normalizeHost } from '../security/csrf.js';
import { NO_SURFACE_SETTINGS, addressForMount, availabilityOf, domainMappingFor, type SurfaceSettings } from '../surfaces/settings.js';
import { offlinePagesOn } from './switch.js';
import { OFFLINE_WORKER, OFFLINE_WORKER_LEAVING } from './worker.js';

export interface SideOffline {
  /** The install's address (`tours`, `tours~harbour`), as its grant names it. */
  address: string;
  surface: HostedSurface;
  /** The folder itself: the address its pages lie below. */
  base: string;
  word: OfflineSide;
  /** The app or this side of it is switched off. */
  off: boolean;
}
export type OfflineSideAt = (request: FastifyRequest, folder: string) => Promise<SideOffline | null>;

export interface OfflineSidesDeps {
  meta: MetaDb | undefined;
  surfaces: () => readonly HostedSurface[];
  installOfMount: (meta: MetaDb, settings: SurfaceSettings, appKey: string, slug: string | null) => Promise<{ id: string } | null>;
}

const SIDE_FOLDER = /^\/apps\/([^/]+)\/(?:([^/]+)\/)?staff\/$/;

/** The staff mount a folder names on this request's host, or null. */
async function mountOf(request: FastifyRequest, folder: string): Promise<{ appKey: string; slug: string | null } | null> {
  if (folder === '/') {
    const settings = (await request.server.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS;
    const mapping = domainMappingFor(settings, request.host, normalizeHost);
    return mapping === null || mapping.side !== 'staff' ? null : { appKey: mapping.appKey, slug: mapping.instance ?? null };
  }
  const found = SIDE_FOLDER.exec(folder);
  if (found?.[1] === undefined || found[2] === 'staff' || found[2] === 'customer') return null;
  return { appKey: found[1], slug: found[2] ?? null };
}

/** An install's own `offline`, as its stored manifest says it. */
export async function offlineOfInstall(meta: MetaDb, installId: string): Promise<OfflineSide | null> {
  const row = await meta.db.selectFrom('adminium_manifests').select(['manifest', 'status']).where('id', '=', installId).executeTakeFirst();
  if (row === undefined || row.status !== 'installed') return null;
  const document = readJson<{ frontends?: unknown } | null>(row.manifest);
  const fronts = Array.isArray(document?.frontends) ? (document.frontends as { side?: unknown; offline?: unknown }[]) : [];
  const parsed = offlineSideSchema.safeParse(fronts.find((front) => front?.side === 'staff')?.offline);
  return parsed.success ? parsed.data : null;
}

export function offlineSides(deps: OfflineSidesDeps): OfflineSideAt {
  return async (request, folder) => {
    if (deps.meta === undefined) return null;
    const mount = await mountOf(request, folder);
    if (mount === null) return null;
    const surface = deps.surfaces().find((one) => one.appKey === mount.appKey && one.side === 'staff');
    if (surface === undefined) return null;
    const settings = (await request.server.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS;
    const install = await deps.installOfMount(deps.meta, settings, mount.appKey, mount.slug);
    const word = install === null ? null : await offlineOfInstall(deps.meta, install.id);
    if (word === null) return null;
    const address = addressForMount(settings, mount.appKey, mount.slug);
    return { address, surface, base: folder, word, off: availabilityOf(settings, address, 'staff') !== 'ok' };
  };
}

function send(reply: FastifyReply, script: string): FastifyReply {
  return (
    reply
      .header('cache-control', 'no-cache')
      // What the worker itself may reach: this origin, and nothing to run beside its own text.
      .header('content-security-policy', "default-src 'none'; connect-src 'self'")
      .type('text/javascript; charset=utf-8')
      .send(script)
  );
}

export function offlineWorkerHook(app: FastifyInstance, meta: MetaDb | undefined, ownFile: (root: string, path: string) => string | null) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | undefined> => {
    const path = request.url.split('?', 1)[0] ?? '';
    if (!path.endsWith('/sw.js') || meta === undefined) return undefined;
    if (request.method !== 'GET' && request.method !== 'HEAD') return undefined;
    const folder = path.slice(0, -'sw.js'.length);
    const settings = (await app.surfaceSettings?.read()) ?? NO_SURFACE_SETTINGS;
    const mapping = domainMappingFor(settings, request.host, normalizeHost);
    if (mapping?.side === 'customer') {
      // A domain that was a staff side's once: its old worker would go on answering customers. A customer side with a worker of its own replaces it.
      const surface = app.surfaces.find((one) => one.appKey === mapping.appKey && one.side === 'customer');
      return folder !== '/' || (surface !== undefined && ownFile(surface.root, '/sw.js') !== null) ? undefined : send(reply, OFFLINE_WORKER_LEAVING);
    }
    if (folder === '/add-ons/' && mapping === null) return send(reply, (await offlinePagesOn(meta)) ? OFFLINE_WORKER : OFFLINE_WORKER_LEAVING);
    // `/sw.js` of the dashboard's own address: a domain that was mapped to a staff side once.
    if (folder !== '/' && !SIDE_FOLDER.test(folder)) return undefined;
    const mount = await mountOf(request, folder);
    if (mount === null && folder !== '/') return undefined;
    const side = await app.offlineSideAt(request, folder);
    if (side !== null) return send(reply, !side.off && (await offlinePagesOn(meta)) ? OFFLINE_WORKER : OFFLINE_WORKER_LEAVING);
    const surface = mount === null ? undefined : app.surfaces.find((one) => one.appKey === mount.appKey && one.side === 'staff');
    if (surface !== undefined && ownFile(surface.root, '/sw.js') !== null) return undefined;
    return send(reply, OFFLINE_WORKER_LEAVING);
  };
}
