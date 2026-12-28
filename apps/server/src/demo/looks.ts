// SPDX-License-Identifier: MIT
/**
 * What a public demo's visitor picks to look at, from the Demo tab: a skin
 * for the app's customer pages, or another of the demo's sites.
 *
 * The skin picked is a COOKIE and nothing else, set by the tab's own script:
 * no copy is made for it, no row holds it, and nobody but that browser sees
 * it. It names one of the app's built-in looks (`look:<id>`) or a skin
 * package installed on this server for the app (`skin:<key>`). What it names
 * is looked up each time (`plugins/surfaces.ts`): anything this server does
 * not offer is no pick at all.
 *
 * With no pick, the pages wear what the shop's owner chose, in the visitor's
 * own copy. When a visitor chooses there, as staff, the pick ends
 * ({@link endsPick}): the shop is then what its staff screens say it is.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';

import { domainPart } from './visitors.js';

/** Read and written by the page's own script too, so not HttpOnly. It is no secret. */
export const LOOK_COOKIE = 'adminium_demo_look';
const COOKIE_RE = new RegExp(`(?:^|;\\s*)${LOOK_COOKIE}=([a-z][a-z0-9-]{1,79})\\.(look|skin)\\.([a-z][a-z0-9-]{0,79})(?:;|$)`);

export interface DemoPick {
  appKey: string;
  /** `look`: the app draws it itself. `skin`: a package. */
  kind: 'look' | 'skin';
  id: string;
}

export function pickOf(cookies: string | undefined): DemoPick | null {
  const found = COOKIE_RE.exec(cookies ?? '');
  return found === null ? null : { appKey: found[1] as string, kind: found[2] as 'look' | 'skin', id: found[3] as string };
}

/** The columns the apps keep the owner's own choice of a built-in look in. */
const OWN_CHOICE: ReadonlySet<string> = new Set(['skin', 'look']);

/** Whether this request saved the owner's own choice of a look. */
export function endsPick(request: Pick<FastifyRequest, 'method' | 'url' | 'body'>): boolean {
  if ((request.method !== 'PATCH' && request.method !== 'POST') || !request.url.startsWith('/api/v1/data/')) return false;
  const values = (request.body as { values?: unknown } | null | undefined)?.values;
  return typeof values === 'object' && values !== null && Object.keys(values).some((column) => OWN_CHOICE.has(column));
}

/** The pick ends with the answer to a save that {@link endsPick}. */
export function registerPickEnd(app: FastifyInstance, domain?: string): void {
  app.addHook('onSend', async (request, reply, payload) => {
    if (reply.statusCode < 300 && pickOf(request.headers.cookie) !== null && endsPick(request)) void reply.header('set-cookie', `${LOOK_COOKIE}=${domainPart(domain)}; Path=/; Max-Age=0; SameSite=Lax`);
    return payload;
  });
}

/** A skin the demo offers: `value` is what the cookie holds after the app's key. */
export interface DemoLook {
  value: string;
  name: string;
}
/** One customer side of the demo's server. */
export interface DemoPlace {
  appKey: string;
  name: string;
  about: string | null;
  /** Where it is on every address of this server. */
  href: string;
  /** The address of its own it is at the root of, or null. */
  host: string | null;
  /** A picture of its home page, or null. */
  picture: string | null;
  site: boolean;
  /** The app's staff screens, or the sign-in to the dashboard (a demo's `/` may lead to its list of sites). */
  staff: string;
}

/** What the server offers, asked of `plugins/surfaces.ts`, which knows the apps it serves. */
export interface DemoChoices {
  looks(appKey: string): Promise<DemoLook[]>;
  places(): Promise<DemoPlace[]>;
}
