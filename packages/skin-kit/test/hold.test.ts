// SPDX-License-Identifier: MIT
/**
 * THE OWNER'S THEME IS HELD TO AA, OVER EVERY LOOK, IN BOTH THEMES.
 *
 * Sample colours an owner might type, some that read as they are and some
 * that must be moved, over each look's own tokens: every ground carries every
 * text token at 4.5:1 (and a control's edge at 3:1), the accent reads as
 * words on every ground, on its soft fill and under its text colour, and the
 * second accent carries its words. A colour that reads is kept as typed. Faces
 * come from the look's own list only, never a script face as text.
 */
import { describe, expect, it } from 'vitest';
import { AA_EDGE, AA_TEXT, accentSoftProblem, bestText, HOLD_EDGES, HOLD_TEXTS, holdAccent, holdFill, holdGround, holdOwnerTheme, parseHex, type ThemeName } from '../src/hold.js';
import { SHAPE_RADII } from '../src/look.js';
import { applyTokens, contrast, mix } from '../src/tokens.js';
import { FACES, LOOK_IDS, LOOKS } from './fixtures/looks.js';

const THEMES: ThemeName[] = ['light', 'dark'];
const GROUNDS = ['--bg', '--surface', '--surface-2', '--surface-3'] as const;
const hold = (look: (typeof LOOK_IDS)[number], owner: Parameters<typeof holdOwnerTheme>[1], skin?: Parameters<typeof holdOwnerTheme>[2]['skin']) =>
  holdOwnerTheme(LOOKS[look], owner, { faces: FACES, ...(skin === undefined ? {} : { skin }) });
const at = (tokens: Readonly<Record<string, string>>, name: string): string => tokens[name] ?? '';

/** Colours an owner might type: pale, mid, dark, saturated, near the look's own. */
const SAMPLES = ['#ffffff', '#000000', '#faf7f2', '#14110e', '#808080', '#ffeb3b', '#f59e0b', '#2563eb', '#16a34a', '#e11d48', '#7c3aed', '#1f2937', '#fde68a', '#cccccc', '#333333'];

