// SPDX-License-Identifier: MIT
/**
 * THE OWNER'S THEME, HELD TO AA: an owner's colours, faces and corners over a
 * look (an app's built-in skin), as the token values the app puts on its
 * root.
 *
 * What an owner may set, each empty by default so the look decides: the
 * accent, a second accent, the page background and the surface, each a light
 * value and an optional dark one; a heading face and a text face from the
 * look's own list; the corners. Nothing typed reaches the page: a colour that
 * is no hex is no colour, a face off the look's list is no face, and every
 * value written is one worked out here.
 *
 * How each colour is held, in each theme, against the look's own tokens:
 *   - THE GROUNDS (the page background, the surface and the two surfaces
 *     worked out from it) must carry every text token of the look at 4.5:1
 *     and every control edge at 3:1. One that does not is moved, a step at a
 *     time, toward the look's own ground, which does.
 *   - THE ACCENT is words on those grounds and on its own soft fill, and a
 *     fill under its text colour. Its text colour is worked out (the look's
 *     accent text or its words colour, whichever reads better), and the
 *     accent is darkened (light) or lightened (dark) until each reads at 4.5.
 *     The dark accent, left empty, is the light one, lightened.
 *   - THE SECOND ACCENT is a fill with words on it: the look's text colour
 *     that reads best on it is chosen, and the fill is moved away from it
 *     until it reads at 4.5.
 * A dark value left empty is the look's own, except the accent's, which
 * follows the light one.
 *
 * Which tokens are text and which are edges is the app's to say (`texts`,
 * `edges`); the defaults are the kit's own text tokens and control edge.
 * This sits beside `applyTokens`, which only moves owner text colours and
 * never a ground.
 *
 * Pure.
 */
import { contrast, hexToRgb, rgbToHex } from './tokens.js';
import { SHAPE_RADII, allowedFace, isShape, type FaceCatalogue } from './look.js';

/** A theme's name. */
export type ThemeName = 'light' | 'dark';

/** AA for text of any size. */
export const AA_TEXT = 4.5;
/** AA for a control's own edge, and the focus ring, against what it sits on. */
export const AA_EDGE = 3;

/** The grounds an owner's colours are held to, in the order the accent meets them. */
export const HOLD_GROUNDS = ['--surface', '--bg', '--surface-2', '--surface-3'] as const;

/** The text tokens a ground must carry at 4.5:1, by default. */
export const HOLD_TEXTS = ['--fg', '--fg-muted', '--fg-subtle', '--pos', '--warn', '--danger', '--info'] as const;

/** The control edges a ground must carry at 3:1, by default. */
export const HOLD_EDGES = ['--border-control'] as const;

/** A look's colours in one theme, as `#rrggbb`: its grounds, its text and edge tokens, its accents' text colours. */
export type HoldTokens = Readonly<Record<string, string>>;

/** What the theme layer knows of a look. */
export interface HoldLook {
  /**
   * Its colours in each theme. Needs at least the grounds, the texts and
   * edges, `--fg`, `--accent-fg`, `--accent-2-fg`. Give `--accent-2` too (the
   * look's own second accent, even where it is its words' colour): the held
   * tokens carry it only when the look does, and a Skin pane shows it as the
   * skin's own.
   */
  tokens: Readonly<Record<ThemeName, HoldTokens>>;
  /** Its own accent in each theme (the owner's replaces it). */
  accent: Readonly<Record<ThemeName, string>>;
  /** The faces an owner may choose for headings and for text; absent, no face choice. */
  faces?: { heading: readonly string[]; text: readonly string[] };
}

/** What the owner set, as a settings row holds it: each null where the look decides. */
export interface OwnerTheme {
  accent?: string | null;
  accentDark?: string | null;
  accent2?: string | null;
  accent2Dark?: string | null;
  bg?: string | null;
  bgDark?: string | null;
  surface?: string | null;
  surfaceDark?: string | null;
  headingFace?: string | null;
  textFace?: string | null;
  shape?: string | null;
}

export const OWNER_COLOURS = ['accent', 'accent2', 'bg', 'surface'] as const;
export type OwnerColour = (typeof OWNER_COLOURS)[number];

