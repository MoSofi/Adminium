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

A key in the other parts is dotted words of letters, digits, `_` and `-`, at most 120 characters, such as
`cart.items` or `holiday-calendars.title`. It does not start with `addon.`: where the words are already says
whose they are. Two keys that differ only by case are refused, because some databases read them as one.
