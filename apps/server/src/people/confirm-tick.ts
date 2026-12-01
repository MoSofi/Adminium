// SPDX-License-Identifier: AGPL-3.0-only
/**
 * DOUBLE OPT-IN FOR A PUBLIC TICK: a yes an app's public entry asks to be
 * confirmed (`publicAccess[].consent.confirm`) counts only once the person
 * presses Confirm in a mail. Germany expects it of a newsletter yes; an app
 * may ask it everywhere (`true`) or where the business is in the EU or the
 * EEA (`by-country`, `asksConfirmation`).
 *
 * ─── The tick ─────────────────────────────────────────────────────────────
 * The write that carries it keeps the tick's column off (`crud/write-service.ts`
 * `holdTick`): nothing that reads the column (an app's `onCreate` welcome mail,
 * a rule, the declared consent column's mirror) takes it for a yes. The consent
 * log hears nothing. Instead {@link TickConfirm.ask} keeps a held tick in the
 * meta store with what the log will keep once it is confirmed: the sentence
 * shown in the language shown and its version, the network address and the
 * browser of the tick itself, the language the person ticked in, and the row
 * the tick was on. Then a short job, a moment later, does everything that
 * depends on the address, so the write answers the same for any address, in
 * the same time: the address is known or not, mailed or not.
 *
 * ─── The mail ─────────────────────────────────────────────────────────────
 * The job mails the person's address (as their row holds it now, and only
 * while it is the address the tick was held for) the engine's own sign-up
 * confirmation (`sign-up-confirm`, the mail a form's sign-up sends), in the
 * ticker's language, with one button to `/m/s/<token>`. None goes:
 *  - while a confirmed yes already stands for the person (nothing to ask);
 *  - while this server cannot send mail a stranger causes (no public address,
 *    no mail server), or while the page the mail's button opens could not
 *    open (`forms/mail.ts` `confirmMailBlocked`, the mail door's own rule:
 *    an `http://` or loopback address, network features off, the desktop
 *    app). The app's install check says so beforehand (`NO_EMAIL_CONFIRM`);
 *  - past {@link TICK_CONFIRM_MAILS_PER_IP_HOUR} an hour from one network
 *    address, the tick's own (a /64 for IPv6);
 *  - past one a day to one mailbox, counted with a form's sign-ups under the
 *    same mark (`forms/mail.ts`), so ticking again and again sends one.
 * A held tick whose mail did not go can never be confirmed (`void`); one whose
 * mail went retires the person's older links for the purpose. A tick voided
 * because the server could not mail it, or because its page could not open,
 * is not kept for later: nothing is logged and its column stays off, as for
 * any unconfirmed tick, and the person may tick again once the server is
 * fixed. Sending it later would mail people days or weeks after they ticked
 * (on a test server, people nobody meant to mail), and refusing the write
 * would fail the whole order or booking for one box: the owner is warned
 * before install instead.
 *
 * ─── The page ─────────────────────────────────────────────────────────────
 * A GET shows the address and one button, and changes nothing (link scanners
 * open every link). The button's POST confirms once (two presses at the same
 * moment confirm once): one `form` yes in the consent log with `confirmedAt`,
 * from the tick's own words, version, address and browser; the address comes
 * off the do-not-email list (a confirmed yes is a fresh one, as a form's
 * confirmed sign-up); then the person's declared consent column and the tick's
 * own column on its row are set through the column door, each announced as a
 * change of its row, so an app's outbox `onChange` and its rules hear it now,
 * after the click. A link past its 30 days, or one whose tick is gone
 * (erased, swept, replaced, never mailed), says "too old"; one pressed before
 * says "already"; one whose person's row no longer holds the address, or that
 * is not this install's, "doesn't work". None says whether an address is known.
 *
 * Should the server stop between the held tick turning `confirmed` and the
 * log's yes, the tick says confirmed and the log holds no yes: the person is
 * then mailed as one never asked, and ticking again asks again.
 */
import { createHmac } from 'node:crypto';

