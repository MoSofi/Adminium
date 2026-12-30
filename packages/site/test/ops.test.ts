// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { SITE_ELEMENT_KINDS, type SiteDocument, type SiteNode } from '../src/document.js';
import { SITE_OPS_MAX, applySiteSave, isSiteOp, opTouches, type SiteOp, type SitePrimitive, type SiteSaveOptions } from '../src/ops.js';
import { childrenOf, findNode, nodesOf } from '../src/walk.js';
import { site } from './fixtures.js';

const OPTS: SiteSaveOptions = { profile: 'site' };

function save(doc: SiteDocument, ops: unknown[], options: Partial<SiteSaveOptions> = {}) {
  return applySiteSave(doc, { baseRev: doc.rev, ops }, { ...OPTS, ...options });
}

function ok(doc: SiteDocument, ops: unknown[], options: Partial<SiteSaveOptions> = {}) {
  const result = save(doc, ops, options);
  if (!result.ok) throw new Error(`${result.code}: ${result.message} ${JSON.stringify(result.problems ?? [])}`);
  return result;
}

/** Undoes a save and checks the document came back whole (but for `rev`). */
function undoes(before: SiteDocument, result: { document: SiteDocument; inverse: SitePrimitive[] }) {
  const back = ok(result.document, result.inverse, { undo: true });
  expect({ ...back.document, rev: before.rev }).toEqual(before);
  return back;
}

const para = (id: string, text = 'faq.a1'): SiteNode => ({ id, kind: 'text', as: 'paragraph', text }) as SiteNode;

