---
'@adminium/skin-kit': patch
---

**The skin kit now holds the theme and skin start-up code the shop apps each wrote for themselves, and closes four ways a skin could reach what it must not.** Everything is added beside what was there: the kit's vocabulary stays 1.1, no export is removed, and a skin that keeps the app's controls readable is drawn as before.

What an app no longer writes itself:

- **The owner's theme, held to AA** (`holdOwnerTheme`): the owner's accent, second accent, page background and surface, each held so every text colour reads at 4.5:1 and every control edge at 3:1 on every ground, in light and dark; faces from the look's own list; corners from three shapes (`SHAPE_RADII`, `allowedFace`). It gives the same values, to the last digit, as Maker Shop's own theme layer. `applyTokens` stays as it was and is marked as replaced by it.
- **The Look preview** (`@adminiumjs/skin-kit/preview`): the staff side's Preview opens the shop with a one-time number in the address's fragment; the shop tab takes the unsaved values only from the page that opened it, only from the origins the app trusts, each value through the app's own checks. The home page's section order is `sectionOrder`, from the package's main entry.
- **The skin start-up** (`@adminiumjs/skin-kit/boot`, `createSkinBoot`): load, apply, drop, re-read when the tab is shown again, the provider for the slots, and the default link. It needs React only, no store library.
- **The slot point** (`makeSlot`), **the shared prop types** (`Picture`, `Image`, `Figure`, `Link`, `Rich`, with a paragraph that may be marked as a heading in every app), `richOf`, and **one check for an owner's link** (`checkTarget`): a route the app allows, an `https:` address shown as the browser writes it, a `mailto:` address with nothing after it (letters outside ASCII kept, so no owner's saved link is dropped), and `tel:` only where the app asks.
- **A conformance check for each app's tests** (`contractConformance` and three checks of a drawn page in `@adminiumjs/skin-kit/testing`).

What no skin reaches any more:

- **A screen nobody listed is a rules screen.** With `createSkinBoot` the app names the screens a skin may dress; any other screen keeps the app's own faces and only the rules slots, instead of being dressed by mistake.
- **The app's own faces on rules screens hold in apps that style inline.** The kit names the locked face tokens and gives `lockedFace()` and `appFacesCss()`; on rules screens the heading faces now go back to the app's too when the start-up applies the skin.
- **A skin can't make the legal links, or any of the app's controls it places, unreadable.** Each placed control is measured as it is drawn: shown, big enough, inside its part, on top, and its words at 4.5:1 on the ground the skin chose. A required control that fails puts the app's own part back; an app's own legal links band draws whenever a skin's legal links would not read (`useHostShown`).
- **The contract button is out of every skin's reach.** Every press that creates a payment duty is one `ContractButton` (class `kit-contract`): drawn in the app's own text face and colours, never in small capitals, never with a skin's outline, never carrying the amount. The skin guard pins all of that, and `@adminiumjs/skin-kit/contract.css` gives it the same look with no skin on.
