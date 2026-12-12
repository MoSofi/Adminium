// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `POST /x/m`: what a page said it showed, and what its
 * script measured of the visit.
 *
 *   { door: 'app:<key>', screen: '<name>' }       a screen of an app's customer side (`pageSeen`)
 *   { door, screen?, width?, time?, scroll? }     the screen's width (px), the time on the page (ms) and how far it
 *                                                 was scrolled (%), sent once when the page is left
 *
 * The rules:
 * - Only a browser's own page on this host (the origin check `/x/choice` makes), at most 2 KiB, its own bucket.
 * - Refused (403) without a signed "yes" to measuring (the `measure` group of the choice cookie): a page's script
 *   loads only after one, so a send without it is no page of ours.
 * - Anything this door does not know — a door that is no app's or site's, an app it cannot tell apart, a screen the
 *   app's manifest does not name, a field it does not read — is answered 204 and writes nothing, so a page built
 *   for a newer server is never broken by an older one.
 * - A screen is counted as a view (`app-screen`) only where the `appScreens` measure counts; the measures go to the
 *   breakdowns, each a bucket of a closed list, only where `measure` counts (`ViewCounter.measure`).
 * - The install is the app's one install (`listByKey`); a key installed twice is not told apart here (204).
 * - `{ door: 'site:<app>', click: '<name>' }` is a click on a button or link of the app's site, counted only where
 *   `clicks` counts and only under a name the published site gives one of its buttons or links (with the host an
 *   outside link leads to, from the page, never from the send): any other name is answered 204 and kept nowhere.
 * - `{ door: 'pages', page: '<slug>', click: '<name>' }` is a click on a button or link of a live landing page, held
 *   to the same rules under the name that page gives it, counted under the page's add-on install (kind `page`).
 *   Nothing else is read at the pages door: a width, a time or a scroll sent there is answered 204 and kept nowhere.
 */
import { DOOR_KEY_RE, manifestsRepo, type DoorKey, type FacetDim, type MetaDb } from '@adminium/meta';
import { isLandingSlug } from '@adminium/add-on-contracts/landing';
import { CLICK_NAME_MAX } from '@adminium/site';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { Choices } from '../../views/choice.js';
import type { ViewCounter } from '../../views/counter.js';
import type { TrackingSnapshot } from '../../views/signals.js';

/** The most a send may carry. */
export const MEASURE_BODY_MAX = 2048;
/** How long an app's install and screens are trusted before they are read again. */
const INSTALL_FRESH_MS = 60_000;
/** The most apps whose install is held. */
const INSTALLS_HELD_MAX = 500;
/** This door reads manifests and never a credential. */
const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('a page\'s measures never store a credential');
  },
  decrypt: (): string => {
    throw new Error('a page\'s measures never read a credential');
  },
};

/** The buckets of each measure, as their upper bounds (the last has none). */
const WIDTHS: readonly [number, string][] = [[480, '<480'], [768, '480-767'], [1024, '768-1023'], [1440, '1024-1439']];
const TIMES: readonly [number, string][] = [[10_000, '<10s'], [30_000, '10-30s'], [60_000, '30s-1m'], [180_000, '1-3m'], [600_000, '3-10m']];
const SCROLLS: readonly [number, string][] = [[25, '0-24'], [50, '25-49'], [75, '50-74'], [100, '75-99']];

function bucketOf(value: number, buckets: readonly [number, string][], last: string): string {
  for (const [below, name] of buckets) if (value < below) return name;
  return last;
}

/** Each measure sent, as its bucket. */
export function measureValues(sent: { width?: number | undefined; time?: number | undefined; scroll?: number | undefined }): [FacetDim, string][] {
  const values: [FacetDim, string][] = [];
  if (sent.width !== undefined) values.push(['width', bucketOf(sent.width, WIDTHS, '1440+')]);
  if (sent.time !== undefined) values.push(['time', bucketOf(sent.time, TIMES, '10m+')]);
  if (sent.scroll !== undefined) values.push(['scroll', bucketOf(sent.scroll, SCROLLS, '100')]);
  return values;
}

/** A send, as this door reads it: fields it does not know are left (not refused). */
const sentShape = z.object({
  door: z.string().max(96).regex(DOOR_KEY_RE),
  screen: z.string().min(1).max(64).optional(),
  width: z.number().int().min(0).max(100_000).optional(),
  time: z.number().int().min(0).max(86_400_000).optional(),
  scroll: z.number().int().min(0).max(100).optional(),
  click: z.string().min(1).max(CLICK_NAME_MAX).optional(),
  /** The landing page a click at the pages door was on, by its address (`/x/pages/<slug>`). */
  page: z.string().min(1).max(80).optional(),
});

/** The body as sent: JSON, or JSON as text (`navigator.sendBeacon` with a string). */
export function readSent(body: unknown): z.infer<typeof sentShape> | null {
  let value = body;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value) as unknown;
    } catch {
      return null;
    }
  }
  const parsed = sentShape.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** An app's one install and the screens its customer side names (its `frontends[].routes`). */
export interface AppInstall {
  installId: string;
  screens: ReadonlySet<string>;
}

/** The screens of a manifest's customer sides: the names of their `routes`. */
export function customerScreensOf(document: unknown): Set<string> {
  const screens = new Set<string>();
  const frontends = (document as { frontends?: unknown } | null)?.frontends;
  if (!Array.isArray(frontends)) return screens;
  for (const one of frontends as unknown[]) {
    if (one === null || typeof one !== 'object') continue;
    const side = one as { side?: unknown; routes?: unknown };
    if (side.side !== 'customer' || side.routes === null || typeof side.routes !== 'object') continue;
    for (const name of Object.keys(side.routes)) screens.add(name);
  }
  return screens;
}

