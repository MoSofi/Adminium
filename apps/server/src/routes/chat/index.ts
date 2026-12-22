// SPDX-License-Identifier: MIT
/**
 * A WEBSITE CHAT, FOR STAFF: what a person answering chats does, under their
 * own grants on the chat add-on's tables.
 *
 *   GET  /chat/:addOn/conversations/:id/presence  on the page or left, and whether a reply would be mailed
 *   POST /chat/:addOn/conversations/:id/take      it is theirs now; `force` takes it from a colleague
 *   POST /chat/:addOn/conversations/:id/reply     a reply (1 to 2,000 characters), mailed when the visitor left
 *   POST /chat/:addOn/conversations/:id/close     closed, with their line
 *   POST /chat/:addOn/conversations/:id/reopen    open again, theirs, and the visitor may write again
 *   POST /chat/:addOn/conversations/:id/enquiry   "Make an enquiry": a row in the table an app opens to the chat
 *   POST /chat/:addOn/conversations/:id/ticket    "Make a ticket": a ticket in an app's support desk, with the chat's lines
 *   POST /chat/:addOn/conversations/:id/add       "Add to a ticket": the chat's lines on an open ticket
 *   GET  /chat/:addOn/conversations/:id/link      the ticket the chat is linked to, as it stands now
 *   POST /chat/:addOn/conversations/:id/hand      "Hand over": the chat is a colleague's now
 *   GET  /chat/:addOn/conversations/:id/people    the colleagues who may answer this chat
 *   GET  /chat/:addOn/available                   my "Available" switch, who is there, whether anyone is
 *   POST /chat/:addOn/available                   my "Available" switch on or off
 *   GET  /chat/:addOn/targets                     the apps a chat may become a row of, and which one it goes to
 *   GET  /chat/:addOn/tickets                     the open tickets an "Add to a ticket" search finds
 *   GET  /chat/:addOn/inbox                       a page of the inbox, its order and its counts
 *   GET  /chat/:addOn/holidays                    the holiday sets the chat's hours may close on
 *   POST /chat/:addOn/conversations/:id/draft     "Draft with Milo": a reply to read, never sent
 *   GET  /chat/:addOn/status                      what the settings page shows: reach, notice, address,
 *                                                 websites, mail, roles, languages, business name, time zone
 *   GET  /chat/:addOn/pause                       until when new chats are paused by the breaker
 *   POST /chat/:addOn/resume                      new chats open again before the pause is over
 *
 * Who may:
 *  - a presence read: who may read the chat's conversations
 *    (`table:<conn>:<conversations>:read`);
 *  - every act on a conversation: who may change them (`:update`). The
 *    engine alone writes the rows, through the chat store; the grant says
 *    who may ask it to. A role held to some rows of the conversations reaches
 *    only those (refused as not found);
 *  - an enquiry: also the person's own create on the table it goes into, and
 *    the row is made by the dashboard's own create route as them;
 *  - a ticket: also working the desk's tickets (reading them: a desk's
 *    tickets change only through its door, so no role holds their create or
 *    change); adding to one, reaching that ticket under the person's row
 *    limits (the search finds only those). The desk itself writes it;
 *  - a hand-over: to a colleague who may answer the chat and reaches it;
 *  - who is there: who may read the conversations; switching oneself
 *    "Available": who may answer them (`chat/presence.ts`);
 *  - a draft: also `system:assistant:use`, while the chat's Milo drafting is on;
 *  - the status, the pause and resume: who may read, and who may change, the
 *    chat's settings. The status asks for nothing more: a settings manager
 *    with no Forms or privacy rights still sees the snippet and the cards.
 *
 * Only a signed-in person acts in a chat: a line says who wrote it. A chat
 * that is not installed is 404; `?install=` names the install when the
 * add-on is on more than one database.
 */
