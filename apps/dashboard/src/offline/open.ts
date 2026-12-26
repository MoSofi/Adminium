// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON'S PAGE, OPENED WITHOUT A SIGNAL.
 *
 * With a signal nothing here changes how the dashboard starts: it asks who is
 * signed in, and the answer decides. When nothing is heard, a page kept on
 * this phone opens from its frame (`PageFrame`): the person's id and name,
 * their language and look, this one page, and which tables it may ask for.
 * Never their address, their roles, the menu, or the token a save carries.
 *
 * The first thing heard afterwards decides again ({@link comeBack}):
 *
 *  - the same person: the page goes on with live answers, where it is. What
 *    was being typed stays, so the rest of the dashboard comes with the next
 *    page that is opened;
 *  - somebody else: nothing is sent with their sign-in, and the page is
 *    loaded anew, as theirs;
 *  - signed out, or no longer allowed in: what was kept is thrown away and the
 *    page says "Sign in again". Saves that wait stay for whoever made them.
 */
import { actingAs, ACTING_HEADER, endsKept, keepOnly, keepWhere, leaveOffline, openFrame, signedInHere, type KeptFrame } from '@adminium/app-kit/offline';
import type { QueryClient } from '@tanstack/react-query';

import { addOnKitQuery, type KitReply } from '../add-ons/data-kit/resolve.js';
import { ApiError, hasCsrfToken, INSTALL_HEADER, type ApiOptions } from '../app/api.js';
import { addOnNavOf, bootstrapQuery, readBootstrap, type AddOnNavPage, type BootstrapData } from '../app/bootstrap.js';
import { isNetworkFailure } from '../app/query.js';
import { splitAddress } from '../apps/installAddress.js';
import { addOnsQuery, type AddOnDto } from '../studio/add-ons/addOnsApi.js';
import { beginKept, keptFor, markKept } from './mark.js';

/** The worker's folder: every add-on's page, and nothing else of the dashboard. */
export const FOLDER = '/add-ons/';
/** How long a start waits for the server before the kept page opens. */
const START_WAIT = 4_000;
/** How long a later try waits. */
const TRY_WAIT = 10_000;

/** What a kept page is drawn with before any row. */
export interface PageFrame {
  form: 1;
  bootstrap: BootstrapData;
  addOn: AddOnDto;
  install: string | null;
  kit: KitReply | null;
}

/** The page of an address under {@link FOLDER}, as it is kept: `<add-on>[~<copy>]/<ref>`. */
export function keptPageOf(pathname: string): string | null {
  const [, address = '', ref = ''] = /^\/add-ons\/([^/]+)\/([^/]+)/.exec(pathname) ?? [];
  if (address === '' || ref === '') return null;
  try {
    return `${decodeURIComponent(address)}/${decodeURIComponent(ref)}`;
  } catch {
    return null;
  }
}

/** The least a page is drawn with, cut out of what the session said. */
export function pageFrame(from: { bootstrap: BootstrapData; page: AddOnNavPage; address: string; addOn: AddOnDto; install: string | null; kit: KitReply | null }): PageFrame {
  const { bootstrap, page, addOn, install, kit } = from;
  const { user, prefs, version, configVersion } = bootstrap;
  const bundle = bundleOf(addOn, page);
  return {
    form: 1,
    bootstrap: {
      user: { id: user.id, name: user.name, email: '', status: user.status, totpEnabled: false, lastLoginAt: null, createdAt: 0, updatedAt: 0 },
      roles: [],
      systemActions: [],
      prefs,
      nav: { groups: [] },
      version,
      configVersion,
      llm: { enabled: false },
      addOnNav: { groups: [], pages: [{ ...page, address: from.address, ...(install === null ? {} : { installId: install }) }] },
    },
    addOn: { key: addOn.key, name: addOn.name, version: addOn.version, hostApi: addOn.hostApi, bundles: bundle === undefined ? [] : [bundle] } as unknown as AddOnDto,
    install,
    kit,
  };
}

