// SPDX-License-Identifier: MIT
/**
 * WHAT NO SKIN REACHES: the app's own faces on rules screens, and the
 * contract button.
 *
 * A skin sets only the shared tokens (`SKIN_TOKENS`), checked one by one,
 * and its CSS may declare no custom property at all. So any token outside
 * that list is out of every skin's reach; the names below are those tokens,
 * the ones an app draws its locked parts with.
 *
 * THE FACES. On a rules screen (pay, sign, accept, a legal text) the main
 * content keeps the app's own faces. The loader points the skin's face
 * tokens back at these inside `[data-kit-rules-main]`, and sets the app's
 * text face on that element itself, so text that names no face (it inherits
 * the face an outer wrapper resolved in the skin's) is drawn in the app's
 * own too; an app that draws with
 * inline styles uses `lockedFace()` for its figures, totals and buttons there,
 * and declares the families once, in a stylesheet, with `appFacesCss()`:
 * literal family lists, never `var()`, never in a `style` attribute.
 *
 * THE CONTRACT BUTTON. Every press that creates a payment duty ("Order and
 * pay", "Book and pay", the press again after a price moved) is a contract
 * button: one class and one mark (`kit-contract`, `data-kit-contract`), drawn
 * in the app's own text face and the app's own colours (the `--app-contract-*`
 * tokens), never in small capitals, never with a skin's outline, never
 * carrying the amount (the total is shown above it). The skin guard pins
 * all of that with `!important`, so no skin rule changes it, wherever it is.
 * Its states (hover, pressed, disabled) are the app's: set the
 * `--app-contract-*` tokens in the app's own rules (`.kit-contract:hover`).
 *
 * Pure.
 */

/** The app's own faces: literal family lists the app declares; no skin token reaches them. */
export const LOCKED_FACE_TOKENS = {
  text: '--app-font-text',
  mono: '--app-font-mono',
  heading: '--app-font-heading',
} as const;
export type LockedFace = keyof typeof LOCKED_FACE_TOKENS;

/**
 * A locked face as a CSS value, for an inline-styled app's rules screens:
 * `style={{ fontFamily: lockedFace('mono') }}`. Headings fall back to the text
 * face when the app declares no heading face.
 */
export function lockedFace(kind: LockedFace): string {
  return kind === 'heading' ? `var(${LOCKED_FACE_TOKENS.heading}, var(${LOCKED_FACE_TOKENS.text}))` : `var(${LOCKED_FACE_TOKENS[kind]})`;
}

const FAMILY = /^(?:"[A-Za-z0-9 -]{1,64}"|'[A-Za-z0-9 -]{1,64}'|[A-Za-z][A-Za-z0-9-]{0,63})$/;

