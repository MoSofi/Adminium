// SPDX-License-Identifier: AGPL-3.0-only
/**
 * CONNECTING, CHANGING AND REMOVING THE RESEND ACCOUNT, and what its screen
 * reads.
 *
 * ─── Connecting ─────────────────────────────────────────────────────────────
 * The key is checked by asking Resend for what the account received: a key
 * that may only send is refused with that reason, because reading received
 * mail takes a key with full access. Saved, the account is read from now.
 * Then, when Resend can reach this server (a public https address, the door
 * open), a webhook is registered so mail is read the moment it arrives; when
 * it cannot, mail is read once a minute all the same, and the screen says so.
 *
 * Replacing the key keeps where reading stands and the webhook: a new key of
 * the same Resend account is the usual reason. A key of another account is
 * another connection: remove this one and connect again.
 *
 * Removing deletes the webhook at Resend, then the account here. What Resend
 * holds (the mail it received, for as long as it keeps it) stays at Resend,
 * under the owner's own account, and the screen says so.
 *
 * ─── What leaves this file ──────────────────────────────────────────────────
 * Never the key or the webhook's secret: a view says only the key's last four
 * characters. Gmail's forwarding code is shown, because showing it is its whole
 * use, and only to whoever manages this server's settings.
 */
import type { MetaDb } from '@adminium/meta';

import { decryptSecret, encryptSecret } from '../../config/secrets.js';
import { inboundAddress, inboundToken } from '../../inbound/index.js';
import { MAIL_INBOUND_CHANNEL } from '../inbound/index.js';
import { PLAIN_DOTTED } from '../plain-address.js';
import { ResendFailure, type ResendApi, type ResendFailureCode } from './api.js';
import { resendKey } from './key.js';
import { RESEND_KEEPS_MS, RESEND_SOURCE, RESEND_WINDOW_WARN_MS } from './source.js';
import { ResendConflictError, type ResendErrorCode, type ResendHold, type ResendRow, type ResendStore } from './store.js';

/** A Resend API key: `re_` and a run of plain characters. */
const KEY = /^re_[A-Za-z0-9_-]{8,200}$/;

/** How the Resend account is doing, in one word, most urgent first. */
export type ResendHealth = 'off' | 'failing' | 'window-closing' | 'waiting-for-app' | 'held-back' | 'catching-up' | 'healthy';

/** Whether Resend tells this server the moment mail arrives. */
export type ResendWebhookState =
  /** Registered: mail is read the moment it arrives, and once a minute besides. */
  | 'registered'
  /** Resend cannot reach this server (no public https address, or the door shut): read once a minute. */
  | 'not-reachable'
  /** Resend refused to register it, or this server could not ask: read once a minute until it is tried again. */
  | 'failed';

export interface ResendView {
  id: string;
  revision: number;
  /** The address customers' mail is sent or forwarded to, as the owner gave it; null until they do. */
  address: string | null;
  /** The key's last four characters. The key itself is never shown. */
  keyHint: string;
  webhook: 'registered' | 'none';
  reader: string | null;
  health: ResendHealth;
  error: { code: ResendErrorCode; at: number } | null;
  failingSince: number | null;
  checkedAt: number | null;
  okAt: number | null;
  lastMessageAt: number | null;
  /** The received time of the oldest mail waiting at Resend unread. */
  waitingSince: number | null;
  /** When Resend stops keeping the oldest mail waiting. */
  keptUntil: number | null;
  backlog: number;
  heldBack: ResendHold | null;
  /** Gmail's forwarding code, while it is shown. */
  gmailCode: { code: string; at: number } | null;
  baselineAt: number;
  createdAt: number;
}

export type ResendConnectResult =
  | { connected: true; account: ResendView; webhook: ResendWebhookState }
  | { connected: false; account: null; failure: ResendFailureCode };

export class ResendInputError extends Error {
  override readonly name = 'ResendInputError';

