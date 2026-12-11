<!-- produced from apps/docs/src/content/docs/guides/apps/counting-visits.md § Buttons and links on a site: measure; do not edit -->

# Counting what visitors look at: Buttons and links on a site: measure

On an app's site, a `button` or a `link` may carry `measure`, the name its clicks are counted under:

```json
{
  "id": "n-book",
  "kind": "button",
  "label": "w.bookNow",
  "link": { "kind": "url", "href": "https://booking.example.com" },
  "measure": "Book now"
}
```

In the canvas this is **Style → Count clicks**, with **Counted as** (it starts as the button's words).

- The name is one line of 1 to 40 characters, with no spaces at its ends. The check refuses any
  other. A server reading a document it did not write keeps an odd one and counts nothing under
  it.
- On the published page the element carries `data-measure`. In the canvas and its preview it
  does not.
- A click is counted only under a name the **published** site gives. A name given twice is one
  name: its clicks add up.
- A link to another site also counts its host, taken from the page, never from the browser:
  Visitors shows it under **Links to other sites**. Named clicks show under **Clicks**.
- Clicks are sent by Adminium's small measuring script, which loads only on a site page, only
  after the visitor said yes to "Measure the site", and only where the owner counts **Clicks and
  outside links**. Landing pages and forms do not count clicks.

A site document with `measure` needs Adminium 0.3.98 or later: an older server's check refuses
the key.
