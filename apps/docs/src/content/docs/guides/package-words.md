---
title: A package's words
description: How an app or an add-on carries its words in every language — the translations/ folder, its index, its parts and plural forms — and how to check it and pull the words people changed on a server.
---

An app or an add-on keeps the words it shows in a `translations/` folder beside its manifest. Every package
writes it the same way, so a server reads every package's words the same way, and the people who run that
server can change them where they are.

How the people who run a server change those words, fill them with AI and send them back is in
[Translations on your server](/guides/translations/).

A package without the folder has no words of its own, exactly as before. There is no manifest field for the
folder and no oldest Adminium for it: every server takes a package that has one.

## The folder

```
translations/
  index.json
  staff/en-US.json
  staff/de-DE.json
  customer/en-US.json
  customer/de-DE.json
  manifest/en-US.json
  manifest/de-DE.json
```

`index.json` says what the folder holds:

```json
{
  "format": "adminium-translations/1",
  "english": "en-US",
  "languages": ["en-US", "de-DE", "fr-FR"],
  "partial": ["fr-FR"],
  "parts": ["staff", "customer", "manifest"],
  "plural": "pipe",
  "locked": [],
  "sensitive": ["signIn."],
  "accessibleNames": ["nav.open"]
}
```

| Field | What it says |
|---|---|
| `format` | Always `adminium-translations/1` |
| `english` | The language the words are written in |
| `languages` | Every language with files, the English first, written as `de-DE` |
| `partial` | Languages still being translated: they may lack words |
| `parts` | Which of `staff`, `customer`, `shared` and `manifest` the package has |
| `plural` | `pipe` or `icu` (below) |
| `locked` | Keys nobody may change, such as legal words |
| `sensitive` | Key prefixes read on signed-out screens: an import must be told it may change them |
| `accessibleNames` | Keys a screen reader announces: a translation of one is never empty |

## The parts

Each file is one object of key → text, for one part in one language.

- **`staff`**: words of screens only staff see.
- **`customer`**: words of screens anyone may see, such as a shop or a booking page.
- **`shared`**: words both sides show.
- **`manifest`**: the manifest's own labels, such as page and table names, **keyed by their English**. A
  path into the manifest moves when a version adds a page; the English does not.

```json
{ "Average order today": "Durchschnittliche Bestellung heute" }
```

When one English needs two translations where it sits, key the second one by its English and its place,
`English#place`, and the server reads it there before the plain English. The places a server reads are
`nav:<id>` (a staff nav item), `group:<key>` (a sidebar group), `link:<ref>` (a nav link), `part:<id>` (a
part), `table:<ref>` (a table) and `rule:<key>` (a rule):

```json
{ "Name": "Jméno", "Name#table:products": "Název" }
```

A manifest label is plain text whatever `plural` says: it has no plural forms, and a fill such as
`{{record.name}}` must be one the English has.

A key in the other parts is dotted words of letters, digits, `_` and `-`, at most 120 characters, such as
`cart.items` or `holiday-calendars.title`. It does not start with `addon.`: where the words are already says
whose they are. Two keys that differ only by case are refused, because some databases read them as one.

## Plural forms

`"plural": "pipe"` writes one form per plural category of the language, separated by `|`, in the order
zero, one, two, few, many, other, leaving out the categories the language does not have:

```json
{ "cart.items": "{count} item|{count} items" }
{ "cart.items": "{count} produkt|{count} produkty|{count} produktów|{count} produktu" }
```

English and German have two forms, Czech three, Polish four, Arabic six, Chinese one.

`"plural": "icu"` writes ICU MessageFormat, checked as the Translations editor checks a word:

```json
{ "files": "{count, plural, one {# file} other {# files}}" }
```

A placeholder such as `{count}` or `{name}` must be one the English has.

## Check it

```
adminium words check
```

Run it in the package folder. It reads the folder as a server reads it and names every word that is wrong. A
server uses a package's words only when the check finds no error, and `adminium app pack` packs no folder
with one. An app's package carries `translations/` at its root.

## Words changed on a server

People who run a server can change a package's words there, in Studio › Translations (see
[Translations on your server](/guides/translations/)). Each place reads the changes by itself:
the dashboard lays them over an add-on's page words and its labels; an app's screens ask for them with
`translations(part, tag)` (see [Building a side](/guides/apps/building-a-side/#words-people-changed)); and a
document an add-on draws is handed them as `words` beside its `locale`.

A server's languages are not only the eight shipped ones: people can add a language and switch one off. An
app's config names the server's list as `languages` once it differs from the eight (`languages` on the staff
session and the customer config of `@adminiumjs/adminium/side`). A skin carries its own languages first, then
the server's languages with changed words, up to its 16; a site likewise, through the Designer.

Adminium's own pages for strangers (a form, the chat window, a landing page, the page that connects a calendar,
the pay page) read the words people changed for them too, in the language the page is drawn in: approved ones
only, never a model's draft nobody approved. They offer the server's languages, and a form or a chat may be
written in any of them, not only the eight. A language the product does not ship shows its English until
somebody writes its words.

## Locked words

A key listed in `locked` is locked in every language whose file has it: nobody on a server may change it there.
In a language the package does not ship, a person may write it once, after typing that they answer for that
wording; the server records who did, and when. The legal kit's words (`@adminiumjs/legal-kit`) are locked the
same way in the kit's eight languages, and are written once for every app. A model never fills a locked word,
and a locked word is never pulled or sent back to the package.

## Pull the words people changed

People who run a server can change a package's words there. To take their changes into the package:

```
adminium words pull de-DE --from https://admin.example.com
```

It writes each changed German word into its part's file and keeps every other word. A language the folder did
not have is added, and listed as partial. It needs `ADMINIUM_API_KEY` for that server, with a role that may
edit translations. Read what it wrote, then release a new version as usual.

## Accept a file sent back

A server's people can also save the words they changed with
[**Export for Adminium**](/guides/translations/#export-for-adminium) (Studio › Translations, a language's ⋯ menu): a file named `<package>-<version>.<language>.adminium-words.json` that holds the package,
its version, the language and each word they ticked with the English it was written against, and nothing that
names the server, an install, a business or a person. To write one into the package's repository:

```
adminium words accept shop-1.4.2.pl-PL.adminium-words.json --repo .
```

It writes only words the repository still has, marks them `contributed` in `translations/status/<language>.json`,
and never overwrites a word marked `reviewed` without showing all four versions (both Englishes, both words). A
language the package does not have yet is parked in `translations-incoming/<language>/` rather than added. Open a
pull request signed off, as the repository's `TRANSLATING.md` says; `--reviewed` is for that sign-off, by a
second person.