  constructor(
    readonly field: 'key' | 'address' | 'reader',
    message: string,
  ) {
    super(message);
  }
}

export class ResendGoneError extends Error {
  override readonly name = 'ResendGoneError';
}

export interface ResendServiceDeps {
  meta: MetaDb;
  store: ResendStore;
  secret: string;
  /** Whether this server may read now, and if not why. */
  allowed(): boolean;
  /** Whether Resend can reach this server now, and at which address. */
  reach(): Promise<{ open: boolean; origin: string | null }>;
  /** The apps that read mail. */
  readers(): Promise<readonly { key: string; name: string }[]>;
  /** The API for a key. */
  api(key: string): ResendApi;
  now?: (() => number) | undefined;
}

function healthOf(row: ResendRow, allowed: boolean, at: number): ResendHealth {
  if (!allowed) return 'off';
  if (row.error !== null && row.failingSince !== null) return 'failing';
  if (row.waitingSince !== null && at - row.waitingSince >= RESEND_WINDOW_WARN_MS) return 'window-closing';
  if (row.heldBack === 'no-reader') return 'waiting-for-app';
  if (row.heldBack === 'backpressure') return 'held-back';
  if (row.backlog > 0) return 'catching-up';
  return 'healthy';
}

function hintOf(key: string): string {
  return key.slice(-4);
}

