<!-- produced from apps/docs/src/content/docs/guides/package-words.md § Pull the words people changed; do not edit -->

# A package's words: Pull the words people changed

People who run a server can change a package's words there. To take their changes into the package:

```
adminium words pull de-DE --from https://admin.example.com
```

It writes each changed German word into its part's file and keeps every other word. A language the folder did
not have is added, and listed as partial. It needs `ADMINIUM_API_KEY` for that server, with a role that may
edit translations. Read what it wrote, then release a new version as usual.
