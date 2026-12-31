// SPDX-License-Identifier: MIT
/**
 * AN ERROR A BROWSER SAYS IT HAD, checked again from nothing.
 *
 * The dashboard and the customers' pages give their errors to their own
 * deployment, never to anybody else, and a browser can be made to say
 * anything. So of what one sends, only these survive, each worked out here:
 *
 *  - the kind, by name, from the closed lists;
 *  - the places, rewritten from the names of files this server serves: a
 *    line of the stack counts only when it names a file that is there;
 *  - the screen, when it is one of the dashboard's own patterns (`screens.ts`);
 *  - the browser's family and major version, from the request's own header.
 *
 * The message goes no further than the deployment's own log.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import { BROWSER_FAMILIES, PLACES_MAX } from './format.js';
import { STACK_MAX } from './places.js';

/** What a page sends: the error as the browser words it. Kept small, and nothing of it is trusted. */
export const browserErrorBody = z
  .object({
    name: z.string().max(100).optional(),
    message: z.string().max(2_000).optional(),
    stack: z.string().max(STACK_MAX).optional(),
    /** The screen's pattern, as the dashboard's router names it. */
    screen: z.string().max(200).optional(),
  })
  .strict();
export type BrowserError = z.infer<typeof browserErrorBody>;

/** What a customer page sends: which app's page it was, or (`screen`) which of this server's own. */
export const pageErrorBody = browserErrorBody.extend({ app: z.string().max(64).optional() }).strict();

/** A visitor's connection, an old tab after an update, a request the page itself called off: nobody's fault here. */
const NOT_OURS = /failed to fetch|networkerror|load failed|network connection was lost|network request failed|dynamically imported module|importing a module script failed|error loading dynamically|aborted|resizeobserver loop/i;

/** Whether an error a browser gave is worth a line at all. */
export const isWorthTelling = (input: BrowserError): boolean => input.name !== 'AbortError' && !NOT_OURS.test(input.message ?? '');

/** The most a page's post may weigh. */
export const BROWSER_BODY_MAX = 32 * 1024;

/** A file a build of ours emits: `assets/index-Bx3f_9.js`. */
const ASSET = /\/(assets\/(?:[A-Za-z0-9_-]+\/)?[A-Za-z0-9_][A-Za-z0-9_.-]{0,100}\.(?:js|mjs)):(\d{1,6}):(\d{1,8})\)?$/;

/** Where a skin's files are served, inside its app's address (`plugins/surfaces.ts`). */
const SKIN = '/_skin/';

/** The files of the served build a browser's stack names, nearest first; `root` is the folder the page came from. */
export function browserPlaces(input: { stack?: string | undefined; message?: string | undefined }, root: string | null): string[] {
  if (root === null || input.stack === undefined) return [];
  const { message } = input;
  const at = message === undefined || message === '' ? -1 : input.stack.indexOf(message);
  const below = at === -1 ? input.stack : input.stack.slice(at + message!.length);
  const places: string[] = [];
  for (const line of below.split('\n').slice(0, 60)) {
    const found = ASSET.exec(line.trimEnd());
    // A shop's own skin lies under the app's address: its files are not the app's, whatever they are called.
    if (found === null || line.includes(SKIN) || found[1]!.includes('..') || !existsSync(join(root, found[1]!))) continue;
    const place = `${found[1]!}:${found[2]!}:${found[3]!}`;
    if (places.at(-1) !== place) places.push(place);
    if (places.length === PLACES_MAX) break;
  }
  return places;
}

/** How each family names itself, the ones that also call themselves another first. */
const FAMILIES: readonly [(typeof BROWSER_FAMILIES)[number], RegExp][] = [
  ['Edge', /\bEdg(?:e|A|iOS)?\/(\d{1,4})/],
  ['Opera', /\b(?:OPR|Opera)\/(\d{1,4})/],
  ['Samsung Internet', /\bSamsungBrowser\/(\d{1,4})/],
  ['Firefox', /\b(?:Firefox|FxiOS)\/(\d{1,4})/],
  ['Chrome', /\b(?:Chrome|CriOS|HeadlessChrome)\/(\d{1,4})/],
  ['Safari', /\bVersion\/(\d{1,4})[\d.]* (?:Mobile\/\w+ )?Safari\//],
];

/** `Safari 26`: the family and major version alone; null for one that is not on the list. */
export function browserOf(userAgent: unknown): string | null {
  if (typeof userAgent !== 'string') return null;
  const text = userAgent.slice(0, 600);
  for (const [family, pattern] of FAMILIES) {
    const found = pattern.exec(text);
    if (found !== null) return `${family} ${String(Number(found[1]))}`;
  }
  return null;
}