describe('the primitives', () => {
  it('insert, remove, move, set and word, each undone exactly', () => {
    const doc = site();
    const frozen = JSON.stringify(doc);
    const cases: SitePrimitive[][] = [
      [{ op: 'insert', into: { node: 'faq' }, index: 1, item: para('faq-2') }],
      [{ op: 'remove', target: { node: 'hero-pic' } }],
      [{ op: 'move', target: { node: 'hero-b' }, into: { node: 'hero' }, index: 0 }],
      [{ op: 'move', target: { node: 'hero-h' }, into: { node: 'hero' }, index: 3 }],
      [{ op: 'move', target: { node: 'faq' }, into: { page: 'home' }, index: 0 }],
      [{ op: 'move', target: { node: 'faq-1a' }, into: { node: 'hero' }, index: 4 }],
      [{ op: 'move', target: { page: 'dish' }, into: { pages: true }, index: 0 }],
      [{ op: 'set', target: { node: 'hero-h' }, key: 'name', value: 'Big title' }],
      [{ op: 'set', target: { node: 'hero' }, key: 'style' }],
      [{ op: 'set', target: { page: 'home' }, key: 'hideFooter', value: true }],
      [{ op: 'set', target: { site: true }, key: 'notFound' }],
      [{ op: 'word', language: 'en', key: 'faq.a1', value: 'Yes, from May.' }],
      [{ op: 'word', language: 'ar', key: 'faq.a1', value: 'نعم' }],
      [{ op: 'remove', target: { node: 'menu-more' } }, { op: 'remove', target: { page: 'dish' } }, { op: 'remove', target: { node: 'hdr-nav' } }],
    ];
    for (const ops of cases) {
      const result = ok(doc, ops);
      expect(result.document.rev).toBe(doc.rev + 1);
      expect(result.applied).toEqual(ops);
      undoes(doc, result);
    }
    expect(JSON.stringify(doc)).toBe(frozen);
  });

  it('puts things where it is told', () => {
    const doc = site();
    const moved = ok(doc, [{ op: 'move', target: { node: 'hero-h' }, into: { node: 'hero' }, index: 3 }]).document;
    expect(childrenOf(findNode(moved, 'hero')!.node)!.map((n) => n.id)).toEqual(['hero-p', 'hero-pic', 'hero-b', 'hero-h']);
    const set = ok(doc, [{ op: 'word', language: 'en', key: 'new.key', value: [{ text: 'a', strong: true }] }]).document;
    expect(set.words['en']!['new.key']).toEqual([{ text: 'a', strong: true }]);
    const gone = ok(doc, [{ op: 'word', language: 'en', key: 'faq.a1', value: null }, { op: 'remove', target: { node: 'faq-1a' } }]).document;
    expect(gone.words['en']!['faq.a1']).toBeUndefined();
  });

  it('refuses what is gone, out of range, fixed, or circular', () => {
    const doc = site();
    const code = (ops: unknown[]) => {
      const result = save(doc, ops);
      return result.ok ? 'ok' : `${result.code}@${String(result.op)}`;
    };
    expect(code([{ op: 'remove', target: { node: 'nope' } }])).toBe('gone@0');
    expect(code([{ op: 'remove', target: { page: 'nope' } }])).toBe('gone@0');
    expect(code([{ op: 'set', target: { page: 'nope' }, key: 'title', value: 'x' }])).toBe('gone@0');
    expect(code([{ op: 'insert', into: { node: 'nope' }, index: 0, item: para('x') }])).toBe('gone@0');
    expect(code([{ op: 'insert', into: { page: 'nope' }, index: 0, item: para('x') }])).toBe('gone@0');
    expect(code([{ op: 'insert', into: { node: 'hero-h' }, index: 0, item: para('x') }])).toBe('shape@0');
    expect(code([{ op: 'insert', into: { node: 'faq' }, index: 9, item: para('x') }])).toBe('index@0');
    expect(code([{ op: 'move', target: { node: 'hero-h' }, into: { node: 'hero' }, index: 4 }])).toBe('index@0');
    expect(code([{ op: 'move', target: { node: 'hero' }, into: { node: 'hero' }, index: 0 }])).toBe('cycle@0');
    expect(code([{ op: 'move', target: { node: 'faq' }, into: { node: 'faq-1' }, index: 0 }])).toBe('cycle@0');
    expect(code([{ op: 'move', target: { page: 'dish' }, into: { page: 'home' }, index: 0 }])).toBe('shape@0');
    expect(code([{ op: 'move', target: { node: 'hdr' }, into: { page: 'home' }, index: 0 }])).toBe('chrome@0');
    expect(code([{ op: 'remove', target: { node: 'ftr' } }])).toBe('chrome@0');
    expect(code([{ op: 'set', target: { node: 'hero' }, key: 'children', value: [] }])).toBe('key@0');
    expect(code([{ op: 'set', target: { node: 'hero' }, key: 'constructor', value: 1 }])).toBe('key@0');
    expect(code([{ op: 'set', target: { page: 'home' }, key: 'sections', value: [] }])).toBe('key@0');
    expect(code([{ op: 'set', target: { site: true }, key: 'rev', value: 9 }])).toBe('key@0');
    expect(code([{ op: 'set', target: { site: true }, key: '__proto__', value: {} }])).toBe('key@0');
    expect(code([{ op: 'word', language: 'fr', key: 'a', value: 'b' }])).toBe('gone@0');
    expect(code([{ op: 'word', language: 'en', key: '.bad', value: 'b' }])).toBe('key@0');
    // The second operation is refused; nothing of the first is kept.
    expect(code([{ op: 'set', target: { node: 'hero' }, key: 'name', value: 'x' }, { op: 'remove', target: { node: 'nope' } }])).toBe('gone@1');
  });
});

