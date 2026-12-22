<!-- produced from apps/docs/src/content/docs/guides/apps/status-pages.md § What keeps the link private; do not edit -->

# A status page by private link: What keeps the link private

The link's secret is 24 random bytes. It stands behind a `#`, which a browser never sends to a
server, so it is in no access log and no referrer. Adminium keeps a hash of it to find the row, and
the secret itself encrypted, to print the same link again. If the server's own key changes, the
next message or copy makes a new link.

A mail scanner that opens the link changes nothing and uses nothing up. The page asks search
engines not to list it, no other site can put it in a frame, and the number of tries from one
address is limited.
