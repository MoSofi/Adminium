<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § For an app: the kit's shared parts — Slots; do not edit -->

# A shop's own skin: For an app: the kit's shared parts — Slots

### Slots

`makeSlot({ className, words, useT, useDrawing })` gives the app its `Slot` component:
`<Slot id="home.hero" props={…} />`. Each slot gets its props and its own words in the shopper's
language, and is drawn by the worn skin, or by the app's own drawing when there is none or the skin's
fails. The app's wrapper (`className`) is `display: contents`; the kit's frame inside it must draw a
box, or the slot falls back.

The container the contract names (`container`, say `shop`) is the only one a skin's `@container`
rule may ask for its width. Declare it in the app, on an element that holds the slots
(`container: shop / inline-size`): a name no element declares makes every such rule match nothing,
and the skin's narrow layout never applies. Don't put it on an element that also holds the app's
fixed layers (toasts, sheets, a drawer, a cookie banner): a container is the box those layers are
placed in, so they would scroll with the page and be cut off by it. Put the fixed layers beside the
container, not inside it.

From kit 0.3.92 a prop's text (a name, an address, a phone number) is drawn isolated from the words
around it (`<bdi>`), so a Latin name or a number in an Arabic page reads as written. A value with no
letter at all, such as a phone number, runs left to right. Words the skin writes itself are drawn as
they are.

A skin's rules sit in a cascade layer, and an app's rule outside any layer wins over every layered
rule, however specific. So an app's element rule such as `a { color: var(--accent) }` also colours
the links inside a slot, over the skin's own colour (accent on an accent ground). Keep the app's
element rules off the slots (`:where(:not([data-kit-slot] *))`, or a class), or, where the skin
always colours its links, hand them back: `[data-kit-slot] a { color: revert-layer }`. The kit does
not do this for every app: a link the skin leaves alone would fall back to the browser's blue.
