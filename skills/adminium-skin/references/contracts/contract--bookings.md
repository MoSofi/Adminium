<!-- produced from scripts/skills/skin-contracts/bookings.json (the app's released contract); do not edit -->

# bookings's skin contract 1.2

App key `bookings`, contract **1.2** on kit **1.2**. A skin says `"of": { "app": "bookings", "contract": "1.2" }`; it fits this release and every later minor. `adminium skin list --app bookings` names the skins that already fit; `adminium skin new bookings --from <look id>` starts from a built-in look.

## The app

- **Built-in looks** (`--from`): `studio` (Studio), `soft` (Soft), `editorial` (Editorial), `arch` (Arch)
- **Faces the app owns** (a skin may not declare them): `Manrope`, `JetBrains Mono`, `IBM Plex Sans Arabic`, `Noto Sans Arabic`
- **Hosts** (the app's own controls a skin places, never draws): `nav`, `theme`, `account`, `book`, `menu`
- **Routes** a link may name: `home`, `book`, `reviews`, `gift-cards`, `packs`, `find`, `sign-in`, `account`, `help`, `policy`, `privacy`, `terms`, `legal-notice`, `withdrawal`, `withdraw`
- **Icons**: `activity`, `arrow-left`, `arrow-right`, `badge-check`, `bell`, `bell-ring`, `calendar-check`, `calendar-clock`, `calendar-days`, `calendar-off`, `calendar-plus`, `calendar-x`, `check`, `chevron-left`, `chevron-right`, `circle-alert`, `circle-check`, `circle-x`, `clock`, `cloud-off`, `coffee`, `external-link`, `file-text`, `file-x`, `flower-2`, `gift`, `hand`, `heart`, `hourglass`, `info`, `link-2-off`, `loader-circle`, `lock`, `log-in`, `log-out`, `map-pin`, `menu`, `moon`, `package`, `printer`, `rotate-ccw`, `scissors`, `sparkles`, `star`, `sun`, `sunrise`, `sunset`, `timer-off`, `trash-2`, `user`, `users`, `x`
- **Rules screens** (checkout, legal; only `header`, `footer` drawn there): `book`, `booking`, `paid`, `find`, `sign-in`, `account`, `review`, `gift-cards`, `packs`, `policy`, `privacy`, `terms`, `legal-notice`, `withdrawal`, `withdraw`, `expired`, `gate`, `not-found`
- **Pages**: a skin may carry pages, served under `/pages/`
- **Derived tokens** the app mixes from a skin's colours: `--accent-soft`; the pairs it draws on them must read (`adminium skin check` measures them)

## Slots

Props: `?` may be empty (draw it under `when`), `h1`/`h2` is the page title (draw it alone as that heading).
Hosts in **bold** are required: a slot that is drawn places one of each such group.

| Slot | Props | Words | Hosts | Notes |
|---|---|---|---|---|
| `announcement` | `text`: text; `link`: { label: text, to: target }? | label |  |  |
| `header` | `brand`: { name: text, logo: image?, tagline: text? } |  | **nav**, **theme**, **account**, **book**, **menu** |  |
| `footer` | `brand`: { name: text, logo: image? }; `address`: [ text ]; `hours`: [ { day: text, time: figure? } ]; `email`: target?; `emailText`: text; `links`: [ { label: text, to: route } ]; `legal`: [ { label: text, to: route } ]; `contact`: [ text ]?; `social`: [ { label: text, to: target } ]? | hours, contact, closed, nav |  |  |
| `home.hero` | `name`: text; `lead`: text; `emphasis`: text?; `tagline`: text?; `address`: text; `today`: text | book, services |  |  |
| `home.services` | `groups`: [ { name: text, icon: icon, items: [ { name: text, to: route, label: text, blurb: text?, duration: figure, price: figure, online: text?, icon: icon } ] } ]; `packs`: { label: text, to: route }? | title, sub |  |  |
| `service.card` | `item`: { name: text, to: route, label: text, blurb: text?, duration: figure, price: figure, online: text?, icon: icon } | book |  | reusable |
| `home.team` | `people`: [ { name: text, role: text, does: text, initials: text } ] | title |  |  |
| `home.visit` | `name`: text; `address`: [ text ]; `hours`: [ { day: text, time: figure?, today: bool } ]; `email`: target?; `emailText`: text; `directions`: target; `notes`: [ { icon: icon, text: text } ]; `policy`: { label: text, to: route } | title, hours, today, closed, directions, goodToKnow |  |  |
| `home.reviews` | `average`: figure; `rating`: text; `ratingLabel`: text; `count`: text; `bars`: [ { stars: text, count: figure, share: figure } ]; `items`: [ { name: text, stars: text, starsLabel: text, body: text?, what: text, when: figure, reply: { from: text, text: text }?, where: enum(home\|list) } ]; `all`: { label: text, to: route } | title |  |  |
| `review.card` | `item`: { name: text, stars: text, starsLabel: text, body: text?, what: text, when: figure, reply: { from: text, text: text }?, where: enum(home\|list) } |  |  | reusable |
| `page.text` | `title`: text h1; `intro`: text?; `body`: rich; `email`: target?; `emailText`: text | questions |  |  |