import { settingsRepo, type ConsentConfirmation, type ConsentPerson, type ConsentPurpose, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import { looksLikeAddress, type ConsentService, type ConsentTableSource } from '../consent/index.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { fetchByPk } from '../crud/records.js';
import type { MailDoorReachFacts } from '../email/door-reach.js';
import type { EmailLogger } from '../email/send.js';
import { createFormCaps } from '../forms/caps.js';
import { confirmMailBlocked, sendConfirmMail } from '../forms/mail.js';
import type { JobRegistry } from '../jobs/registry.js';
import { pkOfRowKey } from '../payments/payables.js';
import { capKey, HOUR_MS } from '../public-api/anonymous-caps.js';
import { normaliseAddress } from '../public-api/claim-code.js';
import { rateAddress } from '../public-api/limiter.js';
import { makeTickConfirmToken, readTickConfirmToken, tickConfirmKey, tickConfirmLive, tickConfirmUrl, TICK_CONFIRM_MS } from './confirm-tick-token.js';
import type { DeclaredPeopleTable } from './declared.js';
import { peopleTablesOf, type PeopleTables } from './tables-of.js';

/** The job that mails a held tick's confirmation. */
export const TICK_CONFIRM_JOB = 'consent.tick-confirm';
/** Long enough for the write that held the tick to have finished. */
const TICK_CONFIRM_DELAY_MS = 2_000;
/** Confirmation mails one network address may cause in an hour, to any addresses. */
export const TICK_CONFIRM_MAILS_PER_IP_HOUR = 10;
const IP_CAP_PURPOSE = 'tick-confirm-ip';

/**
 * The countries whose businesses ask a newsletter yes confirmed by a click in
 * a mail: every country of the EU and the EEA. Germany's courts require it;
 * elsewhere in the EU and EEA it is how a business proves a yes the GDPR asks
 * it to prove, so it is asked there too. A list for a legal review to change.
 */
export const DOUBLE_OPT_IN_COUNTRIES: ReadonlySet<string> = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  // The EEA beyond the EU.
  'IS', 'LI', 'NO',
]);

/**
 * The time zones of those countries (the IANA zones whose country is one of
 * them, the EU's outermost regions included): what tells a business's country
 * when its owner has set none.
 */
export const DOUBLE_OPT_IN_ZONES: ReadonlySet<string> = new Set([
  'Europe/Vienna', 'Europe/Brussels', 'Europe/Sofia', 'Europe/Zagreb', 'Asia/Nicosia', 'Asia/Famagusta', 'Europe/Nicosia', 'Europe/Prague', 'Europe/Copenhagen',
  'Europe/Tallinn', 'Europe/Helsinki', 'Europe/Mariehamn', 'Europe/Paris', 'Europe/Berlin', 'Europe/Busingen', 'Europe/Athens', 'Europe/Budapest', 'Europe/Dublin',
  'Europe/Rome', 'Europe/Riga', 'Europe/Vilnius', 'Europe/Luxembourg', 'Europe/Malta', 'Europe/Amsterdam', 'Europe/Warsaw', 'Europe/Lisbon', 'Atlantic/Azores',
  'Atlantic/Madeira', 'Europe/Bucharest', 'Europe/Bratislava', 'Europe/Ljubljana', 'Europe/Madrid', 'Africa/Ceuta', 'Atlantic/Canary', 'Europe/Stockholm',
  'America/Guadeloupe', 'America/Martinique', 'America/Cayenne', 'America/Marigot', 'Indian/Reunion', 'Indian/Mayotte',
  'Atlantic/Reykjavik', 'Europe/Vaduz', 'Europe/Oslo',
]);

/**
 * Whether a tick that says `confirm` waits for its click: `true` always;
 * `by-country` where the business is in the EU or the EEA. The business's
 * country is the one its owner set (the pay page's shop country); with none
 * set, the database's time zone tells it; with neither, it waits (a
 * confirmation never breaks the law; skipping one may).
 */
