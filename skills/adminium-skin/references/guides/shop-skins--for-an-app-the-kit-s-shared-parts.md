<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § For an app: the kit's shared parts; do not edit -->

# A shop's own skin: For an app: the kit's shared parts

From skin kit 0.3.86 the kit also holds the theme and skin start-up code each shop app wrote for
itself. Everything is added beside what was there: the kit's vocabulary stays 1.1 and no export is
removed. Each app keeps its own data (its looks, faces, slots, controls, routes and drawings); the kit
reads it the same way everywhere.

| Import | What |
|---|---|
| `@adminiumjs/skin-kit` | `holdOwnerTheme`, `SHAPE_RADII`, `allowedFace`, `sectionOrder` and `sectionsShown`, the shared prop types (`Picture`, `Image`, `Figure`, `Link`, `Rich`) and `richOf`, `checkTarget`, `screenKindOf`, `lockedFace` and `appFacesCss` |
| `@adminiumjs/skin-kit/boot` | `createSkinBoot`: the skin start-up |
| `@adminiumjs/skin-kit/react` | `makeSlot`, `ContractButton`, `useHostShown`, `usePageHead` (0.3.91), beside `SkinProvider` and `SkinSlot` |
| `@adminiumjs/skin-kit/preview` | the Look preview between the staff side and a shop tab it opened |
| `@adminiumjs/skin-kit/testing` | `contractConformance`, `rulesScreenProblems`, `contractButtonProblems`, `inlineTokenProblems` |
| `@adminiumjs/skin-kit/contract.css` | the contract button's look with no skin on |

```js
import { holdOwnerTheme, checkTarget } from '@adminiumjs/skin-kit';
import { createSkinBoot } from '@adminiumjs/skin-kit/boot';
import { makeSlot, ContractButton } from '@adminiumjs/skin-kit/react';
import '@adminiumjs/skin-kit/contract.css';

const { vars, common, held } = holdOwnerTheme(LOOKS[look], ownerRow, { faces: FACES });
const link = checkTarget(typed, { routes: ['shop', 'about', 'care'] });
export const skin = createSkinBoot(CONTRACT, { hosts, icon, free: ['home', 'shop', 'product'], href, follow });
```
