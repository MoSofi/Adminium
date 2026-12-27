// SPDX-License-Identifier: MIT
/**
 * THE PUBLISH SEAL OF A LANDING PAGES ADD-ON'S PAGES.
 *
 * The add-on writes its own tables through the kit, as the forms add-on does,
 * and publishing a page is a write of its row: its state goes `live`, and its
 * `published` copy is written. The engine's write service seals that write
 * (whatever door it came through: a save, a bulk change, a file brought in, a
 * rule's step, an API key):
 *
 *  - A write that sets the state to `live`, writes `published` or
 *    `published_at`, or changes the slug of a live page, leaves a row whose
 *    `published` copy parses whole as a page document
 *    (`@adminium/add-on-contracts/landing`), carries none of the assistant's
 *    marks, and whose slug keeps the landing slug rule and names no other
 *    page of the table. Else it is refused (422) with `landing-unparsable`,
 *    `landing-marked` or `landing-slug`.
 *  - `published_at` is the engine's: a client's value is dropped, and a write
 *    that changes `published` sets it to now.
 *  - The assistant never publishes: a write that came through its door (a
 *    proposal tried, or confirmed) may not name the state, the published copy
 *    or when it was published, whatever the person's own rights (403
 *    `landing-assistant`).
 *  - What the assistant writes into a draft is marked: every block it adds or
 *    changes (against the stored draft, by the block's id) carries
 *    `milo: true`, whichever of its doors it came through, so a person looks
 *    at each before the page can be published (a marked copy is refused
 *    above, and never served).
 *
 * Switching a page off (`state: 'off'`), or back to a draft, is always let
 * through: it publishes nothing. Pure but for the reads it is handed.
 *
 * The address is judged twice: here, before the write (a quick refusal), and
 * again inside the write's own transaction, the page read as it stands by
 * then. Every write that sets a slug or a state, of one page or of many, a
 * draft's too, holds one named lock of the pages table until it commits
 * ({@link landingAddressLockName}; the write service's `movesPages`), so a
 * publish and a rename at the same moment cannot leave two pages live at one
 * address.
 */
import { hasMiloMarks, isLandingSlug, parseLandingPage } from '@adminium/add-on-contracts/landing';
import { landingOf } from '@adminium/manifest';
import { childrenOf, type SiteDocument, type SiteElement, type SiteSection } from '@adminium/site';

import type { AddOnInstalls } from '../apps/table-ref.js';
import { ForbiddenError, ValidationFailedError } from '../errors.js';
import { claimsSiteFormat, landingFormatOf, landingSiteOf, readStoredPage, storedHasMarks, type LandingFormat } from './format.js';

type Row = Record<string, unknown>;

/** The columns of a page that publish it: the assistant writes none of them. */
export const LANDING_SEALED_COLUMNS = ['state', 'published', 'published_at'] as const;

/** Why a publish was refused, as `details.reason` says it. */
export type LandingSealReason = 'landing-unparsable' | 'landing-marked' | 'landing-slug' | 'landing-assistant';

/** Whether a table is the pages table of a landing pages add-on installed on this database. */
export function landingPagesTable(installs: AddOnInstalls, connectionId: string, tableId: string): boolean {
  for (const key of installs.keys?.(connectionId) ?? []) {
    const installed = installs.installed(connectionId, key);
    const block = installed === null ? null : landingOf(installed.manifest);
    if (block !== null && installs.tableOf(connectionId, key, block.pages) === tableId) return true;
  }
  return false;
}

/** The format the install that owns a landing pages table writes its pages in; 1 for a table that is none's. */
export function landingPagesFormat(installs: AddOnInstalls, connectionId: string, tableId: string): LandingFormat {
  for (const key of installs.keys?.(connectionId) ?? []) {
    const installed = installs.installed(connectionId, key);
    const block = installed === null ? null : landingOf(installed.manifest);
    if (installed !== null && block !== null && installs.tableOf(connectionId, key, block.pages) === tableId) return landingFormatOf(installed.manifest);
  }
  return 1;
}

