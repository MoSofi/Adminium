# @adminiumjs/app-kit

The plumbing every Adminium app used to copy, written once: the staff session and its config, the page's address
kept in step with the screen, the bridge for an app shown inside another page, the Vite plugin, the demo contract,
the words helpers, the tests every app's suite shares, and the `adminium-app` command for its release chores. MIT,
like the engine. It has no runtime dependency and imports nothing of
Adminium's.

Pin it exactly, next to `@adminiumjs/manifest` pinned to your app's floor:

```bash
npm install --save-dev --save-exact @adminiumjs/app-kit@next
```

| Import | What |
|---|---|
| `@adminiumjs/app-kit/staff` | `loadStaffConfig` and `parseStaffConfig` (the staff side's `surface-config.json`), `sessionPort` and `createSessionTransport` (every call through the signed-in session, same origin only), `mountKey`, the `SnapshotPort` type |
| `@adminiumjs/app-kit/url` | `attachUrlSync` and the path helpers; the `SurfaceNavEntry` and `SurfaceParamEntry` types |
| `@adminiumjs/app-kit/embed` | `isEmbedded` and `connectToHost`, the bridge to a page that shows the app in a frame |
| `@adminiumjs/app-kit/offline` | `openQueue`: a save a phone makes with no signal is kept on it, with its files and its retry key, and sent once, in order, when the signal is back; `phoneStore` and `queueName` (where it is kept, one store per app, install, connection and person), `queueView` for a pill and a list; `openStaff` for a staff side that opens again without a signal |
| `@adminiumjs/app-kit/screens` | `catchScreens`, the boundary around a screen whose file is gone since the app was updated, in eight languages; `isMissingFile` and `loadAnew` for a page that draws it its own way |
| `@adminiumjs/app-kit/vite` | `adminiumApp()`: the build flags, the dev proxy, and the `surface.json` and `demo.json` the build ships |
| `@adminiumjs/app-kit/demo` | the demo contract's types; `demo-types.app.ts` is the same file, byte for byte, for apps that keep a copy |
| `@adminiumjs/app-kit/words` | the translations folder read and written, the converter, the review status, the folder check |
| `@adminiumjs/app-kit/words/en` | `en` and `Translated`, the marker an app's screens use (no Node imports, safe to bundle) |
| `@adminiumjs/app-kit/testing` | `manifestTests`, `manifestFloorTests`, `manifestPagesTests`, `defineRulesTests`, the contract harness's helpers, `fetchablePorts` (never a port `fetch` refuses), the engine release lookup, `demoTypesMatch` |

The tests take your own runner, so the kit never brings a second copy of it:

```ts
import * as manifest from "@adminiumjs/manifest";
import { manifestTests } from "@adminiumjs/app-kit/testing";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("..", import.meta.url));
manifestTests({ vitest: { describe, expect, it }, validator: manifest, root });
```

## Saves made with no signal

```ts
import { openQueue, phoneStore, queueName } from "@adminiumjs/app-kit/offline";

const queue = openQueue({
  session, // your staff session, or useQueueSession() on an add-on's console page
  store: phoneStore(queueName("repairs", session.connectionId, userId, installId)),
  oldAfterDays: 14,
});
const stop = queue.watch(); // hears the signal, and tries again while lines wait
const { state } = await queue.add({ kind: "note", op: { type: "create", table: "notes", values, key: newKey } });
// "sent", "refused" (with its reason, on the line) or "kept"
```

The page draws the pill and the list from `queueView(queue.lines())`, in its own words. Four things to know:

- A page that was closed, or that the phone dropped while its camera was open, finds everything it had kept when it
  opens again with the same store.
- A refused line stays in the list with its reason until the person removes it. Nothing is dropped in silence.
- Call `queue.clear()` at sign-out, and ask first while `queue.busy()`. What is kept is not encrypted, so a phone that
  holds customers' photos needs a screen lock.
- The queue alone does not open a page that has no signal. A page whose manifest says `offline` does, on Adminium
  0.4.17: `openStaff` starts such a staff side with or without the server, `page.kept.ask` keeps its rows, and
  `emptyPhone` belongs in your sign-out. See
  [Pages that open without a signal](https://docs.adminium.dev/guides/apps/without-a-signal/).

## A page left open while the app is updated

A screen loaded with `lazy` is a file of its own. An update takes the old files away, so a page that was open asks for
one that is gone, and React then draws a white page. Put the kit's boundary around the screen:

```tsx
import { Component, createElement, Suspense } from "react";
import { catchScreens } from "@adminiumjs/app-kit/screens";

const Catch = catchScreens({ Component, createElement }); // your own React; the kit brings none

<Catch key={view} language={tag}>
  <Suspense fallback={<Loading />}>
    <Screen />
  </Suspense>
</Catch>;
```

It says in a sentence what happened, with "Load again", and loads the page anew by itself at most once in ten minutes.
Without a connection it waits for the press. Three props change that:

- `instead` draws it in your own look: it is given the sentence, the button's label and what the button does.
- `byItself={false}` never loads the page unasked, for a page that holds something nobody saved yet.
- `onCaught` is told the error.

A screen that breaks while it draws is caught too, with a sentence of its own, and never loads the page by itself.

Nothing in the kit reads `import.meta.env`, and only that boundary touches `location`, to load the page: the app passes what it baked (`import.meta.env.BASE_URL`,
its keys) and the kit does the rest.

## The command

```bash
npm exec --no -- adminium-app publish [--dry-run]       # the app's release: pack, upload, record
npm exec --no -- adminium-app r2 newest|floor|object    # the engine releases an app is checked against
npm exec --no -- adminium-app untranslated [--check]    # the ledger of English left on screens
npm exec --no -- adminium-app words [--check]           # write or check the translations folder
npm exec --no -- adminium-app serve-demo --base <path> --port <n>
```

`publish` also reads the app's [points to check](https://adminium.dev/docs/guides/points-to-check/), when its manifest
has any: each `words:` place must name a word of `translations/`, and a point that changed since the newest release (read
back from the public address) must have a higher `rev`. Both are checked in `--dry-run` too.

Run it through the app's npm scripts or `npm exec --no -- adminium-app`, never a bare `npx`: where the kit is not
installed, `npx` would fetch whatever someone else publishes under that name. The environment variables are the ones
the apps' scripts read before.

## Words that mean something else

`kit` in the staff config (`StaffConfig.kit`) is Adminium's screen parts that the engine serves to the app, not this
package.
