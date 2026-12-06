<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § For an app: the kit's shared parts — An owner's link; do not edit -->

# A shop's own skin: For an app: the kit's shared parts — An owner's link

### An owner's link

`checkTarget(raw, { routes, tel })` is the one check for a link an owner typed. It gives back a route
the app allows (`routes` is a list or a test, and there is no "every route"), an `https:` address as the
browser writes it, a `mailto:` address with nothing after it (letters outside ASCII are kept), or a
`tel:` number when `tel: true`. Anything else is null, and the slot gets no link.
