<!-- produced from apps/docs/src/content/docs/guides/apps/building-a-side.md § Moving a copy to the site page format; do not edit -->

# Building an app's screens: Moving a copy to the site page format

A copy made with "Make it yours" (or "Start with an app") never updates from its source, so on a server with
sites it shows no Landing pages until it is rebuilt. Studio names each such copy. Ask the Designer "Move this
copy to the new page format", or do it by hand, in the copy's own code:

1. **The kit.** In `package.json`, take `@adminiumjs/skin-kit` `^1.3.0` (or later), and install.
2. **The request.** Where the side reads its `surface-config.json`, read `surface-config.json?pages=2`. Its
   `pages.list` then carries `?v=2`; read each page as `${pages.base}${address}?v=2`.
3. **The check.** The side's own check of a page (a `servedPage` function that returns null unless `v === 1`)
   is replaced by the kit's reader, which takes both formats:

   ```ts
   import { readShopPage } from '@adminiumjs/skin-kit';

   const read = readShopPage(await response.json(), { kind: 'served' });
   if (!read.ok) return null; // the side's own "not found"
   // read.title, read.description, read.language, read.dir; read.document for PageView
   ```

4. **The type.** A `ServedPage` type that says `v: 1` becomes the kit's `ShopPage` (what `readShopPage`
   answers). Pass the page to `PageView` as it arrived: it reads and draws both formats.
5. **The demo pages.** The fixture `?demo` shows (often `src/demo/pages.ts`) may stay in version 1, since the
   reader converts it, or be written as site documents; a test that asserts `v: 1` on a served page asserts
   `v: 2` now.
6. **The contract.** In the side's `skin-contract.json`, set `"kit": "1.3"` and
   `"pages": { "prefix": "/p/", "format": 2 }` (with the side's own prefix), so the server sends a page's
   head again.

Build the copy (`adminium app pack`, or save it in the Designer) and install it over itself: the shop shows its
pages again, on a server with sites and on one without.
