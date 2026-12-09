# @adminium/site

## 0.3.96

### Patch Changes

- 2ba2300: **The site format is on npm as `@adminiumjs/site`.** `@adminiumjs/skin-kit` and `@adminiumjs/add-on-contracts` now read pages in the site format and install it with them; you can also install it on its own to read, check or draw a site document. It is MIT, like the skin kit.
- 2ba2300: **Sites go further, still as an experiment you switch on.** Everything below about sites, templates and the site format is off unless the server starts with `ADMINIUM_EXPERIMENTAL_SITES=true`. With the switch off, Adminium behaves as 0.3.95 did, apart from the changes listed under "With the switch off" at the end.
  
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

## 0.3.95

### Patch Changes

- 169a527: **Sites and site templates, as an experiment you switch on.** Everything below about sites and templates is off unless the server starts with `ADMINIUM_EXPERIMENTAL_SITES=true`. With the switch off, Adminium behaves as 0.3.94 did, apart from the changes listed under "With the switch off" at the end.
  
  - **A site is an app with pages for visitors.** The Designer can start one blank (a contact page with its own inbox) or from a template, and it keeps the site's pages in a new site format (`@adminium/site`): pages, words in each language, a theme, and the rows and forms the site shows.
  - **Edit a site on a canvas.** Desktop, tablet and phone frames side by side; click to select, type on the page to change its words, drag and insert sections, swap pictures, and set style, links, pages and the theme in the side panels. Undo and redo work per writer, so undoing your change never takes back the assistant's. The assistant works in the same canvas and marks what it changed until you have looked at it.
  - **Ask before a site shows more.** When a change would let anyone see a table, more of its columns, or more of its rows, the Designer asks first and says what would become public.
  - **Publish a site.** Publish copies the site you edited into the one visitors see, after a check of its words, links, pictures and forms. Visitors get the published copy at the app's address, with its rows read through a read-only door (its own rate limit, a short cache, never a personal column) and its forms sent through the app's own forms rules. A site form may take one reply address. Studio shows what each site shows and who can reach it. The published copy is kept out of the app's versions, so restoring a version never changes what visitors see. `ADMINIUM_SITES=false` closes every site to visitors.
  - **Templates.** Publish a site as a template from the canvas (check, describe, pack, then download or submit it to the catalog), browse the catalog in Studio › Templates, and remix a template into a new site, in the Designer, in Studio, with `adminium new <folder> --from <key@version>`, or from an `adminium://template/…` link the desktop app now opens. The templates list has its own switch in Studio.
  - **For app authors.** From Adminium 0.3.95 an app's public access key named `site` is reserved for what the app's site shows, and a manifest may carry a `remix` credit naming the template it came from.
  
  **With the switch off:**
  
  - **HTML sites keep working under a clearer name.** What the Designer called a "site template" (a folder with a page at its top) is now an "HTML site": `adminium new --from-html <folder>` takes it, and the old `--site-template` still works. They still sit in the project's `site-templates/` folder; the Designer's route that lists them moved from `/api/v1/designer/site-templates` to `/api/v1/designer/html-sites`.
  - **Template packages are refused where an add-on or app is installed,** and keys starting with `template-` are refused in the add-on and app feeds and at upload, so a template can never be installed by mistake.
  - **The dashboard loads less before its first screen:** the settings words load with the settings screens, and a form's answer check loads at its first Send.
