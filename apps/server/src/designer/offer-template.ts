// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site template, offered before an app is built.
 *
 * A person who asks for "a website for my pizzeria" may be asking for a site
 * a template already is. So while a session's app is new and has no name yet,
 * and this server has sites, the model is shown the templates the list
 * publishes (`site/prompt.ts`'s `templatesSection`), and `offer_template` puts
 * one of them in front of the person on a card.
 *
 * It is the published app offer's twin (`offer-app.ts`), and one of the two:
 * a session is offered one thing, an app or a template, never both. The model
 * names a KEY and nothing else: the name, the version, the author and the line
 * are the server's, from the list. A yes builds nothing here and writes
 * nothing: the page leaves this session, which made no app, and starts a
 * remix of the template, whose own Remix card says what it will do before
 * anything is written (`templates/remix.ts`).
 */
import { sitesEnabled } from '../sites/document.js';
import { OFFER_APP } from './offer-app.js';
import type { TemplateLine } from './site/prompt.js';
import type { DesignerSession } from './session-store.js';
import type { DesignerTool, ToolOutcome } from './tool-types.js';
import { plainWords } from './untrusted.js';

/** A template the list publishes, as it is offered: a line the model reads, and what the card says of it. */
export interface OfferedTemplate extends TemplateLine {
  version: string;
  author: string;
  /** It came with this build: the templates list could not be read. */
  bundled?: true;
}

export const OFFER_TEMPLATE = 'offer_template';

/** The model's word for when to offer a template, said with the templates while the tool is on offer. */
export const OFFER_TEMPLATE_LINE =
  'When the person asked only for a website and ONE of these templates is the kind of site they asked for, call offer_template with its key, alone in its reply, and write nothing until it is answered: the server shows them the template, and they remix it or say to build their own. A session is offered one thing: offer_app or offer_template, never both, and once.';

export interface OfferTemplateDeps {
  /** The templates the list publishes now; empty when there are none. */
  listTemplates: () => Promise<OfferedTemplate[]>;
  /** Whether the session's app is still new and unnamed: an app that is begun is not swapped for a site. */
  needsName: (session: DesignerSession) => boolean;
  /** Whether the session already holds an offer that was answered, of an app or of a template: one offer a session. */
  offered: (sessionId: string) => boolean;
}

const refused = (content: string, label: string, miss = false): ToolOutcome => ({ content, label, isError: true, ...(miss ? { miss: true } : {}), facts: { outcome: 'refused' } });

/** Whether a transcript holds an answered offer, of either kind. */
export function offerAnswered(blocks: readonly { type: string; id?: string; name?: string; callId?: string; isError?: boolean }[]): boolean {
  const calls = new Set(blocks.flatMap((block) => (block.type === 'tool_call' && (block.name === OFFER_APP || block.name === OFFER_TEMPLATE) && block.id !== undefined ? [block.id] : [])));
  return blocks.some((block) => block.type === 'tool_result' && block.callId !== undefined && calls.has(block.callId) && block.isError !== true);
}

export function offerTemplateTool(deps: OfferTemplateDeps): DesignerTool {
  return {
    name: OFFER_TEMPLATE,
    description:
      'Offer the person a site template that is already the kind of website they asked for, by its key as "Site templates" lists it. Only before the app is named, alone in its reply, once, and never with offer_app. The server shows them the template by its own name and words; they remix it, or say to build their own.',
    inputSchema: { type: 'object', properties: { key: { type: 'string', description: 'The template’s key, e.g. template-pizzeria' } }, required: ['key'], additionalProperties: false },
    running: () => 'Looking at the site templates',
    run: async (input, ctx) => {
      const key = typeof input['key'] === 'string' ? input['key'].trim() : '';
      if (deps.offered(ctx.session.id)) return refused('This session already offered something, and the person answered. Do not offer again: go by what they said then.', 'Already answered');
      if (!deps.needsName(ctx.session)) return refused('This app is already begun, so no site is offered in its place. Go on with what the person asked for.', 'The app is already begun');
      if (!sitesEnabled()) return refused('This server makes no sites, so no template is offered. Build what the person asked for.', 'No template offered');
      const template = /^[a-z][a-z0-9-]{0,79}$/.test(key) ? (await deps.listTemplates()).find((candidate) => candidate.key === key) : undefined;
      if (template === undefined) return refused(`"${key.slice(0, 80)}" is not a template the list publishes. Offer only a key "Site templates" lists; when none fits, build what the person asked for.`, 'No such template', true);
      const name = plainWords(template.name, 80) || template.key;
      const answer = await ctx.ask({ type: 'template', key: template.key, version: template.version, name, author: plainWords(template.author, 80) || 'its author', line: plainWords(template.line, 160) });
      const accept = answer.type === 'template' && answer.accept;
      if (!accept) {
        return { content: `The person said no to the template ${name}: they want their own. Build what they asked for from the start, beginning with name_app, and do not offer a template or an app again.`, label: `Building your own, not ${name}`, subject: name, facts: { outcome: 'declined' } };
      }
      return {
        content: [
          `The person chose to remix the template ${name}. The page leaves this session for a site session of its own, where they see what the template does and say yes before anything is written: nothing is built here.`,
          'Call no other tool: no name_app, no file. End this turn with one plain sentence: that the template opens as their own site, to change as they like.',
        ].join('\n'),
        label: `You chose ${name}`,
        subject: name,
        facts: { outcome: 'added' },
      };
    },
  };
}