export function asksConfirmation(confirm: true | 'by-country' | undefined, business: { country: string | null; timezone: string | null | undefined }): boolean {
  if (confirm === undefined) return false;
  if (confirm === true) return true;
  if (business.country !== null) return DOUBLE_OPT_IN_COUNTRIES.has(business.country);
  const zone = business.timezone;
  return zone === null || zone === undefined || zone === '' || DOUBLE_OPT_IN_ZONES.has(zone);
}

export interface TickConfirmDeps {
  meta: MetaDb;
  secret: string;
  consent: ConsentService;
  /** The source tables, read on each database's own pool. */
  tables: ConsentTableSource;
  people?: PeopleTables | undefined;
  enqueue: (job: { kind: string; payload: Record<string, unknown>; runAt?: number; maxAttempts?: number }) => Promise<unknown>;
  /** The facts the mail door's rule reads: no mail goes while its `/m/s/` page cannot open. */
  reach: MailDoorReachFacts;
  /** A row the click changed, told as a change of it (an app's outbox, its rules, open screens). */
  announce?: ((change: { connectionId: string; table: ResolvedTable; before: Row; after: Row }) => Promise<void>) | undefined;
  logger?: EmailLogger | undefined;
  now?: (() => number) | undefined;
}

/** A tick held by a write, as the write knows it. */
export interface HeldTick {
  person: ConsentPerson;
  address: string;
  purpose: ConsentPurpose;
  entry: { table: string; key: string; column: string } | null;
  detail: string | null;
  wording: { text: string; version: string };
  /** The ticker's language, as a tag (`de-DE`). */
  language: string;
  ip: string | null;
  userAgent: string | null;
}

/** What a link stands for now. */
export type TickConfirmState =
  | { state: 'dead' }
  | { state: 'too-old' }
  | { state: 'already' }
  | { state: 'waiting'; address: string; purpose: ConsentPurpose; language: string | null };

/** What the job did with a held tick. */
/** `blocked`: no public address or no mail server; `not-reachable`: the `/m/s/` page could not open. */
export type TickMailOutcome = 'sent' | 'gone' | 'already-confirmed' | 'moved' | 'blocked' | 'not-reachable' | 'held-ip' | 'held-address';

const jobPayloadSchema = z.object({ id: z.string().min(1).max(64) }).strict();

