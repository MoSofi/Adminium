<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § For an app: the kit's shared parts — A page's head; do not edit -->

# A shop's own skin: For an app: the kit's shared parts — A page's head

### A page's head

`usePageHead(page, siteName)` (0.3.91), beside `<PageView page={page} …>`, sets the tab's title (`Our story —
Birch Row`, the page's title alone with no name) and the document's `description` meta while the page is
drawn, and puts back what was there when it goes. Pass `null` while the page loads. Adminium also serves a live
Landing page's title, description and canonical address in the head of the page's own address in the shop, so a
link preview or a crawler that runs no script reads the same.
