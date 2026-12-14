---
'@adminium/app-kit': patch
---

The shared tests that load the engine or run the validator many times ask vitest for 30 seconds (`SLOW_TEST_MS`), so a
loaded machine no longer fails a sound app on vitest's five-second default. `TestApi` takes vitest's timeout argument.