import { CHAT_MESSAGE_MAX } from '@adminium/manifest';
import { settingsRepo, type MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import type { AddOnInstalls } from '../../apps/table-ref.js';
import { audited } from '../../audit/coverage.js';
import type { ChatAnswererDeps } from '../../chat/answerer.js';
import { readAnswers } from '../../chat/answering.js';
import type { ChatCaps } from '../../chat/caps.js';
import type { ChatCatalog, LiveChat } from '../../chat/catalog.js';
import { chatZoneOf, cleanBody } from '../../chat/door.js';
import { IDENTITY_REFUSALS, type IdentityTally } from '../../chat/identity.js';
import { keyFingerprint, readWebsites, type ListedWebsiteKeys } from '../../forms/websites.js';
import { draftChatReply } from '../../chat/draft.js';
import { planEnquiry } from '../../chat/enquiry.js';
import { holidaySetsOf, holidaysTable } from '../../chat/holidays.js';
import { CHAT_INBOX_PAGE_MAX, CHAT_INBOX_SEARCH_MAX, readChatInbox } from '../../chat/inbox.js';
import type { ChatTarget, ChatTickets } from '../../chat/tickets.js';
import { chatAnswerers } from '../../chat/waiting.js';
import { assertChatSubject, chatSubjectOf, DESK_CHAT_SEARCH_MAX, DeskChatLinkedAlready, DeskChatRefused, searchChatTickets } from '../../desk/chat.js';
import { canReadPii } from '../../crud/mask.js';
import { rowRefinement } from '../../crud/row-limit.js';
import { chatLanguageOf, chatLanguages } from '../../chat/settings.js';
import { offeredLanguages } from '../../i18n/public-words.js';
import type { ChatPresence } from '../../chat/presence.js';
import type { ChatActor, ChatStaff, ChatStaffRefusal } from '../../chat/staff.js';
import { boundKey, keepsIdentities, SYSTEM_LINES, type ChatConversation, type ChatStore } from '../../chat/store.js';
import { createAsPerson } from '../../crud/as-person.js';
import { fetchVisible, rowLimitFor } from '../../crud/row-limit.js';
import { rowLimitContextOf } from '../../crud/row-limit-context.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import type { FormsReachFacts } from '../../forms/reach.js';
import type { FormsScopes } from '../../forms/scope.js';
import { strangerBusiness } from '../../forms/view.js';
import { businessName } from '../../privacy/business.js';
import { getPrincipal } from '../../rbac/principal.js';
import { doorStatusData, readDoorStatus } from '../forms/index.js';
import { VisitorMap } from '../../demo/per-visitor.js';

export interface ChatStaffRoutesDeps {
  meta: MetaDb;
  catalog: Pick<ChatCatalog, 'forStaff'>;
  store: ChatStore;
  staff: ChatStaff;
  caps: Pick<ChatCaps, 'pausedUntil' | 'resume'>;
  /** The tables apps open to a chat (the chat door's scopes): where an enquiry goes. */
  scopes: FormsScopes;
  installs: () => Promise<AddOnInstalls>;
  /** The AI service a draft is written on: the one the window's first line names. */
  ai: Pick<ChatAnswererDeps, 'connections' | 'offHere'>;
  /** The server's secret, which opens the stored mail settings: whether mail goes. */
  secret: string;
  /** The facts the reach answer reads (the doors' own); absent, the status read is not served. */
  reach?: FormsReachFacts | undefined;
  /** Which app takes the chat, and a desk's ticket made from it; absent, the ticket routes are not served. */
  tickets?: ChatTickets | undefined;
  /** A colleague handed a chat is told it is theirs. */
  handed?: ((chat: LiveChat, conversationId: string, to: string, byName: string) => Promise<void>) | undefined;
  /** Each agent's "Available" switch and who is there; absent, the available routes are not served. */
  presence?: Pick<ChatPresence, 'people' | 'mine' | 'set'> | undefined;
  /** The websites that may vouch for a signed-in visitor, and the day's refusals; absent, the status read says nothing of them. */
  identity?: { keys: ListedWebsiteKeys; tally: IdentityTally } | undefined;
  now?: () => number;
}

/** What the settings page shows of signed-in visitors: the websites that vouch now (listed, framing, a key), never a key itself. */
async function identityStatus(meta: MetaDb, chat: LiveChat, publicOrigin: string | null, identity: { keys: ListedWebsiteKeys; tally: IdentityTally }, at: number) {
  const [keys, listed] = await Promise.all([identity.keys(), readWebsites(meta)]);
  return {
    columns: keepsIdentities(chat),
    audience: publicOrigin === null ? null : `${publicOrigin}/x/chat/${chat.addOn}`,
    websites: listed.flatMap((site) =>
      site.identityKey === undefined || site.identityKey === null || !keys.has(site.origin)
        ? []
        : [{ origin: site.origin, fingerprint: keyFingerprint(site.identityKey.spki), addedAt: new Date(site.identityKey.addedAt).toISOString() }],
    ),
    refusals: identity.tally.day(chat.addOn, at),
  };
}

const params = z.object({ addOn: z.string().min(1).max(80) });
const conversationParams = z.object({ addOn: z.string().min(1).max(80), id: z.string().regex(/^\d{1,20}$/) });
const query = z.object({ install: z.string().min(1).max(64).optional() });

const person = z.object({ id: z.string(), name: z.string(), firstName: z.string(), initials: z.string() });
const MAIL_REASONS = ['no-public-origin', 'no-mail-server', 'cap', 'no-email', 'sample', 'not-told', 'unconfirmed'] as const;

/** A conversation as an act answers it: its state and stamps, never what the visitor typed (the page reads the row). */
export const chatConversationView = z.object({
  id: z.string(),
  state: z.enum(['bot', 'waiting', 'open', 'closed']),
  outsideHours: z.boolean(),
  takenBy: person.nullable(),
  takenAt: z.string().nullable(),
  lastVisitorAt: z.string().nullable(),
  lastStaffAt: z.string().nullable(),
  closedAt: z.string().nullable(),
  became: z.object({ table: z.string(), key: z.string() }).nullable(),
  /** A signed-in visitor: the website that vouched, and when it first and last proved them; null: a stranger. */
  verified: z.object({ site: z.string(), at: z.string(), lastAt: z.string().nullable() }).nullable(),
});

export const chatMessageView = z.object({
  id: z.string(),
  kind: z.enum(['visitor', 'staff', 'automatic', 'system']),
  body: z.string(),
  event: z.string().nullable(),
  authorId: z.string().nullable(),
  drafted: z.boolean(),
  sentAt: z.string(),
  mailedAt: z.string().nullable(),
});

export const chatConversationReply = z.object({ data: chatConversationView });

export const chatPresenceReply = z.object({
  data: z.object({
    presence: z.enum(['on-page', 'left']),
    lastVisitorAt: z.string().nullable(),
    outsideHours: z.boolean(),
    /** Whether a reply would also be mailed once the visitor is gone, and why not. */
    mail: z.object({ ready: z.boolean(), reason: z.enum(MAIL_REASONS).nullable(), used: z.number().int(), max: z.number().int() }),
    conversation: chatConversationView,
  }),
});

export const chatTakeBody = z.object({ force: z.boolean().optional() }).nullable().optional();

export const chatReplyBody = z.object({
  body: z.string().min(1).max(4 * CHAT_MESSAGE_MAX),
  /** The person sent a Milo draft (changed or not). */
  drafted: z.boolean().optional(),
  force: z.boolean().optional(),
});

export const chatReplyReply = z.object({
  data: z.object({
    message: chatMessageView,
    conversation: chatConversationView,
    presence: z.enum(['on-page', 'left']),
    /** Mailed to the address the visitor left; else why not (null: the visitor is on the page, nothing to mail). */
    mailed: z.boolean(),
    reason: z.enum(MAIL_REASONS).nullable(),
  }),
});

export const chatEnquiryReply = z.object({
  data: z.object({
    /** The new row: its database, table id, stored name and key. */
    became: z.object({ connectionId: z.string(), tableId: z.string(), table: z.string(), key: z.string() }),
    conversation: chatConversationView,
  }),
});

export const chatDraftReply = z.object({ data: z.object({ draft: z.string(), tokens: z.number().int() }) });

export const chatStatusReply = z.object({
  data: doorStatusData.extend({
    /** The languages the window speaks: the server's default and each the owner wrote words in, of those the server offers. */
    languages: z.array(z.string()),
    /** The server's default language (`locale.default`), as a chat names languages. */
    defaultLanguage: z.string(),
    /** The business's name, as the window shows it. */
    businessName: z.string(),
    /** The zone the chat's hours are in: its own, else its database's, else UTC. */
    timeZone: z.string(),
    /** Signed-in visitors: whether the chat can keep them, the address a website's token names, the websites with a key, and the day's refused identities by reason. */
    identity: z
      .object({
        columns: z.boolean(),
        audience: z.string().nullable(),
        websites: z.array(z.object({ origin: z.string(), fingerprint: z.string(), addedAt: z.string() })),
        refusals: z.array(z.object({ reason: z.enum(IDENTITY_REFUSALS), count: z.number().int() })),
      })
      .optional(),
  }),
});

export const chatPauseReply = z.object({ data: z.object({ pausedUntil: z.string().nullable() }) });
export const chatResumeReply = z.object({ data: z.object({ resumed: z.boolean() }) });

const emptyBody = z.object({}).passthrough().nullable().optional();
const appKey = z.string().regex(/^[a-z][a-z0-9-]*$/).max(80);

export const chatCloseBody = z.object({ passedOn: z.boolean().optional() }).passthrough().nullable().optional();
export const chatEnquiryBody = z.object({ app: appKey.optional() }).passthrough().nullable().optional();

const topic = z.object({ id: z.string(), name: z.string(), teamId: z.string().nullable() });
export const chatTargetsReply = z.object({
  data: z.object({
    targets: z.array(
      z.object({
        app: z.string(),
        appName: z.string(),
        /** A ticket in the app's support desk, or a row of the table it opens to the chat. */
        kind: z.enum(['ticket', 'row']),
        label: z.string(),
        connectionId: z.string(),
        tableId: z.string(),
        /** Where this chat goes when nobody chooses: the settings' choice, else the first. */
        chosen: z.boolean(),
        /** The person may make one here (their own create on the table). */
        canMake: z.boolean(),
        /** The person may add the chat to a ticket here (their own change of the desk's tickets). */
        canAdd: z.boolean(),
        /** A desk's active topics, in their order; none for a row. */
        topics: z.array(topic),
      }),
    ),
    /** The subject a ticket is offered: the chat's first words. */
    subject: z.string(),
  }),
});

export const chatTicketBody = z.object({ app: appKey.optional(), subject: z.string().min(1).max(300), topicId: z.string().min(1).max(64).nullable().optional() });
export const chatAddBody = z.object({ app: appKey.optional(), ticketId: z.string().min(1).max(64) });

const madeTicket = z.object({ connectionId: z.string(), tableId: z.string(), ticketId: z.string(), code: z.string().nullable(), lines: z.number().int() });
export const chatTicketReply = z.object({ data: z.object({ ticket: madeTicket, conversation: chatConversationView }) });

export const chatLinkReply = z.object({
  data: z.object({
    link: z
      .discriminatedUnion('state', [
        z.object({
          state: z.literal('here'),
          connectionId: z.string(),
          tableId: z.string(),
          ticketId: z.string(),
          code: z.string().nullable(),
          subject: z.string(),
          ticketState: z.string(),
          /** Whether the ticket's address was confirmed: the chat's replies are not mailed until it is. */
          addressState: z.string(),
          /** The ticket the chat named, when a merge moved it into this one. */
          mergedFrom: z.string().nullable(),
          lines: z.number().int(),
        }),
        z.object({ state: z.literal('gone') }),
        /** Linked to a ticket the person may not read. */
        z.object({ state: z.literal('no-access') }),
      ])
      .nullable(),
  }),
});

export const chatTicketsQuery = z.object({ install: z.string().min(1).max(64).optional(), app: appKey.optional(), q: z.string().max(DESK_CHAT_SEARCH_MAX).optional() });
export const chatTicketsReply = z.object({
  data: z.object({
    candidates: z.array(
      z.object({
        ticketId: z.string(),
        code: z.string().nullable(),
        subject: z.string(),
        name: z.string().nullable(),
        email: z.string().nullable(),
        /** Whether the chat's typed address is the ticket's: the same words prove nothing. */
        sameAddress: z.boolean(),
        state: z.string(),
        teamId: z.string().nullable(),
        updatedAt: z.string().nullable(),
        last: z.object({ side: z.string(), body: z.string(), at: z.string().nullable() }).nullable(),
      }),
    ),
  }),
});

export const chatAvailableBody = z.object({ available: z.boolean() });
export const chatAvailableReply = z.object({
  data: z.object({
    /** The person's own switch, and whether they count as there now. */
    mine: z.object({ available: z.boolean(), here: z.boolean() }),
    /** The colleagues whose switch is on and who may answer the chat, by name, each with whether they are there now. */
    people: z.array(person.extend({ here: z.boolean() })),
    /** Someone is there to answer: what the window's `here` says while the setting is on. */
    someone: z.boolean(),
    /** The chat's "Show as open only while someone is available" (`needs_someone`). */
    needsSomeone: z.boolean(),
  }),
});

export const chatHandBody = z.object({ to: z.string().min(1).max(64) });
export const chatPeopleReply = z.object({ data: z.object({ people: z.array(person) }) });

export const chatInboxQuery = z.object({
  install: z.string().min(1).max(64).optional(),
  filter: z.enum(['waiting', 'mine', 'all']).optional(),
  q: z.string().max(CHAT_INBOX_SEARCH_MAX).optional(),
  page: z.coerce.number().int().min(1).max(10_000).optional(),
  pageSize: z.coerce.number().int().min(1).max(CHAT_INBOX_PAGE_MAX).optional(),
});
export const chatInboxReply = z.object({
  data: z.object({
    ids: z.array(z.string()),
    total: z.number().int(),
    hasMore: z.boolean(),
    counts: z.object({ waiting: z.number().int(), mine: z.number().int(), all: z.number().int() }),
  }),
});

export const chatHolidaysReply = z.object({
  data: z.object({
    /** Whether Holiday calendars is on this database. */
    installed: z.boolean(),
    sets: z.array(z.object({ set: z.string(), country: z.string(), region: z.string().nullable(), next: z.object({ day: z.string(), name: z.string() }).nullable() })),
    /** The set the chat's hours close on now; null: off. */
    chosen: z.string().nullable(),
  }),
});

/** A refusal as the answer says it: 409 with what is in the way. */
function conflict(why: ChatStaffRefusal): never {
  switch (why.refused) {
    case 'taken':
      throw new ConflictError(
        why.by === null || why.by.firstName === '' ? 'Someone else is answering this chat.' : `${why.by.firstName} is answering this chat.`,
        'CONFLICT',
        { reason: 'taken', by: why.by },
      );
    case 'closed':
      throw new ConflictError('This chat is closed. Reopen it first.', 'CONFLICT', { reason: 'closed' });
    case 'not-closed':
      throw new ConflictError('This chat is not closed.', 'CONFLICT', { reason: 'not-closed' });
    case 'automatic':
      throw new ConflictError('Automatic answers have this chat. Take it over first.', 'CONFLICT', { reason: 'automatic' });
    case 'not-a-colleague':
      throw new ConflictError('That person may not answer this chat.', 'CONFLICT', { reason: 'not-a-colleague' });
  }
}

export function chatStaffRoutes(deps: ChatStaffRoutesDeps): FastifyPluginAsyncZod {
  const { meta, store, staff } = deps;
  const now = deps.now ?? Date.now;
  /** "Make an enquiry" while its row is being made, by install and conversation: a second click waits for the first. */
  const enquiring = new VisitorMap<string, Promise<unknown>>();

  return async (app) => {
    /** The chat an add-on key names; 404 when none is installed. */
    async function chatOf(addOn: string, installId: string | undefined): Promise<LiveChat> {
      const chat = await deps.catalog.forStaff(addOn, installId);
      if (chat === null) throw new NotFoundError('No website chat of that add-on is installed.');
      return chat;
    }

    /** The signed-in person who acts; an API key never writes a line in a chat. */
    function actorOf(request: FastifyRequest): ChatActor {
      const principal = getPrincipal(request);
      if (principal === null || principal.kind !== 'user') throw new ForbiddenError('Only a signed-in person answers a chat.', 'FORBIDDEN', { reason: 'chat-person' });
      return { id: principal.id, name: principal.label };
    }

    /**
     * The conversation, for someone who may `action` the chat's
     * conversations, within the rows their role reaches. Not found otherwise
     * (a row they cannot reach is not said to be there).
     */
    async function conversationFor(request: FastifyRequest, chat: LiveChat, id: string, action: 'read' | 'update'): Promise<ChatConversation> {
      const table = chat.conversations.table;
      if (!(await request.can(`table:${chat.connectionId}:${table.id}:${action}`))) {
        throw new ForbiddenError(action === 'read' ? 'Only someone who may read the chat’s conversations reads this.' : 'Only someone who may answer the chat’s conversations does this.', 'TABLE_FORBIDDEN', {
          reason: action === 'read' ? 'chat-read' : 'chat-update',
        });
      }
      const rows = await rowLimitContextOf(meta, await app.rbac.resolve(request), chat.connectionId, chat.view.model);
      if (rows !== null && rowLimitFor(rows, table.id, action) !== null && (await fetchVisible(rows, chat.db as never, table, { [chat.conversations.pk]: boundKey(id) }, action)) === undefined) {
        throw new NotFoundError('No such conversation.');
      }
      const conversation = await store.conversation(chat, id);
      if (conversation === null) throw new NotFoundError('No such conversation.');
      return conversation;
    }

    async function audit(request: FastifyRequest, chat: LiveChat, action: string, conversationId: string | null, after: Record<string, unknown> = {}): Promise<void> {
      await app.rbac.audit(request, {
        category: 'data',
        action,
        connectionId: chat.connectionId,
        changes: { after: { addOn: chat.addOn, installId: chat.installId, ...(conversationId === null ? {} : { conversation: conversationId }), ...after } },
      });
    }

    const tags = ['chat'];
    const write = { audit: audited('rbac') };

    app.get(
      '/chat/:addOn/conversations/:id/presence',
      {
        preHandler: [app.requireAuth],
        schema: {
          tags,
          summary: 'Whether a website chat\'s visitor is on the page',
          description:
            'On the page (a heartbeat in the last 3 minutes) or left, the last heartbeat, and whether a reply would also be mailed once the visitor is gone, with the reason when not. A staff read: the conversation counts as opened, and a visitor gone 3 minutes gets their "left" line, dated at their last heartbeat.',
          params: conversationParams,
          querystring: query,
          response: { 200: chatPresenceReply },
        },
      },
      async (request) => {
        const chat = await chatOf(request.params.addOn, request.query.install);
        const conversation = await conversationFor(request, chat, request.params.id, 'read');
        return { data: await staff.presence(chat, conversation) };
      },
    );

    app.post(
      '/chat/:addOn/conversations/:id/take',
      {
        preHandler: [app.requireAuth],
        config: write,
        schema: {
          tags,
          summary: 'Take a website chat',
          description: 'The chat is the signed-in person\'s to answer, with a line the visitor sees. Someone else answering it is a 409 naming them, unless `force`.',
          params: conversationParams,
          querystring: query,
          body: chatTakeBody,
          response: { 200: chatConversationReply },
        },
      },
      async (request) => {
        const chat = await chatOf(request.params.addOn, request.query.install);
        const actor = actorOf(request);
        const conversation = await conversationFor(request, chat, request.params.id, 'update');
        const taken = await staff.take(chat, conversation, actor, request.body?.force === true);
        if (!taken.ok) conflict(taken);
        await audit(request, chat, 'chat.take', conversation.id, { forced: request.body?.force === true && conversation.takenBy !== null && conversation.takenBy !== actor.id });
        return { data: taken.value };
      },
    );

    app.post(
      '/chat/:addOn/conversations/:id/reply',
      {
        preHandler: [app.requireAuth],
        config: write,
        schema: {
          tags,
          summary: 'Reply in a website chat',
          description:
            'A staff reply (1 to 2,000 characters). A waiting chat is taken first. When the visitor left the page or the chat came outside hours, and they gave an e-mail address, the reply is also mailed: the business\'s name and the reply only. The answer says whether, and why not.',
          params: conversationParams,
          querystring: query,
          body: chatReplyBody,
          response: { 200: chatReplyReply },
        },
      },
      async (request) => {
        const chat = await chatOf(request.params.addOn, request.query.install);
        const actor = actorOf(request);
        const body = cleanBody(request.body.body);
        if (body === null) throw new ValidationFailedError('A reply is 1 to 2,000 characters.', { fields: { body: 'length' } });
        const conversation = await conversationFor(request, chat, request.params.id, 'update');
        const replied = await staff.reply(chat, conversation, actor, { body, drafted: request.body.drafted === true, force: request.body.force === true });
        if (!replied.ok) conflict(replied);
        // Who replied, and whether it was mailed: never the words.
        await audit(request, chat, 'chat.reply', conversation.id, { message: replied.value.message.id, drafted: replied.value.message.drafted, mailed: replied.value.mailed, reason: replied.value.reason });
        return { data: replied.value };
      },
    );

    app.post(
      '/chat/:addOn/conversations/:id/close',
      {
        preHandler: [app.requireAuth],
        config: write,
        schema: {
          tags,
          summary: 'Close a website chat',
          description:
            'Closed, with a line naming who closed it. The visitor reads it, and writes no more. `passedOn`, for a chat made into a ticket: the visitor first reads "We\'ve passed this to our support team" in their own language. Whatever the ticket does not keep of the chat yet is copied onto it.',
          params: conversationParams,
          querystring: query,
          body: chatCloseBody,
          response: { 200: chatConversationReply },
        },
      },
      async (request) => {
        const chat = await chatOf(request.params.addOn, request.query.install);
        const actor = actorOf(request);
        const conversation = await conversationFor(request, chat, request.params.id, 'update');
        const passedOn = request.body?.passedOn === true;
        const closed = await staff.close(chat, conversation, actor, { passedOn });
        if (!closed.ok) conflict(closed);
        await audit(request, chat, 'chat.close', conversation.id, passedOn ? { passedOn } : {});
        return { data: closed.value };
      },
    );

    app.post(
      '/chat/:addOn/conversations/:id/reopen',
      {
        preHandler: [app.requireAuth],
        config: write,
        schema: {
          tags,
          summary: 'Reopen a website chat',
          description: 'A closed chat open again, the reopener\'s to answer, with a line naming them. The visitor\'s window may write again.',
          params: conversationParams,
          querystring: query,
          body: emptyBody,
          response: { 200: chatConversationReply },
        },
      },
      async (request) => {
        const chat = await chatOf(request.params.addOn, request.query.install);
        const actor = actorOf(request);
        const conversation = await conversationFor(request, chat, request.params.id, 'update');
        const opened = await staff.reopen(chat, conversation, actor);
        if (!opened.ok) conflict(opened);
        await audit(request, chat, 'chat.reopen', conversation.id);
        return { data: opened.value };
      },
    );

    app.post(
      '/chat/:addOn/conversations/:id/enquiry',
      {
        preHandler: [app.requireAuth],
        config: write,
        schema: {
          tags,
          summary: 'Make an enquiry from a website chat',
          description:
            'A new row in the table an app opens to the chat, made by the dashboard\'s own create as the signed-in person (their own create right and every rule of the table), filled with the chat\'s name, e-mail and first message and the entry\'s own defaults, never a consent. The chat is linked to it. 409 when no app opens a table to the chat, or the chat became a row already.',
          params: conversationParams,
          querystring: query,
          body: chatEnquiryBody,
          response: { 200: chatEnquiryReply },
        },
      },
      async (request) => {
        const chat = await chatOf(request.params.addOn, request.query.install);
        const actor = actorOf(request);
        let conversation = await conversationFor(request, chat, request.params.id, 'update');
        // A second click while the first is still making its row waits for it, and is told of the first's row: one enquiry, never two.
        const making = `${chat.installId}\u0000${conversation.id}`;
        const earlier = enquiring.get(making);
        if (earlier !== undefined) {
          await earlier.catch(() => undefined);
          conversation = (await store.conversation(chat, conversation.id)) ?? conversation;
        }
        const already = (became: Pick<ChatConversation, 'becameTable' | 'becameKey'>): ConflictError =>
          new ConflictError('This chat became a row already.', 'CONFLICT', { reason: 'already', became: { table: became.becameTable, key: became.becameKey } });
        if (conversation.becameTable !== null && conversation.becameKey !== null) throw already(conversation);
        const work = makeEnquiry(request, chat, actor, conversation, already, request.body?.app ?? null);
        enquiring.set(making, work);
        try {
          return await work;
        } finally {
          if (enquiring.get(making) === work) enquiring.delete(making);
        }
      },
    );

    /** "Make an enquiry"'s work, once the conversation is judged (see the route). */
    async function makeEnquiry(
      request: FastifyRequest,
      chat: LiveChat,
      actor: ChatActor,
      conversation: ChatConversation,
      already: (became: Pick<ChatConversation, 'becameTable' | 'becameKey'>) => ConflictError,
      wanted: string | null,
    ): Promise<{ data: z.infer<typeof chatEnquiryReply>['data'] }> {
      const first = (await store.since(chat, conversation.id, '0', 200)).find((message) => message.kind === 'visitor')?.body ?? null;
      const plan = await planEnquiry(deps.scopes, chat, conversation, first, wanted);
      if (!plan.ok) {
        throw new ConflictError(
          plan.missing === 'no-table' ? 'No app this chat is attached to takes an enquiry from a chat.' : 'The table an app opens to this chat has no column for the question.',
          'CONFLICT',
          { reason: plan.missing },
        );
      }
      const { opened } = plan;
      if (!(await request.can(`table:${opened.connectionId}:${opened.tableId}:create`))) {
        throw new ForbiddenError('Only someone who may add rows to that table makes an enquiry.', 'TABLE_FORBIDDEN', { reason: 'enquiry-create', table: opened.tableId });
      }
      const made = await createAsPerson(app, request, opened.connectionId, opened.tableId, plan.values, { code: 'ENQUIRY_REFUSED', message: 'The enquiry was refused.' });
      const view = chat.view.table(opened.tableId);
      const key = view.primaryKey.length === 1 ? String(made[view.primaryKey[0]!]) : JSON.stringify(view.primaryKey.map((column) => made[column] ?? null));
      const table = (await deps.installs()).refOf(opened.connectionId, opened.tableId);
      // The link decides: of two enquiries at once (another server process, say), the first linked wins; the other's row stays, unlinked, and it is told of the first.
      const link = await store.link(chat, conversation.id, { table, key });
      if (!link.linked) throw already(link.conversation ?? conversation);
      const added = await store.add(chat, conversation.id, { kind: 'system', body: SYSTEM_LINES['enquiry']!, event: 'enquiry', authorId: actor.id }, {}, { at: now() });
      await audit(request, chat, 'chat.enquiry', conversation.id, { table, key });
      return { data: { became: { connectionId: opened.connectionId, tableId: opened.tableId, table, key }, conversation: await staff.view(added?.conversation ?? conversation) } };
    }

    const tickets = deps.tickets;
    if (tickets !== undefined) {
      /** Whether the person may read the personal columns of a table that has any. */
      const personalOf = async (request: FastifyRequest, connectionId: string, table: { id: string; columns: ReadonlyMap<string, { masked?: boolean }> }, columns: readonly string[]): Promise<boolean> =>
        !columns.some((column) => table.columns.get(column)?.masked === true) || (await canReadPii(request, connectionId, table.id));

      /** The app a ticket act names (else the one the chat goes to), as a desk; 409 when none keeps a desk. */
      async function deskFor(chat: LiveChat, asked: string | undefined): Promise<Extract<ChatTarget, { kind: 'ticket' }>> {
        const { chosen } = await tickets!.chosen(chat, asked ?? null);
        if (chosen === null && asked !== undefined) throw new ValidationFailedError('No app this chat is attached to has that name.', { fields: { app: 'unknown' } });
        if (chosen?.kind !== 'ticket') throw new ConflictError('No app this chat is attached to keeps a support desk.', 'CONFLICT', { reason: 'no-desk' });
        return chosen;
      }

      /** Only an active agent of the desk makes a ticket from a chat or adds one to a ticket: a role that reads tickets is not enough. */
      async function assertDeskAgent(desk: Extract<ChatTarget, { kind: 'ticket' }>, userId: string): Promise<void> {
        if (!(await tickets!.agent(desk, userId))) {
          throw new ForbiddenError('Only an active agent of the desk makes a ticket from a chat or adds a chat to one.', 'DESK_NOT_AGENT', { reason: 'not-desk-agent', app: desk.app });
        }
      }

      /** The chat's link as an answer names it: the conversation's own row. */
      const linkedAlready = async (chat: LiveChat, id: string): Promise<ConflictError> => {
        const now = await store.conversation(chat, id);
        return new ConflictError('This chat became a row already.', 'CONFLICT', { reason: 'already', became: { table: now?.becameTable ?? null, key: now?.becameKey ?? null } });
      };

      /** A desk's refusal as the answer says it. */
      const deskRefusal = async (chat: LiveChat, conversation: ChatConversation, error: unknown): Promise<never> => {
        if (error instanceof DeskChatLinkedAlready) throw await linkedAlready(chat, conversation.id);
        if (error instanceof DeskChatRefused) throw new ConflictError(error.reason === 'gone' ? 'That ticket is gone.' : 'That ticket is not open.', 'CONFLICT', { reason: error.reason });
        throw error;
      };

      app.get(
        '/chat/:addOn/targets',
        {
          preHandler: [app.requireAuth],
          schema: {
            tags,
            summary: 'The apps a website chat may become a row of',
            description:
              'Each app the chat is attached to that takes chats: as a ticket in its support desk, or as a row of the table it opens to the chat. Which one a chat goes to when nobody chooses (the settings\' "Chats become tickets in", else the first), whether the person may make one or add a chat there, and a desk\'s topics, none chosen. With `conversation`, the subject a ticket is offered: the chat\'s first words.',
            params,
            querystring: query.extend({ conversation: z.string().regex(/^\d{1,20}$/).optional() }),
            response: { 200: chatTargetsReply },
          },
        },
        async (request) => {
          const chat = await chatOf(request.params.addOn, request.query.install);
          if (!(await request.can(`table:${chat.connectionId}:${chat.conversations.table.id}:read`))) {
            throw new ForbiddenError('Only someone who may read the chat’s conversations reads this.', 'TABLE_FORBIDDEN', { reason: 'chat-read' });
          }
          const { chosen, all } = await tickets.chosen(chat);
          let subject = '';
          if (request.query.conversation !== undefined) {
            const conversation = await conversationFor(request, chat, request.query.conversation, 'read');
            subject = chatSubjectOf((await store.since(chat, conversation.id, '0', 200)).find((message) => message.kind === 'visitor')?.body ?? null);
          }
          const targets = [];
          const principal = getPrincipal(request);
          const userId = principal?.kind === 'user' ? principal.id : null;
          for (const one of all) {
            // A desk's ticket is made or added to only by an active agent of that desk.
            const agent = one.kind !== 'ticket' || (userId !== null && (await tickets.agent(one, userId)));
            targets.push({
              app: one.app,
              appName: one.appName,
              kind: one.kind,
              label: one.label,
              connectionId: chat.connectionId,
              tableId: one.tableId,
              chosen: one.app === chosen?.app,
              // A desk's tickets change only through its door: whoever works them (reads them) makes and adds; a row app's table, its own create.
              canMake: agent && (await request.can(`table:${chat.connectionId}:${one.tableId}:${one.kind === 'ticket' ? 'read' : 'create'}`)),
              canAdd: one.kind === 'ticket' && agent && (await request.can(`table:${chat.connectionId}:${one.tableId}:read`)),
              topics: one.kind === 'ticket' ? await tickets.topics(one) : [],
            });
          }
          return { data: { targets, subject } };
        },
      );

      app.post(
        '/chat/:addOn/conversations/:id/ticket',
        {
          preHandler: [app.requireAuth],
          config: write,
          schema: {
            tags,
            summary: 'Make a ticket from a website chat',
            description:
              'A new ticket in the support desk of the app named (else the one the chat goes to), made by the desk for an active agent of it who works its tickets (reads them; 403 `DESK_NOT_AGENT` for anyone else): the subject and topic they chose, the name and address the visitor typed (nobody\'s customer, not confirmed, out of every portal), theirs to answer. The chat\'s lines are kept on it, staff-only, and later lines follow. 409 when the chat became a row already, or no app keeps a desk.',
            params: conversationParams,
            querystring: query,
            body: chatTicketBody,
            response: { 200: chatTicketReply },
          },
        },
        async (request) => {
          const chat = await chatOf(request.params.addOn, request.query.install);
          const actor = actorOf(request);
          const conversation = await conversationFor(request, chat, request.params.id, 'update');
          const subject = assertChatSubject(request.body.subject);
          const desk = await deskFor(chat, request.body.app);
          if (!(await request.can(`table:${chat.connectionId}:${desk.tableId}:read`))) {
            throw new ForbiddenError('Only someone who works the desk’s tickets makes a ticket from a chat.', 'TABLE_FORBIDDEN', { reason: 'ticket-read', table: desk.tableId });
          }
          await assertDeskAgent(desk, actor.id);
          if (conversation.becameKey !== null) throw await linkedAlready(chat, conversation.id);
          const topicId = request.body.topicId ?? null;
          if (topicId !== null && !(await tickets.topics(desk)).some((one) => one.id === topicId)) throw new ValidationFailedError('That topic is not one of the desk’s.', { fields: { topicId: 'unknown' } });
          const first = (await store.since(chat, conversation.id, '0', 200)).find((message) => message.kind === 'visitor')?.body ?? null;
          const made = await tickets.make(chat, conversation, desk, { subject, body: first, topicId, byUserId: actor.id }).catch((error: unknown) => deskRefusal(chat, conversation, error));
          const added = await store.add(chat, conversation.id, { kind: 'system', body: SYSTEM_LINES['ticket']!, event: 'ticket', authorId: actor.id }, {}, { at: now() });
          await audit(request, chat, 'chat.ticket', conversation.id, { app: desk.app, table: made.became.table, key: made.ticketId, lines: made.lines });
          return { data: { ticket: { connectionId: chat.connectionId, tableId: desk.tableId, ticketId: made.ticketId, code: made.code, lines: made.lines }, conversation: await staff.view(added?.conversation ?? conversation) } };
        },
      );

      app.post(
        '/chat/:addOn/conversations/:id/add',
        {
          preHandler: [app.requireAuth],
          config: write,
          schema: {
            tags,
            summary: 'Add a website chat to a ticket',
            description:
              'The chat\'s lines kept, staff-only, by an active agent of the desk (403 `DESK_NOT_AGENT` for anyone else) on an open ticket they reach (followed through a merge to the ticket that survived), with a line of its history. Who the ticket belongs to and where its mail goes stay exactly as they were. 409 when the chat became a row already, or the ticket is gone or not open.',
            params: conversationParams,
            querystring: query,
            body: chatAddBody,
            response: { 200: chatTicketReply },
          },
        },
        async (request) => {
          const chat = await chatOf(request.params.addOn, request.query.install);
          const actor = actorOf(request);
          const conversation = await conversationFor(request, chat, request.params.id, 'update');
          const desk = await deskFor(chat, request.body.app);
          const tableId = desk.tableId;
          if (!(await request.can(`table:${chat.connectionId}:${tableId}:read`))) {
            throw new ForbiddenError('Only someone who works the desk’s tickets adds a chat to one.', 'TABLE_FORBIDDEN', { reason: 'ticket-read', table: tableId });
          }
          await assertDeskAgent(desk, actor.id);
          const rows = await rowLimitContextOf(meta, await app.rbac.resolve(request), chat.connectionId, desk.desk.view.model);
          // Adding lines writes the ticket: the person's update reach of it, which holds their read too.
          const reaches = async (id: string): Promise<boolean> => rows === null || rowLimitFor(rows, tableId, 'update') === null || (await fetchVisible(rows, desk.desk.db as never, desk.desk.tickets, { id }, 'update')) !== undefined;
          if (!(await reaches(request.body.ticketId))) throw new NotFoundError('No such ticket.');
          if (conversation.becameKey !== null) throw await linkedAlready(chat, conversation.id);
          // …and of the ticket the lines land on, the one a merge kept.
          const done = await tickets.add(chat, conversation, desk, request.body.ticketId, actor.id, reaches).catch((error: unknown) => deskRefusal(chat, conversation, error));
          const added = await store.add(chat, conversation.id, { kind: 'system', body: SYSTEM_LINES['added']!, event: 'added', authorId: actor.id }, {}, { at: now() });
          await audit(request, chat, 'chat.add', conversation.id, { app: desk.app, table: done.became.table, key: done.ticketId, lines: done.lines });
          return { data: { ticket: { connectionId: chat.connectionId, tableId, ticketId: done.ticketId, code: done.code, lines: done.lines }, conversation: await staff.view(added?.conversation ?? conversation) } };
        },
      );

      app.get(
        '/chat/:addOn/conversations/:id/link',
        {
          preHandler: [app.requireAuth],
          schema: {
            tags,
            summary: 'The ticket a website chat is linked to',
            description:
              'The ticket the chat was made into or added to, as it stands now: followed through a merge to the one that survived (naming the one the chat named), gone, or one the person may not read. Whether its address was confirmed: until it is, the chat\'s replies are not mailed. Null when the chat is linked to no ticket.',
            params: conversationParams,
            querystring: query,
            response: { 200: chatLinkReply },
          },
        },
        async (request) => {
          const chat = await chatOf(request.params.addOn, request.query.install);
          const conversation = await conversationFor(request, chat, request.params.id, 'read');
          const found = await tickets.link(chat, conversation);
          if (found === null) return { data: { link: null } };
          const tableId = found.desk.tickets.id;
          if (!(await request.can(`table:${chat.connectionId}:${tableId}:read`))) return { data: { link: { state: 'no-access' as const } } };
          if (found.ticket.state === 'gone') return { data: { link: { state: 'gone' as const } } };
          const rows = await rowLimitContextOf(meta, await app.rbac.resolve(request), chat.connectionId, found.desk.view.model);
          if (rows !== null && rowLimitFor(rows, tableId, 'read') !== null && (await fetchVisible(rows, found.desk.db as never, found.desk.tickets, { id: found.ticket.ticketId }, 'read')) === undefined) {
            return { data: { link: { state: 'no-access' as const } } };
          }
          const { state: _here, ...ticket } = found.ticket;
          return { data: { link: { state: 'here' as const, connectionId: chat.connectionId, tableId, ...ticket } } };
        },
      );

      app.get(
        '/chat/:addOn/tickets',
        {
          preHandler: [app.requireAuth],
          schema: {
            tags,
            summary: 'Find an open ticket to add a website chat to',
            description:
              'The open tickets of the desk named (else the one the chat goes to) that match what the person typed, by code, subject, name or address, within the tickets they reach; at most 20, newest first. A personal column is searched and shown only to someone who reads it. Nothing the chat holds seeds the search: under two characters, nothing is found. With `conversation`, each says whether its address is the one the visitor typed.',
            params,
            querystring: chatTicketsQuery.extend({ conversation: z.string().regex(/^\d{1,20}$/).optional() }),
            response: { 200: chatTicketsReply },
          },
        },
        async (request) => {
          const chat = await chatOf(request.params.addOn, request.query.install);
          const desk = await deskFor(chat, request.query.app);
          const target = desk.desk;
          const tableId = target.tickets.id;
          if (!(await request.can(`table:${chat.connectionId}:${tableId}:read`))) {
            throw new ForbiddenError('Only someone who works the desk’s tickets adds a chat to one.', 'TABLE_FORBIDDEN', { reason: 'ticket-read', table: tableId });
          }
          let chatEmail: string | null = null;
          if (request.query.conversation !== undefined) {
            const conversation = await conversationFor(request, chat, request.query.conversation, 'read');
            if (await personalOf(request, chat.connectionId, chat.conversations.table, ['email'])) chatEmail = conversation.email;
          }
          const rows = await rowLimitContextOf(meta, await app.rbac.resolve(request), chat.connectionId, target.view.model);
          const messages = target.view.table(target.rule.tables.messages);
          const candidates = await searchChatTickets(target, {
            query: request.query.q ?? '',
            personal: await canReadPii(request, chat.connectionId, tableId),
            bodies: (await request.can(`table:${chat.connectionId}:${messages.id}:read`)) && (await personalOf(request, chat.connectionId, messages, ['body'])),
            chatEmail,
            refine: rowRefinement(rows, target.db as never, target.tickets, 'read') as never,
          });
          return { data: { candidates } };
        },
      );
    }

    app.post(
      '/chat/:addOn/conversations/:id/hand',
      {
        preHandler: [app.requireAuth],
        config: write,
        schema: {
          tags,
          summary: 'Hand a website chat to a colleague',
          description:
            'The chat is the colleague\'s to answer now, with a line staff alone read naming who handed it and to whom, and the colleague is told. Only to someone who may answer the chat\'s conversations and reaches this one; 409 otherwise.',
          params: conversationParams,
          querystring: query,
          body: chatHandBody,
          response: { 200: chatConversationReply },
        },
      },
      async (request) => {
        const chat = await chatOf(request.params.addOn, request.query.install);
        const actor = actorOf(request);
        const conversation = await conversationFor(request, chat, request.params.id, 'update');
        const colleagues = new Set(await chatAnswerers(meta, chat, conversation.id));
        const handed = await staff.hand(chat, conversation, actor, request.body.to, async (userId) => colleagues.has(userId));
        if (!handed.ok) conflict(handed);
        await deps.handed?.(chat, conversation.id, request.body.to, actor.name ?? '').catch((error: unknown) => request.log.warn({ err: error }, 'a handed chat could not be told'));
        await audit(request, chat, 'chat.hand', conversation.id, { to: request.body.to });
        return { data: handed.value };
      },
    );

    app.get(
      '/chat/:addOn/conversations/:id/people',
      {
        preHandler: [app.requireAuth],
        schema: {
          tags,
          summary: 'The colleagues who may answer a website chat',
          description: 'Everyone, but the person asking, who may answer the chat\'s conversations and reaches this one, by name: what "Hand over" offers. Nobody is chosen and nobody\'s load is counted.',
          params: conversationParams,
          querystring: query,
          response: { 200: chatPeopleReply },
        },
      },
      async (request) => {
        const chat = await chatOf(request.params.addOn, request.query.install);
        const actor = actorOf(request);
        const conversation = await conversationFor(request, chat, request.params.id, 'update');
        const people = [];
        for (const id of await chatAnswerers(meta, chat, conversation.id)) {
          if (id === actor.id) continue;
          const one = await staff.person(id);
          if (one !== null) people.push(one);
        }
        return { data: { people: people.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)) } };
      },
    );

    if (deps.presence !== undefined) {
      const presence = deps.presence;

      /** The switch and who is there, as both available routes answer it. */
      const availableOf = async (chat: LiveChat, me: string): Promise<z.infer<typeof chatAvailableReply>['data']> => {
        const at = now();
        const people = [];
        let someone = false;
        for (const one of await presence.people(chat, at)) {
          if (!one.answers) continue;
          someone ||= one.here;
          const named = await staff.person(one.userId);
          if (named !== null) people.push({ ...named, here: one.here });
        }
        return {
          mine: await presence.mine(chat, me, at),
          people: people.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
          someone,
          needsSomeone: chat.settings.needsSomeone,
        };
      };

      app.get(
        '/chat/:addOn/available',
        {
          preHandler: [app.requireAuth],
          schema: {
            tags,
            summary: 'Who is there to answer a website chat',
            description:
              'The person\'s own "Available" switch, the colleagues whose switch is on and who may answer the chat (each with whether a dashboard page of theirs is open, or they made a request, in the last 10 minutes), whether anyone is there, and whether the chat shows it to visitors (`needs_someone`). For someone who may read the chat\'s conversations.',
            params,
            querystring: query,
            response: { 200: chatAvailableReply },
          },
        },
        async (request) => {
          const chat = await chatOf(request.params.addOn, request.query.install);
          const actor = actorOf(request);
          if (!(await request.can(`table:${chat.connectionId}:${chat.conversations.table.id}:read`))) {
            throw new ForbiddenError('Only someone who may read the chat’s conversations reads this.', 'TABLE_FORBIDDEN', { reason: 'chat-read' });
          }
          return { data: await availableOf(chat, actor.id) };
        },
      );

      app.post(
        '/chat/:addOn/available',
        {
          preHandler: [app.requireAuth],
          config: write,
          schema: {
            tags,
            summary: 'Switch "Available" for a website chat',
            description:
              'The person\'s own switch, on or off. While it is on and a dashboard page of theirs is open (or they made a request in the last 10 minutes), the chat counts them as there to answer. Only for someone who may answer the chat\'s conversations; nobody switches a colleague.',
            params,
            querystring: query,
            body: chatAvailableBody,
            response: { 200: chatAvailableReply },
          },
        },
        async (request) => {
          const chat = await chatOf(request.params.addOn, request.query.install);
          const actor = actorOf(request);
          if (!(await request.can(`table:${chat.connectionId}:${chat.conversations.table.id}:update`))) {
            throw new ForbiddenError('Only someone who may answer the chat’s conversations does this.', 'TABLE_FORBIDDEN', { reason: 'chat-update' });
          }
          await presence.set(chat, actor.id, request.body.available, now());
          await audit(request, chat, 'chat.available', null, { available: request.body.available });
          return { data: await availableOf(chat, actor.id) };
        },
      );
    }

    app.get(
      '/chat/:addOn/inbox',
      {
        preHandler: [app.requireAuth],
        schema: {
          tags,
          summary: 'A page of a website chat\'s inbox',
          description:
            'The conversations a filter shows, in its order (waiting: oldest waiting first; mine and all: newest first), a page at a time, within the rows the person\'s role reaches, and how many each filter holds. A search matches the name and address only for someone who reads them, and the messages\' words only for someone who reads those. The keys only: the page reads the rows as every read is made.',
          params,
          querystring: chatInboxQuery,
          response: { 200: chatInboxReply },
        },
      },
      async (request) => {
        const chat = await chatOf(request.params.addOn, request.query.install);
        const actor = actorOf(request);
        const table = chat.conversations.table;
        if (!(await request.can(`table:${chat.connectionId}:${table.id}:read`))) {
          throw new ForbiddenError('Only someone who may read the chat’s conversations reads this.', 'TABLE_FORBIDDEN', { reason: 'chat-read' });
        }
        const messages = chat.messages.table;
        const masked = (one: typeof table, columns: readonly string[]) => columns.some((column) => one.columns.get(column)?.masked === true);
        const rows = await rowLimitContextOf(meta, await app.rbac.resolve(request), chat.connectionId, chat.view.model);
        const page = await readChatInbox(chat, {
          filter: request.query.filter ?? 'all',
          query: request.query.q ?? '',
          me: actor.id,
          personal: !masked(table, ['name', 'email']) || (await canReadPii(request, chat.connectionId, table.id)),
          bodies: (await request.can(`table:${chat.connectionId}:${messages.id}:read`)) && (!masked(messages, ['body']) || (await canReadPii(request, chat.connectionId, messages.id))),
          refine: rowRefinement(rows, chat.db as never, table, 'read') as never,
          page: request.query.page ?? 1,
          pageSize: request.query.pageSize ?? 50,
        });
        return { data: page };
      },
    );

    app.get(
      '/chat/:addOn/holidays',
      {
        preHandler: [app.requireAuth],
        schema: {
          tags,
          summary: 'The holiday sets a website chat may close on',
          description:
            'Whether Holiday calendars is on the chat\'s database, the sets of public holidays it holds (a country, or a country\'s region), each with its next day, and the set the chat\'s hours close on now (off by default). For someone who may read the chat\'s settings.',
          params,
          querystring: query,
          response: { 200: chatHolidaysReply },
        },
      },
      async (request) => {
        const chat = await chatOf(request.params.addOn, request.query.install);
        if (!(await request.can(`table:${chat.connectionId}:${chat.settingsTable.table.id}:read`))) {
          throw new ForbiddenError('Only someone who may read the chat’s settings reads this.', 'TABLE_FORBIDDEN', { reason: 'chat-settings-read' });
        }
        const table = holidaysTable(await deps.installs(), chat.view, chat.connectionId);
        return { data: { installed: table !== null, sets: await holidaySetsOf(chat.db, table, now()), chosen: chat.settings.holidays } };
      },
    );

    app.post(
      '/chat/:addOn/conversations/:id/draft',
      {
        preHandler: [app.requireAuth],
        config: write,
        schema: {
          tags,
          summary: 'Draft a reply in a website chat with Milo',
          description:
            'One call to the AI service the chat\'s first line names, on the person\'s own daily Milo allowance, with the conversation and the active answers only: no tools, no rows. It answers a draft to read and change; it never sends. While the chat\'s Milo drafting is on, for someone who may use Milo.',
          params: conversationParams,
          querystring: query,
          body: emptyBody,
          response: { 200: chatDraftReply },
        },
      },
      async (request) => {
        const chat = await chatOf(request.params.addOn, request.query.install);
        const actor = actorOf(request);
        if (!(await request.can('system:assistant:use'))) throw new ForbiddenError('Only someone who may use Milo drafts with it.', 'FORBIDDEN', { reason: 'assistant-use' });
        const conversation = await conversationFor(request, chat, request.params.id, 'update');
        const at = now();
        const defaultLanguage = chatLanguageOf(await settingsRepo(meta).get('locale.default'));
        const drafted = await draftChatReply({
          meta,
          ai: deps.ai,
          miloDrafts: chat.settings.miloDrafts,
          userId: actor.id,
          business: (await strangerBusiness(meta)).business.name,
          language: conversation.language,
          defaultLanguage,
          answers: await readAnswers(chat),
          messages: await store.since(chat, conversation.id, '0', 1000),
          at,
          warn: (fields, message) => request.log.warn(fields, message),
        });
        if (!drafted.ok) {
          if (drafted.refused === 'allowance') throw new AppError(429, 'RATE_LIMITED', 'Your Milo allowance for today is used.', { reason: 'allowance', resetsAt: new Date(drafted.resetsAt).toISOString() });
          if (drafted.refused === 'failed') throw new AppError(502, 'CHAT_DRAFT_FAILED', 'Milo could not write a draft. Try again.', { reason: 'failed' });
          throw new ConflictError(drafted.refused === 'off' ? 'Milo drafting is off for this chat.' : 'No AI service can be used here.', 'CONFLICT', { reason: drafted.refused });
        }
        await app.rbac.audit(request, { category: 'llm', action: 'chat.ai.draft', connectionId: chat.connectionId, changes: { after: { addOn: chat.addOn, installId: chat.installId, conversation: conversation.id, tokens: drafted.tokens } } });
        return { data: { draft: drafted.draft, tokens: drafted.tokens } };
      },
    );

    const reach = deps.reach;
    if (reach !== undefined) {
      app.get(
        '/chat/:addOn/status',
        {
          preHandler: [app.requireAuth],
          schema: {
            tags,
            summary: 'What a website chat\'s settings page shows',
            description:
              'Whether strangers can reach the chat, whether the privacy notice is set, the public address, the listed websites, whether mail goes (and why not), the roles a chat may tell, the chat\'s languages and the default one, the business\'s name and the time zone of the hours. For someone who may read the chat\'s settings.',
            params,
            querystring: query,
            response: { 200: chatStatusReply },
          },
        },
        async (request) => {
          const chat = await chatOf(request.params.addOn, request.query.install);
          if (!(await request.can(`table:${chat.connectionId}:${chat.settingsTable.table.id}:read`))) {
            throw new ForbiddenError('Only someone who may read the chat’s settings reads this.', 'TABLE_FORBIDDEN', { reason: 'chat-settings-read' });
          }
          const [status, defaultLanguage, timeZone] = await Promise.all([readDoorStatus(meta, deps.secret, reach, request), settingsRepo(meta).get('locale.default'), chatZoneOf(meta, chat)]);
          const offered = await offeredLanguages(meta);
          const language = chatLanguageOf(defaultLanguage, offered);
          return {
            data: {
              ...status,
              languages: chatLanguages(chat.settings, language, offered),
              defaultLanguage: language,
              businessName: await businessName(meta, { origin: status.publicOrigin }),
              timeZone,
              ...(deps.identity === undefined ? {} : { identity: await identityStatus(meta, chat, status.publicOrigin, deps.identity, now()) }),
            },
          };
        },
      );
    }

    app.get(
      '/chat/:addOn/pause',
      {
        preHandler: [app.requireAuth],
        schema: { tags, summary: 'Whether new website chats are paused', description: 'Until when the breaker holds new chats back (null: they are open). For someone who may read the chat\'s settings.', params, querystring: query, response: { 200: chatPauseReply } },
      },
      async (request) => {
        const chat = await chatOf(request.params.addOn, request.query.install);
        if (!(await request.can(`table:${chat.connectionId}:${chat.settingsTable.table.id}:read`))) {
          throw new ForbiddenError('Only someone who may read the chat’s settings reads this.', 'TABLE_FORBIDDEN', { reason: 'chat-settings-read' });
        }
        const until = await deps.caps.pausedUntil(chat.addOn, now());
        return { data: { pausedUntil: until === null ? null : new Date(until).toISOString() } };
      },
    );

    app.post(
      '/chat/:addOn/resume',
      {
        preHandler: [app.requireAuth],
        config: write,
        schema: {
          tags,
          summary: 'Resume new website chats',
          description: 'New visitors may start chats again before the breaker\'s pause is over. For someone who may change the chat\'s settings. `resumed` is false when nothing was paused.',
          params,
          querystring: query,
          body: emptyBody,
          response: { 200: chatResumeReply },
        },
      },
      async (request) => {
        const chat = await chatOf(request.params.addOn, request.query.install);
        if (!(await request.can(`table:${chat.connectionId}:${chat.settingsTable.table.id}:update`))) {
          throw new ForbiddenError('Only someone who may change the chat’s settings resumes it.', 'TABLE_FORBIDDEN', { reason: 'chat-settings-update' });
        }
        const resumed = await deps.caps.resume(chat.addOn, now());
        await audit(request, chat, 'chat.resume', null, { resumed });
        return { data: { resumed } };
      },
    );
  };
}

