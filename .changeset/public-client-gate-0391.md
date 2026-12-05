---
'@adminium/public-client': patch
'@adminium/server': patch
'@adminium/docs': patch
---

**The customer surface's gate, written once, and who a session is signed in as.** `@adminiumjs/public-client/gate` carries what each app wrote in its own `gate.ts`: the served surface (`surfaceOf`), the served config with its closed answer (`readSurfaceConfig`), the gate as a small store every surface refusal moves (`createGate`, the client's new `onSurfaceRefused` option, `listenForSurface` for a page's own fetches), the screen drawn (`drawnView`, `OPEN_PAST_GATE`) and the safe leave to another surface (`leaveForHome`). Apps that keep their own `gate.ts` keep working. `GET /public/session`, a sign-in door, answers the session held (its level, its surface and the address it proved), so a page on a surface for invited customers can say who is signed in; the client asks it with `signedInAs()`.
