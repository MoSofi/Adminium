<!-- produced from apps/docs/src/content/docs/guides/package-words.md § Plural forms; do not edit -->

# A package's words: Plural forms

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
