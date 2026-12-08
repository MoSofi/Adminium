---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/desktop': patch
'@adminium/site': patch
'@adminium/manifest': patch
'@adminium/add-on-contracts': patch
'@adminium/meta': patch
'@adminium/i18n': patch
---

**Sites and site templates, as an experiment you switch on.** Everything below about sites and templates is off unless the server starts with `ADMINIUM_EXPERIMENTAL_SITES=true`. With the switch off, Adminium behaves as 0.3.94 did, apart from the changes listed under "With the switch off" at the end.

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