describe('the owner theme, over every look', () => {
  for (const look of LOOK_IDS) {
    describe(look, () => {
      for (const theme of THEMES) {
        it(`keeps every ground readable in ${theme}, moving only what must move`, () => {
          for (const typed of SAMPLES) {
            const owner = theme === 'light' ? { bg: typed, surface: typed } : { bgDark: typed, surfaceDark: typed };
            const r = hold(look, owner);
            const t = r.tokens[theme];
            for (const ground of GROUNDS) {
              for (const text of HOLD_TEXTS) expect(contrast(at(t, text), at(t, ground)), `${typed} ${ground} ${text}`).toBeGreaterThanOrEqual(AA_TEXT);
              for (const edge of HOLD_EDGES) expect(contrast(at(t, edge), at(t, ground)), `${typed} ${ground} ${edge}`).toBeGreaterThanOrEqual(AA_EDGE);
            }
            const own = LOOKS[look].tokens[theme];
            const reads = HOLD_TEXTS.every((k) => contrast(at(own, k), typed) >= AA_TEXT) && HOLD_EDGES.every((k) => contrast(at(own, k), typed) >= AA_EDGE);
            expect(r.held.bg[theme].shown === typed, `${typed} kept only when it reads`).toBe(reads);
          }
        });

        it(`keeps the accent readable in ${theme}, on the owner's grounds too`, () => {
          for (const typed of SAMPLES) {
            for (const ground of [null, '#fff7ed', '#1a1a1a']) {
              const owner = { accent: typed, accentDark: typed, ...(ground === null ? {} : theme === 'light' ? { surface: ground } : { surfaceDark: ground }) };
              const r = hold(look, owner);
              const t = r.tokens[theme];
              const accent = t['--accent'];
              expect(contrast(accent, at(t, '--accent-fg')), `${typed} under its words`).toBeGreaterThanOrEqual(AA_TEXT);
              for (const g of GROUNDS) expect(contrast(accent, at(t, g)), `${typed} on ${g}`).toBeGreaterThanOrEqual(AA_TEXT);
              expect(contrast(accent, mix(accent, at(t, '--surface-3'), theme === 'light' ? 10 : 20)), `${typed} on its soft fill`).toBeGreaterThanOrEqual(AA_TEXT);
              expect(r.accentPair?.[theme]).toBe(accent);
            }
          }
        });

        it(`keeps the second accent's words readable in ${theme}`, () => {
          for (const typed of SAMPLES) {
            const r = hold(look, theme === 'light' ? { accent2: typed } : { accent2Dark: typed });
            const t = r.tokens[theme];
            expect(contrast(at(t, '--accent-2'), at(t, '--accent-2-fg')), typed).toBeGreaterThanOrEqual(AA_TEXT);
            // Its words are one of the look's own text colours.
            const own = LOOKS[look].tokens[theme];
            expect([own['--accent-2-fg'], own['--fg'], own['--accent-fg']]).toContain(t['--accent-2-fg']);
          }
        });
      }

      it('leaves the look as it is with nothing set', () => {
        const r = hold(look, {});
        expect(r.vars).toEqual({ light: {}, dark: {} });
        expect(r.common).toEqual({});
        expect(r.accentPair).toBeNull();
        expect(r.tokens.light['--bg']).toBe(LOOKS[look].tokens.light['--bg']);
      });

      it("leaves the dark theme to the look when only the light value is set, but the accent's", () => {
        const r = hold(look, { bg: '#fff7ed', surface: '#fffdf8', accent2: '#0f766e', accent: '#1d4ed8' });
        expect(Object.keys(r.vars.dark).filter((k) => k !== '--accent-fg')).toEqual([]);
        expect(r.accentPair?.dark).not.toBe(LOOKS[look].accent.dark);
      });
    });
  }

  it("says per theme whether the pair's accent is the owner's, or only the look's own carried back", () => {
    expect(hold('soft', {}).moved).toEqual({ light: false, dark: false });
    const dark = hold('soft', { accentDark: '#1d4ed8' });
    expect(dark.moved).toEqual({ light: false, dark: true });
    expect(dark.accentPair?.light).toBe(LOOKS.soft.accent.light);
    expect(hold('soft', { accent: '#1d4ed8' }).moved).toEqual({ light: true, dark: true });
  });

  it('keeps a colour that reads as typed, and says where it moved one', () => {
    const kept = hold('workshop', { bg: '#faf7f2', accent2: '#0f766e' });
    expect(kept.held.bg.light).toEqual({ typed: '#faf7f2', shown: '#faf7f2' });
    expect(kept.held.accent2.light).toEqual({ typed: '#0f766e', shown: '#0f766e' });
    const moved = hold('soft', { accent2: '#f59e0b', bg: '#333333' });
    expect(moved.held.bg.light.shown).not.toBe('#333333');
    expect(moved.held.bg.light.shown).toMatch(/^#[0-9a-f]{6}$/);
    // Amber reads with dark words on it, so it is kept and its words are the look's dark ones.
    expect(moved.held.accent2.light.shown).toBe('#f59e0b');
    expect(moved.tokens.light['--accent-2-fg']).toBe(LOOKS.soft.tokens.light['--fg']);
  });

  it("moves a ground toward the look's own, never past it", () => {
    const own = LOOKS.poster.tokens.light;
    expect(holdGround('#000000', at(own, '--bg'), own)).not.toBe('#000000');
    expect(holdGround(at(own, '--bg'), at(own, '--bg'), own)).toBe(own['--bg']);
    // Nothing short of the look's own reads: the look's own.
    expect(holdGround('#808080', '#ffffff', { '--fg': '#777777' })).toBe('#ffffff');
  });

  it('takes no colour that is not one, and writes only the tokens it changed', () => {
    const r = hold('editorial', { bg: 'red; } body { display: none', accent2: 'url(x)', surface: '#12345', accent: '' });
    expect(r.vars).toEqual({ light: {}, dark: {} });
    expect(r.accentPair).toBeNull();
    for (const v of Object.values(hold('soft', { bg: '#123456', accent2: '#abcdef' }).vars.light)) expect(v).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("holds the owner's accent to a worn skin's grounds, not the look's", () => {
    const skin = { light: { '--surface': '#fdf6e3', '--bg': '#eee8d5', '--surface-2': '#f5efdc', '--surface-3': '#e4dcc4' } };
    const r = hold('workshop', { accent: '#ffeb3b' }, skin);
    expect(r.tokens.light['--bg']).toBe('#eee8d5');
    for (const g of GROUNDS) expect(contrast(r.tokens.light['--accent'], at(r.tokens.light, g))).toBeGreaterThanOrEqual(AA_TEXT);
    // A skin value that is no hex is left out.
    expect(hold('workshop', {}, { light: { '--bg': 'red' } }).tokens.light['--bg']).toBe(LOOKS.workshop.tokens.light['--bg']);
  });

  it("holds to the app's own text and edge tokens when it names them", () => {
    const look = { tokens: { light: { ...LOOKS.workshop.tokens.light, '--ink': '#5a5a65' }, dark: LOOKS.workshop.tokens.dark }, accent: LOOKS.workshop.accent };
    const r = holdOwnerTheme(look, { bg: '#9a9a9a' }, { texts: ['--ink'], edges: [] });
    expect(r.held.bg.light.shown).not.toBe('#9a9a9a');
    expect(contrast('#5a5a65', at(r.tokens.light, '--bg'))).toBeGreaterThanOrEqual(AA_TEXT);
    expect(r.faces).toEqual({ heading: null, text: null });
    expect(() => holdOwnerTheme({ tokens: { light: {}, dark: {} }, accent: { light: '#000000', dark: '#ffffff' } }, { bg: '#ffffff' })).toThrow(/no --bg/);
  });

  it('sits beside the older owner-colour pass, which is unchanged', () => {
    const base = { light: { '--bg': '#ffffff', '--surface': '#ffffff', '--surface-2': '#ffffff', '--surface-3': '#ffffff', '--fg': '#111111' }, dark: {} };
    expect(applyTokens({ base, owner: { light: { '--fg-muted': '#cccccc' }, dark: {} } }).moved).toHaveLength(1);
  });
});

describe('the parts', () => {
  it('read a typed colour leniently and nothing else', () => {
    expect(parseHex('#ABC')).toBe('#aabbcc');
    expect(parseHex(' 123456 ')).toBe('#123456');
    for (const bad of ['', '#12345', 'red', null, undefined, '#1234567']) expect(parseHex(bad), String(bad)).toBeNull();
  });

  it('pick the best words, and move a fill and an accent until they read', () => {
    expect(bestText('#000000', ['#111111', '#ffffff'])).toBe('#ffffff');
    expect(bestText('#000000', [])).toBe('#000000');
    const { fill, text } = holdFill('#888888', ['#ffffff']);
    expect(contrast(fill, text)).toBeGreaterThanOrEqual(AA_TEXT);
    expect(holdFill('#ffffff', ['#ffffff']).fill).not.toBe('#ffffff');
    const accent = holdAccent('#ffeb3b', 'light', ['#ffffff'], ['#ffffff']);
    expect(contrast(accent, '#ffffff')).toBeGreaterThanOrEqual(AA_TEXT);
    expect(holdAccent('#1d4ed8', 'dark', ['#000000'], ['#000000'])).not.toBe('#1d4ed8');
  });
});

describe('the faces', () => {
  it("are only those the look allows, and never a script face as text", () => {
    const r = hold('workshop', { headingFace: 'fraunces', textFace: 'serif' });
    expect(r.faces).toEqual({ heading: null, text: 'serif' });
    expect(r.common).toEqual({ '--font-text': FACES.serif.stack });
    expect(hold('soft', { textFace: 'pacifico' }).faces.text).toBeNull();
  });

  it('set the headings and the display face together, and the text apart', () => {
    const r = hold('soft', { headingFace: 'pacifico', textFace: 'nunito' });
    expect(r.common).toEqual({ '--font-display': FACES.pacifico.stack, '--font-heading': FACES.pacifico.stack, '--font-text': FACES.nunito.stack });
  });

  it('are none for a look that offers no choice', () => {
    expect(holdOwnerTheme({ tokens: LOOKS.workshop.tokens, accent: LOOKS.workshop.accent }, { headingFace: 'serif' }, { faces: FACES }).faces).toEqual({ heading: null, text: null });
  });
});

describe('the corners', () => {
  it('are one of three shapes, as the four radius tokens', () => {
    expect(hold('poster', { shape: 'square' }).common).toEqual(SHAPE_RADII.square);
    expect(hold('poster', { shape: 'round' }).common).toEqual(SHAPE_RADII.round);
    expect(hold('poster', { shape: 'blob' }).common).toEqual({});
  });
});

describe("the accent's soft fill", () => {
  it('is a fraction, never a percent: a 10 throws instead of driving the accent to black', () => {
    expect(accentSoftProblem(0.08)).toBeNull();
    expect(accentSoftProblem(1)).toBeNull();
    for (const bad of [0, -0.1, 1.01, 10, 20, Number.NaN, '0.1']) expect(accentSoftProblem(bad), String(bad)).not.toBeNull();
    expect(() => holdOwnerTheme(LOOKS.poster, { accent: '#2f6fed' }, { faces: FACES, accentSoft: { light: 10, dark: 20 } })).toThrow(RangeError);
    expect(() => holdAccent('#2f6fed', 'light', ['#ffffff'], ['#ffffff'], 10)).toThrow(/0\.1 for 10%/);
    expect(holdOwnerTheme(LOOKS.poster, { accent: '#2f6fed' }, { faces: FACES, accentSoft: { light: 0.08, dark: 0.2 } }).held.accent.light.shown).not.toBeNull();
  });
});
