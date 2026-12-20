<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Add-on manifests — Ledgers; do not edit -->

# Manifest spec: Add-on manifests — Ledgers

- **sandboxes it however it is opened** (`allow-scripts allow-popups allow-popups-to-escape-sandbox`),
  so it has no origin, none of the app's storage and no reach into the page around it;
- allows its one script and the listed `https` hosts, by directive (`script`, `style`, `img`, `font`,
  `connect`, `frame`). A host is a name with at most one leading `*.`, and `evalScripts` adds
  `'unsafe-eval'` and `blob:` workers inside the sandbox only;
- lets only this host and the listed websites frame it;
- has no origin of its own, so **a browser sends no `Referer` from it**. A service that checks a key
  against the page's address may refuse it.

The app's own pages keep their policy. The app makes the frame with the same `sandbox` attribute, and
speaks to it by `postMessage`, checking `event.source`.

#### Code that decides

The add-on's package provides the contract `posting-rows`, version 1, as one self-contained
script. Adminium calls its `rows(input)` with the lines, the rows it read and the add-on's
settings, and writes what it answers. See
[A ledger, and code that decides](https://docs.adminium.dev/guides/add-ons-with-tables/#a-ledger-and-code-that-decides).
