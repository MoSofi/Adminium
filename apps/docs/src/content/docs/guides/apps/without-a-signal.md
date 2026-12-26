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
| Whose it is | The person's id, in a cookie (`adminium_kept_for`). The server sets it when a page may be kept, and takes it back at every sign-out. Without it nothing kept is shown. |

Nothing else of the server's answers is kept, and no file of a row.

A page opens from the phone when the server does not answer within a few seconds. With a signal it
always asks the server first.

## When it is thrown away

| What happened | What the phone does |
|---|---|
| `hours` have passed since the server last answered | The rows are not shown any more. |
| The sign-in would have ended by now | The same: a page never outlives the session it was opened in. |
| The person signs out in the dashboard | Rows, files and saves go. Something unsent is asked about first. |
| The sign-in page is opened | Rows and files go, unless somebody is still signed in. A page that is open in another tab keeps its own again at its next look, when the same person is signed in; until then it says that nothing is kept. |
| The person signs out anywhere else, with an app's own button too | The rows are not shown from that moment on, with a signal or without. They and the files are deleted by the next page of Adminium that opens. Unsent saves stay for them alone. |
| Somebody else signs in on the same phone | The first person's rows go. Their unsent saves stay for them alone: nobody sees them, and nothing is sent in another name. |
| What the person may read has changed | At the next contact the rows of the page go and are asked again. |
| A role was taken away, or the person was switched off | At the next contact the rows and files go. Until then the phone cannot know. |
| The app was installed anew, or moved to another database | The rows of the old install are not shown, and what waited for it is not sent to the new one. For an add-on's page the person is told once that those saves can't be sent any more; they go when the person signs out. |
| The app or add-on was removed, or the switch below is off | At the next contact the phone empties itself. |
| "Keep me signed in" was not ticked, or the device is shared | Nothing is kept at all. |

Only Adminium's own answer deletes anything. A proxy that answers 404 or 502 while the server behind
it restarts, or a line too slow for a new version, leaves the phone as it is.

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
  held: () => queue?.waits() ?? false,
});

if (opened.state === 'refused') showSignInAgain();
else if (opened.state === 'none') showNoConnection();
else {
  const { document, page } = opened;              // `page` is null when nothing is kept here
  const answer = await page?.kept.ask('guests:today', () => readToday(document), { late: show });
}
```

- `state` is `live`, `kept` (with `asOf`), `refused` or `none`.
- A question is named after its table's short name, with a word of your own after a colon:
  `guests`, `guests:today`, `guests:42`. The rows of a table that is not in `reads` are given to you
  and never kept, and the browser's console says so.
- `page.kept.ask(name, load, { until, late })` runs your own `load` and keeps its rows. With no
  answer in four seconds it gives the kept rows, and hands the live ones to `late` when they come.
- The kept document has the settings you name in `settings`, and no others.
- Draw the line about it with the kit's [`offline` part](/guides/apps/kit-parts/#without-a-signal).
- Any other route of the side says "This page needs a connection" and leads back to the kept one.
- The build must load its files from its own folder. A script or font from another host is not kept.

### Sending as the person the page is for

A page that opened from the phone holds no token, and by the time there is a signal somebody else may
be signed in on that browser. Give the transport and the queue the person, the install and the way
back to the server:

```ts
const { user, installId, connectionId } = parseStaffConfig(opened.document);

const transport = createSessionTransport({
  tableOfRef, connectionId, installId, staff: opened.document,
  person: user.id,               // every call says whose it is
  refreshToken: opened.token,    // asks the server who is signed in now
});
const queue = openQueue({ session, store: phoneStore(queueName('tours', connectionId, user.id, installId)) });
```

- With `person`, each call carries `x-adminium-as`, and the server refuses it with a 401 when
  somebody else is signed in by then, or the install or its database is another. The queue takes a
  401 for "not now": the save waits for whoever made it.
- `opened.token()` gives the token only when the server names the same person, install and database.
- Without `person`, a transport on a document from the phone sends nothing at all.

:::caution[Adding `installId` to the queue's name later]
`queueName` with the install makes another name, and so another store. An app that was released
with `queueName('tours', connectionId, user.id)` and adds `installId` in an update leaves every save
that still waits in the old store: it is not lost, but nothing opens it, sends it or shows it. Two ways
out:

- Leave the name as it is. The old name does not say which install a save was made for: when the app
  is removed and installed anew on the same database, what still waited goes to the new install.
- Send the old store empty first. Open it beside the new one, with the same session, for as long as it
  holds anything, and add new saves to the new store only:

```ts
const queue = openQueue({ session, store: phoneStore(queueName('tours', connectionId, user.id, installId)) });
const before = openQueue({ session, store: phoneStore(queueName('tours', connectionId, user.id)) });
before.watch();               // sends what an earlier version left, as this person
const held = () => queue.waits() || before.waits();
```

Count both in `held`, in what the page shows as waiting, and in the question at your sign-out, and
clear both there. Keep the old store open for as many releases as a phone may skip. A new app names
the install from the start.
:::

**At your side's own sign-out**, ask first while `queue.busy()`, and empty the phone at once:

```ts
import { emptyPhone } from '@adminiumjs/app-kit/offline';

await queue.clear();
await emptyPhone();
```

A side that forgets it is covered: the server takes its word back with every sign-out, and nothing
kept is shown after that.

## A new version

A new version of the page is loaded beside the old one. While saves wait to be sent, the old page stays: it
made them, so it sends them. A save the server refused holds nothing back, and neither does one of an add-on that is gone. Then `OfflineBar`, or the `offline` part, offers the new version with a
button. A page never changes under somebody's hands.

## What to know before you rely on it

- The page must have been opened once with a signal, on this phone and in this browser.
- It needs `https` (or `localhost`): a browser keeps no page of a plain `http` address.
- On an iPhone, ask people to add the page to their home screen: Safari may delete what a site
  keeps after seven days without a visit, but not of one on the home screen.
- Try it on a real phone in flight mode before a shift depends on it.
