<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § A skin is data; do not edit -->

# A shop's own skin: A skin is data

A skin package is an add-on with a `skin` block. It carries:

- `skin.json`: the colours and faces for light and dark, and for each part of the shop the app opens to skins
  a layout built from a fixed set of blocks (stack, row, grid, heading, text, image, link, icon, and the
  app's own controls: search, basket, sign-in, menu…);
- CSS for each part, which the shopper's browser keeps inside that part;
- fonts (`.woff2`, with their licence text) and pictures (`.png`, `.jpg`, `.webp`, `.avif`).

Every colour is `#rrggbb` in both themes, but `--shadow-color`: an `rgba()` at most 60% opaque, checked even
when every shadow token is `none` and no shadow ever draws it. A look whose shadows are flat (one that would
write `--shadow-color: var(--accent)`) writes a quiet one instead, such as `rgba(0, 0, 0, 0.2)`.

It carries **no script and no input field**, and no SVG. It can't reach checkout, the basket or a shopper's
session: on the screens where money or personal data is handled only its header, announcement and footer
draw, and prices, totals and the order button always use the app's own faces and colours. The legal links
under the footer are the app's and can't be moved or hidden. A whole package is at most 20 MB.
