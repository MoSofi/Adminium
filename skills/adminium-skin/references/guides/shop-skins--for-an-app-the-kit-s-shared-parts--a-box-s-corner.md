<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § For an app: the kit's shared parts — A box's corner; do not edit -->

# A shop's own skin: For an app: the kit's shared parts — A box's corner

### A box's corner

`--radius-block` (0.3.91) is the corner of a box that is no control: a note, a summary row, a text box, a
picture strip. Draw those on `var(--radius-block)`, never on `--radius-control`: a skin or a shape whose
controls are pills (`999px`) would round every such box into an ellipse. A skin may set it (`0px`–`48px`, as
any radius token); where it doesn't, the kit writes `min(var(--radius-control), 14px)` with the skin's tokens,
and `SHAPE_RADII` gives each shape its own (`square` 2px, `soft` 10px, `round` 14px). Define the same
`--radius-block: min(var(--radius-control), 14px)` in the app's own tokens for the look it draws with no skin.
