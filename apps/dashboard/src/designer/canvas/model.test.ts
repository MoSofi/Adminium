// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The canvas core's model:
 *
 *  1. Fit fills the area's width with the shown frames; the zoom steps and the field state the real scale.
 *  2. The tool bar's tools are the site format's operations: Move up/down within the list, Duplicate with fresh ids, Wrap in a
 *     stack (never a section), Delete; a header or footer section has none.
 *  3. Undo and Redo walk the inverses; typing into one field within 1,200 ms is one entry; a new change clears Redo.
 *  4. Two writers: the Designer's changes have their own Undo; a change by the other writer to what an entry touches
 *     refuses that entry's Undo ("changed since") rather than taking the other's work back; reading the site again
 *     clears both.
 */
import { act, renderHook } from '@testing-library/react';
import { findNode, type SiteDocument } from '@adminium/site';
import { describe, expect, it } from 'vitest';

import { sampleLanding, sampleSite } from './canvas.fixture.js';
import { applyToHistory, CHANGED_SINCE, fitScale, framesShown, GROUP_MS, toolOps, touchesOf, useCanvasDoc, zoomStep, zoomText, type ChangeKind, type DocHistory } from './model.js';

describe('frames and zoom', () => {
  it('fits the shown frames to the area', () => {
    expect(framesShown('all')).toEqual(['desktop', 'tablet', 'phone']);
    // (680 − 36 padding − 2 × 22 gaps) / (1280 + 834 + 390) = 0.2396, rounded down so nothing overflows.
    expect(fitScale('all', 680)).toBe(0.23);
    expect(fitScale('phone', 2000)).toBe(2);
    expect(fitScale('desktop', 10)).toBe(0.1);
  });

  it('steps between the zoom stops from wherever it is', () => {
    expect(zoomStep(0.24, 1)).toBe(0.25);
    expect(zoomStep(0.24, -1)).toBe(0.2);
    expect(zoomStep(2, 1)).toBe(2);
    expect(zoomText(0.243)).toBe('24%');
  });
});

describe('the tool bar’s operations', () => {
  const doc = sampleLanding();
  const page = doc.pages[0]!;
  const [first, second] = page.sections;

  it('moves a section within its page, and not past its ends', () => {
    expect(toolOps(doc, first!.id, 'up')).toBeNull();
    expect(toolOps(doc, first!.id, 'down')).toEqual([{ op: 'move', target: { node: first!.id }, into: { page: page.id }, index: 1 }]);
    expect(toolOps(doc, page.sections.at(-1)!.id, 'down')).toBeNull();
  });

  it('duplicates with an unused id for every node of the subtree', () => {
    const ops = toolOps(doc, second!.id, 'duplicate')!;
    const op = ops[0] as { op: 'duplicate'; ids: Record<string, string> };
    expect(Object.keys(op.ids)[0]).toBe(second!.id);
    for (const id of Object.values(op.ids)) expect(findNode(doc, id)).toBeNull();
    expect(new Set(Object.values(op.ids)).size).toBe(Object.keys(op.ids).length);
  });

  it('wraps an element, never a section', () => {
    expect(toolOps(doc, first!.id, 'wrap')).toBeNull();
    const child = first!.children[0]!;
    expect(toolOps(doc, child.id, 'wrap')).toMatchObject([{ op: 'wrap', ids: [child.id], wrapper: { kind: 'stack' } }]);
  });

  it('gives a node that is gone no tools', () => {
    expect(toolOps(doc, 'nobody', 'delete')).toBeNull();
  });
});

describe('undo and redo', () => {
  const empty: DocHistory = { past: [], future: [] };

  it('takes a change back and puts it forward again', () => {
    const doc = sampleLanding();
    const [first] = doc.pages[0]!.sections;
    const moved = applyToHistory(doc, empty, toolOps(doc, first!.id, 'down')!, { profile: 'landing', kind: 'edit', now: 0 });
    expect(moved.outcome.ok).toBe(true);
    if (!moved.outcome.ok) return;
    expect(moved.outcome.document.pages[0]!.sections[1]!.id).toBe(first!.id);

    const undone = applyToHistory(moved.outcome.document, moved.history, moved.history.past[0]!.ops, { profile: 'landing', kind: 'undo', now: 1 });
    if (!undone.outcome.ok) throw new Error(undone.outcome.message);
    expect(undone.outcome.document.pages[0]!.sections[0]!.id).toBe(first!.id);
    expect(undone.history).toMatchObject({ past: [], future: [{}] });

    const redone = applyToHistory(undone.outcome.document, undone.history, undone.history.future[0]!.ops, { profile: 'landing', kind: 'redo', now: 2 });
    if (!redone.outcome.ok) throw new Error(redone.outcome.message);
    expect(redone.outcome.document.pages[0]!.sections[1]!.id).toBe(first!.id);
    expect(redone.history.future).toEqual([]);
  });

  it('joins typing into one field within the group time, then starts a new entry', () => {
    const doc = sampleLanding();
    const key = Object.keys(doc.words['en'] ?? {})[0]!;
    const type = (d: typeof doc, h: DocHistory, value: string, now: number) => {
      const next = applyToHistory(d, h, [{ op: 'word', language: 'en', key, value }], { profile: 'landing', kind: 'edit', group: `word:${key}`, now });
      if (!next.outcome.ok) throw new Error(next.outcome.message);
      return { d: next.outcome.document, h: next.history };
    };
    let s = type(doc, empty, 'W', 0);
    s = type(s.d, s.h, 'Wo', 300);
    s = type(s.d, s.h, 'Woo', 600);
    expect(s.h.past).toHaveLength(1);
    s = type(s.d, s.h, 'Wood', 600 + GROUP_MS + 1);
    expect(s.h.past).toHaveLength(2);

    // Undoing both entries gives the first words back.
    let d = s.d;
    for (const entry of [...s.h.past].reverse()) {
      const back = applyToHistory(d, s.h, entry.ops, { profile: 'landing', kind: 'undo', now: 9999 });
      if (!back.outcome.ok) throw new Error(back.outcome.message);
      d = back.outcome.document;
    }
    expect(d.words['en']?.[key]).toEqual(doc.words['en']?.[key]);
  });

  it('refuses an inverse whose node is gone, keeping the document', () => {
    const doc = sampleLanding();
    const outcome = applyToHistory(doc, empty, [{ op: 'remove', target: { node: 'gone-away' } }], { profile: 'landing', kind: 'undo', now: 0 });
    expect(outcome.outcome.ok).toBe(false);
  });
});

