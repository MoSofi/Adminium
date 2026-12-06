// SPDX-License-Identifier: MIT
/**
 * THE SHARED TOKEN SET, its value grammars, and the AA arithmetic.
 *
 * One list for every Adminium app that takes a shop's own skin. A skin sets
 * only the tokens in `SKIN_TOKENS`, each to a value of its typed grammar; the
 * rest are derived from those (the status chips, the focus ring) or are the
 * app's own (its type scale, its figure faces). Every value is checked here,
 * so a value can never carry a `;`, a `}` or anything but what its kind holds.
 *
 * The AA check measures the pairs a skin's colours are used in, per theme, at
 * the WCAG 2.2 thresholds: text 4.5:1, control borders and the focus ring 3:1.
 *
 * Pure: no DOM, no I/O.
 */

/** Colour tokens: `#rrggbb`, lower case, both themes. */
export const COLOR_TOKENS = [
  '--bg',
  '--surface',
  '--surface-2',
  '--surface-3',
  '--border',
  '--border-strong',
  '--border-control',
  '--fg',
  '--fg-muted',
  '--fg-subtle',
  '--accent',
  '--accent-fg',
  '--accent-2',
  '--accent-2-fg',
  '--pos',
  '--warn',
  '--danger',
  '--info',
] as const;
export type ColorToken = (typeof COLOR_TOKENS)[number];

/**
 * Radius tokens: `0px`–`48px`, or `999px` for a pill. `--radius-block` (from
 * 0.3.91) is the corner of a box that is no control (a note, a summary row, a
 * text box): a skin may set it; where it doesn't, the kit derives it from the
 * control's corner, capped (`RADIUS_BLOCK_DERIVED`), so a skin whose controls
 * are pills never turns a box into an ellipse.
 */
export const RADIUS_TOKENS = ['--radius-card', '--radius-control', '--radius-chip', '--radius-pill', '--radius-block'] as const;

/** `--radius-block` where a skin leaves it out: the control's corner, at most 14px. */
export const RADIUS_BLOCK_DERIVED = 'min(var(--radius-control), 14px)';

/** Shadow tokens: one to three layers, each drawn in `var(--shadow-color)`. */
export const SHADOW_TOKENS = ['--shadow', '--shadow-md', '--shadow-lg'] as const;

/** Face tokens: the skin's declared families, then generic keywords. */
export const FACE_TOKENS = ['--font-display', '--font-heading', '--font-text', '--font-mono'] as const;

/** Every token a skin may set, in the order they are written. */
export const SKIN_TOKENS = [...COLOR_TOKENS, '--shadow-color', ...SHADOW_TOKENS, ...RADIUS_TOKENS, ...FACE_TOKENS, '--scrim-photo'] as const;
export type SkinToken = (typeof SKIN_TOKENS)[number];

/** Tokens the kit derives from a skin's colours; a skin never sets them. */
export const DERIVED_TOKENS = ['--pos-soft', '--warn-soft', '--danger-soft', '--info-soft', '--focus-ring'] as const;

/**
 * Tokens each app owns: its own skins set them, a private skin may not (in
 * kit 1.0). Named here once so every app uses the same names.
 */
export const APP_TOKENS = [
  '--text-2xs',
  '--text-xs',
  '--text-sm',
  '--text-md',
  '--text-base',
  '--text-lg',
  '--text-xl',
  '--text-2xl',
  '--text-3xl',
  '--text-4xl',
  '--weight-normal',
  '--weight-medium',
  '--weight-semibold',
  '--weight-bold',
  '--weight-heavy',
  '--app-font-text',
  '--app-font-mono',
  '--scrim-fg',
] as const;

/** Tokens that only need one value: the light one is used in dark too when dark leaves it out. */
const ONE_VALUE: ReadonlySet<string> = new Set([...RADIUS_TOKENS, ...SHADOW_TOKENS, ...FACE_TOKENS]);

/** The share of a status colour in its chip, over `--surface`. */
export const CHIP_SHARE = 12;

