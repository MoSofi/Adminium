# Translating Adminium

Adminium ships in eight languages: English, German, French, Czech, Danish,
Simplified Chinese, Traditional Chinese and Arabic (with a full right-to-left
layout). Every non-English string was **drafted by machine translation and has
not yet been read by a native speaker**. Until a language has been reviewed, the
language picker labels it "(community draft)".

If you speak one of these languages, reviewing a small batch of strings is one
of the most useful contributions you can make, and a good first pull request.
You don't need to know TypeScript or React.

This file is about Adminium's own words, in this repository. Two other places
cover the rest:

- [Translations on your server](https://docs.adminium.dev/guides/translations/):
  how the people who run a server change any word in Studio › Translations,
  fill missing words with AI, and save the words they changed with
  **Export for Adminium**.
- [A package's words](https://docs.adminium.dev/guides/package-words/): how an
  app or an add-on keeps its words in a `translations/` folder.

## Where the words live

Each language is a folder, `packages/i18n/locales/<tag>/`, with one JSON file
per namespace (`common.json`, `ui.json`, `errors.json`, `studio.json` …).
`en-US` is the source: every other language has the same files and the same
keys.

Beside the files, each language but English has a `.meta.json`. It holds one
entry per string, keyed `<namespace>.<dotted.key>`:

```json
{ "common.nav.home": { "status": "reviewed", "srcHash": "c9a317f7169b" } }
```

`status` says who has read the string (below). `srcHash` is a short hash of
the English the translation was made from: when the English changes, the
string shows as `outdated` until somebody reads it again. The translation keeps
showing in the meantime.

## How review works

Each string in a non-English bundle has a review status:

| Status | Meaning |
|---|---|
| `mt` | Machine-drafted, never read by a person |
| `src` | Still identical to the English. Either nobody translated it, or it is a word that really is the same (a brand, "OK", "PDF") |
| `outdated` | The English changed after the translation was made |
| `contributed` | Written by a person on a server and sent back (below); not yet read by a second person |
| `reviewed` | A native speaker read it and signed it off |

`outdated` is never written into `.meta.json`: it is worked out from
`srcHash`, so a string whose English changed and changed back is not left
marked. A `contributed` string counts as a person's word, but not as reviewed.

A language leaves "community draft" when the `common`, `ui` and `errors`
namespaces are 100% reviewed and the others the gate names (`GATE_RELAXED` in
`packages/i18n/scripts/meta.mjs`) are at least 95%.

## Review a batch in six steps

Pick an issue labelled [`translation`](../../issues?q=is%3Aissue+is%3Aopen+label%3Atranslation),
comment which batch you are taking so nobody else does the same one, then:

**1. Get the code.** Fork the repository and clone your fork. Reviewing needs
only Node.js 22 or newer. Installing dependencies is only needed for steps 5
and 6.

**2. Print the review sheet** for your language and batch:

```sh
node packages/i18n/scripts/review-sheet.mjs --locale de-DE --prefix common.nav
```

It prints a table with the key, the English, the current translation and its
status. Add `--status outdated` to see only the strings whose English changed.

**3. Fix what's wrong** in `packages/i18n/locales/<locale>/<namespace>.json`.
For `--prefix common.nav` that file is `packages/i18n/locales/de-DE/common.json`,
under the `nav` key. Things to watch for:

- **Keep placeholders exactly as they are.** `{count}`, `{name}` and `{date}` are
  filled in by the app. Translate the words around them, never the name inside
  the braces.
- **Keep the plural structure.** A string like
  `{count, plural, one {# row} other {# rows}}` must keep `plural` and `#`,
  with a branch for each form your language needs. Arabic uses `zero`, `one`,
  `two`, `few`, `many` and `other`. Don't collapse them into one branch.
- **Keep angle-bracket placeholders** such as `<app>` or `<date>` untranslated.
  They stand for a value in a path or filename.
- **Don't translate** product and brand names (Adminium, PostgreSQL, MySQL,
  SQLite, GitHub, curl) or code identifiers.
- **Match the tone.** Adminium's interface is short, plain and direct. Keep the
  form of address the rest of the language already uses (German uses *Sie*),
  and point out any string that breaks it.
- **Short beats literal.** Labels sit on buttons and in narrow sidebars.

**4. Sign off the strings you actually read.**

```sh
node packages/i18n/scripts/meta.mjs review --locale de-DE --ns common.nav --all
```

`--ns` takes the same prefix as the sheet, so `--all` only marks that batch. To
sign off individual keys instead, use `--keys common.nav.home,common.nav.account`.
Only sign off strings you have read. The status is what tells everyone the
language is ready.

**5. Regenerate the generated files.** From the repository root, after
`corepack enable` and `pnpm install`:

```sh
node packages/i18n/scripts/gen-resources.mjs
node packages/i18n/scripts/meta.mjs gen
pnpm --filter @adminium/i18n test
```

**6. (Optional) See it in the app.** `pnpm dev`, open http://localhost:4600,
then change **Language** in your preferences. Check that the text
fits on buttons and in the sidebar.

## Open the pull request

- Title: `i18n(de-DE): review common.nav`
- One batch per pull request. Small PRs get reviewed and merged quickly.
- Mention anything you were unsure about in the description. "I wasn't sure
  whether *Arbeitsbereich* or *Workspace* is more common here" is useful.
- You don't need to add a changeset; the maintainer will.

## Words sent back from a server

People who run Adminium can change its words on their server, then save the
ones they want to give back with **Export for Adminium** (see
[Translations on your server](https://docs.adminium.dev/guides/translations/#export-for-adminium)).
Nothing is sent: they get a file named like
`adminium-0.4.0.de-DE.adminium-words.json`, holding the language and each
word with the English it was written against, and nothing that names their
server, a business or a person. To bring one into the repository, from a
checkout:

```sh
adminium words accept adminium-0.4.0.de-DE.adminium-words.json --repo .
```

- It writes each word into `packages/i18n/locales/<tag>/<namespace>.json` and
  marks it `contributed` in that language's `.meta.json`, with `srcHash` made
  from the English the sender translated. A word written against older
  English shows as `outdated` straight away.
- A key the repository no longer has is dropped and named. A word that fails
  the checks (placeholders, plural forms) is skipped and named.
- A word that is already `reviewed` is left as it is, with both Englishes and
  both words shown, unless you pass `--force`.
- A language the repository doesn't have yet is not added: the file is parked
  under `packages/i18n/incoming/<tag>/` for whoever adds the language.

The file may say the sender speaks the language fluently. That does not make
the words reviewed. Run steps 5 and 6 above, then open the pull request as
above. The words stay `contributed` until a
second person reads them and signs them off, with `meta.mjs review` (step 4)
or by running the command again with `--reviewed`.

An app's or an add-on's words are accepted the same way in that package's own
repository: see
[A package's words](https://docs.adminium.dev/guides/package-words/#accept-a-file-sent-back).

## Adding a new language

That's bigger than a review, since a new compiled locale touches types, fonts
and tests. Open a [discussion](../../discussions) first so we can plan it together.
