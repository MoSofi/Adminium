// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { allowedFace, isShape, SHAPE_RADII, SHAPES, sectionOrder, sectionsShown } from '../src/look.js';
import { richOf } from '../src/props.js';
import { RADIUS_TOKENS, tokenValueProblem } from '../src/tokens.js';
import { FACES, LOOK_IDS, LOOKS } from './fixtures/looks.js';

describe('a look’s faces', () => {
  it('are only those the look allows, and never a script face as text', () => {
    for (const look of LOOK_IDS) {
      const { heading, text } = LOOKS[look].faces;
      for (const face of Object.keys(FACES)) {
        const script = FACES[face as keyof typeof FACES].script;
        expect(allowedFace(LOOKS[look].faces, 'heading', face, FACES), `${look} heading ${face}`).toBe(heading.includes(face) ? face : null);
        expect(allowedFace(LOOKS[look].faces, 'text', face, FACES), `${look} text ${face}`).toBe(text.includes(face) && !script ? face : null);
      }
    }
  });

  it('refuse a face outside the list, and anything that is no face', () => {
    expect(allowedFace(LOOKS.workshop.faces, 'heading', 'pacifico', FACES)).toBeNull();
    expect(allowedFace(LOOKS.soft.faces, 'text', 'pacifico', FACES)).toBeNull();
    expect(allowedFace(LOOKS.soft.faces, 'heading', 'pacifico', FACES)).toBe('pacifico');
    expect(allowedFace(LOOKS.poster.faces, 'heading', 'Comic Sans; } *{', FACES)).toBeNull();
    expect(allowedFace(LOOKS.poster.faces, 'heading', 'constructor', FACES)).toBeNull();
    expect(allowedFace({ heading: ['ghost'], text: [] }, 'heading', 'ghost', FACES)).toBeNull();
    expect(allowedFace(LOOKS.poster.faces, 'heading', null, FACES)).toBeNull();
  });
});

describe('the shapes', () => {
  it('set the four radius tokens, each a value a skin could set too', () => {
    for (const shape of SHAPES) {
      expect(Object.keys(SHAPE_RADII[shape]).sort()).toEqual([...RADIUS_TOKENS].sort());
      for (const [token, value] of Object.entries(SHAPE_RADII[shape])) expect(tokenValueProblem(token, value), `${shape} ${token}`).toBeNull();
    }
    // A box that is no control: the control's corner, never past 14px, so a round shape's pills make no ellipse.
    for (const shape of SHAPES) {
      const block = parseInt(SHAPE_RADII[shape]['--radius-block'], 10);
      expect(block).toBe(Math.min(parseInt(SHAPE_RADII[shape]['--radius-control'], 10), 14));
    }
    expect(isShape('soft')).toBe(true);
    expect(isShape('blob')).toBe(false);
    expect(isShape(3)).toBe(false);
  });
});

describe('the home sections', () => {
  const HOME = ['hero', 'categories', 'featured', 'benefits', 'story'] as const;

  it("are the app's order while the owner set none", () => {
    expect(sectionsShown(HOME, undefined)).toEqual([...HOME]);
    expect(sectionsShown(HOME, [])).toEqual([...HOME]);
    expect(sectionsShown(HOME, null)).toEqual([...HOME]);
  });

  it('follow the owner’s order, leave out what they switched off, and add what they never placed', () => {
    const order = [
      { section: 'story', shown: true },
      { section: 'hero', shown: true },
      { section: 'featured', shown: false },
      { section: 'story', shown: false },
      { section: 'newsletter', shown: true },
    ];
    expect(sectionsShown(HOME, order)).toEqual(['story', 'hero', 'categories', 'benefits']);
    expect(sectionOrder(HOME, order).map((r) => r.section)).toEqual(['story', 'hero', 'featured', 'categories', 'benefits']);
  });
});

describe('plain words as rich text', () => {
  it('make a paragraph of each part between blank lines, its spaces one each', () => {
    expect(richOf('One.\n\n  Two,\nstill two.  \n\n\n')).toEqual([{ p: [{ text: 'One.' }] }, { p: [{ text: 'Two, still two.' }] }]);
    expect(richOf(null)).toEqual([]);
    expect(richOf(undefined)).toEqual([]);
    expect(richOf('   ')).toEqual([]);
  });

  it('keep the line breaks inside a paragraph when asked', () => {
    expect(richOf('One.\n\nTwo\nlines.\n\n\n', { lines: 'keep' })).toEqual([{ p: [{ text: 'One.' }] }, { p: [{ text: 'Two\nlines.' }] }]);
  });
});
