<!-- produced from apps/docs/src/content/docs/guides/package-words.md § Words changed on a server; do not edit -->

# A package's words: Words changed on a server

People who run a server can change a package's words there. Each place reads the changes by itself:
the dashboard lays them over an add-on's page words and its labels; an app's screens ask for them with
`translations(part, tag)` (see [Building a side](https://docs.adminium.dev/guides/apps/building-a-side/#words-people-changed)); and a
document an add-on draws is handed them as `words` beside its `locale`.
