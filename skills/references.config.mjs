// SPDX-License-Identifier: MIT
/**
 * What each skill's `references/` folder is produced from.
 *
 * `page` is a docs page under apps/docs/src/content/docs/. It is split by
 * heading into files of 8 KB or less, named `<area>/<page>--<heading>.md`
 * (`flat: true` drops the page from the name, for an area that is one page).
 * `generator` names a table produced from something other than a docs page.
 *
 * Edit this file, then run  pnpm run skills-references.
 */

/**
 * Skills whose verbs are one sub-command's (`adminium skin …`, `adminium template …`): each keeps a
 * `commands.md` of its own. Every other skill carries a copy of the first skill's.
 */
export const ownCommands = ['adminium-skin', 'adminium-template'];
const PROJECT_PAGES = ['index', 'folder', 'page-files', 'pull-and-check', 'hooks-and-actions', 'pages-and-widgets', 'deploy'];

export default {
  adminium: [
    { area: 'projects', page: 'projects/index.md' },
    { area: 'projects', page: 'projects/apps.md' },
    { area: 'projects', page: 'projects/folder.md' },
    { area: 'guides', page: 'guides/take-payments.md' },
    { area: 'guides', page: 'guides/texts/index.md' },
    { area: 'self-hosting', page: 'self-hosting/payments.md' },
    { area: 'cli', page: 'reference/cli.md', flat: true },
  ],
  'adminium-app': [
    { area: 'projects', page: 'projects/apps.md' },
    { area: 'guides', page: 'guides/apps/manifest-by-task.md' },
    { area: 'guides', page: 'guides/apps/sample-data.md' },
    { area: 'guides', page: 'guides/apps/roles-and-staff-access.md' },
    { area: 'guides', page: 'guides/apps/settings.md' },
    { area: 'guides', page: 'guides/apps/orders-with-lines.md' },
    { area: 'guides', page: 'guides/apps/booking-rules.md' },
    { area: 'guides', page: 'guides/apps/timed-moves.md' },
    { area: 'guides', page: 'guides/apps/postings.md' },
    { area: 'guides', page: 'guides/apps/discounts-and-codes.md' },
    { area: 'guides', page: 'guides/apps/undo-a-status-move.md' },
    { area: 'guides', page: 'guides/apps/shared-menu.md' },
    { area: 'guides', page: 'guides/apps/emails.md' },
    { area: 'guides', page: 'guides/apps/status-pages.md' },
    { area: 'guides', page: 'guides/apps/public-access.md' },
    { area: 'guides', page: 'guides/apps/counting-visits.md' },
    { area: 'guides', page: 'guides/apps/maps.md' },
    { area: 'guides', page: 'guides/apps/working-days.md' },
    { area: 'guides', page: 'guides/apps/course-gates.md' },
    { area: 'guides', page: 'guides/apps/quizzes.md' },
    { area: 'guides', page: 'guides/apps/quantity-prices.md' },
    { area: 'guides', page: 'guides/apps/public-assets.md' },
    { area: 'guides', page: 'guides/apps/guest-uploads.md' },
    { area: 'guides', page: 'guides/package-words.md' },
    { area: 'install', page: 'self-hosting/installing-apps.md', flat: true },
    { area: 'manifest', page: 'reference/manifest.md', flat: true },
    { area: 'cli', page: 'reference/cli.md', flat: true },
  ],
  'adminium-skin': [
    { area: 'guides', page: 'guides/shop-skins.md' },
    { area: 'contracts', generator: 'skin-contracts' },
    { area: 'cli', page: 'reference/cli.md', flat: true },
  ],
  'adminium-template': [
    { area: 'guides', page: 'guides/apps/site-templates.md' },
    { area: 'guides', page: 'guides/apps/public-access.md' },
    { area: 'guides', page: 'guides/apps/counting-visits.md' },
    { area: 'cli', page: 'reference/cli.md', flat: true },
  ],
  'adminium-surface': [
    { area: 'guides', page: 'guides/apps/building-a-side.md' },
    { area: 'guides', page: 'guides/apps/from-an-html-site.md' },
    { area: 'guides', page: 'guides/apps/public-access.md' },
    { area: 'guides', page: 'guides/apps/identity-and-own-links.md' },
    { area: 'guides', page: 'guides/apps/counting-visits.md' },
    { area: 'guides', page: 'guides/apps/public-pictures.md' },
    { area: 'guides', page: 'guides/apps/public-assets.md' },
    { area: 'guides', page: 'guides/apps/guest-uploads.md' },
    { area: 'guides', page: 'guides/apps/roles-and-staff-access.md' },
    { area: 'guides', page: 'guides/apps/orders-with-lines.md' },
    { area: 'guides', page: 'guides/apps/booking-rules.md' },
    { area: 'public-api', page: 'guides/public-api/endpoints-and-keys.md', flat: true },
    { area: 'public-api', generator: 'public-routes' },
    { area: 'errors', page: 'reference/errors.md', flat: true },
    { area: 'projects', page: 'projects/apps.md' },
    { area: 'cli', page: 'reference/cli.md', flat: true },
  ],
  'adminium-design': [
    { area: 'guides', page: 'guides/apps/from-an-html-site.md' },
    { area: 'cli', page: 'reference/cli.md', flat: true },
  ],
  'adminium-mobile': [
    { area: 'guides', page: 'guides/apps/phone-app.md' },
    { area: 'guides', page: 'guides/apps/public-access.md' },
    { area: 'guides', page: 'guides/apps/identity-and-own-links.md' },
    { area: 'guides', page: 'guides/apps/public-pictures.md' },
    { area: 'guides', page: 'guides/apps/public-assets.md' },
    { area: 'guides', page: 'guides/apps/guest-uploads.md' },
    { area: 'public-api', page: 'guides/public-api/endpoints-and-keys.md', flat: true },
    { area: 'errors', page: 'reference/errors.md', flat: true },
    { area: 'cli', page: 'reference/cli.md', flat: true },
  ],
  'adminium-add-ons': [
    { area: 'guides', page: 'guides/building-on-an-add-on.md' },
    { area: 'guides', page: 'guides/add-ons-with-tables.md' },
    { area: 'guides', page: 'guides/apps/emails.md' },
    { area: 'guides', page: 'guides/apps/status-pages.md' },
    { area: 'guides', page: 'guides/apps/postings.md' },
    { area: 'guides', page: 'guides/add-ons/inventory.md' },
    { area: 'guides', page: 'guides/apps/discounts-and-codes.md' },
    { area: 'guides', page: 'guides/add-ons/offers.md' },
    { area: 'guides', page: 'guides/add-ons/customiser.md' },
    { area: 'guides', page: 'guides/add-ons/landing-pages.md' },
    { area: 'guides', page: 'guides/take-payments.md' },
    { area: 'shapes', page: 'reference/offers-shapes.md', flat: true },
    { area: 'install', page: 'self-hosting/installing-add-ons.md', flat: true },
    { area: 'catalogue', generator: 'add-on-catalogue' },
    { area: 'cli', page: 'reference/cli.md', flat: true },
  ],
  'adminium-project': [
    ...PROJECT_PAGES.map((name) => ({ area: 'projects', page: `projects/${name}.md` })),
    { area: 'projects', page: 'projects/apps.md' },
    { area: 'cli', page: 'reference/cli.md', flat: true },
  ],
};
