<!-- produced from apps/docs/src/content/docs/guides/apps/counting-visits.md § A customer side's own screens: pageSeen; do not edit -->

# Counting what visitors look at: A customer side's own screens: pageSeen

`pageSeen(name)` tells the server that the page now shows one of the customer side's screens. Call
it each time your screen changes, with the screen's name as the manifest gives it: a key of the
customer side's `routes`.

```json
"frontends": [
  { "side": "customer", "kind": "spa", "routes": { "book": "/", "manage": "/manage" } }
]
```

```tsx
import { useEffect } from 'react';
import type { PublicClient } from '@adminiumjs/public-client';

function Manage({ client }: { client: PublicClient }) {
  useEffect(() => {
    client.pageSeen('manage');
  }, [client]);
  // …
}
```

It is shown in Visitors under **App screens**, by name.

- **It never waits and never throws.** It returns at once and sends at most one small request.
- **It sends nothing unless the server says so.** It reads `door` from the client's
  `config()` (`app:<key>`, where this customer side is counted), then the page's own
  `GET /x/choice` for that place. Only when that says app screens are counted here, **and** this
  browser said yes to "Measure the site", does it post the name. It asks again at most once a
  minute. Asking the visitor is the server's work, not the app's: do not keep a consent of your
  own.
- **Off a customer surface it does nothing**: outside a browser, in a preview, on a page served
  from somewhere else, and on a server before 0.3.97, whose `config()` has no `door`.
- **A name the manifest does not give is not counted.** The server answers it with 204 and writes
  nothing. A name is 1 to 64 characters.
- **App screens are off until the owner turns them on**, and they always ask first: no visitor is
  counted this way without a yes.

Adminium draws its banner (Accept all, Reject all, Choose) on landing pages, forms and sites, not
on an app's own screens, and the yes is kept per address. So `pageSeen` counts only a visitor who
said yes to "Measure the site" on one of those pages, on the same address as the customer side.

### Delete my history

`client.deleteMyHistory()` deletes what this browser was remembered for (the pages a visitor saw,
when the owner counts per visitor) and its visitor cookie. It answers whether the server took it.
A visitor remembered only by a cookie cannot be found by name or address, so this is how they
delete their own history. Offer it where your customer side has a privacy or account screen.