describe('languages', () => {
  it('gives a language added words of its own, and an undo takes them away again', () => {
    const doc = site();
    const added = ok(doc, [{ op: 'set', target: { site: true }, key: 'languages', value: [...doc.languages, 'de'] }]);
    expect(added.document.words['de']).toEqual({});
    undoes(doc, added);
    // Its words can be written at once, in the same save or the next.
    const both = ok(doc, [
      { op: 'set', target: { site: true }, key: 'languages', value: [...doc.languages, 'de'] },
      { op: 'word', language: 'de', key: 'faq.a1', value: 'Ja, ab Mai.' },
    ]);
    expect(both.document.words['de']).toEqual({ 'faq.a1': 'Ja, ab Mai.' });
    undoes(doc, both);
  });

  it('takes a language off with its words, each one brought back by the undo', () => {
    const doc = site();
    const had = Object.keys(doc.words['ar']!).length;
    expect(had).toBeGreaterThan(0);
    const off = ok(doc, [{ op: 'set', target: { site: true }, key: 'languages', value: doc.languages.filter((one) => one !== 'ar') }]);
    expect(off.document.words['ar']).toBeUndefined();
    expect(off.applied.filter((op) => op.op === 'word')).toHaveLength(had);
    undoes(doc, off);
    // Replayed as primitives, a language that still holds words is not taken off.
    const replay = save(doc, [{ op: 'set', target: { site: true }, key: 'languages', value: ['en'] }], { undo: true });
    expect(replay.ok ? 'ok' : replay.code).toBe('shape');
  });

  it('writes a listed language that never had words, as one added now would', () => {
    const doc = site();
    const bare = { ...doc, languages: [...doc.languages, 'fr'] };
    const result = ok(bare, [{ op: 'word', language: 'fr', key: 'faq.a1', value: 'Oui, dès mai.' }]);
    expect(result.document.words['fr']).toEqual({ 'faq.a1': 'Oui, dès mai.' });
  });
});

