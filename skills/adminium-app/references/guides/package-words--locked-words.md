<!-- produced from apps/docs/src/content/docs/guides/package-words.md § Locked words; do not edit -->

# A package's words: Locked words

A key listed in `locked` is locked in every language whose file has it: nobody on a server may change it there.
In a language the package does not ship, a person may write it once, after typing that they answer for that
wording; the server records who did, and when. The legal kit's words (`@adminiumjs/legal-kit`) are locked the
same way in the kit's eight languages, and are written once for every app. A model never fills a locked word,
and a locked word is never pulled or sent back to the package.
