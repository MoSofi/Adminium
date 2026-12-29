// SPDX-License-Identifier: MIT
/**
 * Walking a document's trees: every node with where it sits, a node by id,
 * the marks an assistant left, the pictures and links a document names.
 *
 * Pure.
 */
import type { SiteDocument, SiteElement, SiteLink, SiteNode, SitePicture, SiteSection } from './document.js';
import { isClickName } from './links.js';
import { PART_SPECS } from './parts.js';

/** Where a node sits: in a page's sections, or in the site's header or footer. */
export type NodeHome = { page: string } | { chrome: 'header' | 'footer' };

export interface NodePlace {
  node: SiteNode;
  /** The container it is a child of (null for a section). */
  parent: SiteNode | null;
  /** Its index among its siblings. */
  index: number;
  home: NodeHome;
  /** How deep it is: a section is 1. */
  depth: number;
}

/** The children of a node, when it has any (unknown kinds have none here). */
export function childrenOf(node: SiteNode): SiteElement[] | null {
  return 'children' in node && Array.isArray(node.children) ? node.children : null;
}

/** Every node of a document, in order: header, each page's sections, footer. */
export function* nodesOf(document: SiteDocument): Generator<NodePlace> {
  function* tree(node: SiteNode, parent: SiteNode | null, index: number, home: NodeHome, depth: number): Generator<NodePlace> {
    yield { node, parent, index, home, depth };
    const kids = childrenOf(node);
    if (kids !== null) for (let i = 0; i < kids.length; i += 1) yield* tree(kids[i]!, node, i, home, depth + 1);
  }
  if (document.header !== undefined) yield* tree(document.header, null, 0, { chrome: 'header' }, 1);
  for (const page of document.pages) for (let i = 0; i < page.sections.length; i += 1) yield* tree(page.sections[i]!, null, i, { page: page.id }, 1);
  if (document.footer !== undefined) yield* tree(document.footer, null, 0, { chrome: 'footer' }, 1);
}

/** A node by its id, with where it sits; null when no node has it. */
export function findNode(document: SiteDocument, id: string): NodePlace | null {
  for (const place of nodesOf(document)) if (place.node.id === id) return place;
  return null;
}

/** The sections a node home holds. */
export function sectionsOf(document: SiteDocument, home: NodeHome): SiteSection[] | null {
  if ('chrome' in home) {
    const section = document[home.chrome];
    return section === undefined ? null : [section];
  }
  return document.pages.find((page) => page.id === home.page)?.sections ?? null;
}

/** Whether any node still carries the assistant's mark. */
export function hasAiMarks(document: SiteDocument): boolean {
  for (const { node } of nodesOf(document)) if (node.ai === true) return true;
  return false;
}

/** The ids of every node the assistant marked, in order. */
export function aiMarked(document: SiteDocument): string[] {
  const ids: string[] = [];
  for (const { node } of nodesOf(document)) if (node.ai === true) ids.push(node.id);
  return ids;
}

/** Every picture a document names, once each by `src`, in order: icon, logo, each page's sharing picture then its nodes'. */
export function picturesOf(document: SiteDocument): SitePicture[] {
  const out: SitePicture[] = [];
  const add = (picture: SitePicture | undefined) => {
    if (picture !== undefined && !out.some((one) => one.src === picture.src)) out.push(picture);
  };
  add(document.icon);
  add(document.logo);
  for (const page of document.pages) add(page.picture);
  for (const { node } of nodesOf(document)) {
    if (node.kind === 'picture') {
      add(node.picture);
      for (const src of [...(node.film?.sheets ?? []), ...(node.film?.moves?.pictures ?? [])]) add({ src, decorative: true });
    }
    if (node.kind === 'link' && node.logo !== undefined) for (const src of [node.logo.src, node.logo.dark]) if (src !== undefined) add({ src, alt: node.label });
  }
  return out;
}

/** Every link a document holds on its nodes, with the node it is on (links inside words are the words' own). */
export function linksOf(document: SiteDocument): { node: string; link: SiteLink }[] {
  const out: { node: string; link: SiteLink }[] = [];
  for (const { node } of nodesOf(document)) if (node.kind === 'button' || node.kind === 'link') out.push({ node: node.id, link: node.link });
  return out;
}

/**
 * The buttons and links a document counts the clicks of, by the name each
 * carries, with the host an outside link leads to (null for one that stays on
 * the site). A name given twice is one name: its clicks add up, and its host
 * is the first one's. What a click may be counted under, and nothing else.
 */
export function clicksOf(document: SiteDocument): Map<string, string | null> {
  const out = new Map<string, string | null>();
  for (const { node } of nodesOf(document)) {
    if ((node.kind !== 'button' && node.kind !== 'link') || !isClickName(node.measure) || out.has(node.measure)) continue;
    out.set(node.measure, outsideHost(node.link));
  }
  return out;
}

/** The host an outside link leads to, lower case and without `www.`; null for any other link. */
export function outsideHost(link: SiteLink): string | null {
  if (link.kind !== 'url') return null;
  try {
    const url = new URL(link.href);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.hostname.toLowerCase().replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

/**
 * Every site setting a document reads, once each, in order: those its parts
 * name (opening hours, an address) and those its links take a mail address
 * or a phone number from, on its nodes and inside its words. What a visitor's
 * page is given of the app's settings, and nothing else.
 */
export function settingsNamed(document: SiteDocument): string[] {
  const out: string[] = [];
  const add = (key: unknown) => {
    if (typeof key === 'string' && key !== '' && !out.includes(key)) out.push(key);
  };
  const fromLink = (link: SiteLink | undefined) => {
    if (link !== undefined && (link.kind === 'mail' || link.kind === 'tel')) add(link.setting);
  };
  for (const { node } of nodesOf(document)) {
    if (node.kind === 'button' || node.kind === 'link') fromLink(node.link);
    if (node.kind === 'part') {
      const spec = (PART_SPECS as Record<string, { settings: Record<string, { kind: string }> } | undefined>)[node.part];
      for (const [key, setting] of Object.entries(spec?.settings ?? {})) if (setting.kind === 'setting') add(node.settings[key]);
    }
  }
  for (const set of Object.values(document.words)) for (const word of Object.values(set)) if (Array.isArray(word)) for (const run of word) fromLink(run.link);
  return out;
}
