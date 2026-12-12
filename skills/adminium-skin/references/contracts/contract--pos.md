<!-- produced from scripts/skills/skin-contracts/pos.json (the app's released contract); do not edit -->

# pos's skin contract 1.1

App key `pos`, contract **1.1** on kit **1.2**. A skin says `"of": { "app": "pos", "contract": "1.1" }`; it fits this release and every later minor. `adminium skin list --app pos` names the skins that already fit; `adminium skin new pos --from <look id>` starts from a built-in look.

## The app

- **Built-in looks** (`--from`): `cafe` (The café’s own), `editorial` (Editorial), `corner` (Corner)
- **Faces the app owns** (a skin may not declare them): `Manrope`, `JetBrains Mono`
- **Hosts** (the app's own controls a skin places, never draws): none
- **Routes** a link may name: `book`, `manage`, `gift-card`, `legal-notice`, `privacy`
- **Icons**: none
- **Rules screens** (checkout, legal; only `header`, `footer` drawn there): `book`, `manage`, `balance`, `not-found`, `legal`, `gated`
- **Pages**: this app shows no skin pages
- **Derived tokens** the app mixes from a skin's colours: `--accent-soft`; the pairs it draws on them must read (`adminium skin check` measures them)

## Slots

Props: `?` may be empty (draw it under `when`), `h1`/`h2` is the page title (draw it alone as that heading).
Hosts in **bold** are required: a slot that is drawn places one of each such group.

| Slot | Props | Words | Hosts | Notes |
|---|---|---|---|---|
| `announcement` | `text`: text; `link`: { label: text, to: target }? | label |  |  |
| `header` | `brand`: { name: text, mark: text, logo: image?, tagline: text? }; `page`: text; `steps`: [ { label: text, current: bool } ] |  |  |  |
| `footer` | `brand`: { name: text, mark: text, logo: image?, tagline: text? }; `line`: text?; `lines`: [ text ]; `address`: text?; `legal`: [ { label: text, to: route } ] |  |  |  |
