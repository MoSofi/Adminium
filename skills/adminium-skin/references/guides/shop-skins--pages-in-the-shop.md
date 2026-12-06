<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § Pages in the shop; do not edit -->

# A shop's own skin: Pages in the shop

An app whose skin contract says where it shows pages (Maker Shop shows them at `/p/<address>`) draws two kinds
of page inside its own header and footer, in the skin's colours and faces. Both need Adminium 0.3.83 or later
and an app built on skin kit 1.1.

**Landing pages you make on the dashboard.** With the Landing pages add-on attached to the shop's install and
switched on there (in **Studio → Add-ons**, as for any add-on), every live page of that add-on can be
shown in the shop at its own address: the page's address there is the one you gave it in the editor. A draft or a
page switched off is never shown, and a shop on another database shows only the pages attached to it. The shop's
nav and footer can link to any of them (the app's own settings say which, and in what order). Two things are
left out inside the shop:

- **a form**: a Form block, and a button that goes to it, aren't drawn in the shop. A page whose point is its
  form stays at its own address under `/x/pages/`, where the form works;
- **the page's own footer and cookie banner**: the shop's are shown instead.

A privacy notice must be set before any page is shown: this server's (**Server settings → Privacy &
public pages**), or, from Adminium 0.3.86, the install's own, published in
[Legal texts](https://docs.adminium.dev/guides/legal-texts/) with its business named.

**A skin's own pages.** A skin package written for kit 1.1 may carry pages of its own under `pages` in
`skin.json`, each written in the same blocks the Landing pages editor uses (hero, heading, text, picture,
button, columns, features, quote, questions, spacer), with no form:

```jsonc
"kit": "1.1",
"of": { "app": "maker", "contract": "1.1" },
"pages": {
  "our-story": {
    "v": 1,
    "title": "Our story",
    "description": "How the studio began.",
    "blocks": [
      { "id": "hero", "kind": "hero", "heading": "Our story", "text": "A laser and a kiln.",
        "picture": { "file": "img/nook.webp", "alt": "A book nook from the studio" } },
      { "id": "more", "kind": "button", "label": "Shop the pieces", "link": { "kind": "route", "to": "shop" } }
    ]
  }
}
```

A page's pictures are the package's own picture files (listed in `skin.assets`); a button goes to an `https:`
address, another page of the skin (`{ "kind": "page", "key": "visiting" }`) or one of the app's routes
(`{ "kind": "route", "to": "shop" }`). Every text is plain text, drawn as text. An address is lower-case letters,
digits and dashes, and is never one of the app's routes or screens, a legal page's word (`terms`, `privacy`,
`legal-notice`, `imprint`, `withdrawal`…) or a sign-in's. When a Landing page and a skin's page share an address,
the Landing page is shown: switch it off to show the skin's. A skin with pages needs an app that shows them: one
written for kit 1.0, or a contract without pages, can't wear it, and Studio says why.
