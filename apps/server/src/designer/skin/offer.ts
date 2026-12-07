// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SKINS OFFERED BEFORE ONE IS MADE (plan 86 S7, the owner's addition of
 * 2026-12-06): a new look costs time and tokens, and a skin that already fits
 * may be what the person wants.
 *
 * `offer_skin` puts the skins that fit an app on a card: those installed on
 * this server, and the catalog's (the list this server last read from
 * adminium.dev) whose contract fits what the app serves here. Every word on
 * the card is the server's; the model asks with no key. The card installs
 * nothing: "Use it" takes the person to Studio › Add-ons › Skins, where a
 * skin is installed and used as any is; "Start from this one" opens a skin
 * session copying an installed one (S2); "Make a new one" goes on. One offer
 * a session, by its transcript.
 *
 * A "Start with an app" copy has a key of its own; its origin is recorded
 * (Q15 B), so the skins of the app it was copied from are offered while the
 * copy still serves a contract they fit.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { fitProblem, KIT_VERSION, type SkinContract } from '@adminium/skin-kit';

import { pickLocalized } from '../../add-ons/catalog.js';
import type { SkinsCatalog } from '../../skins/catalog.js';
import type { DesignerSession } from '../session-store.js';
import type { Actor, DesignerTool, ToolOutcome } from '../tool-types.js';
import { plainWords } from '../untrusted.js';
import type { SkinSources } from './sources.js';

export const OFFER_SKIN = 'offer_skin';
/** The most skins on one card. */
export const SKINS_OFFERED_MAX = 6;

/** A skin on the card: every word the server's. */
export interface OfferedSkin {
  key: string;
  version: string;
  name: string;
  author: string;
  /** Installed here (can be previewed and started from), or the catalog's (installed from Studio first). */
  source: 'installed' | 'catalog';
  line?: string;
  own?: true;
}

/** Where the Designer keeps the app each "Start with an app" copy came from (Q15 B). */
const ORIGINS_FILE = join('.adminium', 'designer', 'origins.json');

export function readOrigins(root: string): Record<string, { app: string; version: string }> {
  try {
    const parsed = JSON.parse(readFileSync(join(root, ORIGINS_FILE), 'utf8')) as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(parsed).flatMap(([key, value]) => {
        const one = value as { app?: unknown; version?: unknown } | null;
        return typeof one?.app === 'string' && typeof one.version === 'string' ? [[key, { app: one.app, version: one.version }]] : [];
      }),
    );
  } catch {
    return {};
  }
}

