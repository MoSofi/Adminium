<!-- produced from apps/docs/src/content/docs/guides/add-ons-with-tables.md § The data kit — On a phone; do not edit -->

# Add-ons that keep tables of their own: The data kit — On a phone

### On a phone

Three parts for a page somebody uses outdoors. They are the parts an app's own screens
[mount](https://docs.adminium.dev/guides/apps/kit-parts/), drawn in the reader's language and theme, and each fetches its
code only when a page draws it. They need Adminium 0.4.14 (`host.data.MapView` is undefined
before).

```tsx
const { MapView, SignaturePad, PhotoInput } = host.data;

<MapView
  pins={stops.map((stop) => ({ id: String(stop.id), lat: stop.lat, lng: stop.lng, label: stop.name }))}
  selected={open}
  onSelect={setOpen}
  route
  aria-label={words.stops}
/>
<SignaturePad table="proofs" column="signature" value={signature} onChange={setSignature} label={words.sign} />
<PhotoInput table="proofs" column="photos" value={photos} onChange={setPhotos} max={4} label={words.photos} />
```

- **`MapView`** draws pins, and the same places as a list beside them, so nobody needs the map to
  read the page. A pin with no position is left out. `route` draws the way through the pins in
  their order and says how long it is; hand it a function to measure it yourself. `onMovePin(id,
  { lat, lng })` lets a pin be dragged, or moved with the keyboard: save the new place there, and
  answer `{ refused: 'why' }` to put it back. Whether maps are shown is the server's setting, so
  say [`"maps": true`](https://docs.adminium.dev/reference/manifest/#maps) in the manifest for the install to ask. With maps
  off, the list is what is drawn.
- **`SignaturePad`** and **`PhotoInput`** put files into a [file column](https://docs.adminium.dev/guides/add-ons-with-tables/#files-in-its-own-columns)
  of one of the add-on's own tables. They send the bytes, and hand `onChange` the reference to
  save with the row. The reader needs the same rights as for `useUpload`.
