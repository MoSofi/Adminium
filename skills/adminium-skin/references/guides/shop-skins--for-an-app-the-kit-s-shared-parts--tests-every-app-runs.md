<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § For an app: the kit's shared parts — Tests every app runs; do not edit -->

# A shop's own skin: For an app: the kit's shared parts — Tests every app runs

### Tests every app runs

`contractConformance(contract, app)` fails when the contract and the app's own code disagree on slots,
controls, routes, words or icons, and when a view of the app's router is in none, or more than one, of
rules, bare and free. Three checks run over a drawn page: `rulesScreenProblems` (a slot inside a rules
screen's main content), `contractButtonProblems` (a contract button inside a slot, with a skin class, or
with the amount) and `inlineTokenProblems` (a kit token set in a `style` attribute).

`sameFace(a, b)` compares two `font-family` values as lists (from kit 0.3.92): browsers drop or keep
quotes their own way, so compare a computed face with the token that set it this way, not as strings.

An app whose tests have no DOM library takes the page checks from `@adminiumjs/skin-kit/testing/dom`,
which imports no Node module (from kit 0.3.92). Its one-file build, `testing/dom.iife.js`, goes into
a Playwright page as it is:

```ts
import { createRequire } from 'node:module';
const kitDom = createRequire(import.meta.url).resolve('@adminiumjs/skin-kit/testing/dom.iife.js');
await page.addScriptTag({ path: kitDom });
const problems = await page.evaluate(() => AdminiumSkinKitDom.contractButtonProblems(document.body));
```