export interface LandingSealInput {
  action: 'create' | 'update';
  /** The table, for a refusal's details. */
  table: string;
  /** What the write sends. */
  values: Row;
  /** The row as it stands; null for a create. Read only when the write publishes. */
  stored: () => Promise<Row | null>;
  /** The write came through the assistant's door. */
  assistant: boolean;
  /** `published_at`'s value now, as the column takes it. */
  now: () => unknown;
  /** Whether a row of the table other than this one (`own`, its stored row) holds the slug. */
  slugTaken: (slug: string, own: Row | null) => Promise<boolean>;
  /**
   * The format the table's install writes its pages in (default 1). At 2 a
   * version 1 draft or published copy is converted by rule as it is written
   * (an old editor, a file brought in, a rule, a restore keep sending v1), and
   * a published copy is held to the site format's landing profile.
   */
  format?: LandingFormat;
}

/** A JSON value as stored (an object, or its text on SQLite), written out with its keys in order, to tell a change. */
function canonical(value: unknown): string {
  let parsed = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      return `text:${value}`;
    }
  }
  const sorted = (one: unknown): unknown =>
    Array.isArray(one) ? one.map(sorted) : one !== null && typeof one === 'object' ? Object.fromEntries(Object.keys(one).sort().map((key) => [key, sorted((one as Row)[key])])) : one;
  return JSON.stringify(sorted(parsed ?? null));
}

const has = (values: Row, column: string): boolean => Object.prototype.hasOwnProperty.call(values, column);

