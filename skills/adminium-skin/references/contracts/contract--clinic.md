<!-- produced from scripts/skills/skin-contracts/clinic.json (the app's released contract); do not edit -->

# clinic's skin contract 1.2

App key `clinic`, contract **1.2** on kit **1.2**. A skin says `"of": { "app": "clinic", "contract": "1.2" }`; it fits this release and every later minor. `adminium skin list --app clinic` names the skins that already fit; `adminium skin new clinic --from <look id>` starts from a built-in look.

## The app

- **Built-in looks** (`--from`): `rowan` (The practice’s own), `editorial` (Editorial), `clear` (Clear)
- **Faces the app owns** (a skin may not declare them): `Manrope`, `JetBrains Mono`
- **Hosts** (the app's own controls a skin places, never draws): `nav`, `theme`
- **Routes** a link may name: `book`, `team`, `visits`, `findus`, `prices`, `sooner`, `prefs`, `register`, `faq`, `legal-notice`, `privacy`, `terms`
- **Icons**: none
- **Rules screens** (checkout, legal; only `header`, `footer` drawn there): `find`, `team`, `visits`, `findus`, `prices`, `sooner`, `prefs`, `register`, `faq`, `details`, `confirm`, `not-found`, `legal`, `gated`
- **Pages**: this app shows no skin pages
- **Contract button corner**: `12px`, pinned by the app (no skin sets it)
- **Derived tokens** the app mixes from a skin's colours: `--accent-soft`; the pairs it draws on them must read (`adminium skin check` measures them)

## Slots

Props: `?` may be empty (draw it under `when`), `h1`/`h2` is the page title (draw it alone as that heading).
Hosts in **bold** are required: a slot that is drawn places one of each such group.

| Slot | Props | Words | Hosts | Notes |
|---|---|---|---|---|
| `announcement` | `text`: text; `link`: { label: text, to: target }? | label |  |  |
| `header` | `brand`: { name: text, mark: text, logo: image?, tagline: text? } | home | **nav**, **theme** |  |
| `footer` | `brand`: { name: text, mark: text, logo: image?, tagline: text? }; `line`: text?; `lines`: [ text ]; `links`: [ { label: text, to: route } ]; `legal`: [ { label: text, to: route } ] | more | theme |  |
