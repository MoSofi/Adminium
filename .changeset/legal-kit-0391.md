---
'@adminium/legal-kit': patch
---

**The model withdrawal form's French and Traditional Chinese titles are the right ones, each language's full stop is exported, and the legal pages' names come from the main entry.** French reads "Modèle de formulaire de rétractation" (Annex I(B)); Traditional Chinese uses 範本, not 示範 (which also reads "demo"). `FULL_STOP[locale]` ends a `NO_WITHDRAWAL` line as a sentence ("。" in Chinese); the lines themselves stay without one. `labels()` is exported from `@adminiumjs/legal-kit` as well as from `/manifest`.