/** A colour as the owner typed it (parsed) and as it is shown, in one theme; both null where the look decides. */
export interface HeldColour {
  typed: string | null;
  shown: string | null;
}

/** The look's grounds a worn skin package replaces, where it sets them. */
export type GroundsOverride = Partial<Record<'--accent-fg' | '--bg' | '--surface' | '--surface-2' | '--surface-3', string>>;

export interface HoldOptions {
  /** Text tokens every ground must carry at 4.5:1. Default `HOLD_TEXTS`. */
  texts?: readonly string[];
  /** Control edges every ground must carry at 3:1. Default `HOLD_EDGES`. */
  edges?: readonly string[];
  /** A worn skin package's grounds, per theme, over the look's. */
  skin?: Partial<Record<ThemeName, GroundsOverride>>;
  /** Every face the app knows, by id: a face's stack, and whether it is a script face (headings only). */
  faces?: FaceCatalogue;
  /**
   * The share of the accent in its soft fill over the deepest ground, per
   * theme, as a FRACTION above 0 and at most 1: `0.1` is the 10% an app's
   * `--accent-soft` speaks of. Default 0.1 light, 0.2 dark. Anything else
   * (a percent such as 10) throws a RangeError.
   */
  accentSoft?: Readonly<Record<ThemeName, number>>;
}

export interface HeldTheme {
  /** Each theme's token values: the look's, with the owner's held over them, and the accent in force. */
  tokens: Record<ThemeName, Record<string, string> & { '--accent': string }>;
  /** What the app writes per theme: only the tokens the owner changed. */
  vars: Record<ThemeName, Record<string, string>>;
  /** What the app writes whatever the theme: the faces and the corners. */
  common: Record<string, string>;
  /** Each colour as typed and as shown, per theme: a Look screen's "Shown as". */
  held: Record<OwnerColour, Record<ThemeName, HeldColour>>;
  /** The accent in each theme where the owner set one or their grounds moved the look's own; null where the look's stands. */
  accentPair: { light: string; dark: string } | null;
  /**
   * Per theme, whether its accent in `accentPair` is the owner's: typed in
   * that theme (or the light one the dark follows), or the look's own moved by
   * their grounds. False where the pair only carries the look's own accent
   * back because the other theme moved: an app writes a theme's accent (and
   * the names it derives from it) only where this is true. Always set by
   * `holdOwnerTheme` from 0.3.91; optional so a type built on this one needs
   * no change.
   */
  moved?: Record<ThemeName, boolean>;
  /** The faces in force, or null where the look's own are. */
  faces: { heading: string | null; text: string | null };
}

// The arithmetic below keeps fractions between steps (no rounding until a
// colour is read), so a held colour is the same to the last digit wherever it
// is worked out.
type Rgb = readonly [number, number, number];
const rgbOf = (hex: string): Rgb => hexToRgb(hex);
const mixRgb = (a: Rgb, b: Rgb, share: number): Rgb => [a[0] * share + b[0] * (1 - share), a[1] * share + b[1] * (1 - share), a[2] * share + b[2] * (1 - share)];
const mixHex = (a: string, b: string, share: number): string => rgbToHex(mixRgb(rgbOf(a), rgbOf(b), share));

/** `#rgb`, `#rrggbb` or the same without `#`, as `#rrggbb` in lower case; anything else null. */
export function parseHex(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(raw)) return `#${[...raw].map((c) => c + c).join('')}`;
  return /^[0-9a-f]{6}$/.test(raw) ? `#${raw}` : null;
}

const readOn = (ground: string, tokens: HoldTokens, texts: readonly string[], edges: readonly string[]): boolean =>
  texts.every((t) => tokens[t] === undefined || contrast(tokens[t], ground) >= AA_TEXT) && edges.every((t) => tokens[t] === undefined || contrast(tokens[t], ground) >= AA_EDGE);

/** A ground moved toward the look's own until it carries every text and edge; the look's own where nothing short of it does. */
export function holdGround(typed: string, own: string, tokens: HoldTokens, texts: readonly string[] = HOLD_TEXTS, edges: readonly string[] = HOLD_EDGES): string {
  if (readOn(typed, tokens, texts, edges)) return typed;
  for (let share = 0.96; share > 0; share -= 0.04) {
    const c = mixHex(typed, own, share);
    if (readOn(c, tokens, texts, edges)) return c;
  }
  return own;
}

