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

Nothing in the kit reads `import.meta.env` or `location`: the app passes what it baked (`import.meta.env.BASE_URL`,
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
