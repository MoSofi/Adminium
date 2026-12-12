// SPDX-License-Identifier: MIT
/**
 * A VERSION 1 PAGE: a Landing page's document without its form, as an app's
 * customer side drew it (kit 1.1), and as a skin's own pages were written
 * up to kit 1.2.
 *
 * Kit 1.3 draws every page with the site format (`@adminiumjs/site`): a
 * version 1 page is still read, checked here and converted in the browser
 * before it is drawn (`site-page.ts`), so a skin written for kit 1.1 or 1.2
 * keeps its pages. These names stay for the apps that check a page
 * themselves; they are deprecated, and go with the kit's next major.
 *
 * Pure.
 */
export * from '@adminium/site/v1';
