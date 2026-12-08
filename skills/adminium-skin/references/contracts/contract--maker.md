<!-- produced from scripts/skills/skin-contracts/maker.json (the app's released contract); do not edit -->

# maker's skin contract 1.2

App key `maker`, contract **1.2** on kit **1.2**. A skin says `"of": { "app": "maker", "contract": "1.2" }`; it fits this release and every later minor. `adminium skin list --app maker` names the skins that already fit; `adminium skin new maker --from <look id>` starts from a built-in look.

## The app

- **Built-in looks** (`--from`): `workshop` (Workshop), `soft` (Soft), `editorial` (Editorial), `poster` (Poster)
- **Faces the app owns** (a skin may not declare them): `Manrope`, `JetBrains Mono`, `Noto Sans Arabic`
- **Hosts** (the app's own controls a skin places, never draws): `search`, `basket`, `nav`, `theme`, `print`
- **Routes** a link may name: `shop`, `pieces`, `search`, `basket`, `order`, `again`, `ask`, `wrong`, `postage`, `care`, `about`, `designs`, `legal-notice`, `terms`, `privacy`, `withdrawal`, `withdraw`
- **Icons**: `bone`, `bookmark`, `box`, `cake`, `coffee`, `disc`, `flame`, `flower-2`, `heart`, `home`, `house`, `image`, `inbox`, `key-round`, `layers`, `package`, `sprout`, `square`, `trees`, `utensils-crossed`, `zap`
- **Rules screens** (checkout, legal; only `header`, `footer` drawn there): `basket`, `confirm`, `order`, `find`, `ask`, `problem`, `customise`, `link`, `legal-notice`, `terms`, `privacy`, `withdrawal-info`, `withdraw`, `gate`; bare (no slots): `checkout`
- **Pages**: a skin may carry pages, served under `/p/`
- **Contract button corner**: `11px`, pinned by the app (no skin sets it)
- **Derived tokens** the app mixes from a skin's colours: `--accent-soft`, `--accent-hover`; the pairs it draws on them must read (`adminium skin check` measures them)

## Slots

Props: `?` may be empty (draw it under `when`), `h1`/`h2` is the page title (draw it alone as that heading).
Hosts in **bold** are required: a slot that is drawn places one of each such group.

| Slot | Props | Words | Hosts | Notes |
|---|---|---|---|---|
| `header` | `brand`: { name: text, logo: image?, tagline: text? }; `theme`: enum(light\|dark); `pages`: [ { label: text, to: route } ] | home | **search**, **basket**, **nav**, **theme** |  |
| `footer` | `brand`: { name: text, logo: image? }; `line`: text?; `help`: [ { label: text, to: route } ]; `legal`: [ { label: text, to: route } ]; `theme`: enum(light\|dark); `pages`: [ { label: text, to: route } ]; `contact`: [ text ]?; `links`: [ { label: text, to: target } ]? | help |  |  |
| `product.card` | `item`: { name: text, to: route, made: text, price: figure, size: figure?, leadDays: figure, lead: text, yours: bool, picture: image?, icon: icon } | madeToOrder, yours |  | reusable |
| `announcement` | `text`: text; `link`: { label: text, to: target }? | label |  |  |
| `home.hero` | `title`: text; `sub`: text?; `picture`: image?; `cta`: { label: text, to: route }; `figure`: { kind: enum(lead-days\|post-by), value: figure, unit: text? }? | cta |  |  |
| `home.featured` | `items`: [ { name: text, to: route, made: text, price: figure, size: figure?, leadDays: figure, lead: text, yours: bool, picture: image?, icon: icon } ]; `seeAll`: { label: text, to: route } | title, seeAll |  |  |
| `home.benefits` | `items`: [ { label: text, text: text, figure: { kind: enum(lead-days\|post-by), value: figure, unit: text? }? } ] | title |  |  |
| `home.story` | `title`: text; `text`: rich; `more`: { label: text, to: route }; `picture`: image? | title, readMore |  |  |
| `home.categories` | `items`: [ { name: text, to: route, picture: image? } ] | title |  |  |
| `page.text` | `title`: text; `changed`: figure?; `sections`: [ { id: anchor, n: figure, heading: text?, paragraphs: rich } ]; `toc`: bool | toc, changed, notWritten | print |  |
