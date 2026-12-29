// SPDX-License-Identifier: MIT
/**
 * `@adminium/site/render` — a site page drawn with React: `SiteView`, its
 * slots, the theme as a stylesheet for static builds, and the map link the
 * "where we are" part makes. Import `@adminium/site/site.css` beside it.
 */
export type { PriceListRows, SiteRow, SiteSlots, SiteViewProps } from './context.js';
export { formAnchor } from './context.js';
export { hrefOf } from './href.js';
export { bookingForm } from '../parts.js';
export { mapLinkOf } from './parts.js';
export { playFilms } from './films.js';
export { followPointer } from './pointer.js';
export { SiteView, pageToDraw, themeCss } from './view.js';
