<!-- produced from apps/docs/src/content/docs/guides/add-ons-with-tables.md § The data kit — Saves made with no signal; do not edit -->

# Add-ons that keep tables of their own: The data kit — Saves made with no signal

### Saves made with no signal

`@adminiumjs/app-kit/offline` keeps a save on the phone when there is no signal and sends it, once
and in order, when there is one again. On an add-on's page, give it the session from
`useQueueSession()`:

```tsx
import { openQueue, phoneStore } from '@adminiumjs/app-kit/offline';

const session = host.data.useQueueSession();
const queue = useMemo(() => openQueue({ session, store: phoneStore(session.storeName) }), [session]);
useEffect(() => queue.watch(), [queue]);
```

- **A table it creates rows in needs a retry key**, or a reply lost on the way could make a row
  twice: a `text` column, `unique`, nullable and at least 43 long, with the
  [`retryKey` rule](https://docs.adminium.dev/reference/manifest/#column-rules).
- **It sends to the add-on's own tables only**, under the person's own rights. A rule of the table
  that refuses a line leaves it in the list with the reason.
- **What is kept belongs to one person.** When somebody else signs in on the same phone, nothing is
  sent as them. Signing out asks first while something was not sent, and then deletes it.
- **A photo or a signature waits too**: hand `queue.fetchFor(…)` to the part as its `fetch`.
- A page that opens again finds what it had kept. Opening the page itself needs a signal, unless the
  page says [`offline`](https://docs.adminium.dev/guides/apps/without-a-signal/).
- **`OfflineBar`** draws the line above the page: since when the rows are, how many saves wait, and
  the list of them with a way to take one off. Hand it `queue`, `asOf` and `describe`. From Adminium
  0.4.17.
