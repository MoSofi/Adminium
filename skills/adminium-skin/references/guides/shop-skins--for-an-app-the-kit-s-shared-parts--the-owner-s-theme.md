<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § For an app: the kit's shared parts — The owner's theme; do not edit -->

# A shop's own skin: For an app: the kit's shared parts — The owner's theme

### The owner's theme

`holdOwnerTheme(look, owner, options)` takes the owner's accent, second accent, page background and
surface (each a light value and an optional dark one), a heading face and a text face from the look's
own list, and the corners (`square`, `soft` or `round`, as `SHAPE_RADII`). It holds each colour so every
text colour reads at 4.5:1 and every control edge at 3:1 on every ground, in light and dark, and
returns the values to write per theme (`vars`), whatever the theme (`common`), and each colour as typed
and as shown (`held`: the Look screen's "Shown as"). A colour that is no hex, or a face off the look's
list (`allowedFace`), is ignored. Pass a worn skin package's grounds as `skin`. `accentSoft` is the
accent's share in its soft fill, a fraction per theme (`{ light: 0.1, dark: 0.2 }` is 10% and 20%,
the default); from 0.3.89 a value outside 0–1, a percent such as `10`, throws a `RangeError` instead of
driving the accent to black. Give the look's own `--accent-2` among its tokens, even where it is its
words' colour, so the held tokens carry the skin's own second accent.

From 0.3.91 the result also says, per theme, whether the accent in `accentPair` is the owner's (`moved`:
typed in that theme, or the look's own moved by their grounds). The pair carries both themes as soon as one
moves, so an app writes a theme's accent, and the names it works out from it (a darker `--accent-ink`), only
where `moved[theme]` is true; elsewhere it keeps the look's own. `SHAPE_RADII` also sets `--radius-block`
from 0.3.91 (below).

`applyTokens` stays as it was, for apps that call it, and is marked deprecated: it moves an owner's text
colours only and never holds a ground.
