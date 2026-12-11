<!-- produced from apps/docs/src/content/docs/guides/package-words.md § The parts; do not edit -->

# A package's words: The parts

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
