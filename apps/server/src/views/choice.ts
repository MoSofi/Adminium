// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT A VISITOR SAID (plan 89 C3, N8, N9): the signed `adm_choice` cookie,
 * the groups a visitor is asked at a place, and the part of a request every
 * decision reads (`decide()` in `signals.ts`).
 *
 * ─── THE COOKIE ────────────────────────────────────────────────────────────
 * `__Host-adm_choice` (on a plain-http address `adm_choice`, on `/x/`, as the
 * visitor cookie): host-only, HttpOnly, `SameSite=Lax`, Secure, at most
 * {@link CHOICE_MAX_AGE_S} (180 days, then the banner asks again). Its value is
 * a small JSON body, base64url, a dot, and a MAC of the body under the visitor
 * key (`visitor.ts` `visitorKey`), as `adm_v` is signed: a value this server
 * did not make says nothing, so nobody can plant a "yes". It holds per group
 * the answer, when (seconds) and the version of the group's words it was given
 * to (`groupVersion`), and "Don't measure my visits". Never an id: two
 * browsers that said the same thing at the same second hold the same value.
 *
 * ─── WHAT IT MEANS ─────────────────────────────────────────────────────────
 * A "yes" counts only while the group's words are at the version it was given
 * to: once the group asks for more (a measure of it turned on), the visitor is
 * asked again. A "no" stays a "no" whatever the version. A valid visitor
 * cookie (`adm_v`) is a "yes" to being remembered, unless this cookie says
 * "no" to it.
 *
 * The visitor's country is read here too (`geo.ts` `countryOf`: unknown for a
 * forwarded header while no proxy is trusted), and dropped with the request.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

import { CHOICE_GROUPS, SIGNAL_IDS, type AnalyticsTracking, type ChoiceGroup, type DoorKey, type SignalId } from '@adminium/meta';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { countryOf } from './geo.js';
import { sendsGpc, type Decision, type DecideRequest, type TrackingSnapshot, type VisitorChoice } from './signals.js';
import { appendCookie, visitorProofOf, type VisitorProof } from './visitor.js';
import { wordingVersion } from './wording.js';

/** The cookie's name on an https address, and on a plain-http one. */
export const CHOICE_COOKIE = '__Host-adm_choice';
export const CHOICE_COOKIE_PLAIN = 'adm_choice';
/** How long an answer is kept: 180 days, under six months. */
export const CHOICE_MAX_AGE_S = 180 * 24 * 60 * 60;
/** The longest value read: anything longer is no value this server made. */
const CHOICE_VALUE_MAX = 600;
const MAC_BYTES = 16;

/** One group's answer as the cookie keeps it: yes or no, when (epoch seconds), to which words. */
const answerSchema = z.tuple([z.enum(['y', 'n']), z.number().int().nonnegative(), z.string().regex(/^g-[0-9a-f]{24}$/)]);
const bodySchema = z
  .object({
    v: z.literal(1),
    g: z.partialRecord(z.enum(CHOICE_GROUPS), answerSchema),
    o: z.literal(1).optional(),
  })
  .strict();

/** A group's answer, as read. */
export interface GroupAnswer {
  said: 'yes' | 'no';
  /** Epoch ms (kept to the second). */
  at: number;
  version: string;
}

/** Everything the cookie says. */
export interface StoredChoice {
  groups: Partial<Record<ChoiceGroup, GroupAnswer>>;
  /** "Don't measure my visits". */
  optOut: boolean;
}

function macOf(key: Buffer, body: string): Buffer {
  return createHmac('sha256', key).update('adm_choice1').update(body).digest().subarray(0, MAC_BYTES);
}

/** A cookie's value for what a visitor said. */
export function choiceValue(key: Buffer, choice: StoredChoice): string {
  const g: Record<string, [string, number, string]> = {};
  for (const group of CHOICE_GROUPS) {
    const one = choice.groups[group];
    if (one !== undefined) g[group] = [one.said === 'yes' ? 'y' : 'n', Math.max(0, Math.floor(one.at / 1000)), one.version];
  }
  const body = Buffer.from(JSON.stringify({ v: 1, g, ...(choice.optOut ? { o: 1 } : {}) })).toString('base64url');
  return `${body}.${macOf(key, body).toString('base64url')}`;
}

