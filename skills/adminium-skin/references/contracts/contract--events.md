<!-- produced from scripts/skills/skin-contracts/events.json (the app's released contract); do not edit -->

# events's skin contract 1.3

App key `events`, contract **1.3** on kit **1.2**. A skin says `"of": { "app": "events", "contract": "1.3" }`; it fits this release and every later minor. `adminium skin list --app events` names the skins that already fit; `adminium skin new events --from <look id>` starts from a built-in look.

## The app

- **Built-in looks** (`--from`): `venue` (Venue), `poster` (Poster), `editorial` (Editorial), `afterhours` (Afterhours)
- **Faces the app owns** (a skin may not declare them): `Manrope`, `Segoe UI`, `Noto Sans`, `Noto Sans Arabic`, `PingFang SC`, `Microsoft YaHei`, `JetBrains Mono`
- **Hosts** (the app's own controls a skin places, never draws): `nav` (may be off), `theme`, `account` (may be off), `remind` (may be off)
- **Routes** a link may name: `home`, `festival`, `tickets`, `getting-there`, `accessibility`, `policies`, `legal-notice`, `terms`, `privacy`, `withdrawal`, `cancel`
- **Icons**: `accessibility`, `arrow-down`, `arrow-left`, `arrow-right`, `arrow-up`, `badge-check`, `badge-percent`, `ban`, `banknote`, `bell`, `bike`, `bus`, `calendar-clock`, `calendar-days`, `calendar-plus`, `calendar-range`, `calendar-x`, `chart-line`, `check`, `chevron-down`, `chevron-left`, `chevron-right`, `chevron-up`, `circle`, `circle-alert`, `circle-check`, `circle-check-big`, `camera-off`, `circle-dot`, `circle-pause`, `circle-x`, `clipboard-paste`, `clock`, `cloud-off`, `copy`, `credit-card`, `disc`, `door-closed`, `door-open`, `download`, `ellipsis`, `eye`, `fast-forward`, `file-down`, `forward`, `gauge`, `gift`, `history`, `hourglass`, `house`, `id-card`, `info`, `key`, `key-round`, `landmark`, `link`, `list`, `list-checks`, `list-ordered`, `list-plus`, `list-x`, `lock`, `log-in`, `log-out`, `mail`, `mail-open`, `map-pin`, `maximize-2`, `minus`, `monitor`, `monitor-off`, `moon`, `navigation`, `octagon-alert`, `party-popper`, `pen-line`, `plus`, `qr-code`, `receipt-text`, `refresh-cw`, `loader-circle`, `flask-conical`, `repeat`, `rotate-ccw`, `rotate-cw`, `scan-line`, `search`, `send`, `settings`, `share-2`, `shield-alert`, `shield-check`, `shirt`, `shopping-bag`, `shuffle`, `smartphone`, `square-pen`, `star`, `sticky-note`, `store`, `sun`, `tent`, `ticket`, `ticket-check`, `ticket-percent`, `ticket-x`, `timer`, `timer-off`, `trash-2`, `triangle-alert`, `undo-2`, `unplug`, `upload`, `user-minus`, `user-pen`, `user-plus`, `user-round`, `user-x`, `users`, `wallet`, `wand-sparkles`, `wifi`, `wifi-off`, `x`, `zap`
- **Rules screens** (checkout, legal; only `header`, `footer` drawn there): `event`, `checkout`, `going`, `signin`, `tickets`, `friend`, `offer`, `confirm`, `legal`, `cancel`, `gate`
- **Pages**: a skin may carry pages, served under `/pages/`
- **Contract button corner**: `13px`, pinned by the app (no skin sets it)
- **Derived tokens** the app mixes from a skin's colours: `--accent-soft`; the pairs it draws on them must read (`adminium skin check` measures them)

## Slots

Props: `?` may be empty (draw it under `when`), `h1`/`h2` is the page title (draw it alone as that heading).
Hosts in **bold** are required: a slot that is drawn places one of each such group.

| Slot | Props | Words | Hosts | Notes |
|---|---|---|---|---|
| `announcement` | `text`: text; `link`: { label: text, to: target }? | label |  |  |
| `header` | `brand`: { name: text, logo: image?, tagline: text? } |  | **nav**, **theme**, **account** |  |
| `footer` | `brand`: { name: text, tagline: text? }; `address`: text; `rooms`: text; `contact`: { email: figure, href: target }; `links`: [ { label: text, to: route } ]; `line`: text; `legal`: [ { label: text, to: route } ]; `next`: { name: text, date: figure, to: route }?; `lines`: [ text ]?; `social`: [ { label: text, to: target } ]? |  | theme |  |
| `home.hero` | `title`: text; `eyebrow`: text; `doorsIn`: figure; `support`: text; `when`: figure; `date`: { dow: figure, day: figure, month: figure, line: figure, short: figure, time: figure }; `room`: text; `age`: text; `availability`: [ { name: text, text: figure, tone: enum(fg\|warn\|danger) } ]; `cta`: { label: text, to: route }; `about`: { label: text, to: route }; `picture`: image? |  |  |  |
| `home.week` | `items`: [ { name: text, to: route, date: { dow: figure, day: figure, month: figure, line: figure, short: figure, time: figure }, support: text, room: text, age: text, price: figure, status: { tone: enum(pos\|warn\|danger\|info\|accent\|muted), icon: icon, label: text, state: enum(on-sale\|few-left\|free\|soon\|sold-out\|waitlist\|at-the-door\|closed\|postponed\|cancelled\|past\|checking) }, countdown: figure?, picture: image? } ]; `aside`: text | title |  |  |
| `home.soon` | `items`: [ { name: text, to: route, date: { dow: figure, day: figure, month: figure, line: figure, short: figure, time: figure }, support: text, room: text, age: text, price: figure, status: { tone: enum(pos\|warn\|danger\|info\|accent\|muted), icon: icon, label: text, state: enum(on-sale\|few-left\|free\|soon\|sold-out\|waitlist\|at-the-door\|closed\|postponed\|cancelled\|past\|checking) }, countdown: figure?, picture: image? } ]; `aside`: text | title, aside, remind |  |  |
| `home.coming` | `items`: [ { name: text, to: route, date: { dow: figure, day: figure, month: figure, line: figure, short: figure, time: figure }, support: text, room: text, age: text, price: figure, status: { tone: enum(pos\|warn\|danger\|info\|accent\|muted), icon: icon, label: text, state: enum(on-sale\|few-left\|free\|soon\|sold-out\|waitlist\|at-the-door\|closed\|postponed\|cancelled\|past\|checking) }, countdown: figure?, picture: image? } ]; `aside`: text | title |  |  |
| `home.announced` | `items`: [ { name: text, to: route, date: { dow: figure, day: figure, month: figure, line: figure, short: figure, time: figure }, support: text, room: text, age: text, price: figure, status: { tone: enum(pos\|warn\|danger\|info\|accent\|muted), icon: icon, label: text, state: enum(on-sale\|few-left\|free\|soon\|sold-out\|waitlist\|at-the-door\|closed\|postponed\|cancelled\|past\|checking) }, countdown: figure?, picture: image? } ]; `aside`: text | title |  |  |
| `show.card` | `item`: { name: text, to: route, date: { dow: figure, day: figure, month: figure, line: figure, short: figure, time: figure }, support: text, room: text, age: text, price: figure, status: { tone: enum(pos\|warn\|danger\|info\|accent\|muted), icon: icon, label: text, state: enum(on-sale\|few-left\|free\|soon\|sold-out\|waitlist\|at-the-door\|closed\|postponed\|cancelled\|past\|checking) }, countdown: figure?, picture: image? }; `list`: enum(week\|soon\|coming\|announced) | remind | remind |  |
