---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/site': patch
'@adminium/skin-kit': patch
'@adminium/manifest': patch
'@adminium/add-on-contracts': patch
'@adminium/meta': patch
'@adminium/i18n': patch
---

**Sites go further, still as an experiment you switch on.** Everything below about sites, templates and the site format is off unless the server starts with `ADMINIUM_EXPERIMENTAL_SITES=true`. With the switch off, Adminium behaves as 0.3.95 did, apart from the changes listed under "With the switch off" at the end.

- **A site in more than one language.** A language added to a site gets its own copy of the site's words, and the canvas edits the site in each language it lists, one chip per language.
- **More for visitors.** A site shows the app's settings it names (opening hours, an address, a phone number), prices as money in the page's language and currency, dates as the page's language writes them, and icons by name. A theme with dark colours follows the visitor's device into dark and back. Site forms take phone numbers, a booking request has labels of its own, and a price list keeps its groups in the order the app lists them.
- **Forms that can write.** When a site's form has nowhere to write, the Designer adds the app's forms entry for its table, and a Publish refused for that reason offers the same fix on the canvas. The Designer can also give a site's tables sample rows, add settings the business fills in Studio, and label each field of a booking request.
- **Your own pictures are credited to you.** A picture you uploaded is credited as your own in the site's picture credits.
- **Start an instance from a template.** `ADMINIUM_DESIGNER_START_TEMPLATE=template-<name>` (or `template-<name>@x.y.z`) makes the Designer offer that catalog template's Remix card once, at the end of the first-run wizard; nothing is written before the owner says yes. A server without the switch says at boot that the template waits for sites.
- **Templates from another catalog.** `ADMINIUM_TEMPLATES_CATALOG_URL` and `ADMINIUM_TEMPLATES_DOWNLOAD_URL` point the templates list and downloads at a staging or local catalog (https, or http to the loopback on a test or development server only).
- **The launch templates come with Adminium.** The Docker image and the desktop app carry Adminium's launch site templates. While the templates list on adminium.dev can't be read (network features off, or the site out of reach), they are listed and remixed in its place, each checked against the fingerprint built into the server, and Studio › Templates says they came with Adminium. With the online list switched off in Studio, none is shown. `ADMINIUM_BUNDLED_TEMPLATES` names the folder they are read from.
- **`adminium template preview` draws the site again,** with the dashboard build that draws it, and its forms show under a stand-in privacy notice ("Template preview (not a real business)"). A new **adminium-template** skill and a guide to site templates help agents and people make one.
- **Pictures you made, and Adminium's name, in a template.** A catalog template's check and pack flag each picture marked `own` until you confirm, in the Designer or with `--confirm-own`, that you took or made it yourself and may share it. Only Adminium publishes as Adminium: `template new --author Adminium` gives Adminium's own publisher, and any other name that reads as Adminium's is refused.
- **Landing pages in the site format.** A Landing pages add-on may set `addOn.landing.format: 2` in its manifest (it needs Adminium 0.3.96) to keep its pages in the site format. When an install updates to such a version, its stored pages move to the site format, and a version 1 copy of each is kept; `adminium pages restore-v1 <install>` writes them back if the install goes back to an older version. Studio names what still reads or writes pages in version 1, and the Designer has a recipe to move a copy of an app to the new format. Add-ons can read the format from `@adminium/add-on-contracts/site`.

**With the switch off:**

- **Skin kit 1.3.** A skin's pages may be written in the site format (`pages.format`), and the kit draws a shop's pages in either format. For an app whose skin contract reads kit 1.3, `adminium skin pack` and a copy of a built-in look write the skin's pages in the site format.
- **`adminium skin check` reads a skin's CSS in the browsers you have installed.** It used to read it only with `--browsers`; now it uses whichever of Chromium and WebKit Playwright has installed, so what a shopper's browser would leave out is listed by default. `--browsers` still asks for both, and now says which browser build to install when one is missing. The check keeps `rem` and `em` widths and says why a rule was left out.
- **A page drawn inside a page that already has its main region adds no second one,** so a screen reader finds one main landmark.
- **The chat's language button is named by the language code it shows,** so a screen reader reads what is on it.
- **One new, empty table in the Adminium database,** `adminium_landing_v1`, where moved Landing pages keep their version 1 copies.