describe('the save', () => {
  it('refuses a stale base, a bad shape, too many operations, a bad store', () => {
    const doc = site();
    const stale = applySiteSave(doc, { baseRev: 2, ops: [] }, OPTS);
    expect(stale.ok ? '' : stale.code).toBe('rev');
    for (const bad of [null, [], { ops: [] }, { baseRev: '3', ops: [] }, { baseRev: 3 }]) {
      const result = applySiteSave(doc, bad, OPTS);
      expect(result.ok ? '' : result.code).toBe('save');
    }
    const shape = save(doc, [{ op: 'set', target: { node: 'hero' }, key: 'name', value: 'x' }, { op: 'paint' }]);
    expect(shape).toMatchObject({ ok: false, code: 'shape', op: 1 });
    const many = save(doc, Array.from({ length: SITE_OPS_MAX + 1 }, () => ({ op: 'remove', target: { node: 'x' } })));
    expect(many.ok ? '' : many.code).toBe('cap');
    const broken = { ...site(), languages: [] };
    expect(save(broken, [])).toMatchObject({ ok: false, code: 'base' });
  });

  it('reads every result again: problems and new unknowns are refused', () => {
    const doc = site();
    const problems = save(doc, [{ op: 'remove', target: { page: 'home' } }]);
    expect(problems).toMatchObject({ ok: false, code: 'problems' });
    expect(problems.ok ? [] : problems.problems!.map((p) => p.path)).toContain('home');
    expect(save(doc, [{ op: 'move', target: { node: 'hero' }, into: { node: 'faq' }, index: 0 }])).toMatchObject({ ok: false });
    expect(save(doc, [{ op: 'set', target: { node: 'hero-h' }, key: 'level', value: 9 }])).toMatchObject({ ok: false, code: 'problems' });
    expect(save(doc, [{ op: 'set', target: { node: 'hero-h' }, key: 'sparkle', value: true }])).toMatchObject({ ok: false, code: 'unknown' });
    expect(save(doc, [{ op: 'insert', into: { node: 'faq' }, index: 0, item: { id: 'c', kind: 'carousel' } }])).toMatchObject({ ok: false, code: 'unknown' });
    // What it does not know is named, with what it knows in its place.
    const named = (ops: unknown[]) => {
      const result = save(doc, ops);
      return result.ok ? [] : (result.problems ?? []).map((p) => `${p.path}: ${p.message}`);
    };
    expect(named([{ op: 'insert', into: { node: 'faq' }, index: 0, item: { id: 'c', kind: 'carousel' } }])).toEqual([`pages.0.sections.2.children.0.kind: kind "carousel" is not an element; the kinds are ${SITE_ELEMENT_KINDS.join(', ')}`]);
    expect(named([{ op: 'set', target: { site: true }, key: 'header', value: { id: 'hdr', kind: 'section', children: [{ id: 'n', kind: 'nav', links: [{ page: 'home' }] }] } }])).toEqual([
      'header.children.0.links: a nav has no "links"; its own keys are pages, look, beside id, kind, name, ai, origin, motion, style, tablet, phone',
    ]);
    expect(named([{ op: 'insert', into: { node: 'faq' }, index: 0, item: { id: 'd', kind: 'divider', size: 3 } }])).toEqual([
      'pages.0.sections.2.children.0.size: a divider has no "size"; its own keys are none, beside id, kind, name, ai, origin, motion, style, tablet, phone',
    ]);
    expect(named([{ op: 'set', target: { node: 'hero-h' }, key: 'style', value: { glow: true, textSize: 'huge' } }])).toEqual([
      expect.stringMatching(/^pages\.0\.sections\.0\.children\.0\.style\.glow: "glow" is no style key; the keys are layer, shade, direction, wrap, /),
      expect.stringMatching(/^pages\.0\.sections\.0\.children\.0\.style\.textSize: textSize is one of .*, not "huge"$/),
    ]);
    // A frame's own values put inside the style are pointed to their place beside it.
    expect(named([{ op: 'set', target: { node: 'hero-h' }, key: 'style', value: { tablet: { gap: 's' } } }])).toEqual([
      'pages.0.sections.0.children.0.style.tablet: "tablet" is no style key: a tablet\'s own values go beside "style", as the element\'s "tablet": { … }, with the same keys',
    ]);
    expect(named([{ op: 'set', target: { node: 'hero-h' }, key: 'motion', value: { sparkle: 'yes', hover: 'spin' } }])).toEqual([
      'pages.0.sections.0.children.0.motion.sparkle: "sparkle" is no motion; the motions are appear, stagger, hover, press, transition, idle, pointer, scroll, ticker',
      'pages.0.sections.0.children.0.motion.hover: hover is one of lift, tint, grow, zoom, pull, play, not "spin"',
    ]);
    expect(save(doc, [{ op: 'insert', into: { node: 'faq' }, index: 0, item: para('hero-h') }])).toMatchObject({ ok: false, code: 'problems' });
    // What a newer engine wrote is kept, moved and saved; it just can't grow.
    const newer = site() as unknown as { pages: { sections: { children: unknown[] }[] }[] } & SiteDocument;
    newer.pages[0]!.sections[2]!.children.push({ id: 'car', kind: 'carousel', slides: 3 });
    const kept = ok(newer, [{ op: 'move', target: { node: 'car' }, into: { node: 'hero' }, index: 0 }]);
    expect(findNode(kept.document, 'car')!.parent!.id).toBe('hero');
    undoes(newer, kept);
  });
});

