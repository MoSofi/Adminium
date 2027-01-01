# @adminium/config

## 0.4.34

No changes in this release.

## 0.4.33

No changes in this release.

## 0.4.32

No changes in this release.

## 0.4.31

No changes in this release.

## 0.4.30

No changes in this release.

## 0.4.29

No changes in this release.

## 0.4.28

No changes in this release.

## 0.4.27

No changes in this release.

## 0.4.26

No changes in this release.

## 0.4.25

No changes in this release.

## 0.4.24

No changes in this release.

## 0.4.23

No changes in this release.

## 0.4.22

No changes in this release.

## 0.4.21

No changes in this release.

## 0.4.20

No changes in this release.

## 0.4.19

No changes in this release.

## 0.4.18

No changes in this release.

## 0.4.17

No changes in this release.

## 0.4.16

No changes in this release.

## 0.4.15

No changes in this release.

## 0.4.14

No changes in this release.

## 0.4.13

No changes in this release.

## 0.4.12

No changes in this release.

## 0.4.11

No changes in this release.

## 0.4.10

No changes in this release.

## 0.4.9

No changes in this release.

## 0.4.8

No changes in this release.

## 0.4.7

No changes in this release.

## 0.4.6

No changes in this release.

## 0.4.5

No changes in this release.

## 0.4.4

No changes in this release.

## 0.4.3

No changes in this release.

## 0.4.2

No changes in this release.

## 0.4.1

No changes in this release.

## 0.4.0

No changes in this release.

## 0.4.0-rc.20

No changes in this release.

## 0.4.0-rc.19

No changes in this release.

## 0.4.0-rc.18

No changes in this release.

## 0.4.0-rc.17

No changes in this release.

## 0.4.0-rc.16

No changes in this release.

## 0.4.0-rc.15

No changes in this release.

## 0.4.0-rc.14

No changes in this release.

## 0.4.0-rc.13

No changes in this release.

## 0.4.0-rc.12

No changes in this release.

## 0.4.0-rc.11

No changes in this release.

## 0.4.0-rc.10

No changes in this release.

## 0.4.0-rc.9

No changes in this release.

## 0.4.0-rc.8

No changes in this release.

## 0.4.0-rc.7

No changes in this release.

## 0.4.0-rc.6

No changes in this release.

## 0.4.0-rc.5

No changes in this release.

## 0.4.0-rc.4

No changes in this release.

## 0.4.0-rc.3

No changes in this release.

## 0.4.0-rc.2

No changes in this release.

## 0.4.0-rc.1

No changes in this release.

## 0.4.0-rc.0

No changes in this release.

## 0.3.99

No changes in this release.

## 0.3.98

No changes in this release.

## 0.3.97

No changes in this release.

## 0.3.96

No changes in this release.

## 0.3.95

No changes in this release.

## 0.3.94

No changes in this release.

## 0.3.93

## 0.3.93-rc.1

## 0.3.93-rc.0

## 0.3.92

## 0.3.91

## 0.3.90

## 0.3.89

## 0.3.88

## 0.3.87

## 0.3.86

## 0.3.86-rc.0

## 0.3.85

## 0.3.84

## 0.3.83

## 0.3.82

## 0.3.81

## 0.3.80

## 0.3.79

## 0.3.78

## 0.3.77

## 0.3.76

## 0.3.75

## 0.3.74

## 0.3.73

## 0.3.72

## 0.3.71

## 0.3.70

## 0.3.69

## 0.3.68

## 0.3.67

## 0.3.66

## 0.3.65

## 0.3.64

## 0.3.63

## 0.3.62

## 0.3.61

## 0.3.60

## 0.3.59

## 0.3.58

## 0.3.57

## 0.3.56

## 0.3.55

## 0.3.54

## 0.3.53

## 0.3.52

## 0.3.51

## 0.3.50

## 0.3.49

## 0.3.48

## 0.3.47

## 0.3.46

## 0.3.45

## 0.3.44

## 0.3.43

## 0.3.42

## 0.3.41

## 0.3.40

## 0.3.39

## 0.3.38

## 0.3.37

## 0.3.36

## 0.3.35

## 0.3.34

## 0.3.33

## 0.3.32

## 0.3.31

## 0.3.30

## 0.3.29

## 0.3.28

