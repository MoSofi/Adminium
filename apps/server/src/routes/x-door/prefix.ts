// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The pages a stranger sees (`/x/forms/<slug>`, their API, their own files
 * under `/x/assets/` and the website loader `/x/embed.js`): drawn by the
 * engine from data, served on every host a customer one included, like the
 * pay page. A module of its own, so the doors' headers and the surfaces
 * (which send a site's page under those headers) both read it.
 */
export const X_PREFIX = '/x';