export function createResendService(deps: ResendServiceDeps) {
  const now = deps.now ?? Date.now;
  const key = resendKey(deps.secret);

  function view(row: ResendRow): ResendView {
    const at = now();
    let gmailCode: ResendView['gmailCode'] = null;
    if (row.gmail !== null) {
      try {
        gmailCode = { code: decryptSecret(row.gmail.sealedCode, key), at: row.gmail.at };
      } catch {
        gmailCode = null;
      }
    }
    return {
      id: row.id,
      revision: row.revision,
      address: row.address,
      keyHint: row.keyHint,
      webhook: row.webhook === null ? 'none' : 'registered',
      reader: row.reader,
      health: healthOf(row, deps.allowed(), at),
      error: row.error === null ? null : { code: row.error.code, at: row.error.at },
      failingSince: row.failingSince,
      checkedAt: row.checkedAt,
      okAt: row.okAt,
      lastMessageAt: row.lastMessageAt,
      waitingSince: row.waitingSince,
      keptUntil: row.waitingSince === null ? null : row.waitingSince + RESEND_KEEPS_MS,
      backlog: row.backlog,
      heldBack: row.heldBack,
      gmailCode,
      baselineAt: row.baselineAt,
      createdAt: row.createdAt,
    };
  }

  function keyOf(input: string): string {
    const plain = input.trim();
    if (!KEY.test(plain)) throw new ResendInputError('key', 'That is not a Resend API key. It starts with re_.');
    return plain;
  }

  /** Whether the key may read received mail: null when it may, else why not. */
  async function check(plain: string): Promise<ResendFailureCode | null> {
    try {
      await deps.api(plain).listReceived({ since: now() - 60_000, limit: 1 });
      return null;
    } catch (error) {
      if (error instanceof ResendFailure) return error.code;
      throw error;
    }
  }

  /** Registers the webhook for the account, when Resend can reach this server. */
  async function register(row: ResendRow, plain: string): Promise<{ state: ResendWebhookState; row: ResendRow }> {
    const reach = await deps.reach();
    if (!reach.open || reach.origin === null) return { state: 'not-reachable', row };
    const endpoint = inboundAddress(reach.origin, MAIL_INBOUND_CHANNEL, RESEND_SOURCE, inboundToken(deps.secret, MAIL_INBOUND_CHANNEL, RESEND_SOURCE, row.accountKey));
    let made: { id: string; secret: string };
    try {
      made = await deps.api(plain).createWebhook(endpoint);
    } catch (error) {
      if (error instanceof ResendFailure) return { state: 'failed', row };
      throw error;
    }
    if (row.webhook !== null) {
      // The one it replaces, so Resend never calls twice.
      await deps
        .api(plain)
        .deleteWebhook(row.webhook.id)
        .catch(() => undefined);
    }
    await deps.store.setWebhook(row.accountKey, { id: made.id, sealedSecret: encryptSecret(made.secret, key) }, now());
    return { state: 'registered', row: (await deps.store.get()) ?? row };
  }

  async function need(): Promise<ResendRow> {
    const row = await deps.store.get();
    if (row === null) throw new ResendGoneError('No Resend account is connected.');
    return row;
  }

  return {
    view,

    async get(): Promise<ResendView | null> {
      const row = await deps.store.get();
      return row === null ? null : view(row);
    },

    readers: () => deps.readers(),

    /** Whether Resend could reach this server now. */
    async reachable(): Promise<boolean> {
      const reach = await deps.reach();
      return reach.open && reach.origin !== null;
    },

    async connect(input: string, by: string | null): Promise<ResendConnectResult> {
      const plain = keyOf(input);
      if ((await deps.store.get()) !== null) throw new ResendConflictError('A Resend account is already connected.');
      const failure = await check(plain);
      if (failure !== null) return { connected: false, account: null, failure };
      const row = await deps.store.create({ sealedKey: encryptSecret(plain, key), keyHint: hintOf(plain), webhook: null }, by, now());
      const registered = await register(row, plain);
      return { connected: true, account: view(registered.row), webhook: registered.state };
    },

    async replaceKey(revision: number, input: string): Promise<ResendConnectResult> {
      const plain = keyOf(input);
      const before = await need();
      const failure = await check(plain);
      if (failure !== null) return { connected: false, account: null, failure };
      const row = await deps.store.replaceKey(revision, { sealedKey: encryptSecret(plain, key), keyHint: hintOf(plain), webhook: before.webhook, fresh: false }, now());
      return { connected: true, account: view(row), webhook: row.webhook === null ? ((await deps.reach()).open ? 'failed' : 'not-reachable') : 'registered' };
    },

    /** Registers the webhook again: after the server got a public address, or after Resend refused it. */
    async registerWebhook(): Promise<{ account: ResendView; webhook: ResendWebhookState }> {
      const row = await need();
      let plain: string;
      try {
        plain = decryptSecret(row.sealedKey, key);
      } catch {
        return { account: view(row), webhook: 'failed' };
      }
      const registered = await register(row, plain);
      return { account: view(registered.row), webhook: registered.state };
    },

    async setAddress(revision: number, input: string | null): Promise<ResendView> {
      let address: string | null = null;
      if (input !== null) {
        address = input.trim().toLowerCase();
        if (address.length > 254 || !PLAIN_DOTTED.test(address)) throw new ResendInputError('address', 'That is not one plain e-mail address.');
      }
      return view(await deps.store.setAddress(revision, address, now()));
    },

    async setReader(revision: number, reader: string | null): Promise<ResendView> {
      if (reader !== null && !(await deps.readers()).some((one) => one.key === reader)) throw new ResendInputError('reader', 'No installed app reads mail by that name.');
      return view(await deps.store.setReader(revision, reader, now()));
    },

    /** Deletes the webhook at Resend, then the account here. `webhookDeleted`: false when Resend could not be asked, so it may still call (and is refused). */
    async remove(): Promise<{ removed: ResendRow; webhookDeleted: boolean }> {
      const row = await need();
      let webhookDeleted = row.webhook === null;
      if (row.webhook !== null) {
        try {
          await deps.api(decryptSecret(row.sealedKey, key)).deleteWebhook(row.webhook.id);
          webhookDeleted = true;
        } catch {
          webhookDeleted = false;
        }
      }
      const removed = await deps.store.remove();
      if (removed === null) throw new ResendGoneError('No Resend account is connected.');
      return { removed, webhookDeleted };
    },
  };
}

export type ResendService = ReturnType<typeof createResendService>;
