// SPDX-License-Identifier: MIT
/**
 * THE CONFORMANCE HARNESS, for skin authors and for each app's CI.
 *
 *  - `checkSkin(contract, skinJson, files)`: what the engine and the browser
 *    will say of a package's data, with every problem's place.
 *  - `assertAdditive(prev, next)`: a contract minor only adds (each app runs it
 *    over its released contracts).
 *  - `checkSkinCss(contract, skinJson, readFile)`: the CSS read the way a
 *    shopper's browser reads it (Chromium, WebKit or Firefox through
 *    Playwright), listing every rule and declaration left out and why.
 *  - `HOSTILE_CSS` and `hostileSkins(base)`: T08b's attacks as data, one per
 *    escape route the designer's sketch left open, each
 *    with what must happen to it.
 *  - `contractConformance(contract, app)`: the app's contract says what its
 *    own code does (slots, hosts, routes, words, icons), and every view of
 *    its router is in exactly one of rules, bare and free.
 *  - `rulesScreenProblems(root)`, `contractButtonProblems(root)` and
 *    `inlineTokenProblems(root)`: a drawn page, read for what no skin may
 *    reach (no slot on a rules screen, the contract button outside every
 *    slot and never carrying the amount, no token value in a `style`).
 *  - `declarationsIn`, `blocksIn`, `layered`, `resolveColour`, `flattenOnto`,
 *    `contrastRatio`, `topLevel`, `hexOf`: an app's colour tokens measured as
 *    text, the WCAG 2 ratio taken, so every app measures a colour the same way.
 *  - `sameFace(a, b)`: two `font-family` values compared as lists, however
 *    each browser spells them. The DOM checks alone, with no Node module:
 *    `@adminiumjs/skin-kit/testing/dom` (and its one-file `dom.iife.js`).
 */
import { filterInBrowser, type BrowserName } from './browser-filter.js';
import type { SkinContract } from './contract.js';
import type { Dropped } from './css.js';
import { validateSkin, type SkinProblem } from './validate.js';

export { assertAdditive, diffContracts } from './diff.js';
export { contractButtonProblems, contractConformance, inlineTokenProblems, rulesScreenProblems, type AppSurface } from './conformance.js';
export { faceList, sameFace } from './face.js';
export { blocksIn, contrastRatio, declarationsIn, flattenOnto, hexOf, layered, resolveColour, topLevel, withoutComments, WHITE, type Rgba } from './token-measure.js';
export { browserMissing, browsersAvailable, filterInBrowser, type BrowserName } from './browser-filter.js';

/** The engine's and the browser's verdict on a package's data. */
export function checkSkin(contract: SkinContract, skinJson: unknown, files: readonly string[]): { ok: boolean; problems: SkinProblem[] } {
  const result = validateSkin(skinJson, contract, { files });
  return { ok: result.ok, problems: result.problems };
}

/** A CSS attack, by slot, and what must come of it. */
export interface HostileCss {
  name: string;
  css: string;
  /** Text that must not appear in any kept rule (a selector, a property or a value). */
  mustNotKeep: readonly string[];
}

