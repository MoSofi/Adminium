<!-- produced from apps/docs/src/content/docs/guides/apps/site-templates.md § What a template may hold; do not edit -->

# Site templates: What a template may hold

It is an allow-list. The app's manifest may say who the app is (`kind`, `key`, `name`, `version`,
`publisher`, `license`, `description`, `categories`, `compatibility`, `icon`), its sidebar groups,
its tables, its staff pages, settings, option lists, sample rows, the add-ons it needs, its legal
texts' words and the mail its rules send staff. Beyond that:

- **`frontends`**: only "no screens of its own": its customer side is the site.
- **Public access**: only entries under `site` and `forms`, and no browser keys of its own.
- **Automations**: only steps that tell staff (`notification`), make or change a row
  (`record.create`, `record.update`) or mail staff.

Refused whole: roles (a remix gets the default roles), code and screens (hooks, actions, a build of
its own, built sides, modules, widgets, maps, links in the sidebar), other apps, and the
deployment's own parts (the instance, staff accounts, people, shipping, saved reports, record
classes, documents). So is every way to reach someone who is not staff: mail to a row's own
address, text messages, webhooks, add-on steps, documents and digests.

What it carries:

- **No key or secret**: nothing shaped like one, anywhere.
- **Sample addresses that reach no one**: e-mail addresses only on domains kept for examples
  (`example.com`, `example.org`, `example.net`, `.test`, `.example`), phone numbers only in ranges
  kept for fiction (such as `555-0100` to `555-0199` in North America, or Ofcom's drama numbers
  in the United Kingdom).
- **Pictures**: PNG, JPEG, WebP or GIF, each 5 MB or less and 16 MB in all; the whole package 20 MB
  or less. Each is credited in `CREDITS.json` under one of `cc0`, `pdm`, `by`, `by-sa`, `pexels`,
  `unsplash`, `pixabay`, `own` or `made`, with its maker's name where the licence asks for it.
  `own` is a picture you took or made yourself, without AI (a photo, a drawing, a render you
  made); a remix credits it to you, "From <template> by <you>", never to the person remixing.
  `made` is a picture made with AI: its credit names the service and the model, never a person.
  An HTML site's own pictures (`template`) are not one: their rights are unknown. Each picture says
  what it shows, or is marked decorative. Pack takes out what a camera wrote beside it.
- **Fonts**: OFL only, each with its `OFL.txt` beside it and a line in `site/fonts/SOURCES.txt`
  naming its upstream file, `<file> <https address>`. A font is named
  `<family>-<weight>[-italic].woff2`, as the theme lists it.
- **Words** that speak for the site, never for Adminium, with no invisible marks.