/** A photo scrim's least opacity. */
export const SCRIM_MIN_ALPHA = 0.6;

/** The text drawn on a photo scrim. */
export const SCRIM_FG = '#ffffff';

/** Generic family keywords a face token may end with. */
export const GENERIC_FACES = ['system-ui', 'sans-serif', 'serif', 'monospace', 'ui-sans-serif', 'ui-serif', 'ui-monospace'] as const;

/** A declared face's family name: letters, digits and single spaces. */
export const FAMILY_RE = /^[A-Za-z0-9]+( [A-Za-z0-9]+){0,5}$/;

const HEX_RE = /^#[0-9a-f]{6}$/;
const RGBA_RE = /^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(0|1|0?\.\d{1,3}|1\.0{1,3})\s*\)$/;
const RADIUS_RE = /^(\d{1,2})px$/;
const PX_RE = /^(-?)(\d{1,2}(?:\.\d)?)px$|^0$/;
/** The most a shadow layer may reach: it paints on rules screens too. */
export const SHADOW_CAPS = { offset: 32, blur: 64, spread: 8, alpha: 0.6 } as const;

/** An `rgba(…)` value, read; null when it isn't one. */
export function parseRgba(value: string): { r: number; g: number; b: number; a: number } | null {
  const m = RGBA_RE.exec(value);
  if (m === null) return null;
  const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const a = Number(m[4]);
  if (r > 255 || g > 255 || b > 255 || a > 1) return null;
  return { r, g, b, a };
}

/** Why a value is wrong for its token, or null when it is right. */
export function tokenValueProblem(token: string, value: unknown, declaredFamilies: ReadonlySet<string> = new Set(), reservedFamilies: ReadonlySet<string> = new Set()): string | null {
  if (typeof value !== 'string') return 'must be text';
  if (value.length > 300) return 'is too long';
  if ((COLOR_TOKENS as readonly string[]).includes(token)) return HEX_RE.test(value) ? null : 'must be a colour written #rrggbb (lower case)';
  if (token === '--shadow-color') {
    const rgba = parseRgba(value);
    if (rgba === null) return 'must be rgba(r, g, b, a)';
    return rgba.a <= SHADOW_CAPS.alpha ? null : `must be at most ${String(SHADOW_CAPS.alpha * 100)}% opaque`;
  }
  if ((RADIUS_TOKENS as readonly string[]).includes(token)) {
    const m = RADIUS_RE.exec(value);
    if (value === '999px' || (m !== null && Number(m[1]) <= 48)) return null;
    return 'must be 0px to 48px, or 999px';
  }
  if ((SHADOW_TOKENS as readonly string[]).includes(token)) {
    if (value.trim() === 'none') return null;
    const layers = value.split(',').map((layer) => layer.trim());
    if (layers.length > 3) return 'must have at most three layers';
    for (const layer of layers) {
      const words = layer.split(/\s+/);
      if (words[0] === 'inset') words.shift();
      if (words.pop() !== 'var(--shadow-color)' || words.length < 2 || words.length > 4) return 'must be layers of "x y [blur [spread]] var(--shadow-color)", or none';
      const px = words.map((word) => {
        const m = PX_RE.exec(word);
        return m === null ? null : word === '0' ? 0 : Number(m[2]) * (m[1] === '-' ? -1 : 1);
      });
      if (px.some((n) => n === null)) return 'must give lengths in px';
      const [x, y, blur = 0, spread = 0] = px as number[];
      if (Math.abs(x ?? 0) > SHADOW_CAPS.offset || Math.abs(y ?? 0) > SHADOW_CAPS.offset) return `may move a shadow at most ${String(SHADOW_CAPS.offset)}px`;
      if (blur < 0 || blur > SHADOW_CAPS.blur) return `may blur at most ${String(SHADOW_CAPS.blur)}px`;
      if (Math.abs(spread) > SHADOW_CAPS.spread) return `may spread at most ${String(SHADOW_CAPS.spread)}px`;
    }
    return null;
  }
  if ((FACE_TOKENS as readonly string[]).includes(token)) return faceProblem(value, declaredFamilies, reservedFamilies);
  if (token === '--scrim-photo') {
    const rgba = parseRgba(value);
    if (rgba === null) return 'must be rgba(r, g, b, a)';
    if (rgba.a < SCRIM_MIN_ALPHA) return `must be at least ${String(SCRIM_MIN_ALPHA * 100)}% opaque`;
    return null;
  }
  return 'is not a token a skin may set';
}