describe('two writers', () => {
  const nameOf = (doc: SiteDocument, id: string) => findNode(doc, id)!.node.name;
  const setup = () => {
    const kinds: ChangeKind[] = [];
    const hook = renderHook(() => useCanvasDoc(sampleSite(), { profile: 'site', onChange: (_document, _applied, kind) => kinds.push(kind) }));
    return { hook, kinds, doc: () => hook.result.current };
  };

  it('says what a change touches', () => {
    expect(touchesOf([{ op: 'set', target: { node: 'about-p' }, key: 'name', value: 'Intro' }, { op: 'word', language: 'de', key: 'home.about', value: 'Hallo' }, { op: 'set', target: { site: true }, key: 'name', value: 'site.name' }])).toEqual(['about-p', 'word:de:home.about', 'site:name']);
  });

  it('refuses the person’s Undo when the Designer changed that part since, and keeps the Designer’s work', () => {
    const { doc, kinds } = setup();
    act(() => void doc().apply([{ op: 'set', target: { node: 'about-p' }, key: 'name', value: 'Mine' }]));
    act(() => void doc().receive([{ op: 'set', target: { node: 'about-p' }, key: 'name', value: 'Designer’s' }]));
    expect(findNode(doc().document, 'about-p')!.node.ai).toBe(true);
    expect(doc().aiChanges).toBe(1);
    let outcome: unknown;
    act(() => void (outcome = doc().undo()));
    expect(outcome).toEqual(CHANGED_SINCE);
    expect(doc().canUndo).toBe(false);
    expect(nameOf(doc().document, 'about-p')).toBe('Designer’s');
    expect(kinds).toEqual(['edit', 'received']);
  });

  it('keeps the person’s Undo when the Designer changed something else', () => {
    const { doc } = setup();
    act(() => void doc().apply([{ op: 'set', target: { node: 'hero-h' }, key: 'name', value: 'Mine' }]));
    act(() => void doc().receive([{ op: 'set', target: { node: 'about-p' }, key: 'name', value: 'Designer’s' }]));
    act(() => void doc().undo());
    expect(nameOf(doc().document, 'hero-h')).toBeUndefined();
    expect(nameOf(doc().document, 'about-p')).toBe('Designer’s');
  });

  it('takes the Designer’s change back with its mark, as the person’s change their Undo puts back', () => {
    const { doc, kinds } = setup();
    act(() => void doc().receive([{ op: 'set', target: { node: 'about-p' }, key: 'name', value: 'Designer’s' }]));
    act(() => void doc().undoAi());
    expect(nameOf(doc().document, 'about-p')).toBeUndefined();
    expect(findNode(doc().document, 'about-p')!.node.ai).toBeUndefined();
    expect(doc().aiChanges).toBe(0);
    act(() => void doc().undo());
    expect(nameOf(doc().document, 'about-p')).toBe('Designer’s');
    expect(kinds).toEqual(['received', 'edit', 'undo']);
  });

  it('refuses the Designer’s Undo when the person changed that part since', () => {
    const { doc } = setup();
    act(() => void doc().receive([{ op: 'set', target: { node: 'about-p' }, key: 'name', value: 'Designer’s' }]));
    act(() => void doc().apply([{ op: 'set', target: { node: 'about-p' }, key: 'name', value: 'Mine' }]));
    let outcome: unknown;
    act(() => void (outcome = doc().undoAi()));
    expect(outcome).toEqual(CHANGED_SINCE);
    expect(doc().aiChanges).toBe(0);
    expect(nameOf(doc().document, 'about-p')).toBe('Mine');
  });

  it('clears both when the site is read again', () => {
    const { doc } = setup();
    act(() => void doc().apply([{ op: 'set', target: { node: 'hero-h' }, key: 'name', value: 'Mine' }]));
    act(() => void doc().receive([{ op: 'set', target: { node: 'about-p' }, key: 'name', value: 'Designer’s' }]));
    act(() => doc().replace(sampleSite()));
    expect(doc().canUndo).toBe(false);
    expect(doc().aiChanges).toBe(0);
  });
});