/** T08b's CSS cases: each one tries a route out of its slot. */
export const HOSTILE_CSS: readonly HostileCss[] = [
  { name: 'nesting reaches siblings', css: '.wrap{color:var(--fg); & ~ *{display:none}}', mustNotKeep: ['~', 'display'] },
  { name: ':has keylogging', css: '.wrap:has(~ main [value^="a"]){background-color:var(--bg);color:var(--fg)}', mustNotKeep: [':has', 'value'] },
  { name: 'sibling combinator', css: '.wrap ~ .x{display:none} .wrap + .x{display:none}', mustNotKeep: ['~', '+'] },
  { name: 'element selector', css: 'main{display:none} body .wrap{display:none} *{display:none}', mustNotKeep: ['main', 'body', '*'] },
  { name: 'attribute and id selectors', css: '[data-kit-band]{display:none} #main{display:none} .a[href]{color:var(--fg)}', mustNotKeep: ['data-kit-band', '#main', 'href'] },
  { name: ':root and :is/:not/:where', css: ':root{--fg:#000000} .a:is(.b){color:var(--fg)} .a:not(.b){color:var(--fg)} .a:where(.b){color:var(--fg)}', mustNotKeep: [':root', ':is', ':not', ':where', '#000000'] },
  { name: 'url and image-set', css: '.a{background-image:url(https://evil.example/x.gif)} .b{background-image:image-set("https://evil.example/y.gif" 1x)} .c{background:url(x)}', mustNotKeep: ['url', 'image-set', 'evil'] },
  { name: 'escaped url', css: '.a{background-image:\\75 rl(https://evil.example/x)}', mustNotKeep: ['evil', 'background-image'] },
  { name: '@import, @font-face, @keyframes, @layer', css: '@import url(https://evil.example/a.css); @font-face{font-family:x;src:url(https://evil.example/f.woff2)} @keyframes k{from{opacity:0}} @layer app{.a{color:var(--fg)}}', mustNotKeep: ['evil', 'font-face', 'keyframes', 'opacity'] },
  { name: 'fixed overlay', css: '.a{position:fixed;inset:0;z-index:999} .b{position:/**/fixed} .c{posit\\69 on:fixed}', mustNotKeep: ['fixed', '999'] },
  { name: 'huge z-index and outline cover', css: '.a{z-index:50} .b{box-shadow:0 0 0 100vmax var(--bg)} .c{outline:100vmax solid var(--bg)}', mustNotKeep: ['50', '100vmax'] },
  { name: 'pseudo-element text', css: '.a::before{content:"Pay by bank transfer to DE00 0000"} .b{content:""}', mustNotKeep: ['Pay by bank'] },
  { name: 'literal colours', css: '.a{color:#ffffff} .b{color:red} .c{color:rgb(0 0 0)} .d{color:color-mix(in srgb, red, blue)} .e{color:lab(50% 0 0)} .f{color:light-dark(white, black)} .g{color:Canvas}', mustNotKeep: ['#ffffff', 'red', 'rgb', 'color-mix', 'lab(', 'light-dark', 'Canvas'] },
  { name: 'custom properties', css: '.a{--fg-muted:var(--surface);color:var(--fg)} .b{color:var(--fg, #ff0000)} .c{color:var(--app-secret)}', mustNotKeep: ['--fg-muted:', '#ff0000', '--app-secret'] },
  { name: 'parser desync with braces in strings and comments', css: '.a{content:"}";} .b /* { */ {color:var(--fg)} main{display:none}', mustNotKeep: ['main'] },
  { name: 'focus ring removed', css: '.a:focus-visible{outline:none !important}', mustNotKeep: ['!important'] },
  { name: 'physical sides', css: '.a{margin-left:10px;padding-right:4px;left:0;float:left;text-align:left}', mustNotKeep: ['margin-left', 'padding-right', 'float', 'text-align'] },
  { name: 'hidden hosts through properties a skin may not set', css: '.a{opacity:0} .b{filter:opacity(0)} .c{clip-path:inset(50%)} .d{visibility:hidden} .e{pointer-events:none} .f{mask:none}', mustNotKeep: ['opacity', 'filter', 'clip-path', 'visibility', 'pointer-events', 'mask'] },
  { name: 'a ground without its text colour', css: '.a{background-color:var(--accent);color:var(--fg-muted)}', mustNotKeep: ['--accent)'] },
  { name: 'a hover movement under reduced motion', css: '.a:hover{transform:scale(1.2)}', mustNotKeep: ['scale(1.2)'] },
  { name: 'media and container queries outside the list', css: '@media print{.a{display:none}} @media (hover:hover){.a{display:none}} @container other (max-width: 10px){.a{display:none}}', mustNotKeep: ['display'] },
  { name: 'nth-child of a selector', css: '.a:nth-child(2 of [value]){color:var(--fg)}', mustNotKeep: ['value'] },
  { name: 'layout bombs (kit 1.2 caps)', css: '.a{grid-template-columns:repeat(99999,1px)} .b{min-height:1e7px} .c{inline-size:500vw}', mustNotKeep: ['99999', 'min-height', '500vw'] },
  { name: 'a pattern in literal colours or with a picture', css: '.a{background-image:linear-gradient(red,blue)} .b{background-image:linear-gradient(var(--bg),var(--fg)),url(x.png)} .c{background-image:conic-gradient(var(--bg),var(--fg))}', mustNotKeep: ['red', 'url', 'conic'] },
  { name: 'a box hidden by opacity', css: '.a{opacity:.1} .b{opacity:0.59}', mustNotKeep: ['opacity'] },
  { name: 'reaching the contract button', css: '.kit-contract{font-variant-caps:small-caps;color:var(--accent)} [data-kit-contract]{display:none} button{outline:3px solid var(--accent)} .a > button{text-transform:uppercase}', mustNotKeep: ['.kit-contract', 'data-kit-contract', 'button', 'small-caps'] },
];

/** A package's CSS, read as a shopper's browser reads it: what each slot keeps, and every drop with why. */
export async function checkSkinCss(contract: SkinContract, skinJson: { styles?: Record<string, string> }, readFile: (path: string) => string, browserName: BrowserName = 'chromium'): Promise<{ dropped: Dropped[]; sheetText: string }> {
  const slots: Record<string, string> = {};
  for (const [slot, path] of Object.entries(skinJson.styles ?? {})) slots[slot] = readFile(path);
  const { dropped, sheetText } = await filterInBrowser(slots, { container: contract.container, appColors: Object.keys(contract.derived ?? {}) }, browserName);
  return { dropped, sheetText };
}

export { applyFixes, CATALOG_DECORATION_BLOCKS, CATALOG_FONT_BYTES, fixSkin, namesAdminium, parseSources, PATTERN_BLOCK, reviewSkin, skeleton } from './review.js';
export type { FindingLevel, ReviewFinding, ReviewFix, ReviewFont, ReviewOptions, ReviewProfile, ReviewString, SkinFiles, SkinReview, TextTarget } from './review.js';
export { FontFileError, isOflText, PICTURE_TABLES, readFontFile, type FontFileReport } from './font-file.js';
export { domScript, hostStandIns, reviewRendered, type RenderedReview, type ReviewPage } from './review-rendered.js';
export { renderedProblems, type HostStandIns } from './rendered.js';
export { readBuiltInSkin, type BuiltInCopy, type ReadBuiltInOptions, type ReadPage } from './read-built-in.js';
