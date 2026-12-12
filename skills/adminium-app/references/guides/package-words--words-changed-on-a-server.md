<!-- produced from apps/docs/src/content/docs/guides/package-words.md § Words changed on a server; do not edit -->

# A package's words: Words changed on a server

People who run a server can change a package's words there, in Studio › Translations (see
[Translations on your server](https://docs.adminium.dev/guides/translations/)). Each place reads the changes by itself:
the dashboard lays them over an add-on's page words and its labels; an app's screens ask for them with
`translations(part, tag)` (see [Building a side](https://docs.adminium.dev/guides/apps/building-a-side/#words-people-changed)); and a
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
