<!-- produced from scripts/skills/skin-contracts/clients.json (the app's released contract); do not edit -->

# clients's skin contract 1.2

App key `clients`, contract **1.2** on kit **1.2**. A skin says `"of": { "app": "clients", "contract": "1.2" }`; it fits this release and every later minor. `adminium skin list --app clients` names the skins that already fit; `adminium skin new clients --from <look id>` starts from a built-in look.

## The app

- **Built-in looks** (`--from`): `outline` (The studio’s own), `editorial` (Editorial), `atelier` (Atelier)
- **Faces the app owns** (a skin may not declare them): `Manrope`, `JetBrains Mono`
- **Hosts** (the app's own controls a skin places, never draws): `account`, `theme`, `language`
- **Routes** a link may name: `find`, `enquire`, `legal-notice`, `privacy`, `terms`, `withdrawal`, `cancel`
- **Icons**: none
- **Rules screens** (checkout, legal; only `header`, `footer` drawn there): `find`, `link`, `home`, `proposal`, `project`, `review`, `invoice`, `statement`, `brief`, `handover`, `expired`, `not-available`, `enquire`, `not-found`, `legal`, `cancel`, `gated`
- **Pages**: this app shows no skin pages
- **Contract button corner**: `14px`, pinned by the app (no skin sets it)
- **Derived tokens** the app mixes from a skin's colours: `--accent-soft`; the pairs it draws on them must read (`adminium skin check` measures them)

## Slots

Props: `?` may be empty (draw it under `when`), `h1`/`h2` is the page title (draw it alone as that heading).
Hosts in **bold** are required: a slot that is drawn places one of each such group.

| Slot | Props | Words | Hosts | Notes |
|---|---|---|---|---|
| `announcement` | `text`: text; `link`: { label: text, to: target }? | label |  |  |
| `header` | `brand`: { name: text, mark: text, logo: image?, tagline: text? } | portal | **account**, **theme**, **language** |  |
| `footer` | `brand`: { name: text, mark: text, logo: image?, tagline: text? }; `line`: text?; `lines`: [ text ]; `contact`: [ { label: text, to: target } ]; `legal`: [ { label: text, to: route } ] | email, phone | theme, language |  |
