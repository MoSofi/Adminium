---
title: Counting what visitors look at
description: What an app does so the owner's Visitors tab can count it — rows marked counted in access.json, pageSeen for a customer side's own screens, the visit banner on its customer side, and the measure mark on a site's buttons and links — and what the app never decides.
---

From Adminium 0.3.97.

The owner of a server sees how their public pages are used in **Analytics → Visitors**, and
decides in **Server settings → Privacy & public pages → Tracking** what is counted and whether visitors are asked first.
An app takes no part in that choice. It only says **what there is to count**:

- [**rows marked `counted`**](#rows-marked-counted): a look at one product, one room, one event;
- [**`pageSeen(name)`**](#a-customer-sides-own-screens-pageseen): a screen of the app's own
  customer side;
- [**the visit banner**](#the-visit-banner-on-a-customer-side): one line in the customer side's
  layout, so its visitors can be asked and can answer there;
- [**the `measure` mark**](#buttons-and-links-on-a-site-measure): a button or link on the app's
  site.

The server decides the rest: whether Tracking counts this at all, whether this visitor said yes,
bots, prefetches, the owner's left-out addresses, and how long anything is kept. An app never
counts on its own, never reads or sets a cookie for it, never words the question, and nothing it
marks is sent anywhere but the server it runs on.

Each place an app's visitors arrive at is a **place** in Tracking: "{app}: customer side" for its
own screens, "Your site {app}" for its site. The owner can give each place its own switches.

## Rows marked counted

Say `counted` on an entry of `access.json`'s `publicAccess`, with the name its rows go by on the
Visitors tab:

```json
{
  "table": "products",
  "methods": ["GET"],
  "select": ["id", "name", "price"],
  "counted": "Products"
}
```

Then each time the app's customer side reads **one row** of that entry, the server counts a view
of that row. The Visitors tab shows them as "Products: views" (a tile) and "Top: Products" (the
most looked-at rows, each by its own name, with the views per day). Two apps or two entries that
count are shown together as "Views on your apps". While no installed app marks an entry, the tab
shows an empty **Product views** tile that says how one gets there.

What is counted, exactly:

- **A read of one row**, by its key: `client.get(ref, id)`, which is
  `GET /api/v1/public/records/<ref>/<id>`, counted after the row was found. A list is never
  counted, nor a row that is not there.
- **Only from the app's own customer side**: a same-origin request on a host one of the app's
  customer surfaces answers. A call from a script on another site, or from a server, is not.
- **Only while Tracking counts page views at that place.** At Off, or for a place the owner left
  out, nothing is counted.
- **The row's key is the thing counted.** A key longer than 64 characters is not counted.

The name is one line of 1 to 40 characters. `adminium app check` refuses `counted`:

- on an entry that does anything but read (its `methods` must be `["GET"]`);
- on an `availability` entry (it answers no row);
- on an entry a person must prove, sign in for, or claim (`claim`, `claimedBy`, `visibleWith`,
  `level`): a look at a person's own order is that person's, never a product view;
- under the `site` and `forms` keys, which are read through their own doors.

`counted` needs `compatibility.minAdminiumVersion` in `manifest/app.json` to be `0.3.97` or later.

**A signed-in customer.** When the owner turns on "What a signed-in customer looked at" in
Tracking, a look by a signed-in customer is also kept on that customer's own row, at most 500 of
them. It is kept only after the customer said yes to "Link to my account", in every country (the
[visit banner](#the-visit-banner-on-a-customer-side) on the app's own screens is where they say it), and
it is found and erased with the person (see [A person's data](/guides/email/privacy/)). The owner
reads it at `GET /api/v1/analytics/activity`.

## A customer side's own screens: pageSeen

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

The yes is kept per address. A visitor gives it in the [visit banner](#the-visit-banner-on-a-customer-side)
the customer side mounts, or on a landing page, form or site at the same address; `pageSeen`
counts from the next screen after it.

## The visit banner on a customer side

Mount the banner once in the customer side's layout, outside every skin slot, and "Visit counting"
in its footer beside the legal links:

```tsx
import { VisitBanner, VisitCountingLink } from '@adminiumjs/skin-kit/visits';

<VisitBanner client={client} />
<VisitCountingLink client={client} />
```

`client` is the app's `@adminiumjs/public-client` client; a demo build's `null` draws nothing.

- **It draws what the server asks, in the server's words.** The banner reads
  `client.visitChoice()`: which groups ask this visitor first here, what they already said, and
  the banner's words in the page's language (`<html lang>`, or `language`). It is the banner
  Adminium draws on its own pages: Accept all, Reject all and Choose, the same size and look,
  nothing ticked; the Choose sheet; the privacy notice linked. Right to left in Arabic.
- **It follows the skin.** It is drawn on the shared tokens, so the shop's colours, corners and
  faces reach it, in light and dark.
- **"Visit counting"** shows wherever something beyond page views is counted, or the browser holds
  an answer, and opens the panel: each answer, **Don't measure my visits**, **Delete my
  history**, and **Change each choice**. Without a `VisitCountingLink`, the banner draws it under
  the page itself, so an answer can always be taken back.
- **A yes counts at once.** After a yes to "Measure the site", `pageSeen` counts the next screen;
  after a yes to "Remember me between visits", where the owner remembers visitors, the screens and
  counted rows they see are kept on them (the visitor cookie is made on the customer side's own
  host); after a yes to "Link to my account", a signed-in customer's looks are kept on their row.
- **Nothing is drawn** off a customer surface, on a server before 0.3.97, while the server holds
  its words back, or when nothing asks or tells this visitor here. The parts that draw load as
  their own small chunk, with their look, only then.

An app with its own screens for this calls the client directly: `client.visitChoice({ language })`
reads the choice (`not-counted` where nothing is counted, `failed` when the read did not go
through), `client.answerVisitChoice({ measure: 'yes' })` answers per group, and
`client.dontMeasureMyVisits()` (or `dontMeasureMyVisits(false)`) sets "Don't measure my visits".
None of them throws. Draw the question only with the server's words, and never keep a consent of
your own.

### Delete my history

`client.deleteMyHistory()` deletes what this browser was remembered for (the pages a visitor saw,
when the owner counts per visitor) and its visitor cookie. It answers whether the server took it.
A visitor remembered only by a cookie cannot be found by name or address, so this is how they
delete their own history. The "Visit counting" panel offers it; call it yourself where your
customer side has a privacy or account screen of its own.

## Buttons and links on a site: measure

On an app's site, a `button` or a `link` may carry `measure`, the name its clicks are counted under:

```json
{
  "id": "n-book",
  "kind": "button",
  "label": "w.bookNow",
  "link": { "kind": "url", "href": "https://booking.example.com" },
  "measure": "Book now"
}
```

In the canvas this is **Style → Count clicks**, with **Counted as** (it starts as the button's words).

- The name is one line of 1 to 40 characters, with no spaces at its ends. The check refuses any
  other. A server reading a document it did not write keeps an odd one and counts nothing under
  it.
- On the published page the element carries `data-measure`. In the canvas and its preview it
  does not.
- A click is counted only under a name the **published** site gives. A name given twice is one
  name: its clicks add up.
- A link to another site also counts its host, taken from the page, never from the browser:
  Visitors shows it under **Links to other sites**. Named clicks show under **Clicks**.
- Clicks are sent by Adminium's small measuring script, which loads only on a site page, only
  after the visitor said yes to "Measure the site", and only where the owner counts **Clicks and
  outside links**. Landing pages and forms do not count clicks.

A site document with `measure` needs Adminium 0.3.97 or later: an older server's check refuses
the key.

## What the owner sees and decides

Everything here is the owner's to switch on, ask about and keep, in Tracking. See
[Visitors and Tracking](/guides/privacy/visitor-counting/) for what each measure means for a
visitor, and [Analytics](/guides/analytics/) for the screen the counts show on.
