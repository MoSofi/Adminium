---
title: Pages that open without a signal
description: How a page of an add-on, or a screen of an app's staff side, opens again on a phone with no signal, what it may keep there and for how long, what a phone throws away, and what the people who use it should know.
---

A driver stands in a cellar with a parcel. A guide meets a group where there is no signal. Each
opened their page this morning, and needs it again now. A page that says `offline` opens again
from the phone, shows the rows it had, says since when they are, and takes saves that go once there
is a signal. It needs Adminium 0.4.17.

This is for a few pages with one person's own day on them. Everything else needs a connection, as
before.

## What the manifest says

An add-on says it on a page of its own:

```json title="manifest.json"
"pages": [
  { "ref": "rounds-mine", "title": { "key": "rounds.mine", "fallback": "My stops" },
    "icon": "truck", "client": "dist/mine.js",
    "offline": { "reads": ["runs", "stops"], "hours": 36, "rows": 500 } }
]
```

An app says it on its staff side, with the routes it is for:

```json title="manifest.json"
"frontends": [
  { "side": "staff", "kind": "spa", "entry": "index.html",
    "offline": { "routes": ["/my-tours"], "reads": ["departures", "guests"], "hours": 36, "rows": 500 } }
]
```

Every field and its limits are in the [reference](/reference/manifest/#pages-that-open-without-a-signal).
Name only the tables the person needs without a signal, and only the hours their day has.

## What a phone keeps

| | |
|---|---|
| The page's files | The dashboard's own files the page is drawn with (or the app's build), and the page's code. Each is checked against the server's list by its hash whenever the page opens with a signal. |
| Rows | The answers the page last got of the tables in `reads`, as this person may read them, at most `rows` of them. |
| A frame | The person's name, their language and look, and what the page is called. Never their address, their roles, the menu or a key. |
| Saves | What was saved without a signal, in the [offline queue](/guides/add-ons-with-tables/#saves-made-with-no-signal). |

Nothing else of the server's answers is kept, and no file of a row.

A page opens from the phone when the server does not answer within a few seconds. With a signal it
always asks the server first.

## When it is thrown away

| What happened | What the phone does |
|---|---|
| `hours` have passed since the server last answered | The rows are not shown any more. |
| The sign-in would have ended by now | The same: a page never outlives the session it was opened in. |
| The person signs out | Rows, files and saves go. Something unsent is asked about first. |
| Somebody else signs in on the same phone | The first person's rows go. Their unsent saves stay for them alone: nobody sees them, and nothing is sent in another name. |
| A role was taken away, or the person was switched off | At the next contact the rows and files go. Until then the phone cannot know. |
| The app or add-on was removed, or the switch below is off | At the next contact the phone empties itself. |
| "Keep me signed in" was not ticked, or the device is shared | Nothing is kept at all. |

When a page keeps nothing (a private window, storage the browser took back), it says so in red:
**Nothing is kept on this phone now.**

:::caution[Ask for a screen lock]
What is kept is not encrypted by the browser. A lost phone without a screen lock shows a day's
names and addresses to whoever finds it. Ask everybody who uses such a page to lock their phone's
screen, and end their sessions under **People** when a phone is lost.
:::

**Settings → Security → Pages that open without a signal** switches all of it off for the whole
server. Each phone then empties itself the next time it opens the page with a signal (within half a
minute); saves that
wait stay until they are sent.

## An add-on's page

Read the rows through the [data kit](/guides/add-ons-with-tables/#the-data-kit) with `useKept`, and
draw `OfflineBar` at the top:

```tsx
import { openQueue, phoneStore } from '@adminiumjs/app-kit/offline';

const { useKept, useQueueSession, OfflineBar } = host.data;

export default function MyStops() {
  const session = useQueueSession();
  const queue = useMemo(() => openQueue({ session, store: phoneStore(session.storeName) }), [session]);
  useEffect(() => queue.watch(), [queue]);

  const stops = useKept('today', { table: 'stops', sort: [{ column: 'position', direction: 'asc' }] });
  return (
    <>
      <OfflineBar queue={queue} asOf={stops.live ? null : stops.asOf} describe={(line) => words.stop(line)} />
      {stops.rows.map((stop) => <Stop key={stop.id} stop={stop} queue={queue} />)}
    </>
  );
}
```

`useKept(name, options)` asks like `useRecords`, and keeps the answer under `name`. It gives:

| | |
|---|---|
| `rows`, `loading`, `refetch()` | As `useRecords`. |
| `live` | Whether the server answered just now. |
| `asOf` | When the rows were heard, for "as of 09:12". |
| `cut` | True when there were more rows than may be kept. |
| `error` | With no signal and nothing kept, its `code` is `NO_ANSWER`. |

- A table that is not in `reads` is read as ever and never kept.
- `until: (rows) => Date | null` lets an answer go earlier than `hours`: twelve hours after the
  round is finished, say.
- Show a row whose save waits as waiting, not as done: `queue.lines()` has them.
- The page is one file of code. Fonts and pictures beside it are kept too.

Without a signal the page stands alone, with a line that says so and no menu. When the signal is
back it goes on where it is, so nothing that is being typed is lost.

## An app's staff side

`openStaff` of `@adminiumjs/app-kit/offline` takes the place of `loadStaffConfig` at the start:

```ts
import { openStaff } from '@adminiumjs/app-kit/offline';

const opened = await openStaff({
  base: import.meta.env.BASE_URL,
  pathname: location.pathname,
  now: () => new Date(),
  held: () => queue?.busy() ?? false,
});

if (opened.state === 'refused') showSignInAgain();
else if (opened.state === 'none') showNoConnection();
else {
  const { document, page } = opened;              // `page` is null when nothing is kept here
  const answer = await page?.kept.ask('today', () => readToday(document), { late: show });
}
```

- `state` is `live`, `kept` (with `asOf`), `refused` or `none`.
- `page.kept.ask(name, load, { until, late })` runs your own `load` and keeps its rows. With no
  answer in four seconds it gives the kept rows, and hands the live ones to `late` when they come.
- The kept document has the settings you name in `settings`, and no others.
- Draw the line about it with the kit's [`offline` part](/guides/apps/kit-parts/#without-a-signal).
- Any other route of the side says "This page needs a connection" and leads back to the kept one.
- The build must load its files from its own folder. A script or font from another host is not kept.

**At your side's own sign-out**, throw everything away before the session ends, and ask first while
`queue.busy()`:

```ts
import { dropOffline, forgetKept } from '@adminiumjs/app-kit/offline';

await queue.clear();
await forgetKept();
await dropOffline();
```

## A new version

A new version of the page is loaded beside the old one. While saves wait, the old page stays: it
made them, so it sends them. Then `OfflineBar`, or the `offline` part, offers the new version with a
button. A page never changes under somebody's hands.

## What to know before you rely on it

- The page must have been opened once with a signal, on this phone and in this browser.
- It needs `https` (or `localhost`): a browser keeps no page of a plain `http` address.
- On an iPhone, ask people to add the page to their home screen: Safari may delete what a site
  keeps after seven days without a visit, but not of one on the home screen.
- Try it on a real phone in flight mode before a shift depends on it.