/** Record where a copy came from. The copy stands if this fails: only the offer of its source's skins is lost. */
export function keepOrigin(root: string, key: string, origin: { app: string; version: string }): void {
  const file = join(root, ORIGINS_FILE);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify({ ...readOrigins(root), [key]: origin }, null, 2)}\n`);
}

export interface SkinOfferDeps {
  root: string;
  sources: SkinSources | undefined;
  /** The skins list this server last read, or null. */
  catalog: () => Promise<SkinsCatalog | null>;
  contractOf: (appKey: string) => Promise<SkinContract | null>;
  /** Whether the session already holds an answered offer. */
  offered: (sessionId: string) => boolean;
  /** Whether this person may install a skin here (`manifests.manage`). */
  allowed: (by: Actor) => Promise<boolean>;
}

/** The app whose skins a session is offered: a skin session's, the app itself, or a copy's origin. */
export function skinAppOf(root: string, session: DesignerSession): { app: string; served: string } {
  if (session.kind === 'skin' && session.skin !== undefined) return { app: session.skin.app, served: session.skin.app };
  return { app: readOrigins(root)[session.appKey]?.app ?? session.appKey, served: session.appKey };
}

/** The skins that fit, installed first, then the catalog's; empty when the app serves no contract here. */
export async function skinsThatFit(deps: Pick<SkinOfferDeps, 'sources' | 'catalog' | 'contractOf'>, app: string, served: string): Promise<OfferedSkin[]> {
  const contract = await deps.contractOf(served).catch(() => null);
  if (contract === null) return [];
  const fits = (skinContract: string): boolean => fitProblem("the skin's contract", contract.contract, skinContract) === null && fitProblem('the kit', KIT_VERSION, contract.kit) === null;
  const out: OfferedSkin[] = [];
  const seen = new Set<string>();
  for (const one of (await deps.sources?.installed(app).catch(() => [])) ?? []) {
    if (!fits(one.contract) || seen.has(one.key)) continue;
    seen.add(one.key);
    out.push({ key: one.key, version: one.version, name: plainWords(one.name, 60), author: plainWords(one.author, 80), source: 'installed', ...(one.own ? { own: true as const } : {}) });
  }
  for (const entry of (await deps.catalog().catch(() => null))?.skins ?? []) {
    if (entry.app.key !== app || seen.has(entry.key) || !fits(entry.app.contract)) continue;
    seen.add(entry.key);
    const line = plainWords(pickLocalized(entry.tagline, 'en-US') ?? '', 140);
    out.push({ key: entry.key, version: entry.version, name: plainWords(pickLocalized(entry.name, 'en-US') ?? entry.key, 60), author: plainWords(entry.author.name, 80), source: 'catalog', ...(line === '' ? {} : { line }) });
  }
  return out.slice(0, SKINS_OFFERED_MAX);
}

/** What a model is told when it holds `offer_skin`. */
export const OFFER_SKIN_LINE =
  'Skins that already fit this shop may be what the person wants. When they ask for a new look, a theme or a skin (and, in a skin session, before you change the blank), call offer_skin first, alone in its reply, once: the server shows them the skins that fit, and they take one or say to make a new one.';

const refused = (content: string, label: string): ToolOutcome => ({ content, label, isError: true, facts: { outcome: 'refused' } });

export function offerSkinTool(deps: SkinOfferDeps): DesignerTool {
  return {
    name: OFFER_SKIN,
    description: 'Show the person the skins that already fit this shop (installed here, and the catalog’s), before making a new look. Alone in its reply, once a session. The server words the card; they take one, or say to make a new one.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    running: () => 'Looking for skins that fit',
    run: async (_input, ctx) => {
      if (deps.offered(ctx.session.id)) return refused('Skins were already offered in this session, and the person answered. Do not offer them again: go by what they said then.', 'Already answered');
      const { app, served } = skinAppOf(deps.root, ctx.session);
      const skins = await skinsThatFit(deps, app, served);
      if (skins.length === 0) return { content: 'No skin fits this shop yet: make the new look.', label: 'No skins fit yet', facts: { count: 0 } };
      if (!(await deps.allowed(ctx.handle.by))) return { content: 'The person may not install skins on this server, so none is offered: make the new look.', label: 'No skins offered', facts: { outcome: 'refused' } };
      const answer = await ctx.ask({ type: 'skins', app, skins });
      const pick = answer.type === 'skins' ? answer.pick : null;
      const chosen = pick === null ? undefined : skins.find((skin) => skin.key === pick.key);
      if (pick === null || chosen === undefined) {
        return { content: 'The person wants a new look of their own: go on and make it, and do not offer skins again.', label: 'Making a new look', facts: { outcome: 'declined' } };
      }
      return {
        content:
          pick.action === 'start'
            ? `The person is starting a skin session from ${chosen.name}: it opens for them now. Call no other tool. End this turn with one plain sentence saying so.`
            : `The person chose ${chosen.name} by ${chosen.author}. Studio › Add-ons › Skins is open for them, where they install it and use it on their shop. Call no other tool. End this turn with one or two plain sentences: what they chose and where it is used.`,
        label: `You chose ${chosen.name}`,
        subject: chosen.name,
        facts: { outcome: 'added' },
      };
    },
  };
}
