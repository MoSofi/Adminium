# @adminium/skin-kit

## 0.3.85

## 0.3.84

## 0.3.83

### Patch Changes

- 2003ed4: **A shop can show your Landing pages inside itself.** An app's customer side can now read the live pages of the Landing pages add-on attached to its own install, as data, beside its skin: `surface-config.json` names the folder (`pages: { base, list }`) while such an add-on is switched on there, the list says each live page's address, title and language, and a page answers exactly the skin kit's page document (`{ v, title, description, language, picture?, blocks }`, which the kit's `PageView` takes as it is read): each picture at its address in the shop's own folder (served as the pages door serves them), each link to another page by that page's address among the install's live pages. A draft, a page switched off, another database's page or an address nobody has answers one same 404, and nothing is shown until the privacy notice is set. Inside the shop a page has no form: a Form block and the buttons to it are left out, and such a page stays at its own address under `/x/pages/`. The skin kit speaks vocabulary 1.1: `PageView` draws a page in the app's tokens, in its own language and direction (text as text, links only through the app's router, pictures only from the addresses the server gives, its look in `@adminiumjs/skin-kit/page.css`), an app's contract can say where it shows pages (`pages: { prefix: "/p/" }`), and a skin written for kit 1.1 can carry pages of its own in the same blocks (`pages` in `skin.json`), never at an address a route, a screen, a legal page or a sign-in goes by. A skin must now also fit the kit its app's contract was built with; skins written for kit 1.0 keep fitting.

## 0.3.82

### Patch Changes

- a9a1a05: **A shop can wear its own skin.** A skin package is an add-on with a `skin` block: data, never code. Its `skin.json` holds the shop's colours, faces and a layout for each part of the shop the app opens to skins (header, home sections, product card, footer…), built from a fixed set of blocks, with CSS per part that the shopper's browser keeps inside that part. It carries no script and no input field. An app's customer side says which skin contract it speaks (`frontends[].skin.contract`) and ships that contract's data as `skin-contract.json`. Attached to one install of the app (each database's shop its own), the skin is served to that install's shoppers only while it is switched on, its contract fits the build being served, and its data passes the checks; otherwise the shop shows its own look, and Studio says on the package's row which shop wears it and, for one that doesn't, where and why. Its files are served beside the shop, on the shop's own domain too, typed by extension and never sniffed. A full instance archive now carries add-ons made here (archive format 2) and puts them back checked. The checks, the loader and the renderer are the new MIT package `@adminiumjs/skin-kit`, which skin authors can install to check a skin before they upload it.
