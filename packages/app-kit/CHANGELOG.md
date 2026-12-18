# @adminium/app-kit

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

### Patch Changes

- 50bbbc1: `@adminiumjs/app-kit/testing` gives a contract harness its ports through `fetchablePorts(base, count)`, which refuses a
  range that holds a port Node's `fetch` will not reach (the Fetch standard's bad ports, such as 5060 and 5061), naming
  it, so a contract fails at once instead of waiting out its deadline. `FETCH_BAD_PORTS` and `isFetchBadPort` are
  exported too.
- cc48fe1: The shared tests that load the engine or run the validator many times ask vitest for 30 seconds (`SLOW_TEST_MS`), so a
  loaded machine no longer fails a sound app on vitest's five-second default. `TestApi` takes vitest's timeout argument.

## 0.4.0-rc.6

### Patch Changes

- 7126e27: A new package, `@adminium/app-kit`: the plumbing every Adminium app copies today, shared. The staff session and
  connection, URL sync, the dashboard embed, a Vite plugin for the build flags and the emitted surface files, the demo
  card contract, the words helpers, test helpers and the release commands (`adminium-app`).
