<!-- produced from apps/docs/src/content/docs/guides/apps/site-templates.md; do not edit -->

# Site templates

A **site app** is an app whose customer side is a **site**: a page document the server draws, not
screens of its own. A **site template** is such an app as data: its tables and staff pages, its
site, made-up sample rows and pictures. Someone **remixes** it, and it becomes a new app of their
own, under a key of their own, which they then change as they like.

Nothing in a template runs. It carries no code, no screens and no roles, and it reaches no one but
the remixer's staff, so a remix works on a server where an app's own code is off.

Sites, their canvas and templates are on from Adminium 0.3.96. A server started with
`ADMINIUM_EXPERIMENTAL_SITES=off` has none of them, and the `template preview` command refuses there.
Each command is described in [the CLI reference](https://docs.adminium.dev/reference/cli/#template).
