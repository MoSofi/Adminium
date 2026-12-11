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
