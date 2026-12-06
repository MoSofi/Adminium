<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § For an app: the kit's shared parts — The Look preview; do not edit -->

# A shop's own skin: For an app: the kit's shared parts — The Look preview

### The Look preview

**Preview** on a Look screen opens the shop in a new tab with the owner's unsaved values. On the staff
side `createPreviewHost(shape, { shopOrigin, values, makeLive })` issues a one-time number for the tab's
address (`#look-preview=<number>`) and answers only that tab. On the shop side `startPreview(shape,
{ origins, onValues })` takes the values only from the page that opened it, only from the origins the
served config trusts, and only through the app's own checks for each column. Nothing is stored or sent
to a server; a shopper opening the same address sees the live shop.
