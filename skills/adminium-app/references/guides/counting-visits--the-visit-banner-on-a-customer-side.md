<!-- produced from apps/docs/src/content/docs/guides/apps/counting-visits.md § The visit banner on a customer side; do not edit -->

# Counting what visitors look at: The visit banner on a customer side

Mount the banner once in the customer side's layout, outside every skin slot, and "Visit counting"
in its footer beside the legal links:

```tsx
import { VisitBanner, VisitCountingLink } from '@adminiumjs/skin-kit/visits';

<VisitBanner client={client} />
<VisitCountingLink client={client} />
```

`client` is the app's `@adminiumjs/public-client` client; a demo build's `null` draws nothing.

- **It draws what the server asks, in the server's words.** The banner reads
  `client.visitChoice()`: which groups ask this visitor first here, what they already said, and
  the banner's words in the page's language (`<html lang>`, or `language`). It is the banner
  Adminium draws on its own pages: Accept all, Reject all and Choose, the same size and look,
  nothing ticked; the Choose sheet; the privacy notice linked. Right to left in Arabic.
- **It follows the skin.** It is drawn on the shared tokens, so the shop's colours, corners and
  faces reach it, in light and dark.
- **"Visit counting"** shows wherever something beyond page views is counted, or the browser holds
  an answer, and opens the panel: each answer, **Don't measure my visits**, **Delete my
  history**, and **Change each choice**. Without a `VisitCountingLink`, the banner draws it under
  the page itself, so an answer can always be taken back.
- **A yes counts at once.** After a yes to "Measure the site", `pageSeen` counts the next screen;
  after a yes to "Remember me between visits", where the owner remembers visitors, the screens and
  counted rows they see are kept on them (the visitor cookie is made on the customer side's own
  host); after a yes to "Link to my account", a signed-in customer's looks are kept on their row.
- **Nothing is drawn** off a customer surface, on a server before 0.3.98, while the server holds
  its words back, or when nothing asks or tells this visitor here. The parts that draw load as
  their own small chunk, with their look, only then.

An app with its own screens for this calls the client directly: `client.visitChoice({ language })`
reads the choice (`not-counted` where nothing is counted, `failed` when the read did not go
through), `client.answerVisitChoice({ measure: 'yes' })` answers per group, and
`client.dontMeasureMyVisits()` (or `dontMeasureMyVisits(false)`) sets "Don't measure my visits".
None of them throws. Draw the question only with the server's words, and never keep a consent of
your own.

### Delete my history

`client.deleteMyHistory()` deletes what this browser was remembered for (the pages a visitor saw,
when the owner counts per visitor) and its visitor cookie. It answers whether the server took it.
A visitor remembered only by a cookie cannot be found by name or address, so this is how they
delete their own history. The "Visit counting" panel offers it; call it yourself where your
customer side has a privacy or account screen of its own.