/** Why a family list can't be a locked face (a `var()`, anything but quoted names and keywords), or null. */
export function appFaceProblem(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return 'must be a list of font families';
  if (/var\s*\(/i.test(value)) return 'must name its families, never another token (var)';
  const parts = value.split(',').map((part) => part.trim());
  if (parts.length > 12) return 'must name at most twelve families';
  for (const part of parts) if (!FAMILY.test(part)) return `has "${part}": a family is a quoted name or a keyword`;
  return null;
}

/**
 * The app's locked faces as one stylesheet rule (`:root` by default), each a
 * literal family list. Throws on a value that isn't one, so a mistake is a
 * build failure. Put it in a stylesheet: never in a `style` attribute.
 */
export function appFacesCss(faces: { text: string; mono: string; heading?: string }, selector = ':root'): string {
  const lines: string[] = [];
  for (const kind of ['text', 'mono', 'heading'] as const) {
    const value = faces[kind];
    if (value === undefined) continue;
    const problem = appFaceProblem(value);
    if (problem !== null) throw new Error(`${LOCKED_FACE_TOKENS[kind]} ${problem}`);
    lines.push(`${LOCKED_FACE_TOKENS[kind]}: ${value.trim()};`);
  }
  if (!/^[:.#a-z0-9[\]="_ -]{1,80}$/i.test(selector) || /[{};]/.test(selector)) throw new Error('appFacesCss: not a plain selector');
  return `${selector} { ${lines.join(' ')} }`;
}

/** The contract button's class and mark. */
export const CONTRACT_BUTTON = { className: 'kit-contract', attribute: 'data-kit-contract' } as const;

/** The app's own colours for the contract button, with the kit's fallbacks (dark fill, white words: 16.1:1). */
export const CONTRACT_TOKENS = {
  bg: ['--app-contract-bg', '#1d1d1f'],
  fg: ['--app-contract-fg', '#ffffff'],
  edge: ['--app-contract-edge', 'transparent'],
  ring: ['--app-contract-ring', '#1d1d1f'],
  radius: ['--app-contract-radius', '8px'],
} as const;

const tok = (key: keyof typeof CONTRACT_TOKENS): string => `var(${CONTRACT_TOKENS[key][0]}, ${CONTRACT_TOKENS[key][1]})`;

/**
 * Why a contract button's words can't be its words, or null: it never
 * carries the amount (no digit, no currency sign) and is never empty.
 */
export function contractLabelProblem(label: unknown): string | null {
  if (typeof label !== 'string' || label.trim() === '') return 'needs its words';
  if (/\p{Nd}/u.test(label) || /\p{Sc}/u.test(label)) return 'never carries the amount: show the total above the button';
  return null;
}

/**
 * The contract button's look, as declarations: the app's text face, the
 * app's colours, no small capitals, no transform, no skin outline. With
 * `important`, each is pinned (the skin guard's form).
 */
export function contractButtonDeclarations(important = false): { base: string; focus: string } {
  const bang = important ? ' !important' : '';
  const base: [string, string][] = [
    ['font-family', lockedFace('text')],
    ['font-style', 'normal'],
    ['font-variant', 'normal'],
    ['font-variant-caps', 'normal'],
    ['font-variant-numeric', 'normal'],
    ['font-feature-settings', 'normal'],
    ['text-transform', 'none'],
    ['letter-spacing', 'normal'],
    ['word-spacing', 'normal'],
    ['text-decoration', 'none'],
    ['text-shadow', 'none'],
    ['text-indent', '0'],
    ['color', tok('fg')],
    ['background-color', tok('bg')],
    ['background-image', 'none'],
    ['border-color', tok('edge')],
    ['border-radius', tok('radius')],
    ['box-shadow', 'none'],
    ['outline', 'none'],
    ['transform', 'none'],
  ];
  const focus: [string, string][] = [
    ['outline', `2px solid ${tok('ring')}`],
    ['outline-offset', '2px'],
  ];
  const write = (list: [string, string][]) => list.map(([p, v]) => `${p}: ${v}${bang};`).join(' ');
  return { base: write(base), focus: write(focus) };
}

/**
 * The contract button's rules: on the button and everything in it; then what
 * is in it (its icon, its words) takes neither corners nor a fill of its own,
 * so the button's corners never clip its icon; the focus ring on the button.
 *
 * `scope` puts every rule under a selector of the app's own. An app that
 * wears a built-in look of its own (not a skin package, so no guard sheet
 * pins the button) writes `contractButtonCss(true, ':root[data-skin]')` into
 * a sheet loaded after its own: while that look is worn, no rule of the app's
 * (`.my-btn`) restyles the button.
 */
export function contractButtonCss(important = false, scope = ''): string {
  if (/[{};]/.test(scope)) throw new Error(`contractButtonCss: "${scope}" is no selector`);
  const { base, focus } = contractButtonDeclarations(important);
  const bang = important ? ' !important' : '';
  const sel = `${scope.trim() === '' ? '' : `${scope.trim()} `}.${CONTRACT_BUTTON.className}`;
  return `${sel}, ${sel} * { ${base} }\n${sel} * { border-radius: 0${bang}; background-color: transparent${bang}; }\n${sel}:focus-visible { ${focus} }`;
}
