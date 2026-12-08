// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A RELEASED APP WEARING ONE OF ITS BUILT-IN LOOKS, in Chromium, for
 * `adminium skin new <app> --from <look>`: the throwaway Adminium of
 * `skin preview` (`preview-skin.ts`), wearing the look bare instead of a skin
 * folder, and its customer home opened as `skin preview --review` opens a page.
 * The kit's `readBuiltInSkin` then reads its colours and faces off the page.
 */
import { startSkinPreview } from './preview-skin.js';
import type { OpenLookPage } from './review-pages.js';

/** Start the throwaway wearing the look, and open its customer home once the app says it wears it. */
export const openLookPage: OpenLookPage = async (opts) => {
  const preview = await startSkinPreview({ app: opts.app, look: opts.look, ...(opts.addOnsDir === undefined ? {} : { addOnsDir: opts.addOnsDir }), ...(opts.onStep === undefined ? {} : { onStep: opts.onStep }) });
  try {
    // Playwright is the author's own install, so its module is read only now.
    const { openPageWearing } = await import('./review-pages.js');
    const opened = await openPageWearing(preview.customerUrl, opts.look, { own: opts.own === true });
    return {
      page: opened.page,
      close: async () => {
        await opened.close().catch(() => undefined);
        await preview.close();
      },
    };
  } catch (error) {
    await preview.close();
    throw error;
  }
};
