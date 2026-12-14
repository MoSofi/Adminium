---
'@adminium/skin-kit': patch
---

`@adminium/skin-kit/testing` measures colour tokens as text: `declarationsIn`, `blocksIn`, `layered`, `resolveColour`
(hex, rgb, hsl, `var()` with fallbacks, `color-mix()` in sRGB), `flattenOnto`, `contrastRatio` (WCAG 2), `topLevel`
and `hexOf`. Apps that measure their own tokens and skins stop carrying a copy of the arithmetic.
