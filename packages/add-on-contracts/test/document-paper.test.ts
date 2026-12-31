// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { DOCUMENT_LOCALE_IDS, DOCUMENT_PAPERS, documentKindSchema } from '../src/document-render.js';

describe('the paper a document kind is drawn for', () => {
  const kind = { id: 'gift-card', label: Object.fromEntries(DOCUMENT_LOCALE_IDS.map((id) => [id, 'Gift card'])), formats: ['pdf'], coverage: 'winansi' };

  it('a kind may be drawn on a6, a card', () => {
    expect(DOCUMENT_PAPERS).toEqual(['a4', 'letter', 'a6', 'receipt-80mm']);
    expect(documentKindSchema.safeParse({ ...kind, paper: ['a6'] }).success).toBe(true);
    expect(documentKindSchema.safeParse({ ...kind, paper: ['a6', 'a4'] }).success).toBe(true);
  });

  it('a paper nobody listed is refused', () => {
    expect(documentKindSchema.safeParse({ ...kind, paper: ['a5'] }).success).toBe(false);
  });

  it('may say that it has an e-invoice’s XML beside its formats, and nothing else', () => {
    expect(documentKindSchema.safeParse({ ...kind, paper: ['a4'], data: ['xml'] }).success).toBe(true);
    for (const data of [[], ['html'], ['json']]) expect(documentKindSchema.safeParse({ ...kind, paper: ['a4'], data }).success).toBe(false);
    // Never a format: an older host asks for every one of those.
    expect(documentKindSchema.safeParse({ ...kind, paper: ['a4'], formats: ['pdf', 'xml'] }).success).toBe(false);
  });
});