/** The file a page's code is in. A page kept behind its own permission has an address of its own, named by its ref; any other shares its file's. */
export function bundleOf(addOn: AddOnDto | undefined, page: AddOnNavPage): AddOnDto['bundles'][number] | undefined {
  return addOn?.bundles.find((file) => file.ref === page.ref) ?? addOn?.bundles.find((file) => file.ref === undefined && file.path === page.client);
}

/** What each call of a page that keeps something carries: whose it is. The server refuses it (401) once another person is signed in, or the install or its database is another. */
export const actingOptions = (person: string, install: string | null, connection: string): ApiOptions => ({
  headers: { [ACTING_HEADER]: actingAs(person, install, connection), ...(install === null ? {} : { [INSTALL_HEADER]: install }) },
});

/* ─── What was heard since ─── */

export type Signal =
  /** This page began with the server's answer. */
  | 'live'
  /** It opened from the phone, and nothing has been heard since. */
  | 'away'
  /** It opened from the phone, and the same person is signed in. */
  | 'back'
  /** The server knows them no more. */
  | 'refused';

let signal: Signal = 'live';
let asOf: Date | null = null;
let client: QueryClient | null = null;
const listeners = new Set<() => void>();

export const signalNow = (): Signal => signal;
/** When the kept page was last heard of; null on one that began live. */
export const keptAsOf = (): Date | null => asOf;
export function onSignal(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function heard(next: Signal): void {
  if (signal === next) return;
  signal = next;
  for (const listener of listeners) listener();
}

/** The session, asked with a time to answer in. */
async function ask(ms: number, person?: string): Promise<BootstrapData> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  try {
    return await readBootstrap(stop.signal, person);
  } finally {
    clearTimeout(timer);
  }
}

/** A lost line, a time-out, or a server that is not there behind its proxy: no word about the person. */
const unheard = (error: unknown): boolean => isNetworkFailure(error) || (error as { name?: unknown } | null)?.name === 'AbortError' || (error instanceof ApiError && error.status >= 500);

/**
 * The start of a page of the dashboard on a phone that keeps an add-on's
 * page. Any page: the server's answer, as ever, and what is kept is held to
 * it. An add-on's page: the kept frame when no answer comes in time. Throws
 * what the ordinary start would have when there is neither.
 */
export async function openBootstrap(queryClient: QueryClient, pathname: string): Promise<BootstrapData> {
  try {
    const bootstrap = await started(queryClient, pathname);
    if (signal !== 'away') void settle(bootstrap);
    return bootstrap;
  } catch (error) {
    await refused(error);
    throw error;
  }
}

async function started(queryClient: QueryClient, pathname: string): Promise<BootstrapData> {
  const known = queryClient.getQueryData<BootstrapData>(bootstrapQuery().queryKey);
  if (known !== undefined) return known;
  if (!pathname.startsWith(FOLDER)) return queryClient.ensureQueryData(bootstrapQuery());
  try {
    const live = await ask(START_WAIT);
    queryClient.setQueryData(bootstrapQuery().queryKey, live);
    return live;
  } catch (error) {
    if (!unheard(error)) throw error;
    const page = keptPageOf(pathname);
    const kept = page === null ? null : await openFrame(FOLDER, page, new Date());
    const frame = frameIn(kept);
    if (kept !== null && frame !== null) return drawn(queryClient, kept, frame);
    // Nothing kept: a slow server is waited for as it always was, and a lost line says so.
    if (isNetworkFailure(error)) throw error;
    return queryClient.ensureQueryData(bootstrapQuery());
  }
}

/** The frame, when it is of the form this version writes. */
function frameIn(kept: KeptFrame | null): PageFrame | null {
  const frame = kept?.data as Partial<PageFrame> | undefined;
  return kept !== null && frame?.form === 1 && frame.bootstrap?.user.id === kept.person && frame.addOn !== undefined ? (frame as PageFrame) : null;
}

