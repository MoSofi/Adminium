---
title: Visitors and Tracking
description: What Adminium counts about the people who open your public pages, and how you decide it — presets, places, asking by region, the banner, the footer panel, GPC and Do Not Track, leaving visits out, keeping, the privacy-notice paragraph, a visitor's rights, and counted clicks.
---

From Adminium 0.3.97. Before it, counting had three levels (Off, Counts only, Per visitor);
an updated server keeps counting exactly what it counted before.

Adminium counts how the people who open your public pages use them, and shows it in
**Analytics → Visitors** (see [Analytics](/guides/analytics/)). You decide what is counted, where,
and whether visitors are asked first, on **Server settings → Privacy & public pages → Tracking**.
That tab is shown to whoever holds the privacy permission (see
[A person's data](/guides/email/privacy/)). A holder of the Analytics grant reads the same list on
Visitors, under **See what is counted**, and cannot change it.

Nothing that is counted leaves your server. Adminium never sends it to anyone, never
fingerprints a visitor and never records a session.

## What is counted

Each thing counted is a **measure**, with its own switch, its own asking and its own keeping.
Tracking groups them by what they mean for a visitor.

| Group | Measure | What it keeps | On a new server |
|---|---|---|---|
| Visits | Page views | How often each page is opened, per page and day | On |
| | Different visitors (about) | An estimate of how many different people came each day | On |
| Where visitors come from | Source sites | The site that linked here, as a name: Google, Instagram, a newsletter | On |
| | Campaign tags | The `utm_source`, `utm_medium` and `utm_campaign` tags on links you shared | On |
| | Full referring address | The linking page's address, its first two parts; webmail and search keep the site name only | Off |
| Devices and languages | Country | From the visitor's address, which is then dropped | On |
| | Device, browser and system | Phone, tablet or computer; the browser's and system's names | On |
| | Language | The browser's first language | On |
| Needs a small script | Screen, time and scroll | Screen width, time on a page and how far down they read, in ranges | Off |
| | Clicks and outside links | Buttons and links you marked "Count clicks", and the sites they lead to | Off |
| | App screens | Screens of your apps' customer sides, by name | Off |
| Remembers a visitor | Per visitor, across visits | The landing pages, form pages, site pages and app screens and rows one visitor saw, joined to them if they send a form; a cookie after a yes | Off |
| Linked to a customer | What a signed-in customer looked at | Kept on the customer's own record | Off |

Everything is kept as totals per day, except the last two groups, which are about one person.
A value seen fewer than 3 times is never shown exactly: Visitors shows it as "few".

**Different visitors** is worked out without remembering anyone. Each view's network address and
browser name are mixed with a random key that is made for the day and deleted when the day ends,
and only a summary of 1,024 small counters is kept. Nobody can work back from it to a person, so
the number is an estimate, about 3 % off. A longer period adds its days up: someone who came on
two days counts twice, which is why monthly figures say "visitor-days".

**Where the views come from:**

- a landing page, a form on its own page or in a frame on your website, and a form sent;
- a page of a site made in Adminium, and each page a visitor moves to on it;
- one row of an app's list that the app marks as counted, such as a product, shown as "Product
  views" (see [Counting what visitors look at](/guides/apps/counting-visits/));
- a screen of an app's customer side that the app names.

**Never counted:** known bots and crawlers, link previews, uptime monitors, headless browsers, a
page the browser fetched in case it is opened, the same page again from the same network within
30 minutes, the editor's preview, a draft, and a page that is off. Days are your business's days:
the time zone of the database, else UTC.

**The privacy notice comes first.** Any measure beyond page views stays off until the business
name and the privacy notice's address are set (on **Privacy notice**, the first tab): visitors
must be able to read what is counted.

## Presets

A preset sets every switch at once. Change one switch afterwards and it becomes **Custom**, which
names what differs.

| Preset | Turns on | Visitors see |
|---|---|---|
| **Off** | Nothing | No banner, no cookie |
| **Counts (as before)** | Page views, per page and day | No banner, no cookie |
| **Counts** | Page views, different visitors (about), source sites, campaign tags, country, device, browser and system, language | No banner, no cookie; a footer link to say no |
| **Per visitor** | Page views, and the pages one visitor saw across visits, once they say yes | A banner asks first; a cookie only after a yes |
| **Everything** | Every measure | A banner with three choices; a cookie only after a yes |
| **Custom** | Whatever you set in What is counted | Depends on what you set |

**A new server starts on Counts.** An **updated** server keeps what it counted: what 0.3.95 called
"Counts only" is now **Counts (as before)**, page views alone, and "Per visitor" stays Per
visitor. A card says "New measures are available — they stay off until you turn them on".
Nothing new is counted until you choose it.

## Asking

Each measure is counted one of three ways:

- **Just counts**: no question. The visitor can still say no in the footer.
- **Tells them and lets them say no**: a line at the foot of the page, "We measure visits · How ·
  Say no".
- **Asks first**: nothing is counted until the visitor says yes on the banner.

Each measure starts at the asking it needs. The totals just count. The full referring address,
the small script's measures, remembering a visitor and a signed-in customer's views ask first.

## Places

A **place** is where visitors arrive: **Landing pages**, **Forms**, **Your site** *name* for each
site made in Adminium, and *name*: **customer side** for each app's own screens. Each place follows
the server, unless you **Give it its own values**: then any measure can be on or off, or asked
differently, at that place alone. **All back to the server** undoes it. A site or app added later
follows the server.

## Asking by region

Under **Asking and regions** you can ask differently in different countries, with **region rules**.

- A rule has a name, a list of countries (up to 60) and how each measure is asked there. The picker
  adds groups at once: **EU/EEA**, **UK**, **Switzerland**, **US**.
- Rules are checked in order: the **first** rule that holds a visitor's country wins.
  **Everyone else** is always last and covers every other country.
- **Add the usual rules** makes three: "EU and EEA", "UK" and "Switzerland".
- **Check a visitor** says what a visitor from one country would be asked, at each place, before
  you save. It also shows your own visit's country.

**Unknown country is treated as your strictest region.** That covers private addresses, addresses
not in the country table, and a proxy this server does not trust (set `ADMINIUM_TRUST_PROXY` when
Adminium is behind one; see [Behind a reverse proxy](/self-hosting/reverse-proxy/)).

**The floor.** In the EU, the EEA (Iceland, Liechtenstein, Norway), the UK and Switzerland, and for
an unknown country, a measure is **never asked less than it starts with**. A lower asking you set
applies only to visitors known to be elsewhere. The small script and remembering always ask first
there. A signed-in customer is always asked first, everywhere; that one cannot be lowered at all.

**The country is a guess.** It comes from the visitor's network address, looked up in a country
table built into Adminium from DB-IP's IP to Country Lite ([IP Geolocation by DB-IP](https://db-ip.com),
CC BY 4.0). Tracking shows the table's month, and warns when it is more than a year old: update
Adminium for a newer one. A visitor on a VPN or a company network appears in the country of its
exit, not their own. The address is used for the lookup and never stored. Adminium never reads a
country header a CDN adds.

## Lowering the asking: the typed sentence

Asking less than a measure starts with (for example, counting the small script's measures without
asking, for visitors outside Europe) needs a sentence typed word for word. The server writes it,
one per change, for example:

> Outside the EU, the EEA, the UK and Switzerland, count screen size, time on page and scrolling
> on your site Marrow Lane without asking first. I am the controller and this is my decision.

Confirm stays off until it matches (case, spaces, the kind of quote marks and a last full stop
aside). The sentence is written in the language you use Adminium in, one of its eight (English for
any other), and must be typed in that language. The change is saved in the audit log with your
name, the time, before and after, each sentence as you typed it and its language, and the measure
shows **Lowered by** *name* **on** *date*.

**You are the controller.** The sentence records your decision; it does not move responsibility to
Adminium or to anyone else.

**A business established in the EU, the EEA, the UK or Switzerland** is warned beside each lowering
and in the dialog: "Your business is in the EU, the EEA, the UK or Switzerland. The GDPR, and
possibly your own country's cookie rules, still apply to visitors elsewhere. Lowering this is your
decision as the controller." The business's country is the shop country set under **Studio ›
Payments › Pay page**; with none set, no warning is shown. The warning does not stop you; see [Legal notes on counting visits](/guides/privacy/legal-notes/).

## The banner

Where something at a place asks first, a visitor sees a banner:

- **"May we measure your visit?"** It says that visits are counted without asking as totals only,
  lists what a yes adds at this place, and links your privacy notice.
- **Accept all**, **Reject all** and **Choose** are the same size and look, so no is as easy as yes.
- **Choose** opens the groups, none ticked: **Measure the site** (the small script, clicks, app
  screens and the full referring address), **Remember me between visits**, and **Link to my
  account**. Only the groups that are on at this place, for this visitor's region, are shown.
- It speaks the page's language when it is one of Adminium's eight, else English.

The banner is drawn on landing pages and on a form's own page, docked under the page, never over
it, and on a site's pages, at the foot. An app's own customer side draws the same banner, in the
app's own colours and faces, once the app mounts it (see [Counting what visitors look at](/guides/apps/counting-visits/#the-visit-banner-on-a-customer-side)).
A form in a frame on your website and the editor's preview never show it.

**The answer** is kept in one cookie, `__Host-adm_choice`: this host only, signed so that nobody
can plant a yes, never readable by a script, holding no id, for 180 days. Then the banner asks
again. A yes also lapses when the words of that group change, and the banner asks again for that
group alone. Each version of the words, in all eight languages, is kept with the days it was shown
and how many said yes and no each day, so you can show what people agreed to.

## The footer: "Visit counting"

**Visit counting** sits at the foot of every page where something beyond page views is counted,
and wherever the browser holds an answer. It opens a panel:

- each group, with "Yes, since *date*" or "No", and **Change each choice**;
- **Don't measure my visits**: stops everything but plain page views in this browser;
- **Delete my history**: deletes the pages this browser was remembered for.

Taking back a yes deletes what that yes kept: "Remember me" its pages at once, "Link to my account"
what was kept on the account at the customer's next signed-in visit.

## Global Privacy Control and Do Not Track

A browser that sends **Global Privacy Control** or **Do Not Track** is treated as if its visitor
chose **Don't measure my visits**: only plain page views are counted, and nothing else, unless the
visitor says yes on your banner. Its address is not even held for the 30-minute repeat check.

**Honour Global Privacy Control and Do Not Track** is under Leave out, and on by default. Turning
it off asks for a typed sentence, and applies only to visitors known to be outside the EU, the EEA,
the UK and Switzerland. Inside them, and for an unknown country, it is always honoured.

## Leave out

Visits from these are never counted, and nothing about them is held, not even for a moment:

- **Address ranges**, such as your shop's Wi-Fi or your office, as `198.51.100.0/24` or one address;
  up to 50. **Add my current address** adds yours.
- **Signed-in staff**: anyone signed in to Adminium in this browser. It works only where the public
  pages share this server's address; a site on its own address cannot see the sign-in, so add your
  Wi-Fi as well.
- **Places**: count nothing at all there.
- **Query parameters**: a view whose address carries one, such as `?preview` or `?internal=1`; up
  to 20.

Leaving out is never a lowering, so it needs no sentence.

## Keeping

**Keeping** is the one place to set how long counting data stays; **How long we keep things**
points here. For each measure choose 3, 6, 12, 13, 24 or 36 months. The two about one person,
**Per visitor** and **What a signed-in customer looked at**, go up to 13 months at most. Every
night Adminium deletes what is older.

- **Breakdown detail** (sources, countries, devices and the rest) is kept day by day for 90 days,
  then rolled into months, which follow each measure's keeping.
- **Monthly totals are kept forever**: views, visitor-days, sources and campaigns, per month. A
  name with fewer than 5 views in a month is folded into "(other)", so no person is in them.
- **The day's random key** for different visitors is deleted when the day ends. The repeat check
  holds a scrambled form of an address in memory for at most 30 minutes.
- **Turning a measure off** everywhere deletes what it kept about people: every visitor's pages
  for Per visitor, every customer's views for the customer measure. Turned off at one place, it
  deletes that place's.

## The privacy-notice paragraph

**Notice paragraph** writes the paragraph your privacy notice needs, from your switches, places and
regions, in any of the eight languages. It names you as the controller, with your address and
contact; each measure that is on, what it is for, its legal basis and how long it is kept; that the
network address is never stored and what it is used for; that nothing is sold, shared or used for
advertising; the monthly totals; the cookies; how to object and take back a yes; Global Privacy
Control and Do Not Track; and the right to complain.

- **Copy paragraph** copies it and marks it up to date. **Download as text** saves it.
- When you change what is counted, the summary at the top says **Notice paragraph out of date**,
  and the part says what changed and when. Copy the new paragraph into your notice.
- It needs the business name and your privacy notice's address first: the paragraph says who
  counts.

It is a starting point, not legal advice. Read it before you publish it.

## A visitor's rights

- **A visitor who sent a form** while remembered is found by that e-mail address on **A person's
  data**, under **Pages they saw**. Downloading their data lists each page with its day; erasing
  the person deletes their pages.
- **A signed-in customer's** views are found, downloaded and erased with their rows in the same
  way.
- **A visitor known only by a cookie** has no name or address you could search for. Under Art. 11
  GDPR you need not identify them, but they must be able to act: **Delete my history** under
  "Visit counting", in that browser, deletes their remembered pages; taking back their yes does
  too. The notice paragraph tells them so. An app's own screens offer the same under its
  "Visit counting" (see [Counting what visitors look at](/guides/apps/counting-visits/#delete-my-history)).
- **Objecting** is "Don't measure my visits", or a browser that sends Global Privacy Control or
  Do Not Track.

## Counting clicks on a site

On a site made in Adminium, select a button or a link in the canvas and turn on **Style → Count
clicks**. **Counted as** is the name it is counted under; it starts as the button's words. Once the
page is published, its clicks are counted under that name for visitors who said yes to **Measure
the site**, while **Clicks and outside links** is on. A link to another site also counts the site
it leads to. They show on Visitors under **Clicks** and **Links to other sites**. Landing pages and
forms do not count clicks.

## How long things are kept

The months are set under [Keeping](#keeping). A person's remembered pages also go when the person
is erased.

## For operators

- **Behind a reverse proxy**, set `ADMINIUM_TRUST_PROXY=on`. Without it every visitor's country is
  unknown (and so asked as your strictest region), and the cookies are set only on a request the
  server sees as https (see [Behind a reverse proxy](/self-hosting/reverse-proxy/)).
- `ADMINIUM_COUNTRY_TABLE` names another country table file (see
  [Environment variables](/self-hosting/env-vars/)). A missing or damaged file makes every country
  unknown.
- With several server processes, a change in Tracking reaches each of them within a few seconds.
- The setting is read and changed at `GET` and `PUT /api/v1/analytics/tracking`; a lowering without
  its sentence is refused with 422 `TRACKING_SENTENCE_NEEDED`, a measure beyond page views without
  the privacy notice with 409 `TRACKING_NEEDS_NOTICE`. `DELETE /api/v1/analytics/history?door=`
  deletes one place's history. The counts are read at `GET /api/v1/analytics/visitors`, and, for
  add-ons, `GET /api/v1/views` as before (see the [REST API](/reference/rest-api/)).
