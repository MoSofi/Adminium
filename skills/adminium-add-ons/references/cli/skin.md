<!-- produced from apps/docs/src/content/docs/reference/cli.md § `skin`; do not edit -->

# CLI reference: `skin`

```
adminium skin <command> [folder] [options]
```

Works on a shop's skin: a folder holding `skin.json` (colours, faces, words
and each slot drawn in blocks), a CSS file per slot and the OFL fonts it
brings, for one app. See [Shop skins](https://docs.adminium.dev/guides/shop-skins/).

### `skin new`

```
adminium skin new <app> [folder] [--from <folder|key|look>] [--name <text>] [--author <text>] [--version <x.y.z>] [--package <file>] [--add-ons <dir>]
```

Writes a skin folder for the app (default `./<app>-skin`): `skin.json`
against the skin contract of the app's released version, a neutral palette
that passes the contrast checks in both themes, no slot drawn yet (the app
draws each in those colours until you redraw it), a `local-` manifest,
`AUTHORS.txt` and `SOURCES.txt`. `--from` copies another skin folder, a
catalog skin (`skin-<app>-<name>`, downloaded and checked against the skins
list), or one of the app's built-in looks by its id (`skin list` names them):
the released app is started wearing that look on a throwaway Adminium, its
home opened in Chromium (Playwright must be installed), and its colours and
faces read off the page; what the copy can't take (the look's own drawings,
above all) is printed. `--from` is read in that order: a folder that exists,
a catalog key, a look. `AUTHORS.txt` says what the skin is based on. Look at
`skin list` first.

### `skin list`

```
adminium skin list --app <key> [--json] [--version <x.y.z>] [--package <file>] [--contract <file>]
```

Lists the catalog's skins for the app, each with whether it fits the skin
contract of the app's released version, who made it and the languages it has
in full; then the app's built-in looks (id and name), each a start for
`skin new <app> --from <id>`; and, run inside a project whose database opens,
the skin packages installed there for the app (key, version, own or catalog).
`--json` carries the looks as `looks` and, in a project, the installed ones as
`installed`. Look here before making a new skin: install one that fits as it
is, or start a copy from one that is close.

### `skin check`

```
adminium skin check [folder] [--catalog] [--fix] [--browsers] [--json] [--app <key>] [--version <x.y.z>] [--package <file>] [--contract <file>]
```

Reviews the folder against the skin contract of the app's released version
(read from its package), the review the Designer and the catalog run: the
format's own checks, what each font file really is (its family and licence
from its name table; no colour or symbol fonts), the OFL text beside each
font and its line in `SOURCES.txt`, complete languages, invisible marks and
promises in the words, sizes. Exits `2` when something must be fixed. The drawn
half runs in `skin preview --review`.

| Flag | Description |
|---|---|
| `--catalog` | Hold it to the catalog's standards: no pictures or pages, each font the upstream file `SOURCES.txt` names, 600 KB of fonts in all |
| `--fix` | Make the repairs that need no judgement (a default language, invisible marks, a picture block), write them to the folder, and check again. A fix never adds a licence |
| `--browsers` | Read the CSS in Chromium and WebKit (Playwright must be installed) |
| `--json` | Print the review as JSON |
| `--contract <file>` | Check against a `skin-contract.json` on disk, with no download |

### `skin pack`

```
adminium skin pack [folder] [--catalog] [--out <dir>]
```

Reviews the folder and packs it only when nothing must be fixed. A shop's own
package keeps the folder's `manifest.json`, or is given one with a `local-`
key and the publisher `local`; upload it in Admin › Add-ons with the
fingerprint written beside it. With `--catalog` it is a submission for the
form at adminium.dev, packed without a manifest.

### `skin preview`

```
adminium skin preview [folder] [--app <key>] [--version <x.y.z>] [--package <file>] [--add-ons <dir>] [--currency <code>] [--port <n>] [--review] [--shots <dir>] [--path <p>]…
```

Starts a throwaway Adminium on `127.0.0.1` with an empty SQLite database,
installs the app's released package and its sample data, and wears the folder
as the app's skin. The package is the version the marketplace offers (or
`--version`), downloaded from `downloads.adminium.dev` and kept only when its
sha512 is the marketplace's; the add-ons it requires come the same way. The
folder is read again on every request: save a file, then reload the page.
Nothing of yours is changed, and Ctrl-C ends it.

| Flag | Description |
|---|---|
| `--app <key>` | The app the skin is for. Default: `skin.json`'s `of.app` |
| `--version <x.y.z>` | The released version to show it on. Default: the one the marketplace offers |
| `--package <file>` | An app package already on disk (`<key>-<version>.tgz`), in place of a download |
| `--add-ons <dir>` | A folder of add-on packages the app needs (`<key>-<version>.tgz` with `.tgz.integrity`), in place of a download |
| `--currency <code>` | The currency the shop shows its prices in, `GBP` for example. Default: the one its sample data says, or none |
| `--port <n>` | The loopback port. Default: a free one |
| `--review` | Open each page in Chromium and run the kit's drawn review (hosts readable and uncovered, every word shown and readable, axe), print what to fix, and stop. Exits `2` when something must be fixed |
| `--shots <dir>` | Write a phone and a desktop shot of each page, light and dark, and stop |
| `--path <p>` | A customer page to review or shoot, under the customer side (repeat it). Default: its home |
| `--json` | With `--review`: print the findings as JSON |

`--review` and `--shots` need Playwright where the command runs
(`npm i -D playwright && npx playwright install chromium`).
