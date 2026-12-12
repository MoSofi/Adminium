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
  from somewhere else, and on a server before 0.3.98, whose `config()` has no `door`.
- **A name the manifest does not give is not counted.** The server answers it with 204 and writes
  nothing. A name is 1 to 64 characters.
- **App screens are off until the owner turns them on**, and they always ask first: no visitor is
  counted this way without a yes.

The yes is kept per address. A visitor gives it in the [visit banner](https://docs.adminium.dev/guides/apps/counting-visits/#the-visit-banner-on-a-customer-side)
the customer side mounts, or on a landing page, form or site at the same address; `pageSeen`
counts from the next screen after it.
