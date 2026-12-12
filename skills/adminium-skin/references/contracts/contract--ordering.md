<!-- produced from scripts/skills/skin-contracts/ordering.json (the app's released contract); do not edit -->

# ordering's skin contract 1.3

App key `ordering`, contract **1.3** on kit **1.2**. A skin says `"of": { "app": "ordering", "contract": "1.3" }`; it fits this release and every later minor. `adminium skin list --app ordering` names the skins that already fit; `adminium skin new ordering --from <look id>` starts from a built-in look.

## The app

- **Built-in looks** (`--from`): `kitchen` (Kitchen), `soft` (Soft), `poster` (Poster), `board` (Menu Board)
- **Faces the app owns** (a skin may not declare them): `Manrope`, `JetBrains Mono`
- **Hosts** (the app's own controls a skin places, never draws): `nav`, `menu`, `open`, `theme`, `cart`, `language`, `vat` (may be off)
- **Routes** a link may name: `home`, `menu`, `cart`, `orders`, `track`, `large`, `gift-card`, `hours`, `find-us`, `preorder`, `legal-notice`, `terms`, `privacy`
- **Icons**: `alert-circle`, `app-window`, `arrow-left`, `arrow-right`, `banknote`, `bell`, `bell-ring`, `calendar`, `calendar-days`, `calendar-heart`, `calendar-x`, `check`, `check-circle-2`, `chef-hat`, `chevron-down`, `chevron-right`, `chevron-up`, `circle-slash`, `clipboard-check`, `clock`, `cookie`, `credit-card`, `cup-soda`, `door-closed`, `fast-forward`, `flame`, `flask-conical`, `gift`, `globe`, `hand-platter`, `home`, `hourglass`, `house`, `info`, `key-round`, `languages`, `layout-list`, `leaf`, `link`, `link-2-off`, `list`, `list-checks`, `lock`, `log-in`, `log-out`, `mail`, `mail-open`, `mail-search`, `map-pin`, `menu`, `message-square`, `minus`, `monitor-smartphone`, `moon`, `package-x`, `pause`, `pencil`, `phone`, `phone-call`, `phone-incoming`, `pizza`, `play`, `plus`, `power`, `power-off`, `printer`, `radar`, `receipt`, `receipt-text`, `refresh-cw`, `rotate-ccw`, `rotate-cw`, `salad`, `scan-line`, `send`, `shield-alert`, `shopping-bag`, `sliders-horizontal`, `soup`, `sun`, `sunrise`, `tag`, `ticket`, `timer`, `timer-off`, `trash-2`, `triangle-alert`, `user-round`, `users`, `utensils`, `volume-2`, `volume-x`, `wallet`, `wand-sparkles`, `wifi-off`, `x`
- **Rules screens** (checkout, legal; only `header`, `footer` drawn there): `cart`, `checkout`, `track`, `find`, `orders`, `large`, `gift-card`, `legal`, `gate`
- **Pages**: a skin may carry pages, served under `/pages/`
- **Contract button corner**: `13px`, pinned by the app (no skin sets it)
- **Derived tokens** the app mixes from a skin's colours: `--accent-soft`; the pairs it draws on them must read (`adminium skin check` measures them)

## Slots

Props: `?` may be empty (draw it under `when`), `h1`/`h2` is the page title (draw it alone as that heading).
Hosts in **bold** are required: a slot that is drawn places one of each such group.

| Slot | Props | Words | Hosts | Notes |
|---|---|---|---|---|
| `announcement` | `text`: text; `link`: { label: text, to: target }? | label |  |  |
| `header` | `brand`: { name: text, logo: image?, tagline: text? } |  | **nav**, **menu**, open, **theme**, **cart** |  |
| `footer` | `brand`: { name: text, logo: image?, tagline: text? }; `about`: text?; `order`: [ { label: text, to: route } ]; `kitchen`: [ { label: text, to: route } ]; `hours`: [ { days: text, hours: figure, figure: bool, today: bool } ]; `line`: text; `legal`: [ { label: text, to: route } ]; `lines`: [ text ]?; `social`: [ { label: text, to: target } ]? | order, pickupOnly | **language**, theme |  |
| `home.hero` | `open`: bool; `eyebrow`: text; `title`: text; `text`: text; `own`: { title: bool, text: bool }; `first`: { label: text, to: route }?; `second`: { label: text, to: route }; `badge`: { label: text, value: figure, phone: bool }?; `facts`: [ { icon: icon, label: text } ]; `next`: { label: text, hours: figure, first: text }?; `picture`: image? |  |  |  |
| `home.strip` | `today`: { label: text, hours: figure, rule: text, phone: figure? }; `place`: { street: text, area: text?, picture: image? }; `steps`: [ text ]; `start`: { label: text, to: route } | how, findUs | open |  |
| `home.featured` | `items`: [ { name: text, to: route, price: figure, desc: text, icon: icon?, photo: image?, tags: [ { key: text, label: text, tip: text } ], left: text?, soldOut: text?, build: bool, popular: bool, aria: text } ]; `all`: { label: text, to: route } | title, sub | **vat** |  |
| `home.categories` | `items`: [ { name: text, to: route, count: figure, countLine: figure, icon: icon? } ] | title |  |  |
| `home.hours` | `rows`: [ { days: text, hours: figure, figure: bool, today: bool } ]; `intro`: text; `rule`: text; `phone`: figure?; `zone`: text? | title, today |  |  |
| `home.findus` | `directions`: text?; `address`: text?; `openLine`: text?; `phone`: figure?; `picture`: image? | title |  |  |
| `dish.card` | `item`: { name: text, to: route, price: figure, desc: text, icon: icon?, photo: image?, tags: [ { key: text, label: text, tip: text } ], left: text?, soldOut: text?, build: bool, popular: bool, aria: text } |  |  | reusable |
