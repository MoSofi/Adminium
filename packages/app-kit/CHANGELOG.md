# @adminium/app-kit

## 0.4.34

No changes in this release.

## 0.4.33

No changes in this release.

## 0.4.32

### Patch Changes

- 51cdccb: A save made without a signal is shown as waiting only once the phone really holds it. Until now it was shown a moment earlier, and somebody who closed the page in that moment lost the save. Two quick saves keep their order, and a save that the phone cannot write is no longer shown as waiting.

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

### Patch Changes

- 90c2f93: A page of an add-on, or a screen of an app's staff side, can open again on a phone with no signal. Its manifest says `offline`: which tables it may keep rows of, for how many hours (36 at most) and how many rows (500 at most). The page shows since when its rows are, takes saves that go once there is a signal, and says in red when nothing is kept on this phone. The rows go when the person signs out, when somebody else signs in, when a role is taken away, and when their hours are over. Settings has a switch, "Pages that open without a signal", that empties every phone the next time it is online. Pages that do not say `offline` are served as before. When a kept page stood in for a slow line, “Load again” asks the server at once.
- 733e114: A page left open while an app is updated no longer goes white. The shared app kit has a boundary for its screens (`@adminiumjs/app-kit/screens`): when a screen's file is gone, it says so in a sentence with "Load again", in eight languages, and loads the page anew by itself at most once in ten minutes and twice a day for one file, and only when the server answers: a till whose server restarts stays where it is. The dashboard does the same. It called such a page offline before, with the connection in order. The page of an add-on that was updated in the meantime finds its new file by itself.

## 0.4.16

No changes in this release.

## 0.4.15

### Patch Changes

- ca8b7f8: `adminium-app publish` reads the manifest of an app's last release when it is larger than 1 MiB. Before, an app with points to check stopped there with "spawnSync tar ENOBUFS".

## 0.4.14

### Patch Changes

- 74c5e11: `@adminiumjs/app-kit/offline` keeps a save a phone makes with no signal, with its files, and sends it once and in order when the signal is back. A page that is opened again finds what it had kept. The queue has no framework in it and takes any session of the documented shape.
- ce4257c: `adminium-app publish` checks an app’s points to check: each word a point names must be in the app’s `translations/`, and a point that changed since the newest release must have a higher `rev`, in every language both releases have.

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

### Patch Changes

- 50bbbc1: `@adminiumjs/app-kit/testing` gives a contract harness its ports through `fetchablePorts(base, count)`, which refuses a
  range that holds a port Node's `fetch` will not reach (the Fetch standard's bad ports, such as 5060 and 5061), naming
  it, so a contract fails at once instead of waiting out its deadline. `FETCH_BAD_PORTS` and `isFetchBadPort` are
  exported too.
- cc48fe1: The shared tests that load the engine or run the validator many times ask vitest for 30 seconds (`SLOW_TEST_MS`), so a
  loaded machine no longer fails a sound app on vitest's five-second default. `TestApi` takes vitest's timeout argument.
- 7126e27: A new package, `@adminium/app-kit`: the plumbing every Adminium app copies today, shared. The staff session and
  connection, URL sync, the dashboard embed, a Vite plugin for the build flags and the emitted surface files, the demo
  card contract, the words helpers, test helpers and the release commands (`adminium-app`).
- 0883007: An app's role may need a second factor (`roles[].secondFactor: true`): until the person holding it has set one up, the role grants nothing but its app's staff screens, the session and sign-in replies say `twoFactorSetupRequired`, and the staff screens' config says `secondFactorNeeded`; once set up, it cannot be turned off while such a role is held. The flag follows the manifest on every update (meta wave 0230). Word `roles.secondFactor`.
- 0883007: The staff session transport sends and reads files: `upload(file, { filename, table?, recordId?, column? })` posts the file as the body to Adminium's files route with the session, the CSRF token and the install, and answers the file and the ref a file column holds; `bytes(path)` reads a file's content with the name and the inline-or-attachment the server gave. Both run under the person's own grants (plan 92 LA33).

## 0.4.0-rc.20

No changes in this release.

## 0.4.0-rc.19

No changes in this release.

## 0.4.0-rc.18

No changes in this release.

## 0.4.0-rc.17

### Patch Changes

- 0883007: An app's role may need a second factor (`roles[].secondFactor: true`): until the person holding it has set one up, the role grants nothing but its app's staff screens, the session and sign-in replies say `twoFactorSetupRequired`, and the staff screens' config says `secondFactorNeeded`; once set up, it cannot be turned off while such a role is held. The flag follows the manifest on every update (meta wave 0230). Word `roles.secondFactor`.
- 0883007: The staff session transport sends and reads files: `upload(file, { filename, table?, recordId?, column? })` posts the file as the body to Adminium's files route with the session, the CSRF token and the install, and answers the file and the ref a file column holds; `bytes(path)` reads a file's content with the name and the inline-or-attachment the server gave. Both run under the person's own grants (plan 92 LA33).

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
