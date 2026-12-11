<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Add-on manifests — Landing pages; do not edit -->

# Manifest spec: Add-on manifests — Landing pages

The page has one main heading: the first hero's, else the first heading's, else its `title`, drawn
for screen readers only. Every other heading of a block is a section's, and an item under a titled
block is under that section.

A package that declares landing pages serves them only when Adminium can vouch for its bytes, as
forms and chat are.

**The site format (`format: 2`).** On a server with sites switched on, an add-on may write its pages in
the site page format instead, by saying so in its block, with `compatibility.minAdminiumVersion`
`0.3.96` or later:

```json
"addOn": {
  "landing": { "pages": "pages", "funnels": "funnels", "format": 2 }
}
```

`format` is `1` (the page document above, the default) or `2`. The choice is the install's: two
installs of one add-on, on two databases, can be at different versions and formats. At format 2:

- `draft` and `published` hold a site document (`"v": 2`) in its landing profile, read by
  `@adminium/site`. A version 1 page written to either column is converted as it is written, its
  Milo marks carried onto the sections that held them.
- The seal checks the same three things of a site document: it parses in the landing profile, no
  section carries an `ai` mark, and the slug keeps the rule. Through the assistant's door, every
  section Milo adds or changes (any text or picture under it) is marked `"ai": true`, and a mark is
  never taken off.
- `POST /api/v1/landing/<add-on>/draft` answers the draft as a site document; a format 1 install
  still gets a version 1 page.
- When an install is updated to a version that writes format 2, Adminium moves its stored pages as
  part of the update: every valid version 1 copy is rewritten in the site format, in one
  transaction, its dates kept, and the version 1 copy of each row is kept by the server first. A
  row holding neither format is left as it is and named in the audit row
  (`landing.converted`). `adminium pages restore-v1 <install>` writes the kept copies back, for an
  install put back on an older version.

Visitors are served the site format on such a server, whichever format a page is stored in: the
pages door draws it, and an app's customer side reads it from `_pages/` only when it asks for it
(see "Showing pages in a customer side").

**Visits as funnel steps.** An add-on whose `compatibility.minAdminiumVersion` is `0.3.98` or later
may read more of what Adminium counts, as a funnel's steps: `GET /api/v1/landing/<add-on>/visits/steps`
lists what may be a step (each app's site with its pages and counted buttons and links, each app's
counted entries with their most seen rows, and the add-on's own pages' counted buttons and links),
and `GET /api/v1/landing/<add-on>/visits?kind=site-page|row-view|click` answers one kind's views or
clicks per day. These are counts summed over every visitor, never one visitor's visits, and each
answer says whether its measure is counted now (Analytics › Tracking). Who may read them is who may
read the add-on's funnels and, for an app's site, the Analytics grant, and for its counted rows,
also the read of their table. An add-on with an older floor, or an older Adminium, is answered 404:
offer these steps only once the steps read answers. The kinds, the floor and the answers' shapes are
in `@adminium/add-on-contracts/landing` (`VISIT_STEP_KINDS`, `VISIT_STEPS_FLOOR`). A button or link
of a page marked **Count clicks** (`"measure": "<name>"` in the site format) has its clicks counted
on a live page, under that name, for visitors who said yes to measuring.

#### The pages door

A live page answers at `/x/pages/<slug>`, on the public address, on every host mapped to the add-on
pages and on an app's customer domain alike. Its data is read from `/x/pages/api/<slug>` and its
pictures from `/x/pages/api/<slug>/pictures/<file id>`. A page answers only while its row is `live`,
its `published` copy is a whole page document with no Milo mark, its add-on is switched on and
vouched for, the privacy notice is set, and visitors can reach the server (the forms door's own
check). Anything else, a draft, a page switched off, a slug nobody has, a copy that no longer reads,
answers one same "This page isn't available." `?preview=1` draws the page's `draft`, marks and
all, for a signed-in person who may read the whole pages table (a role held to some of its rows is
refused); it sends nothing, counts nothing, is never indexed, and its pictures are never cached.
Every other request to the door is a stranger's, whatever cookie it carries: a signed-in person's
session is not read there. A host's home page may be a live page: `/x/pages/<slug>`, never the door's `api`.

**The head.** Adminium writes the page's head on the server, so a link preview, which runs no
script, sees the page: `<html lang dir>` from the page's language, `<title>` from `title`, the
description, `og:title`, `og:description`, `og:type`, `og:url`, `og:locale`, `og:image` (the
sharing `picture`, as an absolute address), `twitter:card` (`summary_large_image` with a picture,
else `summary`) and `<link rel="canonical">`. Every value is escaped.

**Where it is indexed.** A page has one canonical address: the mapped pages host whose home it is,
else the first mapped pages host by name, else the public address. A live page asked on that host
may be indexed; everywhere else it answers `noindex` and names the canonical address. A preview,
a form, the chat and every page of a trial are always `noindex`.

**Pictures.** A page shows only pictures it owns. Choosing one for a page, from Files or from the
person's computer, makes a copy of it for that page: a PNG, JPEG, WebP or GIF of at most 5 MB,
read again and stripped of what the camera wrote beside it; never an SVG. The door serves a copy
only while the live page that owns it names it, and keeps it in a browser five minutes, so a page
switched off stops showing it. The add-on's editor makes the copy through
`POST /api/v1/landing/<add-on>/pictures?page=<page key>` (the picture as the body, or
`{ "file": "<file id>" }` for a file of Files the person may read), for someone who may change the
pages; a picture refused answers `422`, reason `picture-refused`. `GET /api/v1/landing/<add-on>/status`
names the add-on's install (what its pages' view counts are read under), the time zone the counts'
days are in and how many months they are kept, and says whether visitors can reach the pages, whether the privacy notice is set, the public address,
the mapped pages hosts and, with `?page=<page key>`, the page's address on each and which host it
is home of.
