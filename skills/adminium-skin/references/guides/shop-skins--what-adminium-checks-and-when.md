<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § What Adminium checks, and when; do not edit -->

# A shop's own skin: What Adminium checks, and when

Every time a shop's page asks for its configuration, the server works out whether the attached skin may be
worn: it is switched on, the contract it was written for fits the app build being served (the same major
version, a minor no newer), every file is of an allowed type and size, and `skin.json` passes the skin kit's
checks against that app's contract. The answer is never stored. When it is no, the shop shows its own look,
and the package's row in Studio says which shop wears it and, for one that doesn't, where in the package the
problem is and why ("skin.json › home.featured: unknown prop `badge`").

The shopper's browser checks again before it draws a block, filters the CSS through its own parser, and falls
back to the app's look for any part that fails, within 2.5 seconds or not at all. Add `?skin=off` to a shop's
address to see it without its skin.

When an app update changes its skin contract's major version, a skin written for the old one stops showing
and the shop shows its own look until a fitting skin is uploaded.

### What no skin reaches

From skin kit 0.3.86, the browser also holds a skin away from what a shopper must always be able to
read and press. A skin that keeps the app's controls readable is drawn as before.

- **A screen nobody listed is a rules screen.** An app names the screens a skin may dress. Any other
  screen (one the contract forgot) keeps the app's own faces and draws only the rules slots: header,
  announcement and footer.
- **The app's faces hold on rules screens.** On pay, sign, accept and legal screens the main content
  keeps the app's own faces, also in an app that styles inline. With the kit's start-up its headings
  keep them too.
- **The app's controls stay readable.** Each control a skin places (search, basket, the legal links)
  is measured as it is drawn: shown, at least 24 px each way, inside its slot, on top, and its words at
  4.5:1 on the ground the skin chose under it. A slot falls back to the app's own drawing when a
  required control fails, and when its frame is drawn as `display: contents`. An app's own legal
  links band draws whenever the skin's legal links would not read.
- **The contract button is the app's.** "Order and pay", "Book and pay" and every other press that
  creates a payment duty is drawn in the app's own text face and colours, never in small capitals,
  never with a skin's outline, and never with the amount on it. No skin rule changes it.