## 0.3.27

## 0.3.26

## 0.3.25

## 0.3.24

## 0.3.23

## 0.3.22

## 0.3.21

## 0.3.20

## 0.3.19

## 0.3.18

## 0.3.18-rc.0

## 0.3.17

## 0.3.16

## 0.3.15

## 0.3.14

## 0.3.13

## 0.3.12

## 0.3.11

## 0.3.10

## 0.3.9

## 0.3.8

## 0.3.7

## 0.3.6

## 0.3.5

## 0.3.4

## 0.3.3

## 0.3.2

## 0.3.1

## 0.3.0

## 0.3.0-rc.4

## 0.3.0-rc.3

## 0.3.0-rc.2

## 0.3.0-rc.1

## 0.3.0-rc.0

## 0.2.9

## 0.2.8

## 0.2.7

## 0.2.6

## 0.2.5

## 0.2.4

## 0.2.3

## 0.2.2

### Patch Changes

- Stop every vitest suite claiming the whole machine while the others do the same.
  
  `turbo run test` runs these suites concurrently and each one sizes its worker
  pool to the full CPU count. Measured on an 8-core box during a single
  `pnpm turbo run test --force`: up to **49 vitest processes alive at once**,
  commonly 26–34. Eighteen packages have a vitest `test` script and turbo's default
  concurrency is 10, so several full-size pools run at the same time and every one
  of them believes it has the machine to itself.
  
  The cost is not only speed. `apps/dashboard/src/test/setup.ts` already records
  renders measured at ~380ms standalone taking ~3,400ms under this load — the
  reason its `asyncUtilTimeout` was raised 1,000 → 5,000ms — and CI still lost a
  `verify` run to a lazily-mounted screen missing even that raised budget
  (`studioPages.test.tsx`, run 32377319647, green on a no-change re-run of the same
  tree). Raising a timeout again to outrun the scheduler makes the gate slower
  without making it truer, so the scheduler is what changed.
  
  `workers()` in `@adminium/config/vitest` sets `maxWorkers` to a **percentage**,
  applied in all 18 configs. Percentage rather than a count so the cap follows the
  machine — a hosted 4-core runner and a dev laptop should not need different
  commits. `maxWorkers` rather than `poolOptions.{forks,threads}.max*` because it
  is pool-agnostic; vitest's default pool (`forks`) is deliberately left alone.
  
  Measured at three settings, full suite, same machine:
  
  | share | wall clock | peak vitest processes |
  | 
   | 
   | 
   |
  | 100% (previous behaviour) | 151s | 49 |
  | **50% (new default)** | **139s** | **28** |
  | 25% | 153s | — |
  
  So the cap is not a speed-for-determinism trade at this size: less thrash made it
  slightly faster. `ADMINIUM_TEST_WORKERS` overrides the default and is already
  inside turbo's `env` allowlist for the test task, so changing it busts the cache
  correctly.
  
  What this does NOT claim: that the CI flake is fixed. The failure is rare, lives
  on a runner with a different core count, and one green run proves nothing. The
  mechanism it is blamed on is measurably reduced; whether that is enough is
  something only repeated CI runs can say, and the override is there to tune it
  without a commit.

## 0.2.1

## 0.2.0

### Patch Changes

- 1d7c7b4: Runtime translation overrides, add-on contracts, and Studio navigation.

  `@adminium/i18n` gains a runtime override layer (`createI18nWithOverrides`, `mergeOverrides`, `rebuildWithOverrides`, `overrideTag`) alongside runtime locale registration (`setRuntimeLocales`, `resetRuntimeLocales`, `availableLocales`) and format-failure reporting. The compiled bundle and the override tree are held separately and merged in userland, with the instance rebuilt on each revision bump rather than the i18next resource store being mutated: i18next 25 cannot delete a key from a bundle, so the store has no way to express "reset this key to the built-in" — the most common admin operation.

  `@adminium/add-on-contracts` is a new package carrying the add-on slot and provider-contract registries, their types, and conformance suites. `@adminium/manifest` grows the matching vocabulary — `addOnManifestSchema`, `manifestKindSchema`, `isAddOnManifest`, `addOnIssues` and the `AddOnBlock` type — so an add-on manifest is validated by the same path as an app manifest.

## 0.1.0
