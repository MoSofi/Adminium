<!-- produced from apps/docs/src/content/docs/reference/cli.md § `template`; do not edit -->

# CLI reference: `template`

```
adminium template <command> [folder|name] [options]
```

Works on a site template: a site to start from, as data (an app's tables and
pages, its site, made-up sample rows and pictures), which a remix copies into
a new app of someone's own. Nothing in a template runs. A template folder
holds the template's `manifest.json` (an add-on in the `template` category,
MIT) beside `app/`, `site/`, `seeds/` and `assets/pictures/`. A name in
place of a folder is one under the project's `templates/`. `template
preview` refuses where sites are switched off
(`ADMINIUM_EXPERIMENTAL_SITES=off`).

### `template new`

```
adminium template new <app> [folder] [--from <key|file>] [--key <key>] [--name <text>] [--author <text>] [--version <x.y.z>] [--yes]
```

Copies a site app of the project into a template folder (default
`templates/<app>`): its manifest parts, its site's working copy and fonts,
its sample rows and its pictures, as files. No row of a database, nothing that
runs and not the published copy; what was left out is printed, and the folder
is reviewed once. The key defaults to `template-<app>`, the version to
`1.0.0`. The folder is a copy: make a new one when the app has changed.
`--from` starts from another template (a catalog key, `key@x.y.z` for one
version, or a template file): it is remixed into a new site app first, named
`<app>` or after the template, once you say yes to what its site will show,
take in and send (`--yes` says it for you). `--author` names who makes it
(the publisher's name); `--author Adminium` is Adminium's own publisher, and
any other name that reads as Adminium's is refused.

### `template list`

```
adminium template list [--json]
```

Lists the project's template folders (key, version, name, and the app each
was made from), what the Designer published as templates, and the catalog's
templates. Where the catalog can't be read, the templates that came with this
Adminium (`ADMINIUM_BUNDLED_TEMPLATES`) are listed in its place, and said so.

### `template check`

```
adminium template check [folder|name] [--catalog [--confirm-own]] [--json]
```

Reviews the folder as the package it would be, the review its pack, every
remix and the catalog's reviewer run: only an app's parts, its site, sample
rows and pictures; no code, no keys; sample addresses and phone numbers only
ones kept for examples; pictures credited under a licence a template takes,
fonts under the OFL. Exits `2` when something must be fixed. `--catalog`
holds it to the catalog's standards (fonts as their upstream files, pictures
cleaned and described, words checked), and flags each picture marked `own`
until `--confirm-own` says you took or made each yourself, without AI, and may
share it under the template's licence.

### `template pack`

```
adminium template pack [folder|name] [--catalog [--confirm-own] | --app] [--out <dir>]
```

Cleans the pictures (what a camera wrote beside them, a place or a device, is
taken out), reviews the folder and packs it only when nothing must be fixed,
into `<key>-<version>.tgz` with its fingerprint beside it (default: the
folder above the template). With `--catalog` it is held to the catalog's
standards first.

With `--app` it packs the site itself, as an app with its site published, into
`<app>-<version>.tgz`. An Adminium that already runs takes that file in Studio,
Apps, so several sites can stand in one Adminium. It is the site as the template
has it: to change the site, make a project from the template instead.

### `template preview`

```
adminium template preview [folder|name] [--port <n>] [--add-ons <dir>]
```

Reviews the folder, then starts a throwaway Adminium on `127.0.0.1` with an
empty SQLite database and sites on, installs the template's app with its site
published, and loads its sample rows. Its forms draw under a stand-in privacy
notice, "Template preview (not a real business)", at an address that leads
nowhere: only the throwaway server has it. Nothing of yours is changed; Ctrl-C
ends it. Run it again to see a change.
