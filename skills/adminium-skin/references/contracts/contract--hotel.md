<!-- produced from scripts/skills/skin-contracts/hotel.json (the app's released contract); do not edit -->

# hotel's skin contract 1.3

App key `hotel`, contract **1.3** on kit **1.2**. A skin says `"of": { "app": "hotel", "contract": "1.3" }`; it fits this release and every later minor. `adminium skin list --app hotel` names the skins that already fit; `adminium skin new hotel --from <look id>` starts from a built-in look.

## The app

- **Built-in looks** (`--from`): `house` (House), `editorial` (Editorial), `soft` (Soft), `postcard` (Postcard)
- **Faces the app owns** (a skin may not declare them): `Manrope`, `JetBrains Mono`
- **Hosts** (the app's own controls a skin places, never draws): `nav`, `theme`, `account`, `check`, `language`
- **Routes** a link may name: `home`, `rooms`, `find`, `account`, `giftcard`, `legal-notice`, `terms`, `privacy`
- **Icons**: `app-window`, `arrow-left`, `arrow-left-right`, `arrow-right`, `badge-check`, `ban`, `bath`, `bed`, `bed-double`, `bed-single`, `beer`, `bell`, `bird`, `book-open`, `calendar`, `calendar-check`, `calendar-days`, `calendar-plus`, `calendar-range`, `calendar-search`, `calendar-x`, `car`, `car-front`, `check`, `chevron-down`, `chevron-up`, `circle`, `circle-alert`, `circle-check`, `clock`, `clock-alert`, `coffee`, `concierge-bell`, `copy`, `croissant`, `dog`, `door-closed`, `door-open`, `ellipsis`, `file-x`, `flask-conical`, `footprints`, `gift`, `globe`, `grid-3x3`, `hourglass`, `house`, `info`, `key-round`, `lamp-desk`, `languages`, `layout-dashboard`, `link`, `list`, `loader-circle`, `lock`, `log-in`, `log-out`, `mail`, `mail-open`, `map-pin`, `menu`, `message-square-text`, `monitor-smartphone`, `moon`, `notebook-pen`, `pencil`, `pencil-line`, `phone`, `plus`, `printer`, `receipt-text`, `refresh-cw`, `rotate-ccw`, `sandwich`, `scale`, `search`, `shield-check`, `shirt`, `shower-head`, `sofa`, `sparkles`, `spray-can`, `square-pen`, `sun`, `sunrise`, `tag`, `timer-off`, `train-front`, `trash-2`, `trees`, `triangle-alert`, `undo-2`, `unplug`, `user-round`, `user-x`, `wallet`, `washing-machine`, `waves`, `wifi`, `wifi-off`, `wine`, `wrench`, `x`
- **Rules screens** (checkout, legal; only `header`, `footer` drawn there): `results`, `type`, `reserve`, `conf`, `signin`, `list`, `one`, `giftcard`, `legal`, `gate`
- **Pages**: a skin may carry pages, served under `/pages/`
- **Contract button corner**: `11px`, pinned by the app (no skin sets it)
- **Derived tokens** the app mixes from a skin's colours: `--accent-soft`; the pairs it draws on them must read (`adminium skin check` measures them)

## Slots

Props: `?` may be empty (draw it under `when`), `h1`/`h2` is the page title (draw it alone as that heading).
Hosts in **bold** are required: a slot that is drawn places one of each such group.

| Slot | Props | Words | Hosts | Notes |
|---|---|---|---|---|
| `announcement` | `text`: text; `link`: { label: text, to: target }? | label |  |  |
| `header` | `brand`: { name: text, logo: image?, tagline: text? } |  | **nav**, **theme**, account, check |  |
| `footer` | `brand`: { name: text, tagline: text? }; `line`: text; `links`: [ { label: text, to: route } ]; `legal`: [ { label: text, to: route } ]; `lines`: [ text ]?; `social`: [ { label: text, to: target } ]? |  | **language**, theme |  |
| `home.hero` | `title`: text; `sub`: text; `mark`: text; `since`: figure? |  | check |  |
| `home.story` | `text`: text; `kinds`: [ { name: text, count: figure } ] | title |  |  |
| `home.morning` | `text`: text; `fromPrice`: figure? | title |  |  |
| `home.visit` | `text`: text; `more`: { label: text, to: route } | title |  |  |
| `home.rooms` | `items`: [ { name: text, to: route, code: figure, icon: icon, sleepsLine: text, sleeps: text, long: text, countLine: text, count: figure, floors: text, numbers: figure, fromPrice: figure, fromNote: text, has: [ { label: text, icon: icon } ], openNote: text? } ]; `all`: { label: text, to: route } | title, look |  |  |
| `room.card` | `item`: { name: text, to: route, code: figure, icon: icon, sleepsLine: text, sleeps: text, long: text, countLine: text, count: figure, floors: text, numbers: figure, fromPrice: figure, fromNote: text, has: [ { label: text, icon: icon } ], openNote: text? } | look |  | reusable |