/** What a cookie's value says, or null for one this server did not make. */
export function readChoiceValue(key: Buffer, value: string): StoredChoice | null {
  if (value.length > CHOICE_VALUE_MAX) return null;
  const dot = value.indexOf('.');
  if (dot < 1) return null;
  const body = value.slice(0, dot);
  const mac = Buffer.from(value.slice(dot + 1), 'base64url');
  // Only the MAC's own spelling: a base64 text's last character may carry bits a decoder never reads.
  if (mac.length !== MAC_BYTES || mac.toString('base64url') !== value.slice(dot + 1) || !timingSafeEqual(mac, macOf(key, body))) return null;
  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  const read = bodySchema.safeParse(json);
  if (!read.success) return null;
  const groups: StoredChoice['groups'] = {};
  for (const group of CHOICE_GROUPS) {
    const one = read.data.g[group];
    if (one !== undefined) groups[group] = { said: one[0] === 'y' ? 'yes' : 'no', at: one[1] * 1000, version: one[2] };
  }
  return { groups, optOut: read.data.o === 1 };
}

/** One cookie's value from a `Cookie` header, or null. */
function cookieValue(header: string | readonly string[] | undefined, name: string): string | null {
  const text = Array.isArray(header) ? header.join('; ') : typeof header === 'string' ? header : '';
  for (const part of text.split(';')) {
    const at = part.indexOf('=');
    if (at < 0) continue;
    if (part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}

/** The cookie's name for a request's address. */
export function choiceCookieName(request: { protocol?: string | undefined }): string {
  return request.protocol === 'https' ? CHOICE_COOKIE : CHOICE_COOKIE_PLAIN;
}

/** What the request's cookie says, or null. */
export function storedChoiceOf(key: Buffer, request: { headers: Readonly<Record<string, string | readonly string[] | undefined>>; protocol?: string | undefined }): StoredChoice | null {
  const value = cookieValue(request.headers['cookie'], choiceCookieName(request));
  return value === null ? null : readChoiceValue(key, value);
}

function cookieAttributes(request: Pick<FastifyRequest, 'protocol'>, maxAge: number): string {
  return request.protocol === 'https' ? `Path=/; Max-Age=${String(maxAge)}; HttpOnly; SameSite=Lax; Secure` : `Path=/x/; Max-Age=${String(maxAge)}; HttpOnly; SameSite=Lax`;
}

/** Sets the cookie on a reply (beside any other cookie the reply sets). */
export function setChoiceCookie(request: Pick<FastifyRequest, 'protocol'>, reply: FastifyReply, key: Buffer, choice: StoredChoice): void {
  appendCookie(reply, `${choiceCookieName(request)}=${choiceValue(key, choice)}; ${cookieAttributes(request, CHOICE_MAX_AGE_S)}`);
}

/** Clears the cookie. */
export function clearChoiceCookie(request: Pick<FastifyRequest, 'protocol'>, reply: FastifyReply): void {
  appendCookie(reply, `${choiceCookieName(request)}=; ${cookieAttributes(request, 0)}`);
}

export { appendCookie };

/** Each group's words as they are now. */
export function groupVersions(tracking: AnalyticsTracking): Record<ChoiceGroup, string> {
  return Object.fromEntries(CHOICE_GROUPS.map((group) => [group, wordingVersion(tracking, group)])) as Record<ChoiceGroup, string>;
}

const versionsHeld = new WeakMap<object, Record<ChoiceGroup, string>>();

/** The groups' versions of a snapshot's setting, made once per snapshot. */
export function versionsOf(snapshot: TrackingSnapshot): Record<ChoiceGroup, string> {
  let held = versionsHeld.get(snapshot.tracking);
  if (held === undefined) {
    held = groupVersions(snapshot.tracking);
    versionsHeld.set(snapshot.tracking, held);
  }
  return held;
}

/**
 * What a visitor said, as decisions read it (see the header): a "yes" to words since changed is no answer; a "no" is
 * kept; a valid visitor cookie is a "yes" to being remembered unless the visitor said "no" to it.
 */
export function visitorChoiceOf(stored: StoredChoice | null, versions: Readonly<Record<ChoiceGroup, string>>, proof: VisitorProof | null): VisitorChoice {
  const groups: Partial<Record<ChoiceGroup, 'yes' | 'no'>> = {};
  for (const group of CHOICE_GROUPS) {
    const one = stored?.groups[group];
    if (one === undefined) continue;
    if (one.said === 'no') groups[group] = 'no';
    else if (one.version === versions[group]) groups[group] = 'yes';
  }
  if (proof !== null && groups.remember !== 'no') groups.remember = 'yes';
  return { groups, optOut: stored?.optOut === true };
}

/** The part of a request a choice reads. */
export interface ChoiceRequest {
  ip: string;
  headers: Readonly<Record<string, string | readonly string[] | undefined>>;
  protocol?: 'http' | 'https' | undefined;
}

/** What the counter, the arrivals and the doors ask of a visitor's choice. */
export interface Choices {
  /** The visitor key both cookies are signed under. */
  key: Buffer;
  /** What every decision for this request reads: its headers, the visitor's country and what they said. */
  askOf(request: ChoiceRequest, proof?: VisitorProof | null): DecideRequest;
  /** What a stranger's page is told at a place (see {@link choiceBlockOf}). */
  block(request: ChoiceRequest, door: DoorKey): ChoiceBlock;
}

export function createChoices(deps: { key: Buffer; snapshot: () => TrackingSnapshot; trustProxy: boolean }): Choices {
  const askOf = (request: ChoiceRequest, proof?: VisitorProof | null): DecideRequest => {
    const snap = deps.snapshot();
    const stored = storedChoiceOf(deps.key, request);
    const held = proof === undefined ? (request.protocol === undefined ? null : visitorProofOf(deps.key, { headers: request.headers as never, protocol: request.protocol })) : proof;
    return {
      headers: request.headers,
      country: countryOf({ ip: request.ip, headers: request.headers as Record<string, string | string[] | undefined> }, deps.trustProxy),
      choice: visitorChoiceOf(stored, versionsOf(snap), held),
    };
  };
  return {
    key: deps.key,
    askOf,
    block: (request, door) => choiceBlockOf(deps.snapshot(), door, askOf(request)),
  };
}

/**
 * What a stranger's page is told about asking, with its first read (never cached: every `/x/` answer is
 * `no-store`): the groups to ask now, the groups the "Choose" sheet lists, what this visitor said, whether the footer
 * shows "Visit counting" (any measure beyond plain views here) and its "tells and lets them say no" line, and each
 * measure's decision here. Never an id.
 */
export interface ChoiceBlock {
  /** Groups on here whose measures ask this visitor first and that they have not answered: the banner asks these. */
  ask: ChoiceGroup[];
  /** Groups on here that ask or tell at all, for this visitor's region: the "Choose" sheet's rows. */
  groups: ChoiceGroup[];
  said: Partial<Record<ChoiceGroup, 'yes' | 'no'>>;
  optOut: boolean;
  /** Global Privacy Control or Do Not Track was sent and is honoured. */
  gpc: boolean;
  /** "Visit counting" in the footer: some measure beyond plain views is on here. */
  footer: boolean;
  /** Some measure here tells the visitor and lets them say no: the footer's line. */
  notice: boolean;
  /** Each measure on here, decided for this visitor. */
  decisions: Partial<Record<SignalId, Decision>>;
}

/** The block of one place for one visitor (see {@link ChoiceBlock}). */
export function choiceBlockOf(snapshot: TrackingSnapshot, door: DoorKey, asked: DecideRequest): ChoiceBlock {
  const decisions: Partial<Record<SignalId, Decision>> = {};
  const ask = new Set<ChoiceGroup>();
  const groups = new Set<ChoiceGroup>();
  let footer = false;
  let notice = false;
  for (const id of SIGNAL_IDS) {
    if (!snapshot.offered(id, door)) continue;
    const decision = snapshot.decide(id, door, asked);
    decisions[id] = decision;
    if (id !== 'views') footer = true;
    const mode = snapshot.askingOf(id, door, asked);
    const group = snapshot.groupOf(id);
    if (mode !== 'none' && group !== null) groups.add(group);
    if (mode === 'notice') notice = true;
    if (decision === 'ask' && group !== null) ask.add(group);
  }
  const honoured = snapshot.tracking.leaveOut.honourGpc && sendsGpc(asked.headers);
  return {
    ask: [...ask],
    groups: [...groups],
    said: { ...(asked.choice?.groups ?? {}) },
    optOut: asked.choice?.optOut === true,
    gpc: honoured,
    footer,
    notice,
    decisions,
  };
}