function drawn(queryClient: QueryClient, kept: KeptFrame, frame: PageFrame): BootstrapData {
  client = queryClient;
  asOf = new Date(kept.at);
  // What the frame says stands until the server is heard: a failed second read must not take the page away.
  queryClient.setQueryDefaults(addOnsQuery.queryKey, { staleTime: Infinity });
  queryClient.setQueryData(addOnsQuery.queryKey, [frame.addOn]);
  if (frame.kit !== null) {
    const { queryKey } = addOnKitQuery(frame.addOn.key, frame.install);
    queryClient.setQueryDefaults(queryKey, { staleTime: Infinity });
    queryClient.setQueryData(queryKey, frame.kit);
  }
  queryClient.setQueryData(bootstrapQuery().queryKey, frame.bootstrap);
  beginKept(true);
  heard('away');
  return frame.bootstrap;
}

let coming: Promise<boolean> | null = null;

/** Asks the server who is signed in now, for a page that opened without a signal. Answers whether it goes on live. */
export function comeBack(reload: () => void = () => window.location.reload()): Promise<boolean> {
  if (signal === 'live' || (signal === 'back' && hasCsrfToken())) return Promise.resolve(true);
  coming ??= look(reload).finally(() => {
    coming = null;
  });
  return coming;
}

async function look(reload: () => void): Promise<boolean> {
  const queryClient = client;
  if (queryClient === null) return false;
  const drawnFor = queryClient.getQueryData<BootstrapData>(bootstrapQuery().queryKey)?.user.id;
  try {
    const live = await ask(TRY_WAIT, drawnFor);
    if (live.user.id !== drawnFor) {
      heard('refused');
      await keepOnly(live.user.id);
      reload();
      return false;
    }
    // The page's file stays the one it runs from: a newer one is offered by the page, never put in its place.
    queryClient.setQueryData(bootstrapQuery().queryKey, live);
    queryClient.setQueryDefaults(['add-on-kit'], {});
    void queryClient.invalidateQueries({ queryKey: ['add-on-kit'] });
    heard('back');
    void queryClient.invalidateQueries({ queryKey: ['data'] });
    await settle(live);
    return true;
  } catch (error) {
    if (unheard(error)) return false;
    await refused(error, drawnFor);
    return false;
  }
}

/* ─── What may stay on the phone ─── */

/**
 * The server said no to the session itself: every kept row of every page goes.
 * What waits to be sent stays. `person` is whose page asked: when somebody
 * else is signed in by then, what this browser keeps for them is not its to take.
 */
export async function refused(error: unknown, person?: string): Promise<void> {
  if (!endsKept(error)) return;
  const named = person === undefined ? null : signedInHere();
  await keepWhere((one) => named !== null && named !== person && one.person === named);
  if (signal !== 'live') heard('refused');
}

let settled: BootstrapData | null = null;

/**
 * With each answer about the session: what is kept for anybody else goes, and
 * what is kept of a page this person may no longer open. When none of their
 * pages opens without a signal any more, the worker is told to leave. An app's
 * own screens keep theirs under the same mark.
 */
export async function settle(bootstrap: BootstrapData): Promise<void> {
  if (settled === bootstrap || keptFor() === null) return;
  settled = bootstrap;
  const person = bootstrap.user.id;
  const pages = addOnNavOf(bootstrap).pages.filter((page) => page.offline !== undefined);
  const open = (name: string): boolean => {
    const at = name.lastIndexOf('/');
    const [address, ref] = [name.slice(0, at), name.slice(at + 1)];
    return pages.some((page) => page.ref === ref && page.addOnKey === splitAddress(address).key && (page.address === undefined || page.address === address));
  };
  const left = await keepWhere((one) => one.person === person && (one.scope !== FOLDER || open(one.page)));
  markKept(pages.length > 0 || left > 0 ? person : null);
  if (pages.length === 0) await leaveOffline(FOLDER);
}

/** Test seam. */
export function resetSignal(): void {
  signal = 'live';
  beginKept(false);
  asOf = null;
  client = null;
  coming = null;
  settled = null;
}
