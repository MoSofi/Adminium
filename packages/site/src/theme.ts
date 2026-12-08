// SPDX-License-Identifier: MIT
/**
 * A SITE'S LOOK, BY TOKENS. A theme holds typed values only: colours written
 * `#rrggbb`, corners, shadows, density and text scale from closed lists,
 * faces by family name from the theme's own face list. No free string ever
 * reaches CSS, so a value can never carry a `;`, a `}` or a `url(…)`.
 *
 * `themeVariables` turns a theme into the custom properties the renderer
 * sets on the site's root element (never `:root`, so a site drawn inside the
 * canvas never restyles the Designer around it). Elements name tokens, never
 * literals: `site.css` reads `var(--site-accent)` and its kin.
 *
 * Pure.
 */
import { SITE_CAPS, SITE_COLOR_TOKENS, SITE_RADII, SITE_SHADOWS, SITE_SYSTEM_FACES, type SiteColorToken, type SiteTheme } from './document.js';
import { FAMILY_RE } from './links.js';

const HEX_RE = /^#[0-9a-f]{6}$/;
const WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900];

export interface ThemeProblem {
  path: string;
  message: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The families a theme's fonts may name: its own faces and the system stacks. */
export function themeFamilies(theme: Pick<SiteTheme, 'fonts'>): string[] {
  return [...theme.fonts.faces.map((face) => face.family), ...SITE_SYSTEM_FACES];
}

/**
 * Every reason a value is not a theme, each with its place under `at`.
 * `lenient` notes unknown keys instead of refusing them (a newer engine's
 * theme read by an older one).
 */
export function themeProblems(value: unknown, at = 'theme', lenient = false): { problems: ThemeProblem[]; unknown: string[] } {
  const problems: ThemeProblem[] = [];
  const unknown: string[] = [];
  const problem = (path: string, message: string) => problems.push({ path, message });
  const extra = (path: string, record: Record<string, unknown>, allowed: readonly string[]) => {
    for (const key of Object.keys(record)) {
      if (allowed.includes(key)) continue;
      if (lenient) unknown.push(`${path}.${key}`);
      else problem(`${path}.${key}`, 'unknown key');
    }
  };
  if (!isRecord(value)) return { problems: [{ path: at, message: 'a theme is { colors, fonts, radius, shadow, density, scale }' }], unknown };
  extra(at, value, ['colors', 'fonts', 'radius', 'shadow', 'density', 'scale']);

  const colors = value['colors'];
  if (!isRecord(colors)) problem(`${at}.colors`, 'colors is { light, dark? }');
  else {
    extra(`${at}.colors`, colors, ['light', 'dark']);
    for (const which of ['light', 'dark'] as const) {
      const set = colors[which];
      if (set === undefined && which === 'dark') continue;
      const path = `${at}.colors.${which}`;
      if (!isRecord(set)) {
        problem(path, `${which} sets every colour token`);
        continue;
      }
      extra(path, set, SITE_COLOR_TOKENS);
      for (const token of SITE_COLOR_TOKENS) {
        const hex = set[token];
        if (typeof hex !== 'string' || !HEX_RE.test(hex)) problem(`${path}.${token}`, 'is a colour written #rrggbb (lower case)');
      }
    }
  }

  const fonts = value['fonts'];
  if (!isRecord(fonts)) problem(`${at}.fonts`, 'fonts is { faces, heading, body }');
  else {
    extra(`${at}.fonts`, fonts, ['faces', 'heading', 'body']);
    const faces = fonts['faces'];
    const families: string[] = [...SITE_SYSTEM_FACES];
    if (!Array.isArray(faces) || faces.length > SITE_CAPS.faces) problem(`${at}.fonts.faces`, `faces lists up to ${String(SITE_CAPS.faces)} faces`);
    else
      faces.forEach((face, i) => {
        const path = `${at}.fonts.faces.${String(i)}`;
        if (!isRecord(face)) {
          problem(path, 'a face is { family, weights, italic? }');
          return;
        }
        extra(path, face, ['family', 'weights', 'italic']);
        const family = face['family'];
        if (typeof family !== 'string' || !FAMILY_RE.test(family) || (SITE_SYSTEM_FACES as readonly string[]).includes(family)) problem(`${path}.family`, 'family is a font family name: letters, digits and single spaces');
        else if (families.includes(family)) problem(`${path}.family`, 'two faces share this family');
        else families.push(family);
        const weights = face['weights'];
        if (!Array.isArray(weights) || weights.length === 0 || weights.length > WEIGHTS.length || weights.some((w) => !WEIGHTS.includes(w as number)) || new Set(weights).size !== weights.length)
          problem(`${path}.weights`, 'weights lists 100 to 900, by hundreds, once each');
        if (face['italic'] !== undefined && face['italic'] !== true) problem(`${path}.italic`, 'italic is true or left out');
      });
    for (const role of ['heading', 'body'] as const) {
      const family = fonts[role];
      if (typeof family !== 'string' || !families.includes(family)) problem(`${at}.fonts.${role}`, `${role} names one of the faces or ${SITE_SYSTEM_FACES.join(', ')}`);
    }
  }

  if (!(SITE_RADII as readonly unknown[]).includes(value['radius'])) problem(`${at}.radius`, `radius is one of ${SITE_RADII.join(', ')}`);
  if (!(SITE_SHADOWS as readonly unknown[]).includes(value['shadow'])) problem(`${at}.shadow`, `shadow is one of ${SITE_SHADOWS.join(', ')}`);
  for (const key of ['density', 'scale'] as const) if (!['s', 'm', 'l'].includes(value[key] as string)) problem(`${at}.${key}`, `${key} is s, m or l`);
  return { problems, unknown };
}

// ── drawing ──────────────────────────────────────────────────────────────────

/** A family as CSS names it: a system stack, or the family quoted then its stack. */
export function familyStack(family: string): string {
  switch (family) {
    case 'system-sans':
      return 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    case 'system-serif':
      return 'ui-serif, Georgia, "Times New Roman", serif';
    case 'system-mono':
      return 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
    default:
      // The family passed FAMILY_RE: letters, digits and single spaces only.
      return `"${family}", system-ui, sans-serif`;
  }
}

const RADIUS_PX: Record<SiteTheme['radius'], [number, number]> = { none: [0, 0], s: [4, 6], m: [8, 12], l: [14, 22], full: [999, 24] };
const SHADOWS: Record<SiteTheme['shadow'], [string, string]> = {
  none: ['none', 'none'],
  soft: ['0 1px 2px rgba(0, 0, 0, 0.06), 0 2px 8px rgba(0, 0, 0, 0.06)', '0 4px 16px rgba(0, 0, 0, 0.08)'],
  lifted: ['0 2px 4px rgba(0, 0, 0, 0.08), 0 8px 24px rgba(0, 0, 0, 0.12)', '0 12px 40px rgba(0, 0, 0, 0.16)'],
};
const DENSITY: Record<SiteTheme['density'], number> = { s: 0.8, m: 1, l: 1.25 };
const SCALE: Record<SiteTheme['scale'], number> = { s: 0.92, m: 1, l: 1.1 };

/**
 * The custom properties a theme sets on the site's root, for one colour
 * scheme. Only typed values reach here; every value is built, never copied.
 */
export function themeVariables(theme: SiteTheme, scheme: 'light' | 'dark' = 'light'): Record<string, string> {
  const colors = scheme === 'dark' && theme.colors.dark !== undefined ? theme.colors.dark : theme.colors.light;
  const out: Record<string, string> = {};
  for (const token of SITE_COLOR_TOKENS) {
    const hex = colors[token];
    if (HEX_RE.test(hex)) out[`--site-${token}`] = hex;
  }
  out['--site-font-heading'] = familyStack(theme.fonts.heading);
  out['--site-font-body'] = familyStack(theme.fonts.body);
  const [control, card] = RADIUS_PX[theme.radius];
  out['--site-radius-control'] = `${String(control)}px`;
  out['--site-radius-card'] = `${String(card)}px`;
  const [shadow, shadowLg] = SHADOWS[theme.shadow];
  out['--site-shadow'] = shadow;
  out['--site-shadow-lg'] = shadowLg;
  out['--site-density'] = String(DENSITY[theme.density]);
  out['--site-scale'] = String(SCALE[theme.scale]);
  return out;
}

// ── contrast (WCAG 2.2) ──────────────────────────────────────────────────────

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
/** A `#rrggbb` colour's relative luminance. */
export function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}
/** The contrast ratio of two `#rrggbb` colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** The pairs a site's text is drawn in: each must reach 4.5:1 (borders 3:1). */
export const THEME_PAIRS: readonly { fg: SiteColorToken; bg: SiteColorToken; need: number }[] = [
  { fg: 'fg', bg: 'bg', need: 4.5 },
  { fg: 'fg', bg: 'surface', need: 4.5 },
  { fg: 'fg', bg: 'surface-2', need: 4.5 },
  { fg: 'fg-muted', bg: 'bg', need: 4.5 },
  { fg: 'fg-muted', bg: 'surface', need: 4.5 },
  { fg: 'accent-fg', bg: 'accent', need: 4.5 },
  { fg: 'accent-2-fg', bg: 'accent-2', need: 4.5 },
  { fg: 'accent', bg: 'bg', need: 3 },
  { fg: 'border', bg: 'bg', need: 1.2 },
];

/** The pairs a theme misses, per scheme. */
export function themeContrastMisses(theme: SiteTheme): { scheme: 'light' | 'dark'; fg: SiteColorToken; bg: SiteColorToken; ratio: number; need: number }[] {
  const misses: { scheme: 'light' | 'dark'; fg: SiteColorToken; bg: SiteColorToken; ratio: number; need: number }[] = [];
  for (const scheme of ['light', 'dark'] as const) {
    const set = scheme === 'light' ? theme.colors.light : theme.colors.dark;
    if (set === undefined) continue;
    for (const pair of THEME_PAIRS) {
      const ratio = contrast(set[pair.fg], set[pair.bg]);
      if (ratio < pair.need) misses.push({ scheme, fg: pair.fg, bg: pair.bg, ratio: Math.round(ratio * 100) / 100, need: pair.need });
    }
  }
  return misses;
}
