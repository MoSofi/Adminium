<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § Each shop its own; do not edit -->

# A shop's own skin: Each shop its own

A skin is attached to one install of an app. An app installed on several databases (one shop per partner)
has one install per database, and each can wear its own skin package, under its own key:

```jsonc
"key": "local-riverside-skin",
"publisher": { "id": "local", "name": "Riverside" },
"categories": ["skin"],
"addOn": {
  "attaches": [{ "app": "ecommerce-shop" }],
  "connect": { "kind": "none" },
  "skin": {
    "of": { "app": "ecommerce-shop", "contract": "1.0" },
    "data": "skin.json",
    "assets": ["css/header.css", "fonts/display.woff2", "img/hero.webp"]
  }
}
```

An add-on you upload carries the publisher `local` and a key that starts `local-`. One version of a key runs
on a server, so each partner's skin has a key of its own. Upload it in **Studio → Add-ons**, install it on the
shop's database and attach it to the app there. One skin package per shop: detach the old one first.