/** The text colour that reads best on a fill, of those given. */
export function bestText(fill: string, candidates: readonly string[]): string {
  return candidates.reduce((best, c) => (contrast(c, fill) > contrast(best, fill) ? c : best), candidates[0] ?? '#000000');
}

/** What an accent is read against: its text colour (the better of those given), each ground, its soft fill on the deepest. */
function accentWorst(accent: string, soft: number, fgs: readonly string[], grounds: readonly string[]): number {
  const deepest = grounds[grounds.length - 1] ?? '#ffffff';
  const fg = bestText(accent, fgs);
  return Math.min(contrast(accent, fg), ...grounds.map((g) => contrast(accent, g)), contrast(accent, mixHex(accent, deepest, soft)));
}

/** Why a soft-fill share can't be one, or null: a fraction above 0 and at most 1 (0.1 is 10%). */
export function accentSoftProblem(share: unknown): string | null {
  if (typeof share !== 'number' || !Number.isFinite(share)) return 'is no number';
  if (share <= 0 || share > 1) return `is a fraction above 0 and at most 1 (0.1 for 10%), not ${String(share)}`;
  return null;
}

const softOf = (share: number): number => {
  const problem = accentSoftProblem(share);
  if (problem !== null) throw new RangeError(`accentSoft ${problem}`);
  return share;
};

/** The accent darkened (light) or lightened (dark) in small steps until it reads at 4.5:1 everywhere it is drawn. */
export function holdAccent(typed: string, theme: ThemeName, fgs: readonly string[], grounds: readonly string[], soft: number = theme === 'light' ? 0.1 : 0.2): string {
  softOf(soft);
  const to: Rgb = theme === 'light' ? [0, 0, 0] : [255, 255, 255];
  let c = rgbOf(typed);
  for (let step = 0; step < 60 && accentWorst(rgbToHex(c), soft, fgs, grounds) < AA_TEXT; step++) c = mixRgb(c, to, 0.94);
  return rgbToHex(c);
}

/** A fill moved away from the words on it until they read: the words chosen again at each step. */
export function holdFill(typed: string, candidates: readonly string[]): { fill: string; text: string } {
  let fill = typed;
  for (let step = 0; step < 60; step++) {
    const text = bestText(fill, candidates);
    if (contrast(fill, text) >= AA_TEXT) return { fill, text };
    // Away from the words: toward black under light words, toward white under dark ones.
    const light = contrast(text, '#000000') > contrast(text, '#ffffff');
    fill = mixHex(fill, light ? '#000000' : '#ffffff', 0.92);
  }
  return { fill, text: bestText(fill, candidates) };
}

const HEX_RE = /^#[0-9a-f]{6}$/i;

function baseOf(look: HoldLook, theme: ThemeName, skin: GroundsOverride | undefined): Record<string, string> {
  const own: Record<string, string> = {};
  for (const [k, v] of Object.entries(look.tokens[theme])) own[k] = v.toLowerCase();
  for (const [k, v] of Object.entries(skin ?? {})) if (typeof v === 'string' && HEX_RE.test(v)) own[k] = v.toLowerCase();
  return own;
}

function typedOf(owner: OwnerTheme, colour: OwnerColour, theme: ThemeName): string | null {
  const light = { accent: owner.accent, accent2: owner.accent2, bg: owner.bg, surface: owner.surface }[colour];
  const dark = { accent: owner.accentDark, accent2: owner.accent2Dark, bg: owner.bgDark, surface: owner.surfaceDark }[colour];
  return parseHex(theme === 'light' ? light : dark);
}

const need = (tokens: Readonly<Record<string, string>>, name: string): string => {
  const value = tokens[name];
  if (value === undefined) throw new Error(`the look has no ${name}`);
  return value;
};

/**
 * The owner's theme over a look, every colour held. Pure: the app's
 * customer side and its staff side's Look screen both call it, so the
 * "Shown as" the owner reads is what shoppers see.
 */
