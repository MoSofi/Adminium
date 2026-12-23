<!-- produced from apps/docs/src/content/docs/guides/apps/status-pages.md; do not edit -->

# A status page by private link

"Is my bike ready?" "Where is my delivery?" An app or an add-on can give each row of a table a page
that answers. The customer opens it with a private link, on any phone, with no account. Adminium
draws the page and serves it at `/x/status`: neither an app nor an add-on ships a screen for it.
It needs Adminium 0.4.14.

The page shows, and nothing on it changes by opening it. It can also [ask for an
answer](https://docs.adminium.dev/guides/apps/status-pages/#ask-for-an-answer): a yes or a no to each line of an estimate, a cost plan or a proof.