describe('duplicate and wrap', () => {
  it('copies a tree with new ids beside it, and new word keys when given', () => {
    const doc = site();
    const result = ok(doc, [{ op: 'duplicate', target: { node: 'faq-1' }, ids: { 'faq-1': 'faq-2', 'faq-1a': 'faq-2a' }, keys: { 'faq.q1': 'faq.q2', 'faq.a1': 'faq.a2' } }]);
    const faq = childrenOf(findNode(result.document, 'faq')!.node)!;
    expect(faq.map((n) => n.id)).toEqual(['faq-1', 'faq-2']);
    expect(faq[1]).toMatchObject({ summary: 'faq.q2', children: [{ id: 'faq-2a', text: 'faq.a2' }] });
    expect(result.document.words['en']!['faq.q2']).toBe('Do you deliver?');
    undoes(doc, result);
    const shared = ok(doc, [{ op: 'duplicate', target: { node: 'hero-h' }, ids: { 'hero-h': 'hero-h2' } }]);
    expect(findNode(shared.document, 'hero-h2')!.node).toMatchObject({ text: 'home.hero.heading' });
  });

  it('refuses a copy whose ids or keys do not fit', () => {
    const doc = site();
    const code = (op: unknown) => {
      const result = save(doc, [op]);
      return result.ok ? 'ok' : result.code;
    };
    expect(code({ op: 'duplicate', target: { node: 'faq-1' }, ids: { 'faq-1': 'faq-2' } })).toBe('shape');
    expect(code({ op: 'duplicate', target: { node: 'faq-1' }, ids: { 'faq-1': 'x', 'faq-1a': 'x' } })).toBe('shape');
    expect(code({ op: 'duplicate', target: { node: 'faq-1' }, ids: { 'faq-1': 'hero', 'faq-1a': 'y' } })).toBe('shape');
    expect(code({ op: 'duplicate', target: { node: 'faq-1' }, ids: { 'faq-1': 'x', 'faq-1a': 'y' }, keys: { 'faq.q1': 'faq.a1' } })).toBe('shape');
    expect(code({ op: 'duplicate', target: { node: 'faq-1' }, ids: { 'faq-1': 'x', 'faq-1a': 'y' }, keys: { 'menu.more': 'more2' } })).toBe('shape');
    expect(code({ op: 'duplicate', target: { node: 'hdr' }, ids: { hdr: 'x', 'hdr-name': 'y', 'hdr-nav': 'z' } })).toBe('chrome');
  });

  it('wraps siblings next to each other in a stack, and unwraps on undo', () => {
    const doc = site();
    const result = ok(doc, [{ op: 'wrap', ids: ['hero-h', 'hero-p'], wrapper: { id: 'intro', kind: 'stack', style: { gap: 's' } } }]);
    const hero = childrenOf(findNode(result.document, 'hero')!.node)!;
    expect(hero.map((n) => n.id)).toEqual(['intro', 'hero-pic', 'hero-b']);
    expect(hero[0]).toMatchObject({ kind: 'stack', style: { gap: 's' }, children: [{ id: 'hero-h' }, { id: 'hero-p' }] });
    undoes(doc, result);
    expect(save(doc, [{ op: 'wrap', ids: ['hero-h', 'hero-pic'], wrapper: { id: 'w', kind: 'stack' } }])).toMatchObject({ ok: false, code: 'shape' });
    expect(save(doc, [{ op: 'wrap', ids: ['hero-p', 'hero-h'], wrapper: { id: 'w', kind: 'grid' } }])).toMatchObject({ ok: false, code: 'shape' });
    expect(save(doc, [{ op: 'wrap', ids: ['hero-h', 'faq-1'], wrapper: { id: 'w', kind: 'stack' } }])).toMatchObject({ ok: false, code: 'shape' });
  });
});

