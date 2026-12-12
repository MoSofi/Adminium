<!-- produced from apps/docs/src/content/docs/guides/package-words.md § Accept a file sent back; do not edit -->

# A package's words: Accept a file sent back

A server's people can also save the words they changed with
[**Export for Adminium**](https://docs.adminium.dev/guides/translations/#export-for-adminium) (Studio › Translations, a language's ⋯ menu): a file named `<package>-<version>.<language>.adminium-words.json` that holds the package,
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
