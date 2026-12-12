<!-- produced from apps/docs/src/content/docs/reference/cli.md § `words`; do not edit -->

# CLI reference: `words`

```
adminium words <command> [folder] [options]
```

Works on a package's words: the `translations/` folder of an app or an
add-on, with `index.json` and one file per part and language. See
[A package's words](https://docs.adminium.dev/guides/package-words/).

### `words check`

```
adminium words check [folder] [--json]
```

Reads the folder as a server reads it: `index.json`, then every part in every
language it lists. It refuses a key a server cannot store (dotted words of
letters, digits, `_` and `-`, at most 120 characters, no two that differ only
by case), a word whose key the English lacks, a language missing words unless
it is listed as partial, a placeholder the English does not have, and plural
forms the folder's form does not allow. Run it in the package folder, or name
the package folder or its `translations/` folder. A server uses a package's
words only when this finds no error, and `adminium app pack` packs no folder
with one.

| Flag | Description |
|---|---|
| `--json` | Print what was found as JSON |

Exits `2` when it finds an error.

### `words pull`

```
adminium words pull <language> [folder] --from <url> [--scope <scope>] [--install <key>]
```

Writes the words people changed on a server for this package in one language
into its files: a pulled word replaces the file's, every other word stays. A
language the folder did not have is added to `index.json` and listed as
partial. The server is not changed. It needs `ADMINIUM_API_KEY`, in the
environment or the folder's `.env`, with a role that may edit translations.

| Flag | Description |
|---|---|
| `--from <url>` | The server the words were changed on |
| `--scope <scope>` | Whose words: `app:<key>` or `addon:<key>`. Default: read from the folder's `manifest.json` |
| `--install <key>` | One install's words (`shop~b`). Default: the words every install shares |

### `words accept`

```
adminium words accept <file> [--repo <checkout>] [--force] [--reviewed]
```

Writes a file a server saved with
[**Export for Adminium**](https://docs.adminium.dev/guides/translations/#export-for-adminium) (format
`adminium-words/1`, named `<package>-<version>.<language>.adminium-words.json`)
into the package's own repository, for a signed-off pull request:

- the core's words go into `packages/i18n/locales/<language>/<part>.json`, and
  each word's status into that language's `.meta.json`, with `srcHash` made
  from the English the sender translated, so a word written against older
  English shows as outdated there;
- an app's or an add-on's go into `translations/<part>/<language>.json`, and
  their status into `translations/status/<language>.json`
  (`{ "<part>": { "<key>": { "status", "srcHash" } } }`).

A word whose key the repository no longer has is dropped and named. A word
marked `reviewed` is never overwritten silently: the command prints the
repository's English, the English the sender translated, the repository's word
and the sender's, and leaves it unless `--force`. A word that fails the
package's checks (placeholders, plural forms) is skipped and named. A language
the repository does not have yet is not added: the file is parked in
`packages/i18n/incoming/<language>/` (the engine) or
`translations-incoming/<language>/` (a package), for whoever adds the
language.

Accepted words are marked `contributed`: a person wrote them, but one sender
is not a review, even one who ticked that they speak the language fluently.
`reviewed` comes only from a second person: `--reviewed` is for the pull
request's sign-off.

| Flag | Description |
|---|---|
| `--repo <checkout>` | The repository: the engine's, an app's or an add-on's. Default: the current folder |
| `--force` | Write over words marked reviewed too, after reading the three-way view |
| `--reviewed` | Mark the accepted words reviewed: the sign-off of a second person |

Exits `3` when the file had words and none was written, and `2` when the
accepted words leave the folder with an error `adminium words check` finds.
