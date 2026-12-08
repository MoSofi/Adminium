---
'@adminium/server': patch
'@adminium/skin-kit': patch
---

**Copying an app's built-in look, and the drawn review, now work on every released app.**

- **The app's own look copies.** `adminium skin new <app> --from <look>` refused the first look an app lists when the shop left its page unmarked for its own look, which seven apps do. A page with no look named now counts as wearing the app's own look.
- **A shop that keeps a live connection open loads.** `skin new --from` and `skin preview --review` waited for a page's network to go quiet and timed out on a shop whose live connection never closes, such as the Sales CRM's. They now wait for the page to load, and for a quiet network for a few seconds at most.
- **A host the app shows only at some widths passes the review.** A menu button an app shows on a phone, and hides on a desktop where its navigation shows, failed `skin preview --review` as "doesn't read where the skin put it". A host that takes no room now counts as off when another host of its group in the contract's `requiredHosts` reads in the same slot.
- **Optical-size fonts match their names.** A font file that calls itself "DM Sans 9pt" or "Bricolage Grotesque 96pt ExtraBold" now matches the family "DM Sans" or "Bricolage Grotesque".
- **A copy names where its fonts came from as still to fix.** A copied look's fonts come from a throwaway address. `skin new --from` now says their upstream addresses in `SOURCES.txt` are the author's to fill in.
- **An app's customer side loads in a preview when it rests on a suggested add-on.** `skin new --from` and `skin preview` installed only the add-ons an app requires, so the Sales CRM's shared-link pages had no public endpoints and its Editorial and Ledger looks never applied. The throwaway preview now also installs the add-ons the app suggests that the marketplace offers, ticked as the install check ticks them.
