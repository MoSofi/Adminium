<!-- produced from apps/docs/src/content/docs/guides/apps/counting-visits.md; do not edit -->

# Counting what visitors look at

From Adminium 0.3.98.

The owner of a server sees how their public pages are used in **Analytics → Visitors**, and
decides in **Server settings → Privacy & public pages → Tracking** what is counted and whether visitors are asked first.
An app takes no part in that choice. It only says **what there is to count**:

- [**rows marked `counted`**](https://docs.adminium.dev/guides/apps/counting-visits/#rows-marked-counted): a look at one product, one room, one event;
- [**`pageSeen(name)`**](https://docs.adminium.dev/guides/apps/counting-visits/#a-customer-sides-own-screens-pageseen): a screen of the app's own
  customer side;
- [**the visit banner**](https://docs.adminium.dev/guides/apps/counting-visits/#the-visit-banner-on-a-customer-side): one line in the customer side's
  layout, so its visitors can be asked and can answer there;
- [**the `measure` mark**](https://docs.adminium.dev/guides/apps/counting-visits/#buttons-and-links-on-a-site-measure): a button or link on the app's
  site.

The server decides the rest: whether Tracking counts this at all, whether this visitor said yes,
bots, prefetches, the owner's left-out addresses, and how long anything is kept. An app never
counts on its own, never reads or sets a cookie for it, never words the question, and nothing it
marks is sent anywhere but the server it runs on.

Each place an app's visitors arrive at is a **place** in Tracking: "{app}: customer side" for its
own screens, "Your site {app}" for its site. The owner can give each place its own switches.
