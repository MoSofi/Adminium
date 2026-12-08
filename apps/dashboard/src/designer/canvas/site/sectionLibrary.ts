// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE SECTION LIBRARY: sections as small documents (a section and its words
 * by language), inserted with fresh ids and fresh word keys. The built-in
 * ones hold words only; a template's sections (pictures, parts, data) come
 * from the host, as do the ones saved from this site. Pure.
 */
import { childrenOf, nodesOf, type SiteDocument, type SiteElement, type SiteNode, type SiteOp, type SiteSection, type Word } from '@adminium/site';

import { freshId } from '../model.js';

export interface LibrarySection {
  id: string;
  /** What the library calls it. */
  name: string;
  /** What it looks like, for the mini drawing. */
  look: 'hero' | 'split' | 'text' | 'faq' | 'quote' | 'cta' | 'columns' | 'other';
  section: SiteSection;
  /** Its words, by language then key. */
  words: Record<string, Record<string, Word>>;
}

/** The fields of a node that hold word keys. */
const WORD_FIELDS = ['text', 'label', 'summary', 'who', 'empty', 'title', 'alt', 'credit'] as const;

/** Every word key a node and what it holds use. */
export function sectionWordKeys(node: SiteNode): string[] {
  const out: string[] = [];
  const walk = (value: unknown, field: string | null) => {
    if (typeof value === 'string') {
      if (field !== null && (WORD_FIELDS as readonly string[]).includes(field)) out.push(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) walk(item, field === 'items' ? 'text' : field === 'children' || field === 'fields' ? null : field);
      return;
    }
    if (typeof value !== 'object' || value === null) return;
    for (const [key, inner] of Object.entries(value)) {
      if (key === 'link' || key === 'style' || key === 'tablet' || key === 'phone' || key === 'motion') continue;
      walk(inner, key);
    }
  };
  walk(node, null);
  return [...new Set(out)];
}

/** The section copied with fresh ids and word keys, and the operations that put it on a page. */
export function insertSectionOps(doc: SiteDocument, page: string, index: number, entry: LibrarySection): { ops: SiteOp[]; id: string } {
  const taken = new Set<string>();
  for (const place of nodesOf(doc)) taken.add(place.node.id);
  const ids = new Map<string, string>();
  const rename = (node: SiteNode) => {
    const id = freshId(doc, node.id, taken);
    taken.add(id);
    ids.set(node.id, id);
    for (const kid of childrenOf(node) ?? []) rename(kid);
  };
  rename(entry.section);
  const first = doc.words[doc.defaultLanguage] ?? {};
  const keys = new Map<string, string>();
  for (const key of sectionWordKeys(entry.section)) {
    let next = key;
    for (let n = 2; Object.hasOwn(first, next) || [...keys.values()].includes(next); n += 1) next = `${key}-${String(n)}`;
    keys.set(key, next);
  }
  const copy = (value: unknown, field: string | null): unknown => {
    if (typeof value === 'string') {
      if (field === 'id') return ids.get(value) ?? value;
      if (field !== null && ((WORD_FIELDS as readonly string[]).includes(field) || field === 'items')) return keys.get(value) ?? value;
      return value;
    }
    if (Array.isArray(value)) return value.map((item) => copy(item, field === 'items' ? 'items' : null));
    if (typeof value !== 'object' || value === null) return value;
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value)) out[key] = key === 'link' ? inner : copy(inner, key);
    return out;
  };
  const section = copy(entry.section, null) as SiteSection;
  const languages = Object.keys(entry.words);
  const fallback = entry.words[doc.defaultLanguage] !== undefined ? doc.defaultLanguage : languages[0];
  const ops: SiteOp[] = [];
  for (const language of doc.languages) {
    // The first language always gets words (the library's own, else its first language's); the others only what it has.
    const words = entry.words[language] ?? (language === doc.defaultLanguage && fallback !== undefined ? entry.words[fallback] : undefined);
    if (words === undefined) continue;
    for (const [key, next] of keys) if (words[key] !== undefined) ops.push({ op: 'word', language, key: next, value: words[key] });
  }
  ops.push({ op: 'insert', into: { page }, index, item: section });
  return { ops, id: section.id };
}

