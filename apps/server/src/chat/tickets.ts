// SPDX-License-Identifier: MIT
/**
 * A WEBSITE CHAT AND THE APPS THAT TAKE IT: which app a chat becomes a row
 * of, and a chat made into a desk's ticket or added to one.
 *
 * An app the chat add-on is attached to (and switched on for, on the chat's
 * own database) takes chats in one of two ways:
 *
 *  - a ticket: the app keeps a support desk (a table with the `desk` word).
 *    The ticket is made by the desk's own intake (`desk/chat.ts`), and the
 *    chat's lines are kept on it, staff-only;
 *  - a row: the app opens a table to the chat (a `publicAccess` entry under
 *    the reserved key `chat`, as the CRM's enquiries): "Make an enquiry".
 *
 * An app with a desk takes chats as tickets. Which app a chat goes to is the
 * one the person chose, else the one the chat's settings name ("Chats become
 * tickets in"), else the first by app key; a question left outside hours
 * goes the same way, with nobody choosing.
 *
 * Once a chat is linked to a ticket, every line the chat writes after is
 * copied onto it (heard after it stood, never failing the chat's write), and
 * whatever is missing is copied again when the chat closes (by the visitor or
 * a person) and before the chat's keeping sweep removes it.
 */
import { manifestsRepo, type MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { AddOnInstalls } from '../apps/table-ref.js';
import type { SourceDatabase } from '../connections/manager.js';
import { chatTopics, isActiveDeskAgent, type DeskChat, type DeskChatLine, type DeskChatOf, type DeskChatSource } from '../desk/chat.js';
import { deskReaderKey } from '../desk/mail/inbound.js';
import type { DeskTarget } from '../desk/mail/rows.js';
import type { DeskLinks } from '../desk/mail/links.js';
import { deskCustomerKeyOf } from '../desk/customer-key.js';
import { DeskTrustedLimitError } from '../desk/trusted.js';
import { VOUCH_WITHIN_MS } from './identity.js';
import type { FormsScopes, FormsTable } from '../forms/scope.js';
import { appKeyOfTable } from '../leave/runtime.js';
import { NO_SECRETS } from '../privacy/sources.js';
import type { LiveChat } from './catalog.js';
import type { ChatConversation, ChatMessage, ChatStore } from './store.js';

/** One app a chat may become a row of. */
export type ChatTarget =
  | { kind: 'ticket'; app: string; appName: string; label: string; tableId: string; desk: DeskTarget & { key: string } }
  | { kind: 'row'; app: string; appName: string; label: string; tableId: string; opened: FormsTable };

/** The most lines one chat hands a ticket: far past a chat's own cap. */
const LINES_MAX = 5000;
const PAGE = 500;

export interface ChatTicketsDeps {
  meta: MetaDb;
  store: Pick<ChatStore, 'since' | 'link' | 'announceLinked'>;
  desk: DeskChat;
  /** The desk a reader key names (`deskMail.target`). */
  target: (readerKey: string) => Promise<DeskTarget | null>;
  /** The tables apps open to a chat (the chat door's scopes). */
  scopes: FormsScopes;
  installs: () => Promise<AddOnInstalls>;
  /** Where a proven visitor's receipt is counted under their address's day (the trusted door's count); absent, none is sent. */
  links?: Pick<DeskLinks, 'countTrusted'> | undefined;
  log?: { warn(fields: Record<string, unknown>, message: string): void } | undefined;
  now?: () => number;
}

/**
 * Whether a ticket made from this conversation now is vouched for: a website
 * proved the visitor signed in to its address, and proved it again a moment
 * ago (`identity.ts` `VOUCH_WITHIN_MS`). A proof older than that vouches for
 * nothing: the ticket is the visitor's typed address's, unconfirmed.
 */
export function provenNow(conversation: Pick<ChatConversation, 'verifiedSite' | 'verifiedLastAt' | 'email'>, at: number): { site: string } | null {
  if (conversation.verifiedSite === null || conversation.verifiedLastAt === null || conversation.email === null) return null;
  return at - conversation.verifiedLastAt < VOUCH_WITHIN_MS ? { site: conversation.verifiedSite } : null;
}

/** The line that marks where a website proved the visitor signed in: the visitor's lines above it came before. */
export const SIGNED_IN_LINE_ID = 'signed-in';

/**
 * A conversation's lines with the sign-in mark among them, at the moment of
 * the first proof, when any visitor line came before it; as they are
 * otherwise. The mark is a line of its own on the ticket ("Signed in at
 * <website> here: the visitor's lines above were written before sign-in"),
 * so a person reading the ticket never takes those lines for the signed-in
 * person's.
 */
export function withSignInMark(lines: readonly DeskChatLine[], conversation: Partial<Pick<ChatConversation, 'verifiedAt' | 'verifiedSite'>>): DeskChatLine[] {
  const at = conversation.verifiedAt ?? null;
  const site = conversation.verifiedSite ?? null;
  if (at === null || site === null || !beforeSignIn(lines, at)) return [...lines];
  const mark: DeskChatLine = { id: SIGNED_IN_LINE_ID, kind: 'system', mark: 'signed-in', body: `Signed in at ${site} here: the visitor's lines above were written before sign-in.`, at };
  const after = lines.findIndex((line) => line.at >= at);
  return after < 0 ? [...lines, mark] : [...lines.slice(0, after), mark, ...lines.slice(after)];
}

/** Whether any visitor line was written before the first proof. */
const beforeSignIn = (lines: readonly Pick<DeskChatLine, 'kind' | 'at'>[], at: number): boolean => lines.some((line) => line.kind === 'visitor' && line.at < at);

/** A chat's line as a desk keeps it. */
/** The chat a line is copied from, as the desk keys it. */
const chatOf = (chat: LiveChat, conversation: Pick<ChatConversation, 'id' | 'email'>): DeskChatOf => ({ addOn: chat.addOn, conversationId: conversation.id, address: conversation.email });
const lineOf = (message: ChatMessage): DeskChatLine => ({ id: message.id, kind: message.kind, body: message.body, at: message.sentAt });

export function createChatTickets(deps: ChatTicketsDeps) {
  /** The apps the add-on is attached to and switched on for, on the chat's database, by key, with their names. */
  async function attachedApps(chat: Pick<LiveChat, 'addOn' | 'connectionId'>): Promise<Map<string, string>> {
    const entries = await manifestsRepo(deps.meta, NO_SECRETS).list();
    const self = entries.find((one) => one.row.kind === 'add-on' && one.row.manifestKey === chat.addOn && one.row.connectionId === chat.connectionId);
    const on = new Set((self?.attachments ?? []).filter((attachment) => attachment.disabledAt === null).map((attachment) => attachment.attachedTo));
    const out = new Map<string, string>();
    for (const one of entries) {
      if (one.row.kind !== 'app' || one.row.status !== 'installed' || one.row.connectionId !== chat.connectionId || !on.has(one.row.manifestKey)) continue;
      const name = (one.document as { name?: unknown } | null)?.name;
      out.set(one.row.manifestKey, typeof name === 'string' && name !== '' ? name : one.row.manifestKey);
    }
    return out;
  }

  /** Every app this chat may become a row of (see the header), by app key. */
  async function targets(chat: LiveChat): Promise<ChatTarget[]> {
    const apps = await attachedApps(chat);
    const byApp = new Map<string, ChatTarget>();
    for (const table of chat.view.model.tables) {
      if (table.desk === undefined) continue;
      const app = await appKeyOfTable(deps.meta, chat.connectionId, table.id);
      if (app === null || !apps.has(app) || byApp.has(app)) continue;
      const key = deskReaderKey(chat.connectionId, table.id);
      const desk = await deps.target(key).catch(() => null);
      if (desk === null) continue;
      byApp.set(app, { kind: 'ticket', app, appName: apps.get(app)!, label: table.label ?? table.name, tableId: table.id, desk: { ...desk, key } });
    }
    const scope = await deps.scopes.scopeFor(chat.connectionId, chat.addOn);
    for (const [ref, opened] of [...scope.byRef.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      if (byApp.has(opened.appKey) || !apps.has(opened.appKey)) continue;
      const table = chat.view.model.tables.find((one) => one.id === opened.tableId);
      const label = table === undefined ? ref : (table.label ?? table.name);
      byApp.set(opened.appKey, { kind: 'row', app: opened.appKey, appName: apps.get(opened.appKey)!, label, tableId: opened.tableId, opened });
    }
    return [...byApp.values()].sort((a, b) => a.app.localeCompare(b.app));
  }

  /** The app a chat goes to: the one asked for, else the settings' choice, else the first. Null: none takes it, or the one asked for does not. */
  async function chosen(chat: LiveChat, asked?: string | null): Promise<{ chosen: ChatTarget | null; all: ChatTarget[] }> {
    const all = await targets(chat);
    if (asked !== undefined && asked !== null) return { chosen: all.find((one) => one.app === asked) ?? null, all };
    const set = chat.settings.takesApp;
    return { chosen: (set === null ? undefined : all.find((one) => one.app === set)) ?? all[0] ?? null, all };
  }

  /** Every line of a conversation so far, oldest first. */
  async function linesOf(chat: LiveChat, conversationId: string): Promise<DeskChatLine[]> {
    const out: DeskChatLine[] = [];
    let after = '0';
    while (out.length < LINES_MAX) {
      const page = await deps.store.since(chat, conversationId, after, PAGE);
      out.push(...page.map(lineOf));
      if (page.length < PAGE) break;
      after = page[page.length - 1]!.id;
    }
    return out;
  }

  /** The chat handed to the desk: its lines, and its link written in the ticket's transaction. */
  async function sourceOf(chat: LiveChat, conversation: ChatConversation, refOf: (tableId: string) => string, tableId: string): Promise<DeskChatSource & { linked: { table: string; key: string } | null }> {
    const source: DeskChatSource & { linked: { table: string; key: string } | null } = {
      addOn: chat.addOn,
      conversationId: conversation.id,
      address: conversation.email,
      lines: withSignInMark(await linesOf(chat, conversation.id), conversation),
      linked: null,
      link: async (place, ticketId) => {
        const became = { table: refOf(tableId), key: ticketId };
        const done = await deps.store.link(chat, conversation.id, became, { on: place.db as unknown as Kysely<SourceDatabase> });
        if (done.linked) source.linked = became;
        return done.linked;
      },
    };
    return source;
  }

  /** The desk ticket a conversation is linked to; null when it is linked to none (or to a row that is not a ticket). */
  async function linkedDesk(chat: LiveChat, conversation: Pick<ChatConversation, 'becameTable' | 'becameKey'>): Promise<{ target: DeskTarget & { key: string }; ticketId: string } | null> {
    if (conversation.becameTable === null || conversation.becameKey === null) return null;
    const tableId = (await deps.installs()).tableOfRef(chat.connectionId, conversation.becameTable);
    if (tableId === null) return null;
    const table = chat.view.model.tables.find((one) => one.id === tableId);
    if (table?.desk === undefined) return null;
    const key = deskReaderKey(chat.connectionId, tableId);
    const target = await deps.target(key);
    return target === null ? null : { target: { ...target, key }, ticketId: conversation.becameKey };
  }

  /** Copies what a linked ticket does not keep yet; 0 when the chat is linked to no ticket. */
  async function catchUp(chat: LiveChat, conversation: Pick<ChatConversation, 'id' | 'email' | 'becameTable' | 'becameKey'> & Partial<Pick<ChatConversation, 'verifiedAt' | 'verifiedSite'>>): Promise<number> {
    const linked = await linkedDesk(chat, conversation);
    if (linked === null) return 0;
    return deps.desk.keep(linked.target, linked.ticketId, chatOf(chat, conversation), withSignInMark(await linesOf(chat, conversation.id), conversation));
  }

  return {
    targets,
    chosen,
    linkedDesk,
    catchUp,

    /** Whether this person is an active agent of the desk, who alone makes a ticket from a chat or adds one to a ticket. */
    agent: (target: Extract<ChatTarget, { kind: 'ticket' }>, userId: string) => isActiveDeskAgent(target.desk, deps.meta, userId),

    /** The desk's topics, for the "Make a ticket" dialog. */
    topics: (target: Extract<ChatTarget, { kind: 'ticket' }>) => chatTopics(target.desk),

    /**
     * A ticket made from the chat in the chosen desk, linked to it, with its
     * lines. Throws the desk's {@link DeskChatLinkedAlready} when a colleague
     * linked the chat first.
     */
    async make(
      chat: LiveChat,
      conversation: ChatConversation,
      target: Extract<ChatTarget, { kind: 'ticket' }>,
      input: { subject: string; body: string | null; topicId: string | null; byUserId: string | null },
    ): Promise<{ ticketId: string; code: string | null; lines: number; became: { table: string; key: string } }> {
      const installs = await deps.installs();
      const source = await sourceOf(chat, conversation, (tableId) => installs.refOf(chat.connectionId, tableId), target.tableId);
      const at = (deps.now ?? Date.now)();
      // Vouched for only when every line of the visitor's came after the sign-in: lines a stranger may have typed in the
      // same tab never ride on a confirmed ticket. Otherwise the ticket is an unconfirmed one, confirmed by mail as usual.
      const proven = conversation.verifiedAt !== null && beforeSignIn(source.lines, conversation.verifiedAt) ? null : provenNow(conversation, at);
      const links = deps.links;
      const made = await deps.desk.make(target.desk, source, {
        subject: input.subject,
        body: input.body,
        name: conversation.name,
        email: conversation.email,
        topicId: input.topicId,
        language: conversation.language,
        byUserId: input.byUserId,
        ...(proven === null ? {} : { proven }),
        // A question left by a proven visitor: its receipt counts under the address's day, as a trusted request's does.
        ...(proven === null || input.byUserId !== null || links === undefined || conversation.email === null
          ? {}
          : {
              receipt: async () => {
                const keyId = await deskCustomerKeyOf(deps.meta, target.desk);
                if (keyId === null) return false;
                try {
                  await links.countTrusted({ keyId, apiKeyId: `chat:${chat.addOn}`, address: conversation.email!, retryKey: `chat:${chat.addOn}:${conversation.id}`, at });
                  return true;
                } catch (error) {
                  if (error instanceof DeskTrustedLimitError) return false;
                  throw error;
                }
              },
            }),
      });
      const became = source.linked ?? { table: installs.refOf(chat.connectionId, target.tableId), key: made.ticketId };
      deps.store.announceLinked(chat, conversation.id, became);
      return { ...made, became };
    },

    /** The chat added to an open ticket of the chosen desk (see `desk/chat.ts`). */
    async add(
      chat: LiveChat,
      conversation: ChatConversation,
      target: Extract<ChatTarget, { kind: 'ticket' }>,
      ticketId: string,
      byUserId: string | null,
      reaches?: ((ticketId: string) => Promise<boolean>) | undefined,
    ): Promise<{ ticketId: string; code: string | null; lines: number; became: { table: string; key: string } }> {
      const installs = await deps.installs();
      const source = await sourceOf(chat, conversation, (tableId) => installs.refOf(chat.connectionId, tableId), target.tableId);
      const added = await deps.desk.add(target.desk, source, ticketId, byUserId, reaches);
      const became = source.linked ?? { table: installs.refOf(chat.connectionId, target.tableId), key: added.ticketId };
      deps.store.announceLinked(chat, conversation.id, became);
      return { ...added, became };
    },

    /** The ticket a conversation is linked to, as it stands now; null when it is linked to no ticket. */
    async link(chat: LiveChat, conversation: ChatConversation) {
      const linked = await linkedDesk(chat, conversation);
      if (linked === null) return null;
      return { desk: linked.target, ticket: await deps.desk.ticketOf(linked.target, linked.ticketId, { addOn: chat.addOn, conversationId: conversation.id }) };
    },

    /** Whether a chat's staff replies are held from the mail: it is linked to a ticket whose address nobody confirmed. */
    async mailHeld(chat: LiveChat, conversation: ChatConversation): Promise<boolean> {
      const linked = await linkedDesk(chat, conversation);
      return linked !== null && (await deps.desk.unconfirmed(linked.target, linked.ticketId));
    },

    /**
     * A line the chat wrote, after it stood: copied onto the ticket the chat
     * is linked to. Never awaited by the chat's write, never failing it.
     */
    heard(chat: LiveChat, conversation: ChatConversation, message: ChatMessage): void {
      if (conversation.becameKey === null) return;
      // A close (the visitor's or a person's) copies whatever is still missing; any other system line is the chat's own.
      const closing = message.kind === 'system' && message.event === 'closed';
      if (message.kind === 'system' && !closing) return;
      void (async () => {
        if (closing) {
          await catchUp(chat, conversation);
          return;
        }
        const linked = await linkedDesk(chat, conversation);
        if (linked !== null) await deps.desk.keep(linked.target, linked.ticketId, chatOf(chat, conversation), [lineOf(message)]);
      })().catch((error: unknown) => deps.log?.warn({ err: error, addOn: chat.addOn, conversation: conversation.id }, 'a chat line could not be copied onto its ticket'));
    },
  };
}

export type ChatTickets = ReturnType<typeof createChatTickets>;
