<!-- produced from apps/docs/src/content/docs/guides/apps/building-a-side.md § Text in other languages; do not edit -->

# Building an app's screens: Text in other languages

A new app is in English. Wrap text people read in `en()`:

```tsx
import { en } from '@adminiumjs/adminium/side';

<button>{en('Add')}</button>
```

`en()` returns the text unchanged. It is a mark, so that the day the app gains a second language
every string to translate is found by searching for `en(`.

### Words people changed

People who run a server can change an app's words there (from Adminium 0.3.99; see
[Translations on your server](https://docs.adminium.dev/guides/translations/)). Read their changes over
your own words with `translations(part, tag)`, on the staff session or the customer config:

```tsx
const changed = await staff.translations('staff', 'de-DE');
const say = (key: string, own: string) => changed[key] ?? own;
```

Ask in English too (`'en-US'`): a business that serves in English changes your English the same way.

It answers a map of your keys to what was written, for one part of the app's words (`staff`, `customer`,
`shared`, `manifest`: see [Package words](https://docs.adminium.dev/guides/package-words/)) in one language. A staff screen reads the
`staff`, `shared` and `manifest` parts; a customer side reads `customer` and `shared`, and never a machine
draft nobody approved. Each part is asked once per page. The map is empty when nobody changed a word, on an
older server, in sample mode and with a key of your own, so your own words stand.

The server may offer languages you did not ship: `languages` lists them in its order, each with its tag, its
name in itself, its direction and its plural categories, so a language picker can offer them and read their
words with `translations(part, tag)`. It is null when the server offers the shipped eight, on an older server,
in sample mode and with a key of your own: offer your own languages then.

```tsx
const offered = staff.languages ?? OWN_LANGUAGES;
```

The legal kit's words are locked in its eight languages. In a language the kit does not ship, people may write
them once on the server, for every app: read them with `translations('legal', tag)`, a map of the kit's word ids,
and hand it to `kitWordsIn` of `@adminiumjs/legal-kit`, which lays it over the kit's English:

```tsx
import { kitWordsIn } from '@adminiumjs/legal-kit';

const email = kitWordsIn('email', tag, await staff.translations('legal', tag));
```

`kitWordsIn` names a set by its id, so a bundle that calls it carries every set the kit has (about 45 KB gzip). In a
side, hand the one set over instead with `kitSetIn`, and the bundle carries only that set:

```tsx
import { kitSetIn, LEGAL_EMAIL_WORDS } from '@adminiumjs/legal-kit';

const email = kitSetIn(LEGAL_EMAIL_WORDS, 'email', tag, await staff.translations('legal', tag));
```
