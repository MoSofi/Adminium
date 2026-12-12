<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § For an app: the kit's shared parts — Rules screens in an app that styles inline; do not edit -->

# A shop's own skin: For an app: the kit's shared parts — Rules screens in an app that styles inline

### Rules screens in an app that styles inline

Declare the app's faces once in a stylesheet with `appFacesCss({ text, mono, heading })`: literal
family lists, never `var()`, never in a `style` attribute. An app drawing with inline styles uses
`lockedFace('mono')` (or `'text'`, `'heading'`) for its figures, totals and buttons on rules screens.
No skin token reaches these faces.

With a skin on, the kit also sets the app's text face on a rules screen's main content
(`[data-kit-rules-main]`) itself, from kit 0.3.87. An app usually sets its face once, on an outer
wrapper such as `body`, and that face was worked out in the skin's font, so text on the rules screen
that names no face of its own came out in the skin's font. An app's own rule on that element still
wins.

When a skin's legal links would not read, draw the app's own band: `useHostShown('legal')` is false.