export function holdOwnerTheme(look: HoldLook, owner: OwnerTheme, options: HoldOptions = {}): HeldTheme {
  const texts = options.texts ?? HOLD_TEXTS;
  const edges = options.edges ?? HOLD_EDGES;
  const held = Object.fromEntries(OWNER_COLOURS.map((c) => [c, { light: { typed: null, shown: null }, dark: { typed: null, shown: null } }])) as HeldTheme['held'];
  const tokens = {} as HeldTheme['tokens'];
  const vars: HeldTheme['vars'] = { light: {}, dark: {} };
  const accentLight = parseHex(owner.accent);
  const pair: Partial<Record<ThemeName, string>> = {};

  for (const theme of ['light', 'dark'] as const) {
    const base = baseOf(look, theme, options.skin?.[theme]);
    const t: Record<string, string> = { ...base };
    const set = (token: string, value: string) => {
      t[token] = value;
      if (value !== base[token]) vars[theme][token] = value;
    };

    // The page background, then the surface and the two worked out from it.
    const bg = typedOf(owner, 'bg', theme);
    if (bg !== null) {
      const shown = holdGround(bg, need(base, '--bg'), base, texts, edges);
      held.bg[theme] = { typed: bg, shown };
      set('--bg', shown);
    }
    const surface = typedOf(owner, 'surface', theme);
    if (surface !== null) {
      const shown = holdGround(surface, need(base, '--surface'), base, texts, edges);
      held.surface[theme] = { typed: surface, shown };
      set('--surface', shown);
      set('--surface-2', holdGround(mixHex(shown, need(t, '--bg'), 0.5), need(base, '--surface-2'), base, texts, edges));
      set('--surface-3', holdGround(mixHex(shown, need(base, '--fg'), 0.93), need(base, '--surface-3'), base, texts, edges));
    }
    const grounds = HOLD_GROUNDS.map((g) => need(t, g));

    // The accent: the dark one follows the light one where it is left empty.
    const own = look.accent[theme].toLowerCase();
    const accentTyped = theme === 'light' ? accentLight : (parseHex(owner.accentDark) ?? accentLight);
    const fgs = [need(base, '--accent-fg'), need(base, '--fg')];
    const soft = softOf(options.accentSoft?.[theme] ?? (theme === 'light' ? 0.1 : 0.2));
    let accent = own;
    if (accentTyped !== null) {
      accent = holdAccent(accentTyped, theme, fgs, grounds, soft);
      held.accent[theme] = { typed: accentTyped, shown: accent };
      set('--accent-fg', bestText(accent, fgs));
    } else if (bg !== null || surface !== null) {
      // The look's own accent, held to the owner's grounds too.
      accent = holdAccent(own, theme, fgs, grounds, soft);
    }
    if (accent !== own || accentTyped !== null) pair[theme] = accent;

    // The second accent: a fill, its words the look's that read best on it.
    const accent2 = typedOf(owner, 'accent2', theme);
    if (accent2 !== null) {
      const { fill, text } = holdFill(accent2, [need(base, '--accent-2-fg'), need(base, '--fg'), need(base, '--accent-fg')]);
      held.accent2[theme] = { typed: accent2, shown: fill };
      set('--accent-2', fill);
      set('--accent-2-fg', text);
    }

    tokens[theme] = { ...t, '--accent': accent };
  }

  // The faces: the look's own list only, never a script face as text. The display face follows the headings.
  const common: Record<string, string> = {};
  const catalogue = options.faces ?? {};
  const heading = look.faces === undefined ? null : allowedFace(look.faces, 'heading', owner.headingFace, catalogue);
  const text = look.faces === undefined ? null : allowedFace(look.faces, 'text', owner.textFace, catalogue);
  if (heading !== null) {
    common['--font-display'] = catalogue[heading]?.stack ?? '';
    common['--font-heading'] = catalogue[heading]?.stack ?? '';
  }
  if (text !== null) common['--font-text'] = catalogue[text]?.stack ?? '';
  if (isShape(owner.shape)) Object.assign(common, SHAPE_RADII[owner.shape]);

  const accentPair = pair.light === undefined && pair.dark === undefined ? null : { light: pair.light ?? look.accent.light, dark: pair.dark ?? look.accent.dark };
  return { tokens, vars, common, held, faces: { heading, text }, accentPair, moved: { light: pair.light !== undefined, dark: pair.dark !== undefined } };
}