/** A family name as compared: lower case, single spaces. */
export function familyKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function faceProblem(value: string, declared: ReadonlySet<string>, reserved: ReadonlySet<string>): string | null {
  const parts = value.split(',').map((part) => part.trim());
  if (parts.length === 0 || parts.length > 6) return 'must name one to six families';
  let generic = false;
  for (const part of parts) {
    if ((GENERIC_FACES as readonly string[]).includes(part)) {
      generic = true;
      continue;
    }
    if (generic) return 'must list the skin\'s own families before the generic ones';
    const m = /^'([^']*)'$/.exec(part) ?? /^"([^"]*)"$/.exec(part);
    if (m === null || !FAMILY_RE.test(m[1] ?? '')) return `has "${part}": a family is written in quotes`;
    // The skin's own families, or the app's own served ones by name (never declared by the skin).
    if (!declared.has(m[1] ?? '') && !reserved.has(familyKey(m[1] ?? ''))) return `names "${m[1] ?? ''}", which the skin's faces don't declare`;
  }
  return generic ? null : 'must end with a generic family (sans-serif, serif, monospace…)';
}

/** One theme's tokens, as written in skin.json. */
export type ThemeTokens = Partial<Record<SkinToken, string>>;

/** The tokens per theme, after dark has taken the light values it left out. */
export interface ResolvedTokens {
  light: Record<string, string>;
  dark: Record<string, string>;
}

/** Fill dark's one-value tokens from light. */
export function resolveTokens(tokens: { light: ThemeTokens; dark: ThemeTokens }): ResolvedTokens {
  const light: Record<string, string> = { ...tokens.light };
  const dark: Record<string, string> = { ...tokens.dark };
  for (const [key, value] of Object.entries(light)) if (ONE_VALUE.has(key) && dark[key] === undefined && value !== undefined) dark[key] = value;
  return { light, dark };
}

/** Whether a token needs a value in both themes. */
export function needsBothThemes(token: string): boolean {
  return (COLOR_TOKENS as readonly string[]).includes(token) || token === '--shadow-color' || token === '--scrim-photo';
}

// ── colour arithmetic ────────────────────────────────────────────────────────

