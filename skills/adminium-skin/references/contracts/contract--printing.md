<!-- produced from scripts/skills/skin-contracts/printing.json (the app's released contract); do not edit -->

# printing's skin contract 1.3

App key `printing`, contract **1.3** on kit **1.2**. A skin says `"of": { "app": "printing", "contract": "1.3" }`; it fits this release and every later minor. `adminium skin list --app printing` names the skins that already fit; `adminium skin new printing --from <look id>` starts from a built-in look.

## The app

- **Built-in looks** (`--from`): `press` (Press), `poster` (Poster), `editorial` (Editorial), `letterpress` (Letterpress)
- **Faces the app owns** (a skin may not declare them): `Manrope`, `JetBrains Mono`, `Segoe UI`, `Roboto`, `SFMono-Regular`, `SF Mono`, `Menlo`, `Consolas`
- **Hosts** (the app's own controls a skin places, never draws): `nav`, `basket`, `theme`
- **Routes** a link may name: `home`, `products`, `basket`, `order`, `proofs`, `reorder`, `quotes`, `samples`, `templates`, `delivery`, `find-us`, `designs`, `legal-notice`, `terms`, `privacy`, `withdrawal`, `withdraw`
- **Icons**: `calendar-check`, `credit-card`, `file-text`, `flag`, `image`, `mail`, `printer`, `scissors`, `sticker`
- **Rules screens** (checkout, legal; only `header`, `footer` drawn there): `product`, `design`, `blank`, `artwork`, `basket`, `confirmed`, `order`, `find`, `reorder`, `proofs`, `quotes`, `quote`, `samples`, `saved-design`, `sign-in`, `legal-notice`, `terms`, `privacy`, `withdrawal-info`, `withdraw`, `gate`
- **Pages**: a skin may carry pages, served under `/pages/`
- **Contract button corner**: `12px`, pinned by the app (no skin sets it)
- **Derived tokens** the app mixes from a skin's colours: `--accent-soft`; the pairs it draws on them must read (`adminium skin check` measures them)

## Slots

Props: `?` may be empty (draw it under `when`), `h1`/`h2` is the page title (draw it alone as that heading).
Hosts in **bold** are required: a slot that is drawn places one of each such group.

| Slot | Props | Words | Hosts | Notes |
|---|---|---|---|---|
| `announcement` | `text`: text; `link`: { label: text, to: target }? | label |  |  |
| `header` | `brand`: { name: text, logo: image?, tagline: text? }; `theme`: enum(light\|dark) | home | **nav**, **basket**, **theme** |  |
| `footer` | `brand`: { name: text, logo: image? }; `blurb`: text; `before`: [ { label: text, to: route } ]; `orders`: [ { label: text, to: route } ]; `line`: text?; `contact`: { phone: figure?, email: text?, hours: text? }?; `legal`: [ { label: text, to: route } ]; `theme`: enum(light\|dark); `lines`: [ text ]?; `social`: [ { label: text, to: target } ]? | before, orders |  |  |
| `home.hero` | `title`: text h1; `text`: text |  |  |  |
| `home.kinds` | `items`: [ { name: text, to: route, fromPrice: figure?, fromNote: text?, readyBy: figure?, family: text, line: text?, size: figure?, sizes: [ text ], picture: image?, icon: icon } ] | title, from |  |  |
| `home.benefits` | `items`: [ { icon: icon, title: text, text: text } ] |  |  |  |
| `product.card` | `name`: text; `to`: route; `fromPrice`: figure?; `fromNote`: text?; `readyBy`: figure?; `family`: text; `line`: text?; `size`: figure?; `sizes`: [ text ]; `picture`: image?; `icon`: icon | from |  | together: fromPrice + fromNote |