describe('marks', () => {
  it('marks what the assistant adds or changes, and an undo takes the mark back', () => {
    const doc = site();
    const inserted = ok(doc, [{ op: 'insert', into: { node: 'faq' }, index: 1, item: para('faq-2') }], { writer: 'ai' });
    expect(findNode(inserted.document, 'faq-2')!.node.ai).toBe(true);
    undoes(doc, inserted);
    const changed = ok(doc, [{ op: 'set', target: { node: 'faq-1a' }, key: 'name', value: 'Answer' }], { writer: 'ai' });
    expect(changed.applied).toHaveLength(2);
    expect(findNode(changed.document, 'faq-1a')!.node.ai).toBe(true);
    undoes(doc, changed);
    const worded = ok(doc, [{ op: 'word', language: 'en', key: 'site.name', value: 'Forno Dieci' }], { writer: 'ai' });
    expect(findNode(worded.document, 'hdr-name')!.node.ai).toBe(true);
    undoes(doc, worded);
    const page = ok(doc, [{ op: 'insert', into: { pages: true }, index: 3, item: { id: 'p', address: 'p', title: 'faq.q1', description: 'faq.a1', sections: [{ id: 'p-s', kind: 'section', children: [] }] } }], { writer: 'ai' });
    expect(findNode(page.document, 'p-s')!.node.ai).toBe(true);
    // Already marked: no second mark.
    expect(ok(doc, [{ op: 'set', target: { node: 'hero' }, key: 'name', value: 'Top' }], { writer: 'ai' }).applied).toHaveLength(1);
  });

  it('lets only the person take a mark away, and no one put one on by hand', () => {
    const doc = site();
    expect(save(doc, [{ op: 'set', target: { node: 'hero' }, key: 'ai' }], { writer: 'ai' })).toMatchObject({ ok: false, code: 'mark' });
    expect(save(doc, [{ op: 'set', target: { node: 'hero-h' }, key: 'ai', value: true }])).toMatchObject({ ok: false, code: 'mark' });
    expect(save(doc, [{ op: 'set', target: { node: 'hero-h' }, key: 'origin', value: 'template' }])).toMatchObject({ ok: false, code: 'mark' });
    expect(save(doc, [{ op: 'set', target: { site: true }, key: 'templateWords', value: [] }])).toMatchObject({ ok: false, code: 'key' });
    const looked = ok(doc, [{ op: 'set', target: { node: 'hero' }, key: 'ai' }]);
    expect(findNode(looked.document, 'hero')!.node.ai).toBeUndefined();
    undoes(doc, looked);
  });

  it('ends a template origin when its node or word is edited', () => {
    const doc = site();
    (findNode(doc, 'faq-1a')!.node as { origin?: string }).origin = 'template';
    doc.templateWords = ['faq.a1', 'faq.q1'];
    const edited = ok(doc, [{ op: 'set', target: { node: 'faq-1a' }, key: 'name', value: 'A' }]);
    expect(findNode(edited.document, 'faq-1a')!.node.origin).toBeUndefined();
    undoes(doc, edited);
    const worded = ok(doc, [{ op: 'word', language: 'en', key: 'faq.a1', value: 'Soon.' }]);
    expect(worded.document.templateWords).toEqual(['faq.q1']);
    const both = ok(worded.document, [{ op: 'word', language: 'en', key: 'faq.q1', value: 'Delivery?' }]);
    expect(both.document.templateWords).toBeUndefined();
    undoes(worded.document, both);
  });

  it('leaves marks out of a profile that carries none', () => {
    const doc: SiteDocument = { v: 2, rev: 0, defaultLanguage: 'en', languages: ['en'], pages: [{ id: 'p', title: 't', description: 'd', sections: [] } as never], words: { en: { t: 'T', d: 'D' } } };
    const result = ok(doc, [{ op: 'insert', into: { page: 'p' }, index: 0, item: { id: 's', kind: 'section', children: [] } }], { profile: 'served', writer: 'ai' });
    expect(findNode(result.document, 's')!.node.ai).toBeUndefined();
  });
});

describe('helpers', () => {
  it('knows an operation by its shape, and what it touches', () => {
    expect(isSiteOp({ op: 'set', target: { node: 'a' }, key: 'name', value: 1, extra: 1 })).toBe(false);
    expect(isSiteOp({ op: 'set', target: { node: 'a', page: 'b' }, key: 'name' })).toBe(false);
    expect(isSiteOp({ op: 'insert', into: { pages: false }, index: 0, item: { id: 'a' } })).toBe(false);
    expect(isSiteOp({ op: 'insert', into: { page: 'p' }, index: -1, item: { id: 'a' } })).toBe(false);
    expect(isSiteOp({ op: 'word', language: 'en', key: 'a', value: 3 })).toBe(false);
    expect(isSiteOp({ op: 'wrap', ids: [], wrapper: { id: 'w', kind: 'stack' } })).toBe(false);
    expect(isSiteOp({ op: 'wrap', ids: ['a'], wrapper: { id: 'w', kind: 'stack', children: [] } })).toBe(false);
    expect(isSiteOp({ op: 'duplicate', target: { page: 'p' }, ids: {} })).toBe(false);
    expect(isSiteOp({ op: 'duplicate', target: { node: 'a' }, ids: { a: 'b c' } })).toBe(false);
    expect(isSiteOp('remove')).toBe(false);
    expect(opTouches({ op: 'insert', into: { pages: true }, index: 0, item: { id: 'p' } as never })).toEqual(['p']);
    expect(opTouches({ op: 'move', target: { page: 'p' }, into: { pages: true }, index: 0 })).toEqual(['p']);
    expect(opTouches({ op: 'set', target: { node: 'n' }, key: 'name' })).toEqual(['n']);
    expect(opTouches({ op: 'set', target: { site: true }, key: 'name' })).toEqual([]);
    expect(opTouches({ op: 'word', language: 'en', key: 'k', value: null })).toEqual([]);
  });
});

