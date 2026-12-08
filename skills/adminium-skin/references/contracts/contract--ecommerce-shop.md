<!-- produced from scripts/skills/skin-contracts/ecommerce-shop.json (the app's released contract); do not edit -->

# ecommerce-shop's skin contract 1.5

App key `ecommerce-shop`, contract **1.5** on kit **1.2**. A skin says `"of": { "app": "ecommerce-shop", "contract": "1.5" }`; it fits this release and every later minor. `adminium skin list --app ecommerce-shop` names the skins that already fit; `adminium skin new ecommerce-shop --from <look id>` starts from a built-in look.

## The app

- **Built-in looks** (`--from`): `northline` (Outfitter), `soft` (Soft), `editorial` (Editorial), `poster` (Poster), `fieldkit` (Field Kit)
- **Faces the app owns** (a skin may not declare them): `Manrope`, `JetBrains Mono`, `Noto Sans Arabic`, `-apple-system`, `Segoe UI`, `Roboto`, `SFMono-Regular`, `SF Mono`, `Menlo`, `Consolas`
- **Hosts** (the app's own controls a skin places, never draws): `search`, `basket`, `account`, `menu`, `nav`, `theme`, `language` (may be off), `news` (may be off), `gallery`, `buy`, `stock`, `rating`, `legal`, `print` (may be off)
- **Routes** a link may name: `home`, `shop`, `new`, `search`, `basket`, `find`, `sign-in`, `account`, `gift-cards`, `gift-balance`, `help-shipping`, `help-sizes`, `help-contact`, `about`, `privacy`, `terms`, `legal-notice`, `withdrawal-info`, `withdraw`
- **Icons**: `backpack`, `bed-double`, `cloud-rain`, `coffee`, `compass`, `cup-soda`, `droplets`, `flame`, `flashlight`, `footprints`, `luggage`, `mountain`, `package`, `package-check`, `rotate-ccw`, `shirt`, `snowflake`, `store`, `sun`, `tent`, `truck`
- **Rules screens** (checkout, legal; only `header`, `announcement`, `footer` drawn there): `basket`, `order`, `order-return`, `find`, `sign-in`, `account`, `gift-cards`, `gift-balance`, `help-shipping`, `help-sizes`, `help-contact`, `privacy`, `terms`, `news-thanks`, `checkout`
- **Pages**: a skin may carry pages, served under `/pages/`
- **Contract button corner**: `12px`, pinned by the app (no skin sets it)
- **Derived tokens** the app mixes from a skin's colours: `--accent-soft`, `--accent-hover`; the pairs it draws on them must read (`adminium skin check` measures them)

## Slots

Props: `?` may be empty (draw it under `when`), `h1`/`h2` is the page title (draw it alone as that heading).
Hosts in **bold** are required: a slot that is drawn places one of each such group.

| Slot | Props | Words | Hosts | Notes |
|---|---|---|---|---|
| `header` | `brand`: { name: text, logo: image?, tagline: text? }; `freeFrom`: figure?; `theme`: enum(light\|dark); `pages`: [ { label: text, to: route } ]? | home | **search**, **basket**, account, **menu**, **nav** |  |
| `announcement` | `text`: text; `link`: { label: text, to: target }?; `freeFrom`: figure? |  |  |  |
| `home.hero` | `title`: text h1; `sub`: text?; `logo`: image?; `picture`: image?; `cta`: { label: text, to: route }; `figure`: figure? |  |  |  |
| `home.new` | `items`: [ { name: text, to: route, category: text?, price: figure, isNew: bool, picture: image?, icon: icon, stock: enum(in\|low\|out)?, stockLabel: text?, variants: figure?, priceNote: text? } ]; `seeAll`: route | title, seeAll |  |  |
| `home.featured` | `items`: [ { name: text, to: route, category: text?, price: figure, isNew: bool, picture: image?, icon: icon, stock: enum(in\|low\|out)?, stockLabel: text?, variants: figure?, priceNote: text? } ]; `seeAll`: route | title, seeAll |  |  |
| `home.categories` | `items`: [ { name: text, to: route, icon: icon, count: figure, countLabel: text, picture: image? } ] | title |  |  |
| `home.benefits` | `items`: [ { label: text, icon: icon } ] | title |  |  |
| `home.story` | `text`: rich; `more`: route; `picture`: image? | title, readMore |  |  |
| `product.card` | `item`: { name: text, to: route, category: text?, price: figure, isNew: bool, picture: image?, icon: icon, stock: enum(in\|low\|out)?, stockLabel: text?, variants: figure?, priceNote: text? } | new |  | reusable |
| `footer` | `brand`: { name: text, logo: image? }; `address`: [ text ]; `email`: { label: text, to: target }?; `shop`: [ { label: text, to: route } ]; `help`: [ { label: text, to: route } ]; `about`: [ { label: text, to: route } ]; `info`: [ { label: text, to: route } ]; `theme`: enum(light\|dark); `tagline`: text?; `contact`: [ { text: text, to: target? } ]?; `links`: [ { label: text, to: target } ]?; `pages`: [ { label: text, to: route } ]? | shop, help, about, getInTouch | news, **language**, **theme**, legal |  |
| `page.text` | `title`: text h1; `body`: rich; `changed`: text?; `sections`: [ { title: text, body: rich } ]?; `toc`: bool? |  | print |  |
| `product.info` | `name`: text h1; `category`: { label: text, to: route }?; `price`: figure; `sku`: figure?; `blurb`: text?; `promises`: [ { label: text, icon: icon } ]; `priceNote`: text? |  | **gallery**, **buy**, stock, rating |  |
| `product.details` | `text`: rich; `specs`: [ { label: text, value: text } ]; `promises`: [ { label: text, icon: icon } ]; `more`: route; `sku`: figure? | details, specs, shipping |  |  |
| `product.related` | `items`: [ { name: text, to: route, category: text?, price: figure, isNew: bool, picture: image?, icon: icon, stock: enum(in\|low\|out)?, stockLabel: text?, variants: figure?, priceNote: text? } ] | title |  |  |