/** A section of this site as a library entry: its words in every language the site has. */
export function sectionEntry(doc: SiteDocument, section: SiteSection, name: string): LibrarySection {
  const words: Record<string, Record<string, Word>> = {};
  const keys = sectionWordKeys(section);
  for (const language of doc.languages) {
    const own: Record<string, Word> = {};
    for (const key of keys) {
      const word = doc.words[language]?.[key];
      if (word !== undefined) own[key] = word;
    }
    if (Object.keys(own).length > 0) words[language] = own;
  }
  return { id: `site-${section.id}`, name, look: 'other', section: structuredClone(section), words };
}

const heading = (id: string, text: string, level: 1 | 2 | 3 = 2): SiteElement => ({ id, kind: 'text', as: 'heading', level, text });
const paragraph = (id: string, text: string): SiteElement => ({ id, kind: 'text', as: 'paragraph', text });

/** The library's own sections: words only, in English (the first language takes them until translated). */
export function builtInSections(names: Readonly<Record<LibrarySection['look'], string>>, firstPage: string | undefined): LibrarySection[] {
  const link = firstPage === undefined ? ({ kind: 'url', href: 'https://example.com' } as const) : ({ kind: 'page', page: firstPage } as const);
  return [
    {
      id: 'hero',
      name: names.hero,
      look: 'hero',
      section: { id: 'hero', kind: 'section', style: { padding: 'xl', align: 'center' }, children: [heading('hero-heading', 'lib.hero.heading', 1), paragraph('hero-text', 'lib.hero.text'), { id: 'hero-button', kind: 'button', label: 'lib.hero.button', link }] },
      words: { en: { 'lib.hero.heading': 'A heading that says what you do', 'lib.hero.text': 'One or two lines on why a visitor should stay.', 'lib.hero.button': 'Find out more' } },
    },
    {
      id: 'text',
      name: names.text,
      look: 'text',
      section: { id: 'text', kind: 'section', style: { padding: 'l' }, children: [heading('text-heading', 'lib.text.heading'), paragraph('text-body', 'lib.text.body')] },
      words: { en: { 'lib.text.heading': 'About us', 'lib.text.body': 'A few sentences about who you are and what you offer.' } },
    },
    {
      id: 'columns',
      name: names.columns,
      look: 'columns',
      section: {
        id: 'columns',
        kind: 'section',
        style: { padding: 'l' },
        children: [{ id: 'columns-grid', kind: 'grid', style: { columns: 3, gap: 'l' }, phone: { columns: 1 }, children: [1, 2, 3].map((n) => ({ id: `columns-${String(n)}`, kind: 'stack' as const, children: [heading(`columns-${String(n)}-h`, `lib.columns.h${String(n)}`, 3), paragraph(`columns-${String(n)}-p`, `lib.columns.p${String(n)}`)] })) }],
      },
      words: { en: { 'lib.columns.h1': 'First', 'lib.columns.p1': 'A line about it.', 'lib.columns.h2': 'Second', 'lib.columns.p2': 'A line about it.', 'lib.columns.h3': 'Third', 'lib.columns.p3': 'A line about it.' } },
    },
    {
      id: 'faq',
      name: names.faq,
      look: 'faq',
      section: { id: 'faq', kind: 'section', style: { padding: 'l' }, children: [heading('faq-heading', 'lib.faq.heading'), ...[1, 2].map((n): SiteElement => ({ id: `faq-${String(n)}`, kind: 'disclosure', summary: `lib.faq.q${String(n)}`, children: [paragraph(`faq-${String(n)}-a`, `lib.faq.a${String(n)}`)] }))] },
      words: { en: { 'lib.faq.heading': 'Questions', 'lib.faq.q1': 'A question visitors ask?', 'lib.faq.a1': 'Its answer.', 'lib.faq.q2': 'Another question?', 'lib.faq.a2': 'Its answer.' } },
    },
    {
      id: 'quote',
      name: names.quote,
      look: 'quote',
      section: { id: 'quote', kind: 'section', style: { padding: 'l', align: 'center' }, children: [{ id: 'quote-q', kind: 'quote', text: 'lib.quote.text', who: 'lib.quote.who' }] },
      words: { en: { 'lib.quote.text': 'What a happy customer said about you.', 'lib.quote.who': 'A customer' } },
    },
    {
      id: 'cta',
      name: names.cta,
      look: 'cta',
      section: { id: 'cta', kind: 'section', style: { padding: 'l', align: 'center', background: 'accent' }, children: [heading('cta-heading', 'lib.cta.heading'), { id: 'cta-button', kind: 'button', label: 'lib.cta.button', link }] },
      words: { en: { 'lib.cta.heading': 'Ready when you are', 'lib.cta.button': 'Get in touch' } },
    },
  ];
}
