// SPDX-License-Identifier: MIT
/**
 * THE KIT'S CHECKS OF A DRAWN PAGE, WITH NO NODE MODULE IN THEM.
 *
 * `@adminiumjs/skin-kit/testing` reads files and drives Playwright, so it is
 * a Node entry. This one holds only what reads a page's DOM, for a test that
 * runs in the browser itself (an app with no DOM library of its own):
 *
 *  - import it in a bundled browser test: `@adminiumjs/skin-kit/testing/dom`;
 *  - or add the one-file build to a Playwright page and call it there:
 *    `await page.addScriptTag({ path: require.resolve('@adminiumjs/skin-kit/testing/dom.iife.js') })`,
 *    then `page.evaluate(() => AdminiumSkinKitDom.contractButtonProblems(document.body))`.
 *
 * `readBuiltInSkin` is here too: a page wearing one of the app's built-in
 * looks reads itself, with `{ url: () => location.href, evaluate: async (fn, arg) => fn(arg) }`
 * as its page (the Designer's framed preview copies a look this way).
 */
export { contractButtonProblems, inlineTokenProblems, rulesScreenProblems } from './conformance.js';
export { faceList, sameFace } from './face.js';
export { coveredWords, paints } from './reads.js';
export { hiddenWhy, LARGE_TEXT_PX, MIN_TEXT_PX, ownContrast, renderedProblems } from './rendered.js';
export { readBuiltInSkin, type BuiltInCopy, type ReadBuiltInOptions, type ReadPage } from './read-built-in.js';