/** `#rrggbb` → [r, g, b]; throws on anything else. */
export function hexToRgb(hex: string): [number, number, number] {
  if (!HEX_RE.test(hex)) throw new Error(`not a #rrggbb colour: ${hex}`);
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

export function rgbToHex([r, g, b]: readonly [number, number, number]): string {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of `#rrggbb`. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio of two `#rrggbb` colours. */
export function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** `a` at `share`% over `b`, as `color-mix(in srgb, a share%, b)` draws it. */
export function mix(a: string, b: string, share: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const p = share / 100;
  return rgbToHex([A[0] * p + B[0] * (1 - p), A[1] * p + B[1] * (1 - p), A[2] * p + B[2] * (1 - p)]);
}

/** An `rgba()` drawn over an opaque `#rrggbb` ground. */
export function over(rgba: { r: number; g: number; b: number; a: number }, ground: string): string {
  const G = hexToRgb(ground);
  return rgbToHex([rgba.r * rgba.a + G[0] * (1 - rgba.a), rgba.g * rgba.a + G[1] * (1 - rgba.a), rgba.b * rgba.a + G[2] * (1 - rgba.a)]);
}

/** A derived token: `[from, over, share]` is `from` at `share`% over `over`. */
/** A share for both themes, or (kit 1.2) one per theme. */
export type DerivedShare = number | Readonly<{ light: number; dark: number }>;
export type Derivation = readonly [string, string, DerivedShare];

/** A derivation's share in one theme. */
export function shareIn(share: DerivedShare, theme: 'light' | 'dark'): number {
  return typeof share === 'number' ? share : share[theme];
}

/** The kit's own derived tokens, before an app's. */
export const KIT_DERIVED: Readonly<Record<string, Derivation>> = {
  '--pos-soft': ['--pos', '--surface', CHIP_SHARE],
  '--warn-soft': ['--warn', '--surface', CHIP_SHARE],
  '--danger-soft': ['--danger', '--surface', CHIP_SHARE],
  '--info-soft': ['--info', '--surface', CHIP_SHARE],
};

/** The derived values of one theme, as hex: the kit's, then the app's own list. */
export function deriveTheme(theme: Readonly<Record<string, string>>, appDerived: Readonly<Record<string, Derivation>> = {}, which: 'light' | 'dark' = 'light'): Record<string, string> {
  const out: Record<string, string> = {};
  const read = (name: string): string | undefined => out[name] ?? theme[name];
  for (const [name, [from, ground, share]] of Object.entries({ ...KIT_DERIVED, ...appDerived })) {
    const a = read(from);
    const b = read(ground);
    if (a !== undefined && b !== undefined && HEX_RE.test(a) && HEX_RE.test(b)) out[name] = mix(a, b, shareIn(share, which));
  }
  const accent = read('--accent');
  if (accent !== undefined) out['--focus-ring'] = accent;
  return out;
}

// ── the AA pairs ─────────────────────────────────────────────────────────────

export interface AaPair {
  theme: 'light' | 'dark';
  fg: string;
  on: string;
  ratio: number;
  need: number;
}

const GROUNDS = ['--bg', '--surface', '--surface-2', '--surface-3'] as const;
const TEXTS = ['--fg', '--fg-muted', '--fg-subtle', '--accent', '--pos', '--warn', '--danger', '--info'] as const;

/**
 * Every pair a skin's colours are drawn in, measured. Missing colours are
 * skipped here: the envelope check refuses a theme that leaves one out.
 */
export function aaPairs(tokens: ResolvedTokens): AaPair[] {
  const out: AaPair[] = [];
  for (const theme of ['light', 'dark'] as const) {
    const t = tokens[theme];
    const derived = deriveTheme(t, {}, theme);
    const add = (fg: string, on: string, need: number, fgValue = t[fg], onValue = t[on]) => {
      if (fgValue === undefined || onValue === undefined || !HEX_RE.test(fgValue) || !HEX_RE.test(onValue)) return;
      out.push({ theme, fg, on, ratio: contrast(fgValue, onValue), need });
    };
    for (const ground of GROUNDS) {
      for (const text of TEXTS) add(text, ground, 4.5);
      add('--border-control', ground, 3);
      add('--focus-ring', ground, 3, t['--accent']);
    }
    add('--accent-fg', '--accent', 4.5);
    add('--accent-2-fg', '--accent-2', 4.5);
    for (const tone of ['--pos', '--warn', '--danger', '--info'] as const) add(tone, `${tone}-soft`, 4.5, t[tone], derived[`${tone}-soft`]);
    const scrim = parseRgba(t['--scrim-photo'] ?? '');
    if (scrim !== null) {
      // The worst case is a white photo: the scrim over white, under white text.
      out.push({ theme, fg: '--scrim-fg', on: '--scrim-photo over white', ratio: contrast(SCRIM_FG, over(scrim, '#ffffff')), need: 4.5 });
    }
  }
  return out;
}

/** A pair an app draws on its own derived tokens: `fg` on `on`, at least `need`. */
export interface AppAaPair {
  fg: string;
  on: string;
  need: number;
}

/** The app's own pairs, measured on its derived tokens over the skin's. */
export function appAaPairs(tokens: ResolvedTokens, pairs: readonly AppAaPair[], appDerived: Readonly<Record<string, Derivation>> = {}): AaPair[] {
  const out: AaPair[] = [];
  for (const theme of ['light', 'dark'] as const) {
    const all = { ...tokens[theme], ...deriveTheme(tokens[theme], appDerived, theme) };
    for (const pair of pairs) {
      const fg = all[pair.fg];
      const on = all[pair.on];
      if (fg === undefined || on === undefined || !HEX_RE.test(fg) || !HEX_RE.test(on)) continue;
      out.push({ theme, fg: pair.fg, on: pair.on, ratio: contrast(fg, on), need: pair.need });
    }
  }
  return out;
}

/** The pairs below their threshold: the kit's, then the app's own. */
export function aaFailures(tokens: ResolvedTokens, app: { pairs?: readonly AppAaPair[]; derived?: Readonly<Record<string, Derivation>> } = {}): AaPair[] {
  return [...aaPairs(tokens), ...appAaPairs(tokens, app.pairs ?? [], app.derived ?? {})].filter((pair) => pair.ratio < pair.need);
}

/**
 * `color` moved toward black or white, a step at a time, until it reads on
 * `ground` at `need`; the colour itself when it already does.
 */
export function untilItReads(color: string, ground: string, need: number): string {
  if (contrast(color, ground) >= need) return color;
  const target = luminance(ground) > 0.18 ? '#000000' : '#ffffff';
  for (let share = 5; share <= 100; share += 5) {
    const moved = mix(target, color, share);
    if (contrast(moved, ground) >= need) return moved;
  }
  return target;
}

/** A value the owner set that had to move to read, and what it became. */
export interface MovedValue {
  theme: 'light' | 'dark';
  token: string;
  from: string;
  to: string;
}

/**
 * THE LAYERS, in order: the app's built-in skin, a skin package over it, the
 * owner's own values over both. The skin's colours were checked when it
 * was attached; the owner's are moved until each text pair reads, and every
 * move is reported ("Shown as #xxxxxx", D11).
 *
 * @deprecated Kept as it is for apps that call it. It moves an owner's text
 * colours only and never holds a ground; `holdOwnerTheme` holds the whole
 * owner theme (grounds, accent, second accent, faces, corners) to AA.
 */
export function applyTokens(layers: { base: ResolvedTokens; skin?: ResolvedTokens | null; owner?: ResolvedTokens | null }): { tokens: ResolvedTokens; moved: MovedValue[] } {
  const merged: ResolvedTokens = {
    light: { ...layers.base.light, ...(layers.skin?.light ?? {}) },
    dark: { ...layers.base.dark, ...(layers.skin?.dark ?? {}) },
  };
  const moved: MovedValue[] = [];
  for (const theme of ['light', 'dark'] as const) {
    const owner = layers.owner?.[theme] ?? {};
    for (const [token, value] of Object.entries(owner)) {
      if (tokenValueProblem(token, value, new Set(), new Set()) !== null && !(FACE_TOKENS as readonly string[]).includes(token)) continue;
      merged[theme][token] = value;
    }
    // Each owner colour that is drawn as text must read on every ground it meets.
    for (const token of Object.keys(owner)) {
      const value = merged[theme][token];
      if (value === undefined || !HEX_RE.test(value)) continue;
      let next = value;
      if ((TEXTS as readonly string[]).includes(token)) for (const ground of GROUNDS) next = untilItReads(next, merged[theme][ground] ?? '#ffffff', 4.5);
      if (token === '--accent-fg' || token === '--accent') {
        const fg = merged[theme]['--accent-fg'];
        const bg = merged[theme]['--accent'];
        if (fg !== undefined && bg !== undefined && HEX_RE.test(fg) && HEX_RE.test(bg) && contrast(fg, bg) < 4.5) merged[theme]['--accent-fg'] = untilItReads(fg, bg, 4.5);
      }
      if (next !== value) {
        merged[theme][token] = next;
        moved.push({ theme, token, from: value, to: next });
      }
    }
  }
  return { tokens: merged, moved };
}