export function createTickConfirm(deps: TickConfirmDeps) {
  const { meta, consent } = deps;
  const now = deps.now ?? Date.now;
  const people = deps.people ?? peopleTablesOf(meta);
  const key = tickConfirmKey(deps.secret);
  const capSecret = capKey(deps.secret);
  const caps = createFormCaps(meta, capSecret);

  async function install(): Promise<string> {
    const id = await settingsRepo(meta).get('system.instanceId');
    return typeof id === 'string' ? id : '';
  }

  /** The person's row as it stands, with its declaration; null when it is gone. */
  async function personOf(person: ConsentPerson): Promise<{ row: Row; declared: DeclaredPeopleTable | null; table: ResolvedTable } | null> {
    const found = await deps.tables.table(person.connectionId, person.table);
    if (found === null) return null;
    const pk = pkOfRowKey(found.table, person.key);
    const row = pk === null ? undefined : await fetchByPk(found.db, found.table, pk);
    if (row === undefined) return null;
    return { row, declared: await people.of(person.connectionId, found.view.model, found.table.id), table: found.table };
  }

  /** The address the person's row holds now, as kept (trimmed, lower case); null when none. */
  function addressOf(found: { row: Row; declared: DeclaredPeopleTable | null }): string | null {
    const column = found.declared?.email;
    const value = column === null || column === undefined ? null : found.row[column];
    return typeof value === 'string' && looksLikeAddress(value) ? normaliseAddress(value) : null;
  }

  /** The tick held, and its mail asked for a moment later. Called by the write that held it. */
  async function ask(tick: HeldTick): Promise<ConsentConfirmation> {
    const held = await consent.confirmations.hold({ ...tick, at: now() });
    await deps.enqueue({ kind: TICK_CONFIRM_JOB, payload: { id: held.id }, runAt: now() + TICK_CONFIRM_DELAY_MS, maxAttempts: 3 });
    return held;
  }

  /** This network address's hour, taken; false when it is used. A tick with no address is not counted. */
  function takeIp(ip: string | null, at: number): Promise<boolean> {
    if (ip === null || ip === '') return Promise.resolve(true);
    const subject = `${IP_CAP_PURPOSE}:${createHmac('sha256', capSecret).update(rateAddress(ip)).digest('hex')}`;
    return caps.once(subject, IP_CAP_PURPOSE, TICK_CONFIRM_MAILS_PER_IP_HOUR, HOUR_MS, at);
  }

  /** The job: the mail, or the reason none went (see the header). */
  async function send(id: string): Promise<TickMailOutcome> {
    const held = await consent.confirmations.byId(id);
    if (held === null || held.state !== 'waiting') return 'gone';
    const found = await personOf(held.person);
    const address = found === null ? null : addressOf(found);
    // The row must still hold the address the tick was held for: one changed since is mailed nothing.
    if (found === null || address === null || !(await consent.confirmations.holdsAddress(held, address))) {
      await consent.confirmations.markVoid(id);
      return 'moved';
    }
    const standing = await consent.stateFor({ person: held.person, address }, held.purpose);
    if (standing.state === 'yes' && standing.event?.confirmedAt != null) {
      await consent.confirmations.markVoid(id);
      return 'already-confirmed';
    }
    // A server that cannot mail, or whose link could not open, spends nobody's hour or day.
    const blocked = await confirmMailBlocked(meta, deps.secret, deps.reach);
    if (blocked !== null) {
      await consent.confirmations.markVoid(id);
      deps.logger?.warn({ confirmation: id, blocked }, 'a public tick waiting for its click was not mailed: this server cannot send its confirmation');
      return blocked === 'not-reachable' ? 'not-reachable' : 'blocked';
    }
    const at = now();
    if (!(await takeIp(held.ip, at))) {
      await consent.confirmations.markVoid(id);
      return 'held-ip';
    }
    const name = found.declared?.name == null ? null : found.row[found.declared.name];
    const token = makeTickConfirmToken(key, await install(), { confirmation: held.id, issuedAt: at });
    const sent = await sendConfirmMail({
      meta,
      secret: deps.secret,
      caps,
      capKey: capSecret,
      to: address,
      language: held.language,
      name: typeof name === 'string' ? name : null,
      purpose: held.purpose,
      token,
      at,
      ...(deps.logger === undefined ? {} : { logger: deps.logger }),
      connectionId: held.person.connectionId,
      page: tickConfirmUrl,
      reach: deps.reach,
    });
    if (sent !== 'sent') {
      await consent.confirmations.markVoid(id);
      return sent === 'held' ? 'held-address' : 'blocked';
    }
    if (await consent.confirmations.markSent(id, at)) await consent.confirmations.voidOthers({ ...held, state: 'sent' });
    return 'sent';
  }

  /** What a link stands for now (the page's GET: nothing changes). */
  async function read(token: string): Promise<{ state: TickConfirmState; held: ConsentConfirmation | null }> {
    const claim = readTickConfirmToken(key, await install(), token);
    if (claim === null) return { state: { state: 'dead' }, held: null };
    if (!tickConfirmLive(claim.issuedAt, now())) return { state: { state: 'too-old' }, held: null };
    const held = await consent.confirmations.byId(claim.confirmation);
    if (held === null || held.state === 'void' || held.state === 'waiting') return { state: { state: 'too-old' }, held: null };
    if (held.state === 'confirmed') return { state: { state: 'already' }, held };
    const found = await personOf(held.person);
    if (found === null) return { state: { state: 'too-old' }, held: null };
    const address = addressOf(found);
    // The person's row must still hold the address the mail went to: one changed since confirms nobody.
    if (address === null || !(await consent.confirmations.holdsAddress(held, address))) return { state: { state: 'dead' }, held: null };
    return { state: { state: 'waiting', address, purpose: held.purpose, language: held.language === '' ? null : held.language }, held };
  }

  /** One column of one row set through the column door, and announced when it changed. Never throws. */
  async function setColumn(target: { connectionId: string; table: string; key: string; column: string; keep: readonly string[] }, event: Parameters<ConsentService['applyToColumn']>[1]): Promise<void> {
    try {
      const found = await deps.tables.table(target.connectionId, target.table);
      if (found === null) return;
      const pk = pkOfRowKey(found.table, target.key);
      const before = pk === null ? undefined : await fetchByPk(found.db, found.table, pk);
      if (pk === null || before === undefined) return;
      if ((await consent.applyToColumn({ connectionId: target.connectionId, table: found.table.id, key: target.key, column: target.column, keep: target.keep }, event)) !== 'written') return;
      const after = await fetchByPk(found.db, found.table, pk);
      if (after !== undefined) await deps.announce?.({ connectionId: target.connectionId, table: found.table, before, after });
    } catch (error) {
      deps.logger?.warn({ err: error, table: target.table }, 'a confirmed tick could not be written into its column');
    }
  }

  /** The button's POST (see the header). Answers what the page shows next. */
  async function confirm(token: string, from: { ip: string | null; userAgent: string | null }): Promise<{ state: 'done'; purpose: ConsentPurpose; language: string | null } | { state: 'already' | 'too-old' | 'dead' }> {
    const { state, held } = await read(token);
    if (state.state !== 'waiting') return { state: state.state };
    if (held === null) return { state: 'too-old' };
    const at = now();
    if (!(await consent.confirmations.markConfirmed(held.id, from, at))) return { state: 'already' };
    const event = await consent.record({
      state: 'yes',
      person: held.person,
      address: state.address,
      purpose: held.purpose,
      source: 'form',
      detail: held.detail,
      wording: held.wording,
      ip: held.ip,
      userAgent: held.userAgent,
      at,
      confirmedAt: at,
    });
    // A confirmed yes lifts the address's do-not-email entry; the log keeps the objection and this yes.
    const entry = await consent.stop.entryFor(state.address);
    if (entry !== null) await consent.stop.remove(entry.id);
    // The person's declared column, then the tick's own column on its row: each announced as a change of its row.
    const found = await personOf(held.person);
    const declared = found?.declared ?? null;
    const done = new Set<string>();
    if (declared?.consent != null && declared.consent.purpose === held.purpose) {
      await setColumn({ connectionId: held.person.connectionId, table: held.person.table, key: held.person.key, column: declared.consent.column, keep: declared.optOutMark === null ? [] : [declared.optOutMark] }, event);
      done.add(`${held.person.table}\u0000${held.person.key}\u0000${declared.consent.column}`);
    }
    if (held.entry !== null && !done.has(`${held.entry.table}\u0000${held.entry.key}\u0000${held.entry.column}`)) {
      await setColumn({ connectionId: held.person.connectionId, table: held.entry.table, key: held.entry.key, column: held.entry.column, keep: [] }, event);
    }
    return { state: 'done', purpose: held.purpose, language: state.language };
  }

  /** The sweep: held ticks nobody confirmed, past their link's days. */
  function sweep(): Promise<number> {
    return consent.confirmations.sweep(now() - TICK_CONFIRM_MS - 24 * HOUR_MS);
  }

  return {
    ask,
    send,
    read,
    /** The mail door's reading of a link, in the shape of a form's sign-up's (`forms/confirm.ts`). */
    stateOf: async (token: string) => ({ state: (await read(token)).state }),
    confirm,
    sweep,
    registerJobs(registry: Pick<JobRegistry, 'registerJobHandler'>): void {
      registry.registerJobHandler(TICK_CONFIRM_JOB, jobPayloadSchema, async (payload) => ({ outcome: await send(payload.id) }), { internal: true });
    },
  };
}

export type TickConfirm = ReturnType<typeof createTickConfirm>;
