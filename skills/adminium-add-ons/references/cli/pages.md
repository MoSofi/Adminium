<!-- produced from apps/docs/src/content/docs/reference/cli.md § `pages`; do not edit -->

# CLI reference: `pages`

```
adminium pages restore-v1 <install> [--data-dir <dir>] [--meta-url <dsn>]
```

When a Landing pages add-on's new version moved its pages to the site format, each page's version 1
copy was kept. `restore-v1` writes them back to the install's pages (its id, as Studio › Add-ons
shows it), keeping their dates: the way back for an install put on an older version of its add-on.
It prints how many pages it wrote back, and the pages that are no longer there. See
[the site format](https://docs.adminium.dev/reference/manifest/#landing-pages).