describe('property: an operation and its inverse give the document back', () => {
  // A small seeded generator (mulberry32), so a failure names its seed.
  const rng = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  function randomOp(doc: SiteDocument, next: () => number, n: number): SiteOp {
    const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
    const places = [...nodesOf(doc)];
    const nodes = places.filter((p) => p.parent !== null || 'page' in p.home).map((p) => p.node);
    const holders = places.map((p) => p.node).filter((node) => childrenOf(node) !== null);
    const node = pick(nodes);
    const holder = pick(holders);
    const size = childrenOf(holder)!.length;
    switch (pick(['set', 'move', 'remove', 'insert', 'word', 'duplicate', 'wrap', 'page'] as const)) {
      case 'set':
        return { op: 'set', target: { node: node.id }, key: 'name', ...(next() < 0.7 ? { value: `n${String(n)}` } : {}) };
      case 'move':
        return { op: 'move', target: { node: node.id }, into: { node: holder.id }, index: Math.floor(next() * (size + 1)) };
      case 'remove':
        return { op: 'remove', target: { node: node.id } };
      case 'insert':
        return { op: 'insert', into: { node: holder.id }, index: Math.floor(next() * (size + 1)), item: para(`x${String(n)}`) };
      case 'word':
        return { op: 'word', language: pick(['en', 'ar']), key: pick(['faq.a1', 'menu.more', 'brand.new']), value: next() < 0.8 ? `w${String(n)}` : null };
      case 'duplicate': {
        const ids: Record<string, string> = {};
        const walk = (one: SiteNode) => {
          ids[one.id] = `${one.id}-c${String(n)}`;
          for (const child of childrenOf(one) ?? []) walk(child);
        };
        walk(node);
        return { op: 'duplicate', target: { node: node.id }, ids };
      }
      case 'wrap':
        return { op: 'wrap', ids: [node.id], wrapper: { id: `w${String(n)}`, kind: pick(['stack', 'grid'] as const) } };
      case 'page':
        return { op: 'move', target: { page: pick(doc.pages).id }, into: { pages: true }, index: Math.floor(next() * doc.pages.length) };
    }
  }

  it('holds over 300 random saves, by a person and by the assistant', () => {
    let applied = 0;
    for (let seed = 1; seed <= 300; seed += 1) {
      const next = rng(seed);
      let doc = site();
      for (let step = 0; step < 6; step += 1) {
        const ops = Array.from({ length: 1 + Math.floor(next() * 3) }, (_, k) => randomOp(doc, next, seed * 100 + step * 10 + k));
        const writer = next() < 0.5 ? 'ai' : 'person';
        const result = save(doc, ops, { writer });
        if (!result.ok) continue;
        applied += 1;
        const back = save(result.document, result.inverse, { undo: true });
        expect(back.ok, `seed ${String(seed)} step ${String(step)}`).toBe(true);
        if (back.ok) expect({ ...back.document, rev: doc.rev }, `seed ${String(seed)} step ${String(step)}`).toEqual(doc);
        doc = result.document;
      }
    }
    // Enough of them went through to mean something.
    expect(applied).toBeGreaterThan(500);
  });
});