/** A JSON value as stored or sent: an object, or its text (SQLite, a client that sends text); undefined when it is not JSON. */
function jsonValue(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

const isRecord = (value: unknown): value is Row => value !== null && typeof value === 'object' && !Array.isArray(value);

/** A block as compared for a change: its fields without the mark. */
function blockText(block: Row): string {
  const { milo: _mark, ...rest } = block;
  return canonical(rest);
}

/**
 * The assistant's draft, each block it adds or changes marked `milo: true`
 * (a block is the same one when its id is, and unchanged when its fields
 * are). Sent back as it came: text stays text. A draft that is no page
 * document's shape (no `blocks` list) is left as it is: the seal refuses to
 * publish it anyway, and the door never serves a draft.
 */
export function markedDraft(sent: unknown, stored: unknown): unknown {
  const draft = jsonValue(sent);
  if (!isRecord(draft) || !Array.isArray(draft['blocks'])) return sent;
  const before = jsonValue(stored);
  const kept = new Map<string, { text: string; marked: boolean }>();
  if (isRecord(before) && Array.isArray(before['blocks'])) {
    for (const block of before['blocks']) if (isRecord(block) && typeof block['id'] === 'string') kept.set(block['id'], { text: blockText(block), marked: block['milo'] === true });
  }
  const blocks = draft['blocks'].map((block: unknown) => {
    if (!isRecord(block)) return block;
    const was = typeof block['id'] === 'string' ? kept.get(block['id']) : undefined;
    // Unchanged and never marked: as it was. A mark the stored block carries is never taken off by the assistant.
    return was !== undefined && was.text === blockText(block) && !was.marked ? block : { ...block, milo: true };
  });
  const out = { ...draft, blocks };
  return typeof sent === 'string' ? JSON.stringify(out) : out;
}

/** Every word a section names, in every language: a change of its text is a change of the section. */
function sectionWords(section: SiteSection, words: SiteDocument['words']): string {
  const keys = new Set<string>();
  const walk = (value: unknown): void => {
    if (typeof value === 'string') keys.add(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (isRecord(value)) Object.values(value).forEach(walk);
  };
  walk(section);
  const out: Record<string, Record<string, unknown>> = {};
  for (const [language, entries] of Object.entries(words ?? {})) {
    for (const key of keys) if (isRecord(entries) && entries[key] !== undefined) (out[language] ??= {})[key] = entries[key];
  }
  return canonical(out);
}

/** A section as compared for a change: its nodes without any mark, and the words they name. */
function sectionText(section: SiteSection, words: SiteDocument['words']): string {
  const bare = (node: SiteElement | SiteSection): unknown => {
    const { ai: _ai, ...rest } = node as SiteElement & { ai?: true };
    const children = childrenOf(rest as SiteElement);
    return children === null ? rest : { ...rest, children: children.map(bare) };
  };
  return `${canonical(bare(section))}|${sectionWords(section, words)}`;
}

/**
 * The assistant's draft in the site format, each section it adds or changes
 * marked `ai: true` (a section is the same one when its id is, and changed
 * when any node under it, or any word they name, is), against the stored
 * draft. A mark already there is never taken off.
 */
export function markedSiteDraft(draft: SiteDocument, stored: unknown): SiteDocument {
  const before = readStoredPage(stored);
  const kept = new Map<string, { text: string; marked: boolean }>();
  if (before?.format === 2) for (const page of before.site.pages) for (const one of page.sections) kept.set(one.id, { text: sectionText(one, before.site.words), marked: one.ai === true });
  return {
    ...draft,
    pages: draft.pages.map((page) => ({
      ...page,
      sections: page.sections.map((one) => {
        const was = kept.get(one.id);
        return was !== undefined && was.text === sectionText(one, draft.words) && !was.marked ? one : { ...one, ai: true as const };
      }),
    })),
  };
}

/**
 * A draft or published copy written to a format 2 install: a version 1 page
 * converted by rule (its marks carried onto its sections), in the column's
 * own encoding (text stays text); anything else as it came.
 */
function toSiteFormat(value: unknown, language: string): unknown {
  if (claimsSiteFormat(value)) return value;
  const v1 = parseLandingPage(value);
  if (!v1.ok) return value;
  const site = landingSiteOf(v1.page, language);
  return typeof value === 'string' ? JSON.stringify(site) : site;
}

function refused(reason: Exclude<LandingSealReason, 'landing-assistant'>, column: string, message: string, table: string): never {
  throw new ValidationFailedError(message, { reason, table, fields: { [column]: { code: reason } } });
}

/** The refusal of an address no page may have. */
function slugRefusal(table: string): never {
  refused('landing-slug', 'slug', 'This page cannot be published at that address: use lower-case letters, digits and dashes, and not a word the addresses use.', table);
}

/** The refusal of an address another page of the table holds. */
export function slugTakenRefusal(table: string): never {
  refused('landing-slug', 'slug', 'Another page already has this address.', table);
}

/** The name of the lock a write that can move a live page's address is made under: one per database and table of pages. */
export function landingAddressLockName(connectionId: string, table: string): string {
  return `landing-slug|${connectionId}|${table}`;
}

/** Whether a write says where a page stands, or whether it is live. */
export const movesAddress = (values: Row): boolean => has(values, 'slug') || has(values, 'state');

/** The address a page is live at once `values` are written over `stored`, null when it is not live; one no page may have is refused. */
export function liveAddressOf(table: string, values: Row, stored: Row | null): string | null {
  const after: Row = { ...(stored ?? {}), ...values };
  if (after['state'] !== 'live') return null;
  if (!isLandingSlug(after['slug'])) slugRefusal(table);
  return after['slug'] as string;
}

/** The values a write of a page may make, sealed: `published_at` set by the engine, or a refusal. */
export async function sealLandingWrite(input: LandingSealInput): Promise<Row> {
  if ((input.format ?? 1) === 2) return sealSiteWrite(input);
  const { values, table } = input;
  if (input.assistant) {
    const named = LANDING_SEALED_COLUMNS.find((column) => has(values, column));
    if (named !== undefined) {
      throw new ForbiddenError('Milo can write a page’s draft, never publish it or change whether it is live.', 'TABLE_FORBIDDEN', { table, reason: 'landing-assistant', column: named });
    }
    if (!has(values, 'draft')) return values;
    const stored = input.action === 'create' ? null : await input.stored();
    return { ...values, draft: markedDraft(values['draft'], stored?.['draft']) };
  }
  const out: Row = { ...values };
  // When it was published is the engine's to say.
  delete out['published_at'];
  const writesPublished = has(values, 'published');
  const goesLive = values['state'] === 'live';
  if (!goesLive && !writesPublished && !has(values, 'published_at') && !has(values, 'slug')) return out;

  const stored = input.action === 'create' ? null : await input.stored();
  const after: Row = { ...(stored ?? {}), ...out };
  // A slug changed on a page that stays a draft or off publishes nothing: it is judged when the page goes live.
  if (!goesLive && !writesPublished && !has(values, 'published_at') && after['state'] !== 'live') return out;

  const parsed = parseLandingPage(after['published']);
  if (!parsed.ok) refused('landing-unparsable', 'published', 'This page cannot be published: its published copy is not a page Adminium can draw.', table);
  if (hasMiloMarks(parsed.page)) refused('landing-marked', 'published', 'This page cannot be published while a section still carries Milo’s mark. Look at each one first.', table);
  const slug = after['slug'];
  if (!isLandingSlug(slug)) slugRefusal(table);
  if (await input.slugTaken(slug, stored)) slugTakenRefusal(table);

  if (writesPublished && (stored === null || canonical(stored['published']) !== canonical(values['published']))) out['published_at'] = input.now();
  return out;
}

/** The seal of a format 2 install's write: as {@link sealLandingWrite}, on the site format, converting version 1. */
async function sealSiteWrite(input: LandingSealInput): Promise<Row> {
  const { table } = input;
  let storedRow: Row | null | undefined;
  const stored = async (): Promise<Row | null> => (storedRow === undefined ? (storedRow = input.action === 'create' ? null : await input.stored()) : storedRow);
  const languageOf = async (): Promise<string> => {
    const own = input.values['language'] ?? (await stored())?.['language'];
    return typeof own === 'string' && own !== '' ? own : 'en';
  };
  // Version 1 keeps arriving (an open old editor, a file brought in, a rule, a restore): converted as it is written.
  const values: Row = { ...input.values };
  if (has(values, 'draft') && !claimsSiteFormat(values['draft'])) values['draft'] = toSiteFormat(values['draft'], await languageOf());
  if (has(values, 'published') && !claimsSiteFormat(values['published'])) values['published'] = toSiteFormat(values['published'], await languageOf());

  if (input.assistant) {
    const named = LANDING_SEALED_COLUMNS.find((column) => has(input.values, column));
    if (named !== undefined) {
      throw new ForbiddenError('Milo can write a page’s draft, never publish it or change whether it is live.', 'TABLE_FORBIDDEN', { table, reason: 'landing-assistant', column: named });
    }
    if (!has(values, 'draft')) return values;
    const draft = readStoredPage(values['draft']);
    if (draft?.format !== 2) return values;
    const marked = markedSiteDraft(draft.site, (await stored())?.['draft']);
    return { ...values, draft: typeof values['draft'] === 'string' ? JSON.stringify(marked) : marked };
  }
  const out: Row = { ...values };
  delete out['published_at'];
  const writesPublished = has(values, 'published');
  const goesLive = values['state'] === 'live';
  if (!goesLive && !writesPublished && !has(input.values, 'published_at') && !has(values, 'slug')) return out;

  const before = await stored();
  const after: Row = { ...(before ?? {}), ...out };
  if (!goesLive && !writesPublished && !has(input.values, 'published_at') && after['state'] !== 'live') return out;

  // Held to the site format's landing profile, strictly; a stored version 1 copy not yet moved is still read.
  const parsed = readStoredPage(after['published'], 'write');
  if (parsed === null) refused('landing-unparsable', 'published', 'This page cannot be published: its published copy is not a page Adminium can draw.', table);
  if (storedHasMarks(parsed)) refused('landing-marked', 'published', 'This page cannot be published while a section still carries Milo’s mark. Look at each one first.', table);
  const slug = after['slug'];
  if (!isLandingSlug(slug)) slugRefusal(table);
  if (await input.slugTaken(slug, before)) slugTakenRefusal(table);

  if (writesPublished && (before === null || canonical(before['published']) !== canonical(values['published']))) out['published_at'] = input.now();
  return out;
}