export interface MeasureDeps {
  meta: MetaDb;
  counter: Pick<ViewCounter, 'count' | 'measure'>;
  choices: Choices;
  snapshot: () => TrackingSnapshot;
  now: () => number;
  /**
   * The buttons and links an app's published site counts the clicks of, by their names, each with the host an
   * outside link leads to (`clicksOf`); null when the app has no published site. Without it no click is counted.
   */
  clicks?: ((appKey: string) => Promise<ReadonlyMap<string, string | null> | null>) | undefined;
  /**
   * A live landing page's counted buttons and links, by its slug, with the install its clicks are counted under;
   * null when no page is live there. Without it no click on a landing page is counted.
   */
  landingClicks?: ((slug: string) => Promise<{ installId: string; names: ReadonlyMap<string, string | null> } | null>) | undefined;
  /** An app's one install and its customer screens; read from the manifests unless given (a test seam). */
  installs?: ((appKey: string) => Promise<AppInstall | null>) | undefined;
}

/** What `POST /x/m` answers, once the origin was checked: 403 without a yes, 204 otherwise. */
export function createMeasure(deps: MeasureDeps): (request: FastifyRequest) => Promise<204 | 403> {
  const readInstall = async (key: string): Promise<AppInstall | null> => {
    const found = await manifestsRepo(deps.meta, NO_SECRETS).listByKey(key);
    return found.length === 1 ? { installId: found[0]!.row.id, screens: customerScreensOf(found[0]!.document) } : null;
  };
  const held = new Map<string, { at: number; install: AppInstall | null }>();
  const installOf = async (key: string): Promise<AppInstall | null> => {
    const at = deps.now();
    const kept = held.get(key);
    if (kept !== undefined && at - kept.at < INSTALL_FRESH_MS) return kept.install;
    const install = deps.installs !== undefined ? await deps.installs(key) : await readInstall(key);
    if (held.size >= INSTALLS_HELD_MAX) held.clear();
    held.set(key, { at, install });
    return install;
  };

  const heldClicks = new Map<string, { at: number; names: ReadonlyMap<string, string | null> | null }>();
  const clicksOf = async (key: string): Promise<ReadonlyMap<string, string | null> | null> => {
    if (deps.clicks === undefined) return null;
    const at = deps.now();
    const kept = heldClicks.get(key);
    if (kept !== undefined && at - kept.at < INSTALL_FRESH_MS) return kept.names;
    const names = await deps.clicks(key).catch(() => null);
    if (heldClicks.size >= INSTALLS_HELD_MAX) heldClicks.clear();
    heldClicks.set(key, { at, names });
    return names;
  };

  return async (request) => {
    const sent = readSent(request.body);
    // A signed "yes" to measuring, read before anything else is (an unknown send without one is still refused).
    const asked = deps.choices.askOf({ ip: request.ip, headers: request.headers, protocol: request.protocol }, null);
    if (asked.choice?.groups?.measure !== 'yes') return 403;
    if (sent === null) return 204;
    const door = sent.door as DoorKey;
    // A click on a landing page: under the name the live page at that address gives it, and nothing else.
    if (door === 'pages') {
      if (sent.click === undefined || sent.page === undefined || !isLandingSlug(sent.page) || deps.landingClicks === undefined) return 204;
      // The pages door's own lookup, kept a few seconds: a page just published counts its new names at once.
      const page = await deps.landingClicks(sent.page).catch(() => null);
      if (page?.names.has(sent.click) === true) {
        const host = page.names.get(sent.click) ?? null;
        const clicked: [FacetDim, string][] = [['click', sent.click]];
        if (host !== null) clicked.push(['outlink', host]);
        deps.counter.measure({ installId: page.installId, kind: 'page', door, request, values: clicked, measure: 'clicks' });
      }
      return 204;
    }
    const colon = door.indexOf(':');
    const shape = colon < 0 ? door : door.slice(0, colon);
    if (shape !== 'app' && shape !== 'site') return 204;
    const install = await installOf(door.slice(colon + 1));
    if (install === null) return 204;
    const kind = shape === 'app' ? 'app-screen' : 'site-page';
    if (sent.screen !== undefined) {
      // A screen the app's manifest does not name is not counted, nor measured.
      if (shape !== 'app' || !install.screens.has(sent.screen)) return 204;
      if (deps.snapshot().decide('appScreens', door, asked) === 'count') {
        deps.counter.count({ installId: install.installId, kind: 'app-screen', thing: sent.screen, door, request });
      }
    }
    const values = measureValues(sent);
    if (values.length > 0) deps.counter.measure({ installId: install.installId, kind, door, request, values });
    // A click on a site's button or link, counted under the name the published page gives it and nothing else.
    if (sent.click !== undefined && shape === 'site') {
      const names = await clicksOf(door.slice(colon + 1));
      if (names?.has(sent.click) === true) {
        const host = names.get(sent.click) ?? null;
        const clicked: [FacetDim, string][] = [['click', sent.click]];
        if (host !== null) clicked.push(['outlink', host]);
        deps.counter.measure({ installId: install.installId, kind, door, request, values: clicked, measure: 'clicks' });
      }
    }
    return 204;
  };
}
